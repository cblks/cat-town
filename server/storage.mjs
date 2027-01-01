import { setTimeout as sleep } from 'node:timers/promises'
import { randomKey, requireThat, TownError, digest } from './validation.mjs'

const MAX_TOWN_BYTES = 3_500_000
export const townKey = 'town'
export const emptyTown = () => ({ version: 1, serial: 0, cats: [], posts: [], reports: [] })
export async function readTown(store) {
  const town = (await store.get(townKey, { type: 'json' })) ?? emptyTown()
  if (town.version !== 1) throw new Error('Unknown data version')
  return town
}

// Every retry re-runs the mutation and its permission checks against the latest committed state.
export async function update(store, key, initial, mutate) {
  for (let retry = 0; retry < 10; retry++) {
    const entry = await store.getWithMetadata(key, { type: 'json' })
    if (entry && !entry.etag) throw new Error('Missing version')
    const data = entry ? entry.data : initial()
    if (key === townKey && data.version !== 1) throw new Error('Unknown data version')
    const result = mutate(data)
    if (key === townKey)
      requireThat(
        Buffer.byteLength(JSON.stringify(data)) <= MAX_TOWN_BYTES,
        '小镇资料已满，请联系管理员整理',
        507,
      )
    const { modified } = await store.setJSON(
      key,
      data,
      entry ? { onlyIfMatch: entry.etag } : { onlyIfNew: true },
    )
    if (modified) return result
    await sleep(Math.random() * 35 * (retry + 1))
  }
  throw new TownError(503, '同时操作的朋友有点多，请稍后再试')
}

// Bounded counters, scoped to ten minutes or one UTC day. The randomly salted keys are discarded
// wholesale at the next boundary. No raw IP addresses are written to storage.
export async function throttle(store, ip, b) {
  const now = Date.now()
  const window = Math.floor(now / 600000)
  const day = Math.floor(now / 86400000)
  await update(
    store,
    'limits',
    () => ({}),
    (limits) => {
      if (limits.day !== day) Object.assign(limits, { day, salt: randomKey(), daily: {} })
      if (limits.window !== window) Object.assign(limits, { window, short: {} })
      const who = digest(limits.salt + ip)
      const count = (list, name, n) => {
        requireThat((list[name] || 0) < n, '操作太频繁，请稍后再试', 429)
        list[name] = (list[name] || 0) + 1
      }
      count(limits.short, 'all', 1000)
      count(limits.short, 'user' + who, 180)
      if (b.adminKey !== undefined) count(limits.short, 'admin' + who, 25)
      if (['login', 'changePassword'].includes(b.action)) {
        count(limits.short, 'login' + who, 15)
        count(limits.short, 'login-cat' + digest(String(b.catId)), 25)
      }
      if (b.action === 'createCat') {
        count(limits.daily, 'create' + who, 12)
        count(limits.daily, 'create', 60)
      }
      if (
        b.action === 'addPost' ||
        b.action === 'createCat' ||
        (b.action === 'editCat' && b.avatar)
      ) {
        count(limits.daily, 'upload' + who, 100)
        count(limits.daily, 'upload', 350)
      }
      if (b.action === 'comment') count(limits.short, 'comments' + who, 30)
      if (b.action === 'report') count(limits.short, 'reports' + who, 12)
    },
  )
}
