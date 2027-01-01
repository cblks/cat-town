import { randomUUID } from 'node:crypto'
import { townKey, emptyTown, readTown, update, throttle } from './storage.mjs'
import {
  requireThat,
  TownError,
  digest,
  same,
  randomKey,
  passwordHash,
  safeJPEG,
  str,
  catFields,
  postFields,
} from './validation.mjs'

export const apiPath = '/.netlify/functions/town'
const uuid = /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i
const MAX_REQUEST = 2_150_000
const headers = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Cross-Origin-Resource-Policy': 'same-origin',
}
const json = (body, status = 200) => Response.json(body, { status, headers })
const photoUrl = (id) => apiPath + '?image=' + id
const photoKey = (id) => 'photos/' + id + '.jpg'
const photos = (state) =>
  new Set(
    [
      ...state.cats.flatMap((c) => [c.avatar, c.thumb]),
      ...state.posts.flatMap((p) => [p.image, p.thumb]),
    ].filter(Boolean),
  )
const pick = (rows, id) => {
  const row = rows.find((item) => item.id === id)
  requireThat(row, '内容不存在或已经被移除', 404)
  return row
}
const owner = (cat, token) =>
  requireThat(
    typeof token === 'string' && token.length === 43 && cat.sessions.includes(digest(token)),
    '请先用管理密码认领这只猫咪',
    401,
  )
const adminOnly = (key, b) =>
  requireThat(
    typeof key === 'string' &&
      key.length >= 20 &&
      typeof b.adminKey === 'string' &&
      same(key, b.adminKey),
    '管理员验证失败',
    403,
  )
const authorizeRemoval = (cat, b, key) =>
  b.adminKey !== undefined ? adminOnly(key, b) : owner(cat, b.token)

function publicState({ cats, posts }) {
  return {
    cats: cats.map(
      ({ id, no, name, birthday, breed, tags, bio, theme, avatar, thumb, created }) => ({
        id,
        no,
        name,
        birthday,
        breed,
        tags,
        bio,
        theme,
        avatar: photoUrl(avatar),
        thumb: photoUrl(thumb || avatar),
        created,
      }),
    ),
    posts: posts.map(
      ({ id, catId, title, text, date, album, image, votes, created, comments, thumb }) => ({
        id,
        catId,
        title,
        text,
        date,
        album,
        image: photoUrl(image),
        thumb: photoUrl(thumb || image),
        fish: votes.length,
        created,
        comments,
      }),
    ),
  }
}

async function get(request, store, url) {
  const image = url.searchParams.get('image')
  if (image === null) return json(publicState(await readTown(store)))
  requireThat(uuid.test(image), '照片不存在', 404)
  requireThat(photos(await readTown(store)).has(image), '照片已移除', 404)
  const etag = '"' + image + '"'
  const photoHeaders = {
    ...headers,
    'Cache-Control': 'private, no-cache',
    ETag: etag,
    'Content-Type': 'image/jpeg',
  }
  if (request.headers.get('if-none-match') === etag)
    return new Response(null, { status: 304, headers: photoHeaders })
  const pixels = await store.get(photoKey(image), { type: 'arrayBuffer' })
  requireThat(pixels, '找不到这张照片', 404)
  return new Response(pixels, { headers: photoHeaders })
}

async function parse(request, url) {
  const origin = request.headers.get('origin')
  requireThat(
    (!origin || origin === url.origin) && request.headers.get('sec-fetch-site') !== 'cross-site',
    '请从猫猫小镇页面提交',
    403,
  )
  requireThat(
    request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() ===
      'application/json',
    '仅接受 JSON 请求',
    415,
  )
  requireThat(Number(request.headers.get('content-length')) <= MAX_REQUEST, '请先压缩照片', 413)
  const raw = await request.text()
  requireThat(Buffer.byteLength(raw) <= MAX_REQUEST, '请先压缩照片', 413)
  let body
  try {
    body = JSON.parse(raw)
  } catch {
    throw new TownError(400, '请求格式不正确')
  }
  requireThat(typeof body?.action === 'string' && body.action.length <= 24, '请提供操作类型')
  for (const field of ['catId', 'postId', 'commentId', 'reportId']) {
    if (body[field] !== undefined)
      requireThat(typeof body[field] === 'string' && uuid.test(body[field]), '编号格式有误')
  }
  return body
}

