import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { mkdtempSync, rmSync, readdirSync } from 'node:fs'
import jpeg from 'jpeg-js'
import { localStore } from '../server/local.mjs'
import { handleTown, apiPath } from '../server/town.mjs'

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'cat-town-test-'))
  t.after(() => rmSync(dir, { force: true, recursive: true }))
  const store = localStore(dir)
  const adminKey = randomUUID()
  const base = 'http://127.0.0.1:4173'
  function req(path = apiPath, init, source = store) {
    return handleTown(new Request(base + path, init), () => source, { ip: '127.0.0.1', adminKey })
  }
  async function post(action, fields, status = 200, source = store) {
    const response = await req(
      apiPath,
      {
        method: 'POST',
        headers: { origin: base, 'content-type': 'application/json;charset=utf-8' },
        body: JSON.stringify({ action, ...fields }),
      },
      source,
    )
    const body = await response.json()
    assert.equal(response.status, status, action + ' ' + JSON.stringify(body))
    if (status === 200) assert.equal(body.ok, true)
    else assert.ok(body.error)
    return body
  }
  const get = async () => await (await req()).json()
  return { store, adminKey, dir, post, get, req }
}
function photo(width = 600, height = 25) {
  const data = Buffer.alloc(width * height * 4, 150)
  const image = jpeg.encode(
    {
      data,
      width,
      height,
      comments: ['unwanted location info'],
      exifBuffer: Buffer.from('Exif\x00\x00test-geo'),
    },
    90,
  )
  return 'data:image/jpeg;base64,' + image.data.toString('base64')
}
const avatar = photo()
const create = {
  name: '奶糖',
  birthday: '2024-02-29',
  theme: 'forest',
  breed: '狸花',
  tags: ['白手套'],
  bio: '猫猫',
  password: '六个字的密码',
  avatar,
}
test('入驻、跨设备找回、改密撤销旧会话、编辑及删除', async (t) => {
  const { store, dir, post, get, req } = fixture(t)
  assert.deepEqual(await get(), { cats: [], posts: [] })
  const { catId, postId, token } = await post('createCat', create)
  const snapshot = await get()
  const cat = snapshot.cats[0],
    pic = snapshot.posts[0]
  assert.equal(cat.no, 1)
  assert.equal(cat.id, catId)
  assert.equal(cat.theme, create.theme)
  assert.equal(pic.catId, catId)
  assert.equal(pic.id, postId)
  assert.equal(pic.image, cat.avatar)
  assert.equal(pic.thumb, cat.thumb)
  assert.notEqual(pic.thumb, pic.image)
  assert.equal(pic.fish, 0)
  assert.ok(!JSON.stringify(snapshot).includes('auth'))
  const image = await req(pic.image)
  assert.equal(image.headers.get('content-type'), 'image/jpeg')
  const jpegData = Buffer.from(await image.arrayBuffer())
  assert.ok(!jpegData.includes('test-geo') && !jpegData.includes('unwanted location info'))
  assert.equal(jpeg.decode(jpegData).width, 600)
  assert.equal(jpeg.decode(Buffer.from(await (await req(pic.thumb)).arrayBuffer())).width, 480)
  assert.equal(
    (await req(pic.image, { headers: { 'if-none-match': image.headers.get('etag') } })).status,
    304,
  )
  assert.ok(!JSON.stringify(await store.get('town', { type: 'json' })).includes(create.password))
  assert.ok(!JSON.stringify(await store.get('town', { type: 'json' })).includes(token))
  assert.equal((await (await req(apiPath, {}, localStore(dir))).json()).cats[0].name, create.name)
  await post('editCat', { catId, token: randomUUID(), name: '呜呜' }, 401)
  await post('login', { catId, password: '123456' }, 401)
  const login = await post('login', { catId, password: create.password })
  assert.notEqual(login.token, token)
  await post('editCat', { catId, token: login.token, name: '可以编辑', avatar: photo(50) })
  await post('editCat', { catId, token, bio: '之前的设备仍可管理' })
  assert.equal((await get()).cats[0].theme, 'forest')
  assert.equal((await req(pic.image)).status, 200)
  const { token: newToken } = await post('changePassword', {
    catId,
    token,
    password: create.password,
    newPassword: '新密码123',
  })
  await post('login', { catId, password: create.password }, 401)
  await post('editCat', { catId, token: login.token, name: '旧会话' }, 401)
  await post('deletePost', { postId, token: newToken })
  assert.equal((await req(pic.image)).status, 404)
  assert.equal((await req(pic.thumb)).status, 404)
  await post('deleteCat', { catId, token: newToken })
  assert.deepEqual(await get(), { cats: [], posts: [] })
  assert.deepEqual(readdirSync(join(dir, 'photos')), [])
})

