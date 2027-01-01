import { parse } from 'exifr'
export const endpoint = '/.netlify/functions/town'
const prefix = 'cat-town:'
const temp = new Map()
export function read(k, defaultValue = '') {
  try {
    return JSON.parse(localStorage.getItem(prefix + k) ?? 'null') ?? temp.get(k) ?? defaultValue
  } catch {
    return temp.get(k) ?? defaultValue
  }
}
export function save(k, v) {
  temp.set(k, v)
  try {
    localStorage.setItem(prefix + k, JSON.stringify(v))
    return true
  } catch {
    return false
  }
}
export const store = {
  get tokens() {
    return read('keys', {})
  },
  token(catId) {
    return this.tokens[catId] || ''
  },
  auth(catId, token) {
    const keys = this.tokens
    if (token) keys[catId] = token
    else delete keys[catId]
    return save('keys', keys)
  },
  toggle(key, id) {
    const set = new Set(read(key, []))
    if (set.has(id)) set.delete(id)
    else set.add(id)
    save(key, [...set])
    return set.has(id)
  },
  visitor() {
    const v = read('visitor') || crypto.randomUUID()
    save('visitor', v)
    return v
  },
}
export const db = { cats: [], posts: [], offline: false, ready: false }
let requestNo = 0
export async function api(action, body = {}) {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), action ? 55000 : 16000)
  let r, data
  try {
    r = await fetch(endpoint, {
      cache: 'no-store',
      signal: ctrl.signal,
      ...(action
        ? {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action, ...body }),
          }
        : {}),
    })
    data = await r.json()
  } catch {
    throw Error(action ? '网络不太稳，请刷新确认是否已保存。' : '暂时连不上小镇，请检查网络。')
  } finally {
    clearTimeout(timer)
  }
  if (!r.ok) {
    const err = Error(data.error || '没有成功，请稍后再试')
    err.status = r.status
    throw err
  }
  return data
}
export async function sync() {
  const req = ++requestNo
  try {
    const data = await api()
    if (req !== requestNo) return
    if (!Array.isArray(data.cats) || !Array.isArray(data.posts))
      throw Error('小镇正在维修，请稍后再试')
    Object.assign(db, { cats: data.cats, posts: data.posts, offline: false, ready: true })
    save('cache', { cats: db.cats, posts: db.posts })
    navigator.serviceWorker?.controller?.postMessage({
      type: 'cleanup',
      paths: [
        ...db.cats.flatMap((c) => [c.avatar, c.thumb]),
        ...db.posts.flatMap((p) => [p.image, p.thumb]),
      ].filter(Boolean),
    })
  } catch (e) {
    if (req !== requestNo) return
    const cached = read('cache', null)
    if (!db.ready && cached) Object.assign(db, cached, { ready: true })
    db.offline = true
    if (!db.ready) throw e
  }
}
export const catBy = (id) => db.cats.find((c) => c.id === id)
export const postBy = (id) => db.posts.find((p) => p.id === id)
export const myCats = () => db.cats.filter((c) => store.token(c.id))
export const byCat = (id) => db.posts.filter((p) => p.catId === id)
export const saved = (key, id) => read(key, []).includes(id)
export function localDay(date = new Date()) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}
export const when = (p) => p.date || localDay(new Date(p.created))
export const dateText = (v) => v.replace(/^(\d+)-(\d+)-(\d+)$/, '$1 年 $2 月 $3 日')
export async function shotDate(file) {
  try {
    const d = await parse(file, { pick: ['DateTimeOriginal', 'CreateDate'] })
    const date = d?.DateTimeOriginal || d?.CreateDate
    return date instanceof Date && date <= new Date() ? localDay(date) : ''
  } catch {
    return ''
  }
}
export async function encodePhoto(file) {
  if (!file || file.size > 40 * 1024 * 1024) throw Error('请选择小于 40 MB 的照片')
  const objectUrl = URL.createObjectURL(new Blob([await file.arrayBuffer()], { type: file.type }))
  const img = new Image()
  const canvas = document.createElement('canvas')
  try {
    await new Promise((resolve, reject) => {
      img.onload = resolve
      img.onerror = () =>
        reject(Error('这张照片读不出来，换一张 JPG、PNG 或系统相册里的照片试试'))
      img.src = objectUrl
    })
    for (const [max, quality] of [
      [1600, 0.84],
      [1440, 0.77],
      [1080, 0.7],
    ]) {
      const s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight))
      canvas.width = Math.max(1, Math.round(img.naturalWidth * s))
      canvas.height = Math.max(1, Math.round(img.naturalHeight * s))
      const ctx = canvas.getContext('2d')
      ctx.fillStyle = '#fffbf4'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
      const data = canvas.toDataURL('image/jpeg', quality)
      if (data.startsWith('data:image/jpeg;base64,') && data.length < 1960000) return data
    }
    throw Error('照片太大，换一张小一点的吧')
  } finally {
    URL.revokeObjectURL(objectUrl)
    canvas.width = canvas.height = 1
  }
}