async function credentials(store, b) {
  const isLogin = b.action === 'login'
  const isChange = b.action === 'changePassword'
  if (!isLogin && !isChange) return { next: await passwordHash(b.password) }
  const cat = pick((await readTown(store)).cats, b.catId)
  if (isChange) owner(cat, b.token)
  const { hash, salt } = cat.auth
  const check = await passwordHash(b.password, salt)
  requireThat(same(check.hash, hash), '管理密码不正确', 401)
  return { prior: hash, next: isChange ? await passwordHash(b.newPassword) : null }
}

function report(state, b, created) {
  let catId, postId, commentId
  if (b.postId) {
    const post = pick(state.posts, b.postId)
    catId = post.catId
    postId = post.id
    if (b.commentId) commentId = pick(post.comments, b.commentId).id
  } else {
    requireThat(!b.commentId, '举报留言时请选择照片')
    catId = pick(state.cats, b.catId).id
  }
  const reason = str(b.reason, '举报原因', 180, true)
  requireThat(state.reports.length < 300, '举报箱已满，请联系管理员', 429)
  state.reports.unshift({ id: randomUUID(), catId, postId, commentId, reason, created })
}

function mutate(state, b, { auth, image, thumb, adminKey, created, session }) {
  const { cats, posts } = state
  const makePost = (catId, info) => ({
    id: randomUUID(),
    catId,
    ...info,
    image,
    thumb,
    votes: [],
    created,
    comments: [],
  })
  switch (b.action) {
    case 'createCat': {
      const cat = {
        id: randomUUID(),
        no: ++state.serial,
        ...catFields(b),
        created,
        avatar: image,
        thumb,
        auth: auth.next,
        sessions: [digest(session)],
      }
      cats.push(cat)
      const post = makePost(cat.id, { title: '我搬进小镇啦！', text: '', date: '', album: '' })
      posts.unshift(post)
      return { catId: cat.id, token: session, postId: post.id }
    }
    case 'login':
    case 'changePassword': {
      const cat = pick(cats, b.catId)
      requireThat(auth.prior === cat.auth.hash, '密码已更新，请重试', 401)
      if (b.action === 'changePassword') {
        owner(cat, b.token)
        cat.auth = auth.next
        cat.sessions = []
      }
      cat.sessions = [digest(session), ...cat.sessions.slice(0, 11)]
      return { catId: cat.id, token: session }
    }
    case 'editCat': {
      const cat = pick(cats, b.catId)
      owner(cat, b.token)
      Object.assign(cat, catFields({ ...cat, ...b }))
      if (image) {
        cat.avatar = image
        cat.thumb = thumb
      }
      return
    }
    case 'deleteCat': {
      const cat = pick(cats, b.catId)
      authorizeRemoval(cat, b, adminKey)
      state.cats = cats.filter((c) => c.id !== cat.id)
      state.posts = posts.filter((p) => p.catId !== cat.id)
      state.reports = state.reports.filter((r) => r.catId !== cat.id)
      return
    }
    case 'addPost': {
      const cat = pick(cats, b.catId)
      owner(cat, b.token)
      const post = makePost(cat.id, postFields(b))
      posts.unshift(post)
      return { postId: post.id }
    }
    case 'report':
      report(state, b, created)
      return
    case 'dismissReport': {
      adminOnly(adminKey, b)
      pick(state.reports, b.reportId)
      state.reports = state.reports.filter((r) => r.id !== b.reportId)
      return
    }
    case 'editPost':
    case 'deletePost':
    case 'comment':
    case 'deleteComment':
    case 'fish':
      break
    default:
      throw new TownError(400, '暂不支持此操作')
  }
  const post = pick(posts, b.postId)
  const cat = pick(cats, post.catId)
  switch (b.action) {
    case 'editPost':
      owner(cat, b.token)
      Object.assign(post, postFields({ ...post, ...b }))
      return
    case 'deletePost':
      authorizeRemoval(cat, b, adminKey)
      state.posts = posts.filter((p) => p.id !== post.id)
      state.reports = state.reports.filter((r) => r.postId !== post.id)
      return
    case 'comment': {
      requireThat(post.comments.length < 300, '这张照片的留言已经满啦', 429)
      const comment = {
        id: randomUUID(),
        nick: str(b.nick, '昵称', 12, true),
        text: str(b.text, '留言', 180, true),
        created,
      }
      post.comments.push(comment)
      return { commentId: comment.id }
    }
    case 'deleteComment':
      authorizeRemoval(cat, b, adminKey)
      pick(post.comments, b.commentId)
      post.comments = post.comments.filter((c) => c.id !== b.commentId)
      state.reports = state.reports.filter((r) => r.commentId !== b.commentId)
      return
    case 'fish': {
      requireThat(typeof b.visitor === 'string' && uuid.test(b.visitor), '访客编号有误')
      const key = digest(post.id + b.visitor.toLowerCase())
      const voted = post.votes.includes(key)
      if (!voted) {
        requireThat(post.votes.length < 2000, '这只猫猫已经吃饱啦', 429)
        post.votes.push(key)
      }
      return { fish: post.votes.length, already: voted }
    }
  }
}