test('照片 CRUD、多个访客并发评论、重复投喂、举报箱与管理员下架', async (t) => {
  const { dir, store, adminKey, post, get, req } = fixture(t)
  const { catId, postId: first, token } = await post('createCat', create)
  const { token: other } = await post('createCat', { ...create, name: '可乐' })
  await post('deletePost', { postId: first, token })
  const cat = (await get()).cats[0]
  assert.equal((await req(cat.avatar)).status, 200)
  await post('addPost', { catId, token: other, image: avatar }, 401)
  const { postId } = await post('addPost', {
    catId,
    token,
    image: avatar,
    title: '午睡',
    album: '生活',
    date: '2025-12-31',
    text: '醒了',
  })
  await post('editPost', { postId, token: other, title: '哈哈' }, 401)
  await post('editPost', { postId, token, title: '日记' })
  const visitor = randomUUID()
  const replies = await Promise.all([
    post('fish', { postId, visitor }),
    post('fish', { postId, visitor }),
    post('fish', { postId, visitor: randomUUID() }),
    ...Array.from({ length: 4 }, (_, k) =>
      post('comment', { postId, nick: '朋友' + k, text: '好可爱' }),
    ),
  ])
  assert.ok(replies.some((r) => r.already))
  const p = (await get()).posts[0]
  assert.equal(p.comments.length, 4)
  assert.equal(p.title, '日记')
  assert.equal(p.album, '生活')
  assert.equal(p.fish, 2)
  assert.ok(!JSON.stringify(p).includes(visitor))
  const commentId = p.comments[0].id
  const reason = '仅管理员可见'
  await post('report', { postId, commentId, reason })
  await post('report', { catId, reason })
  assert.ok(!JSON.stringify(await get()).includes(reason))
  await post('getReports', { adminKey: 'unauthorized' }, 403)
  const { reports } = await post('getReports', { adminKey })
  assert.equal(reports.length, 2)
  await post('dismissReport', { adminKey, reportId: reports[0].id })
  await post('deleteComment', { postId, token: other, commentId }, 401)
  await post('deleteComment', { postId, token, commentId })
  assert.equal((await post('getReports', { adminKey })).reports.length, 0)
  await post('deletePost', { postId, adminKey })
  assert.equal((await req(p.image)).status, 404)
  await post('deleteCat', { catId, adminKey })
  assert.equal((await get()).cats.length, 1)
  assert.equal(readdirSync(join(dir, 'photos')).length, 2)
  assert.equal((await store.get('town', { type: 'json' })).serial, 2)
})

