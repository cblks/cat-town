import './base.css'
import { mountTown } from './scene/index.js'
import { renderPassport, downloadBackup } from './passport.js'
import { db, catBy, postBy, byCat, api, read, save, store, sync, when, localDay } from './data.js'
import {
  I,
  esc,
  $,
  btn,
  link,
  round,
  bar,
  nav,
  empty,
  grid,
  item,
  pic,
  num,
  publicLink,
  share,
  openSheet,
  sheet,
  toast,
  errorMsg,
  field,
  submit,
} from './ui.js'
import {
  prefs,
  home,
  profile,
  mine,
  directory,
  results,
  details,
  dock,
  collection,
  guide,
  missing,
} from './pages.js'
import {
  catForm,
  postForm,
  loginPrompt,
  reportPrompt,
  changePrompt,
  resetSelection,
  choose,
  removeFile,
  addTag,
  sendForm,
} from './forms.js'
import './style.css'

const app = $('#app')
let route = '',
  page = '',
  id = '',
  busy = false,
  randomId = '',
  lastLoad = 0,
  admin = '',
  reports = [],
  stack = [],
  touchX = 0,
  touchY = 0
const scroll = () => $('main')?.scrollTop || 0
const current = () => location.hash.slice(1) || 'home'
function validRoute(r) {
  return /^(home|saved|mine|moderate|directory|help|random|join|new|edit|editPost|photo|cat|card)(\/[0-9a-f-]{36})?$/.test(
    r,
  )
    ? r
    : 'home'
}
function bindRoute(to) {
  route = validRoute(to)
  ;[page, id = ''] = route.split('/')
  if (page !== 'moderate') {
    admin = ''
    reports = []
  }
  document.title =
    page === 'cat' && catBy(id) ? catBy(id).name + '的小窝 · 发点猫猫照片' : '发点猫猫照片'
}
function navigate(to, { replace = false, reset = false } = {}) {
  sheet().close()
  const y = scroll()
  if (reset) stack = []
  if (!reset && !replace && route !== to)
    stack.push({ route, y, tab: prefs.tab, album: prefs.album, month: prefs.month })
  if (stack.length > 35) stack.shift()
  if (page === 'random' && to !== 'random') randomId = ''
  if (route !== to || reset) {
    prefs.tab = 0
    prefs.month = ''
    prefs.album = ''
  }
  bindRoute(to)
  history[replace || reset ? 'replaceState' : 'pushState']({}, '', '#' + route)
  draw()
}
function back() {
  if (stack.length > 0) {
    history.back()
    return
  }
  navigate('home', { reset: true })
}
window.addEventListener('popstate', () => {
  if (!db.ready) return
  if (busy && document.querySelector('form button:disabled')) {
    history.pushState({}, '', '#' + route)
    return
  }
  sheet().close()
  const to = validRoute(current()),
    prev = stack.at(-1)
  bindRoute(to)
  if (prev?.route === to) {
    stack.pop()
    Object.assign(prefs, { tab: prev.tab, album: prev.album, month: prev.month })
    draw(prev.y)
  } else {
    stack = []
    draw()
  }
})
function pick() {
  const list = db.posts.length > 1 ? db.posts.filter((p) => p.id !== randomId) : db.posts
  randomId = list[Math.floor(Math.random() * list.length)]?.id || ''
}
function draw(y = 0) {
  resetSelection()
  mountTown(null, toast)
  if (page === 'random' && !postBy(randomId)) pick()
  const photo = page === 'random' ? postBy(randomId) : page === 'photo' ? postBy(id) : null
  const content = {
    home,
    cat: () => profile(catBy(id)),
    mine,
    directory,
    saved: collection,
    help: guide,
    join: () => catForm(),
    edit: () => catForm(id),
    new: () => postForm(id, false),
    editPost: () => postForm(id, true),
    photo: () => details(photo),
    random: () =>
      photo
        ? details(photo, true)
        : bar('吸一口猫') +
          empty(
            '小镇还在等第一张照片。',
            link(db.cats.length ? 'new' : 'join', '来晒一张', 'soft'),
          ),
    card: () => (catBy(id) ? '' : missing()),
    moderate: adminPage,
  }[page]()
  const showNav = ['home', 'mine', 'cat', 'saved'].includes(page)
  const offline = db.offline ? btn('refresh', '离线浏览中 · 点此重新连接', 'offline') : ''
  app.innerHTML =
    '<main class="' +
    (showNav ? 'withNav' : photo ? 'detail' : page === 'card' ? 'certificate' : 'solo') +
    '">' +
    offline +
    content +
    '</main>' +
    (showNav ? nav(page) : '') +
    (photo ? dock(photo.id) : '')
  if (page === 'card' && catBy(id))
    renderPassport($('main'), catBy(id), publicLink('cat/' + id), { back, toast })
  mountTown($('.hero'), toast)
  $('main').scrollTop = y
}
function menuCat(c) {
  const k = c.id,
    own = !!store.token(k)
  openSheet(
    c.name + ' · ' + num(c.no),
    item('share:cat/' + k, 'share', '分享小窝') +
      (own
        ? item('go:new/' + k, 'camera', '给它晒照片') +
          item('go:edit/' + k, 'edit', '编辑资料和配色') +
          item('backup:' + k, 'down', '备份这个小窝') +
          item('change:' + k, 'key', '修改管理密码') +
          item('logout:' + k, 'close', '退出本机管理') +
          item('remove:Cat:' + k, 'close', '删除整个小窝', 'danger')
        : item('login:' + k, 'key', '这是我家猫猫')) +
      item('report:' + k, 'chat', '举报小窝'),
  )
}
function menuPost(p) {
  const k = p.id
  openSheet(
    '照片选项',
    item('share:photo/' + k, 'share', '分享照片') +
      (store.token(p.catId)
        ? item('go:editPost/' + k, 'edit', '编辑照片信息') +
          item('remove:Post:' + k, 'close', '删除这张照片', 'danger')
        : '') +
      item('report:' + p.catId + ':' + k, 'chat', '举报照片'),
  )
}
function adminPage() {
  return (
    bar('小镇管理') +
    (admin
      ? '<div class="pad">' +
        btn('adminSync', '刷新举报列表', 'soft') +
        btn('adminOut', '退出', 'tiny') +
        (reports
          .map((r, i) => {
            const p = postBy(r.postId),
              c = catBy(r.catId),
              m = p?.comments.find((m) => m.id === r.commentId)
            return (
              '<article class="report">' +
              pic(p?.thumb || c?.thumb, 'mini') +
              '<strong>' +
              esc(c?.name) +
              '</strong><p>' +
              esc(m ? m.nick + ' · ' + m.text : p?.title || c?.bio) +
              '</p><p>举报原因　' +
              esc(r.reason) +
              '</p><div class="row">' +
              link(p ? 'photo/' + p.id : 'cat/' + r.catId, '查看', 'tiny') +
              btn('dismiss:' + i, '忽略', 'tiny') +
              btn('review:' + i, '移除' + (m ? '留言' : p ? '照片' : '小窝'), 'tiny danger') +
              '</div></article>'
            )
          })
          .join('') || empty('目前没有待处理的举报。')) +
        '</div>'
      : '<form data-form="moderate" class="pad form"><p class="sub">仅站长使用。如需认领猫咪，请回到「我家」。</p>' +
        field('管理员口令', 'adminKey', '', 120, 'required autocomplete="off"', '', 'password') +
        '<p class="error"></p>' +
        submit('查看举报') +
        '</form>')
  )
}
async function loadAdmin(key) {
  const data = await api('getReports', { adminKey: key })
  admin = key
  reports = data.reports
  draw()
}
async function load() {
  await sync()
  lastLoad = Date.now()
}
async function reload() {
  await load()
  draw(scroll())
  toast(db.offline ? '暂时连不上小镇，显示上次的内容' : '已是最新动态')
}
async function performDelete(type, target, commentId) {
  const c = type === 'Cat' ? catBy(target) : catBy(postBy(target).catId)
  const payload = type === 'Cat' ? { catId: target } : { postId: target, commentId }
  await api('delete' + type, {
    ...payload,
    ...(admin ? { adminKey: admin } : { token: store.token(c.id) }),
  })
  if (type === 'Cat') store.auth(c.id, null)
  sheet().close()
  await load()
  if (admin) await loadAdmin(admin)
  else if (type === 'Comment') draw(scroll())
  else navigate(type === 'Cat' ? 'home' : 'cat/' + c.id, { reset: true })
  toast('已移除')
}
function askDelete(type, k, other) {
  const c = catBy(k)
  let msg =
    type === 'Cat'
      ? '删除「' + esc(c?.name) + '」的小窝、全部照片和留言？建议先下载备份。'
      : type === 'Post'
        ? '删除这张照片和它的所有留言？正在用作头像的图片仍会保留在资料中。'
        : '删除这条留言？'
  openSheet(
    '删除后无法撤销',
    '<p>' +
      msg +
      '</p>' +
      btn(
        'delete:' + type + ':' + k + (other ? ':' + other : ''),
        '确认删除',
        'orange center submit red',
      ) +
      btn('close', '取消', 'soft center submit'),
  )
}
function zoom(k) {
  const p = postBy(k)
  if (!p) return
  openSheet(
    p.title || catBy(p.catId).name,
    '<div class="viewer" data-img="' +
      k +
      '">' +
      pic(p.image, '', p.title || '查看照片', false) +
      '</div><div class="between">' +
      btn('step:-1', I('back') + '上一张', 'tiny row') +
      '<small>可左右滑动</small>' +
      btn('step:1', '下一张' + I('right'), 'tiny row') +
      '</div>',
  )
}
function step(delta) {
  const list = byCat(postBy($('.viewer').dataset.img).catId)
  const next =
    list[
      (list.findIndex((p) => p.id === $('.viewer').dataset.img) + delta + list.length) %
        list.length
    ]
  zoom(next.id)
}
let pats = 0,
  lastPet = 0