async function cleanup(store, keys) {
  // References are removed atomically before files. Unreachable files never pass the GET check.
  for (let i = 0; i < keys.length; i += 8) {
    const batch = await Promise.allSettled(
      keys.slice(i, i + 8).map((id) => store.delete(photoKey(id))),
    )
    if (batch.some((r) => r.status === 'rejected')) console.warn('Photo cleanup incomplete')
  }
}

async function post(request, store, url, { ip, adminKey }) {
  const b = await parse(request, url)
  await throttle(store, ip, b)
  if (b.action === 'getReports') {
    adminOnly(adminKey, b)
    return json({ ok: true, reports: (await readTown(store)).reports })
  }
  const input = { created: new Date().toISOString(), adminKey }
  if (['createCat', 'login', 'changePassword'].includes(b.action)) {
    if (b.action === 'createCat') catFields(b)
    input.auth = await credentials(store, b)
    input.session = randomKey()
  }
  if (
    b.action === 'addPost' ||
    b.action === 'createCat' ||
    (b.action === 'editCat' && b.avatar)
  ) {
    if (b.action !== 'createCat') {
      const cat = pick((await readTown(store)).cats, b.catId)
      owner(cat, b.token)
      if (b.action === 'addPost') postFields(b)
      else catFields({ ...cat, ...b })
    }
    const pixels = safeJPEG(b.action === 'addPost' ? b.image : b.avatar)
    input.image = randomUUID()
    const result = await store.set(photoKey(input.image), pixels.full, { onlyIfNew: true })
    if (!result.modified) throw new TownError(503, '照片保存失败，请重试')
    if (pixels.thumb) {
      input.thumb = randomUUID()
      try {
        const saved = await store.set(photoKey(input.thumb), pixels.thumb, { onlyIfNew: true })
        if (!saved.modified) throw new TownError(503, '缩略图保存失败，请重试')
      } catch (err) {
        await cleanup(store, [input.image])
        throw err
      }
    }
  }
  let commit
  try {
    commit = await update(store, townKey, emptyTown, (state) => {
      const old = photos(state)
      const result = mutate(state, b, input)
      const current = photos(state)
      return { result, remove: [...old].filter((id) => !current.has(id)) }
    })
  } catch (error) {
    // A timeout could mean the CAS succeeded. Only roll back known rejections.
    if (input.image && error instanceof TownError)
      await cleanup(store, [input.image, input.thumb].filter(Boolean))
    throw error
  }
  await cleanup(store, commit.remove)
  return json({ ok: true, ...commit.result })
}

export async function handleTown(request, openStore, options = {}) {
  try {
    const url = new URL(request.url)
    if (request.method === 'GET') return await get(request, openStore(), url)
    if (request.method === 'POST') return await post(request, openStore(), url, options)
    return json({ error: '不支持此请求方式' }, 405)
  } catch (error) {
    if (error instanceof TownError) return json({ error: error.message }, error.status)
    console.error('Town storage unavailable', error?.name)
    return json({ error: '暂时无法连接小镇，请稍后刷新再试' }, 503)
  }
}
