import { createHash, randomUUID } from 'node:crypto'
import { mkdirSync, readFileSync, unlinkSync, writeFileSync, renameSync, rmSync } from 'node:fs'
import { resolve } from 'node:path'

// Single-process local equivalent of the conditional blob store. Atomic rename keeps a complete
// previous file if an interrupted write never finishes. Used only by scripts/serve.mjs and tests.
export function localStore(dir) {
  mkdirSync(dir, { recursive: true })
  mkdirSync(resolve(dir, 'photos'), { recursive: true })
  const file = (key) => {
    if (!/^(town|limits|photos\/[a-f0-9-]+\.jpg)$/.test(key)) throw Error('Invalid key')
    return resolve(dir, key)
  }
  function bytes(key) {
    try {
      return readFileSync(file(key))
    } catch (err) {
      if (err.code === 'ENOENT') return null
      throw err
    }
  }
  const etag = (buf) => createHash('sha256').update(buf).digest('hex')
  function read(key, { type } = {}) {
    const data = bytes(key)
    if (!data) return null
    return {
      data: type === 'json' ? JSON.parse(data.toString('utf8')) : new Uint8Array(data).buffer,
      etag: etag(data),
    }
  }
  function write(key, data, { onlyIfNew, onlyIfMatch } = {}) {
    const old = bytes(key)
    if ((onlyIfNew && old) || (onlyIfMatch && (!old || etag(old) !== onlyIfMatch)))
      return { modified: false }
    const target = file(key),
      temp = target + '.' + randomUUID() + '.part'
    try {
      writeFileSync(temp, Buffer.from(data), { mode: 0o600, flush: true })
      renameSync(temp, target)
    } finally {
      rmSync(temp, { force: true })
    }
    return { modified: true }
  }
  return {
    async get(key, opts) {
      return read(key, opts)?.data ?? null
    },
    async getWithMetadata(key, opts) {
      return read(key, opts)
    },
    async set(key, data, opts) {
      return write(key, data, opts)
    },
    async setJSON(key, data, opts) {
      return write(key, JSON.stringify(data), opts)
    },
    async delete(key) {
      try {
        unlinkSync(file(key))
      } catch (e) {
        if (e.code !== 'ENOENT') throw e
      }
    },
  }
}