function pet(k) {
  pats = Date.now() - lastPet < 1100 ? pats + 1 : 1
  lastPet = Date.now()
  const face = $('.face')
  if (pats >= 4) {
    if (!matchMedia('(prefers-reduced-motion:reduce)').matches)
      face.animate(
        [
          { transform: 'translateX(0)' },
          { transform: 'translateX(46px) rotate(14deg)' },
          { transform: 'translateX(38px) rotate(10deg)' },
          { transform: 'translateX(0)' },
        ],
        { duration: 1150 },
      )
    pats = 0
    return toast('喵！先歇会儿，毛都要摸秃啦。')
  }
  toast(
    catBy(k).name +
      ['眯着眼睛打起了呼噜。', '把下巴放到了你手心。', '拿小脑袋蹭了蹭你。'][pats - 1],
  )
}
function welcome() {
  if (matchMedia('(prefers-reduced-motion:reduce)').matches) return
  const colors = ['#f69856', '#e7717a', '#a4c897', '#f5ca73']
  for (let i = 0; i < 38; i++) {
    const span = document.createElement('i')
    span.className = 'confetti'
    span.style.background = colors[i % 4]
    span.style.left = Math.random() * 96 + '%'
    app.append(span)
    span
      .animate(
        [
          { transform: 'translateY(-18px) rotate(0deg)' },
          { transform: 'translateY(100dvh) rotate(740deg)', opacity: 0 },
        ],
        { duration: 1350 + Math.random() * 1050, delay: Math.random() * 360 },
      )
      .finished.then(() => span.remove())
  }
}
async function act(cmd) {
  const [a, k, b, d] = cmd.split(':')
  switch (a) {
    case 'go':
      if (k === 'home' && (Date.now() - lastLoad > 10000 || db.offline)) await load()
      return navigate(k, { reset: k === 'home' })
    case 'back':
      return back()
    case 'close':
      return sheet().close()
    case 'refresh':
      return db.ready ? reload() : start()
    case 'catMenu':
      return menuCat(catBy(k))
    case 'postMenu':
      return menuPost(postBy(k))
    case 'commentMenu': {
      const post = postBy(k)
      return openSheet(
        '留言选项',
        (store.token(post.catId)
          ? item('remove:Comment:' + k + ':' + b, 'close', '删除留言', 'danger')
          : '') + item('report:' + post.catId + ':' + k + ':' + b, 'chat', '举报这条留言'),
      )
    }
    case 'backup':
      sheet().close()
      return downloadBackup(catBy(k), byCat(k), toast)
    case 'login':
      return loginPrompt(catBy(k))
    case 'change':
      return changePrompt(k)
    case 'logout':
      return openSheet(
        '退出本机管理？',
        '<p>小窝和照片都还在。请先确认记得管理密码，下次需要重新输入。</p>' +
          btn('exit:' + k, '确认退出', 'soft submit'),
      )
    case 'exit':
      store.auth(k, null)
      navigate('mine', { reset: true })
      return toast('已退出管理')
    case 'report':
      return reportPrompt([k, b, d])
    case 'remove':
      return askDelete(k, b, d)
    case 'delete':
      return performDelete(k, b, d)
    case 'removeFile':
      return removeFile(+k)
    case 'tag':
      return addTag(k)
    case 'adminOut':
      admin = ''
      reports = []
      return draw()
    case 'adminSync':
      return loadAdmin(admin)
    case 'dismiss':
      await api('dismissReport', { adminKey: admin, reportId: reports[+k].id })
      return loadAdmin(admin)
    case 'review': {
      const r = reports[+k]
      return askDelete(
        r.commentId ? 'Comment' : r.postId ? 'Post' : 'Cat',
        r.postId || r.catId,
        r.commentId,
      )
    }
    case 'share':
      sheet().close()
      return share('发点猫猫照片 · 来小镇串门', publicLink(k))
    case 'fish': {
      const post = postBy(k)
      if (read('fed', []).includes(k)) return toast('这张照片已经喂过啦！')
      const data = await api('fish', { postId: k, visitor: store.visitor() })
      store.toggle('fed', k)
      post.fish = data.fish
      document.querySelectorAll('[data-do="fish:' + k + '"]').forEach((el) => {
        el.innerHTML = I('fish') + post.fish
        el.classList.add('fed')
        el.setAttribute('aria-label', '已收到 ' + post.fish + ' 条小鱼干')
      })
      return toast(data.already ? '已经喂过啦！' : catBy(post.catId).name + '叼走了你的小鱼干！')
    }
    case 'favorite':
      store.toggle('hearts', k)
      return draw(scroll())
    case 'save': {
      const on = store.toggle('stars', k),
        button = $('[data-do="save:' + k + '"]')
      button.classList.toggle('star', on)
      button.innerHTML = I('heart', on)
      return toast(on ? '已放进收藏' : '已取消收藏')
    }
    case 'pet':
      return pet(k)
    case 'sort':
      prefs.sort = +k
      return draw(scroll())
    case 'tab':
      prefs.tab = +k
      return draw(scroll())
    case 'album':
      prefs.album = [...new Set(byCat(id).map((p) => p.album || ''))][+k]
      return draw(scroll())
    case 'day':
      return openSheet(k, grid(byCat(id).filter((p) => when(p) === k)))
    case 'more':
      prefs.limit += 26
      return draw(scroll())
    case 'next':
      pick()
      return draw()
    case 'zoom':
      return zoom(k)
    case 'step':
      return step(+k)
    case 'daily': {
      const box = read('box', {}),
        day = localDay()
      if (day !== box.day || !postBy(box.postId)) {
        box.day = day
        box.postId = db.posts[Math.floor(Math.random() * db.posts.length)].id
        save('box', box)
      }
      navigate('photo/' + box.postId)
      return toast('今日盲盒 · ' + catBy(postBy(box.postId).catId).name + '来陪你啦')
    }
  }
}
async function performForm(form) {
  const kind = form.dataset.form
  const submitter = form.querySelector('button[type=submit],button:not([type])')
  const text = submitter.textContent
  if (kind === 'moderate') return loadAdmin(form.elements.adminKey.value)
  submitter.disabled = true
  const error = form.querySelector('.error')
  if (error) error.textContent = ''
  try {
    submitter.textContent = '正在保存…'
    const [to, msg] = await sendForm(form, (s) => (submitter.textContent = s))
    sheet().close()
    if (kind !== 'report') {
      await load()
      if (to) navigate(to, { replace: true })
      else {
        draw(scroll())
        if (kind === 'comment') $('main').scrollTop = $('main').scrollHeight
      }
      if (kind === 'createCat') welcome()
    }
    toast(db.offline ? '已提交，联网后请刷新查看' : msg)
  } finally {
    submitter.disabled = false
    submitter.textContent = text
  }
}
async function run(fn) {
  if (busy) return
  busy = true
  app.setAttribute('aria-busy', 'true')
  try {
    await fn()
  } catch (err) {
    if (err.status === 401 && !sheet().open) {
      const owner = catBy(id) || catBy(postBy(id)?.catId) || catBy($('select[name=catId]')?.value)
      if (owner) {
        loginPrompt(owner)
        errorMsg('管理权限已过期，请重新认领。')
        return
      }
    }
    errorMsg(err.message || '没有成功，再试一次吧。')
  } finally {
    busy = false
    app.removeAttribute('aria-busy')
  }
}
document.addEventListener('click', (e) => {
  const target = e.target.closest('[data-do]')
  if (!target) return
  e.preventDefault()
  run(() => act(target.dataset.do))
})
document.addEventListener('submit', (e) => {
  if (!e.target.dataset.form) return
  e.preventDefault()
  run(() => performForm(e.target))
})
document.addEventListener('input', (e) => {
  if (e.target.id === 'search') $('#found').innerHTML = results(e.target.value)
})
document.addEventListener('change', (e) => {
  if (e.target.id === 'files') choose(e.target)
  if (e.target.id === 'month') {
    prefs.month = e.target.value
    draw(scroll())
  }
})
app.addEventListener(
  'error',
  (e) => {
    if (e.target instanceof HTMLImageElement && !e.target.dataset.failed) {
      e.target.dataset.failed = 'true'
      e.target.src = '/icons/192.png'
      e.target.alt = '暂未加载，联网刷新试试'
    }
  },
  true,
)
sheet().addEventListener(
  'touchstart',
  (e) => {
    touchX = e.touches[0].clientX
    touchY = e.touches[0].clientY
  },
  { passive: true },
)
sheet().addEventListener(
  'touchend',
  (e) => {
    if (!$('.viewer')) return
    const dx = e.changedTouches[0].clientX - touchX,
      dy = e.changedTouches[0].clientY - touchY
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.3) step(dx < 0 ? 1 : -1)
  },
  { passive: true },
)
sheet().addEventListener('click', (e) => {
  if (e.target === sheet() && !busy) {
    const r = e.target.getBoundingClientRect()
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
      sheet().close()
  }
})
async function revisit() {
  if (
    busy ||
    sheet().open ||
    !db.ready ||
    !['home', 'mine', 'cat', 'directory', 'saved'].includes(page)
  )
    return
  if (Date.now() - lastLoad > 60000 || db.offline)
    await run(async () => {
      await load()
      draw(scroll())
    })
}
window.addEventListener('online', revisit)
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) revisit()
})
async function start() {
  try {
    await load()
    bindRoute(current())
    draw()
  } catch (e) {
    app.innerHTML = empty(esc(e.message), btn('refresh', '重新连接', 'orange'))
  }
}
if ('serviceWorker' in navigator)
  navigator.serviceWorker.register('/sw.js').catch(() => toast('暂时无法启用离线浏览'))
start()