test('照片检查、权限、长度与频率限制', async (t) => {
  const { req, post, get } = fixture(t)
  assert.equal(
    (
      await req(apiPath, {
        method: 'POST',
        headers: { origin: 'https://example.invalid', 'content-type': 'application/json' },
        body: '{}',
      })
    ).status,
    403,
  )
  assert.equal((await req(apiPath, { method: 'POST', body: '{}' })).status, 415)
  await post('createCat', { ...create, theme: 'bad' }, 400)
  await post('createCat', { ...create, birthday: '2026-02-29' }, 400)
  await post('createCat', { ...create, password: '短' }, 400)
  await post('createCat', { ...create, avatar: 'data:image/jpeg;base64,YWJj' }, 400)
  const { catId, postId, token } = await post('createCat', create)
  await post('addPost', { catId, token, image: photo(1601, 25) }, 400)
  await post('addPost', { catId, token, image: avatar, title: '我'.repeat(37) }, 400)
  await post('comment', { postId, nick: '白', text: '  ' }, 400)
  assert.equal((await get()).posts.length, 1)
  for (let i = 0; i < 12; i++) await post('report', { postId, reason: '建议检查' })
  await post('report', { postId, reason: '建议检查' }, 429)
})
test('Netlify 本机 Blobs 服务与实际 SDK 的强一致、条件写入和图片往返', async (t) => {
  const { BlobsServer } = await import('@netlify/blobs/server')
  const { getStore } = await import('@netlify/blobs')
  const { dir, post, req } = fixture(t)
  const server = new BlobsServer({ directory: join(dir, 'integration'), token: 'local-test' })
  const { address } = await server.start()
  t.after(() => server.stop())
  const apiURL = new URL(address).origin
  const store = getStore({
    apiURL,
    siteID: randomUUID(),
    name: 'cat-town-v1',
    token: 'local-test',
    consistency: 'strong',
    fetch: (url, options) => {
      assert.equal(new URL(url.url || url).origin, apiURL)
      return fetch(url, options)
    },
  })
  const { catId, postId, token } = await post('createCat', create, 200, store)
  const row = await store.getWithMetadata('town', { type: 'json' })
  assert.ok(row.etag)
  await post('fish', { postId, visitor: randomUUID() }, 200, store)
  assert.equal((await store.setJSON('town', row.data, { onlyIfMatch: row.etag })).modified, false)
  const snapshot = await (await req(apiPath, {}, store)).json()
  assert.equal(snapshot.posts[0].fish, 1)
  assert.equal((await req(snapshot.posts[0].image, {}, store)).status, 200)
  await post('deleteCat', { catId, token }, 200, store)
  assert.equal((await req(snapshot.posts[0].image, {}, store)).status, 404)
})

test('本地预览的 HTTP 服务可在重启后继续读取猫咪', async (t) => {
  const { spawn } = await import('node:child_process')
  const { once } = await import('node:events')
  const { fileURLToPath } = await import('node:url')
  const directory = mkdtempSync(join(tmpdir(), 'cat-town-http-'))
  const start = async () => {
    const child = spawn(
      process.execPath,
      [fileURLToPath(new URL('../scripts/serve.mjs', import.meta.url))],
      {
        env: { ...process.env, HOST: '127.0.0.1', PORT: '0', CAT_TOWN_DATA_DIR: directory },
        windowsHide: true,
      },
    )
    const [info] = await once(child.stdout, 'data')
    const url = info.toString().match(/http:\/\/127\.0\.0\.1:\d+/)[0] + apiPath
    return { child, url }
  }
  async function stop(child) {
    if (child.exitCode === null) {
      const done = once(child, 'exit')
      child.kill()
      await done
    }
  }
  let handle
  try {
    handle = await start()
    const response = await fetch(handle.url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', Origin: new URL(handle.url).origin },
      body: JSON.stringify({ action: 'createCat', ...create }),
    })
    const result = await response.json()
    assert.equal(response.status, 200)
    await stop(handle.child)
    handle = await start()
    const state = await (await fetch(handle.url)).json()
    assert.equal(state.cats[0].id, result.catId)
    const image = await fetch(new URL(state.cats[0].thumb, handle.url))
    assert.equal(image.headers.get('content-type'), 'image/jpeg')
    assert.ok((await image.arrayBuffer()).byteLength)
  } finally {
    if (handle) await stop(handle.child)
    rmSync(directory, { force: true, recursive: true })
  }
})
