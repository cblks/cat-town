import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { extname, resolve, sep } from 'node:path'
import { localStore } from '../server/local.mjs'
import { apiPath, handleTown } from '../server/town.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const base = resolve(root, 'dist')
const store = localStore(resolve(root, process.env.CAT_TOWN_DATA_DIR || '.local'))
const host = process.env.HOST || '127.0.0.1'
const port = Number(process.env.PORT || 4173)
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.json': 'application/json',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.ttf': 'font/ttf',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
}
const server = createServer(async (req, res) => {
  try {
    const baseUrl = 'http://' + req.headers.host
    const url = new URL(req.url, baseUrl)
    const path = decodeURIComponent(url.pathname)
    if (path === apiPath) {
      let size = 0
      const chunks = []
      for await (const part of req) {
        size += part.length
        if (size > 2_150_000) {
          res.writeHead(413, { 'Content-Type': 'application/json' })
          return res.end(JSON.stringify({ error: '请先压缩照片' }))
        }
        chunks.push(part)
      }
      const init = { headers: req.headers, method: req.method }
      if (req.method === 'POST') init.body = Buffer.concat(chunks)
      const response = await handleTown(new Request(url, init), () => store, {
        ip: req.socket.remoteAddress,
        adminKey: process.env.CAT_TOWN_ADMIN,
      })
      res.writeHead(response.status, Object.fromEntries(response.headers))
      return res.end(Buffer.from(await response.arrayBuffer()))
    }
    if (!['GET', 'HEAD'].includes(req.method)) return res.writeHead(405).end()
    const target = resolve(base, '.' + (path === '/' ? '/index.html' : path))
    if (!target.startsWith(base + sep)) return res.writeHead(404).end()
    const body = await readFile(target)
    res.writeHead(200, {
      'Content-Type': mime[extname(target)] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
      'X-Content-Type-Options': 'nosniff',
    })
    res.end(body)
  } catch {
    res.writeHead(404).end('Not found')
  }
})
server.listen(port, host, () =>
  console.log('猫猫小镇 http://' + host + ':' + server.address().port + '/'),
)
