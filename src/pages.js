import { db, byCat, catBy, store, when, dateText, read, saved, localDay, myCats } from './data.js'
import {
  I,
  esc,
  btn,
  link,
  pic,
  num,
  round,
  bar,
  title,
  empty,
  tiles,
  grid,
  residents,
  fish,
  item,
  field,
} from './ui.js'

export const prefs = { sort: 0, tab: 0, album: '', limit: 26, month: '' }
export const missing = () =>
  bar('小镇') + empty('这一页找不到啦。', link('home', '回到小镇', 'soft'))
const newCat = () => link('join', I('plus') + '让猫猫入驻', 'orange center')
function welcome() {
  return `<section class="welcome"><img src="/icons/192.png" alt="橘猫从相纸里探出头"><h2>谁来做第一位小镇居民？</h2><p>选张喜欢的照片，给猫咪安个家。<br>朋友打开链接就能来串门。</p>${newCat()}</section>
 <div class="pad startTips">${item('go:help', 'paw', '逛逛小镇的玩法')}${item('refresh', 'refresh', '看看有没有新邻居')}</div>`
}
export function home() {
  const { cats, posts } = db
  const sorted = prefs.sort ? [...posts].sort((a, b) => b.fish - a.fish) : posts
  const daily = posts.length ? btn('daily', I('star') + '今日盲盒', 'tiny row') : ''
  return `<div class="hero"><div class="brand row">${I('cat')}发点猫猫照片</div>
 <div class="intro">${cats.length ? cats.length + ' 只猫猫，' + posts.length + ' 个可爱瞬间' : '今天，也想看看你家猫'}</div>
 ${posts.length ? link('random', I('dice') + '吸一口猫', 'orange center') : link('join', I('plus') + '搬进小镇', 'orange center')}</div>
 ${
   !cats.length
     ? welcome()
     : '<div class="pad">' +
       title(
         '小镇居民',
         'paw',
         '<div class="row">' +
           (cats.length > 4 ? link('join', '＋ 入驻', 'tiny') : '') +
           link('directory', '全部 ' + cats.length + ' 只' + I('right'), 'tiny row') +
           '</div>',
       ) +
       residents(cats) +
       title(
         '猫猫新鲜事',
         'camera',
         '<div class="row switch">' +
           btn('sort:0', '最新', !prefs.sort ? 'active' : '') +
           btn('sort:1', '人气', prefs.sort ? 'active' : '') +
           btn('refresh', I('refresh'), 'center', '刷新小镇') +
           '</div>',
       ) +
       (posts.length
         ? tiles(sorted.slice(0, prefs.limit))
         : empty('还没有新照片，来晒第一张吧。', link('new', '晒猫', 'soft'))) +
       (prefs.limit < posts.length
         ? btn('more', '继续看照片', 'soft wide center')
         : '<div class="center foot">' + daily + link('help', '小镇指南', 'tiny') + '</div>') +
       '</div>'
 }`
}
export function directory() {
  return (
    bar('小镇居民', round('go:join', 'plus', '新猫入驻')) +
    `<div class="pad"><input type="search" id="search" placeholder="搜猫咪名字或编号" aria-label="搜猫咪名字或编号"><div id="found">${results('')}</div></div>`
  )
}
export const results = (q) =>
  db.cats
    .filter((c) => (c.name + num(c.no)).toLowerCase().includes(q.trim().toLowerCase()))
    .map((c) =>
      link(
        'cat/' + c.id,
        pic(c.thumb, 'mini', c.name) +
          '<span>' +
          esc(c.name) +
          '<small>居民 ' +
          num(c.no) +
          '</small></span>' +
          I('right'),
        'row option catRow',
      ),
    )
    .join('') || empty('没有找到这只猫咪。', link('join', '新猫入驻', 'soft'))
export function mine() {
  const cats = myCats()
  return (
    bar('我家猫猫', round('go:help', 'gear', '小镇设置与帮助')) +
    `<div class="pad">
 ${
   cats.length
     ? cats
         .map(
           (
             c,
           ) => `<section class="petPanel">${link('cat/' + c.id, pic(c.thumb, 'mini', c.name) + '<span>' + esc(c.name) + '<small>居民 ' + num(c.no) + ' · ' + byCat(c.id).length + ' 张照片</small></span>' + I('right'), 'row option catRow')}
 <div class="between">${link('new/' + c.id, I('camera') + '晒照片', 'tiny row')}${link('card/' + c.id, I('card') + '居民证', 'tiny row')}${btn('catMenu:' + c.id, I('gear') + '管理', 'tiny row')}</div></section>`,
         )
         .join('')
     : empty('还没有在这台设备上管理猫咪。<br>一只猫，一个管理密码。')
 }
 ${newCat()}<div class="group">${item('go:directory', 'key', '找回我家猫猫')}${item('go:help', 'paw', '小镇指南与安装')}</div>
 <p class="sub">换了手机？找到自家猫咪，点右上角的更多按钮，选择「这是我家猫猫」，输入原来的管理密码。</p></div>`
  )
}
export function collection() {
  const cats = db.cats.filter((c) => saved('hearts', c.id))
  const posts = db.posts.filter((p) => saved('stars', p.id))
  return (
    bar('我的收藏') +
    '<div class="pad"><p class="sub">这些收藏保存在当前浏览器里。</p>' +
    title('常去的小窝') +
    (cats.length ? residents(cats, false) : empty('去猫咪小窝点个爱心吧。')) +
    title('喜欢的瞬间', 'heart') +
    (posts.length
      ? tiles(posts)
      : empty('点照片旁边的爱心，随时回来看看。', link('home', '逛小镇', 'soft'))) +
    '</div>'
  )
}
const timeline = (posts) =>
  [...posts]
    .sort((a, b) => when(b).localeCompare(when(a)))
    .map((p) =>
      link(
        'photo/' + p.id,
        '<small>' +
          dateText(when(p)) +
          '</small><b>' +
          esc(p.title || p.text || '猫猫日常') +
          '</b>' +
          pic(p.thumb),
        'timeItem',
      ),
    )
    .join('')
const months = (ps) => [...new Set(ps.map((p) => when(p).slice(0, 7)))].sort().reverse()
function calendar(posts) {
  const list = months(posts),
    m = list.includes(prefs.month) ? prefs.month : list[0]
  const [y, n] = m.split('-').map(Number)
  const days = new Date(y, n, 0).getDate(),
    offset = new Date(y, n - 1, 1).getDay()
  return (
    '<div class="cal"><select id="month" aria-label="选择月份">' +
    list.map((d) => '<option ' + (d === m ? 'selected' : '') + '>' + d + '</option>').join('') +
    '</select><div class="days">' +
    [...'日一二三四五六'].map((day) => '<b>' + day + '</b>').join('') +
    '<div></div>'.repeat(offset) +
    Array.from({ length: days }, (_, i) => {
      const x = posts.filter((p) => when(p) === m + '-' + String(i + 1).padStart(2, '0'))
      return x.length
        ? btn(
            'day:' + when(x[0]),
            pic(x[0].thumb) + '<span>' + (i + 1) + '</span>',
            'date',
            '查看 ' + (i + 1) + ' 日照片',
          )
        : '<div>' + (i + 1) + '</div>'
    }).join('') +
    '</div></div>'
  )
}
function albums(posts) {
  const names = [...new Set(posts.map((p) => p.album || ''))]
  const on = names.includes(prefs.album) ? prefs.album : names[0]
  return (
    '<div class="albums row">' +
    names
      .map((n, i) => btn('album:' + i, esc(n || '未分类'), n === on ? 'pill selected' : 'pill'))
      .join('') +
    '</div>' +
    grid(posts.filter((p) => (p.album || '') === on))
  )
}

export function profile(c) {
  if (!c) return missing()
  const posts = byCat(c.id),
    treats = posts.reduce((s, p) => s + p.fish, 0),
    fav = saved('hearts', c.id)
  const birthday = c.birthday?.slice(5) === localDay().slice(5)
  const badges = [
    ['初来乍到', true],
    ['镜头宠儿', posts.length >= 10],
    ['干饭大王', treats >= 10],
    ['小镇元老', Date.now() - Date.parse(c.created) >= 100 * 86400000],
    ['人见人爱', posts.some((p) => p.comments.length >= 3)],
  ].filter((b) => b[1])
  const own = !!store.token(c.id)
  return `<div class="hero banner">${bar('小窝', round('catMenu:' + c.id, 'more', '小窝菜单'))}</div>
 <div class="pad profile ${c.theme}">
 ${btn('pet:' + c.id, pic(c.thumb, '', c.name, false), 'face', '摸摸头')}
 <h2>${esc(c.name)} ${btn('share:cat/' + c.id, I('share'), 'plain', '分享小窝')}</h2>
 ${birthday ? '<p class="birthday">今天过生日，祝我生日快乐！</p>' : ''}
 <p>${esc(c.bio || '初次见面，请多关照！')}</p>
 <div class="center tags">${[
   c.breed,
   ...c.tags,
   c.birthday ? c.birthday.slice(5).replace('-', '.') + ' 生日' : '',
 ]
   .filter(Boolean)
   .map((t) => '<span>' + esc(t) + '</span>')
   .join('')}</div>
 <div class="counts"><div><b>${posts.length}</b><small>张照片</small></div><div><b>${treats}</b><small>条小鱼干</small></div><div><b>${num(c.no)}</b><small>居民编号</small></div></div>
 <div class="center actions">${link('card/' + c.id, I('card') + '居民证', 'center orange')}${btn('favorite:' + c.id, I('heart', fav) + (fav ? '已收藏' : '收藏它'), 'center soft')}</div>
 <div class="award row">${badges.map(([name]) => '<span>' + I('star') + name + '</span>').join('')}${own ? link('new/' + c.id, '＋ 晒猫', 'active') : ''}</div>
 <div class="tabs between">${['全部照片', '成长日记', '相册', '日历'].map((a, i) => btn('tab:' + i, a, prefs.tab === i ? 'on' : '')).join('')}</div>
 ${posts.length ? [grid, timeline, albums, calendar][prefs.tab](posts) : empty('还没有照片。', own ? link('new/' + c.id, '晒一张', 'soft') : '')}
 ${own ? '' : btn('login:' + c.id, '这是我家猫猫', 'tiny claim')}</div>`
}
export function details(p, random = false) {
  if (!p) return missing()
  const c = catBy(p.catId)
  return (
    bar(
      link('cat/' + c.id, pic(c.thumb, 'mini', '') + esc(c.name), 'row who'),
      round('postMenu:' + p.id, 'more', '照片菜单'),
    ) +
    `<div class="pad detailBody">
 ${btn('zoom:' + p.id, pic(p.image, 'big', p.title || c.name, false), 'fullPhoto', '查看大图')}
 <div class="between postName"><h2>${esc(p.title || c.name + '的日常')}</h2><div class="row">${btn('share:photo/' + p.id, I('share'), 'plain', '分享照片')}${btn('save:' + p.id, I('heart', saved('stars', p.id)), saved('stars', p.id) ? 'star plain' : 'plain', '收藏照片')}</div></div>
 ${p.text ? '<p class="caption">' + esc(p.text) + '</p>' : ''}
 <div class="between"><small>${dateText(when(p))}${p.album ? ' · ' + esc(p.album) : ''}</small>${fish(p)}</div>
 ${random ? btn('next', I('dice') + '再吸一口', 'center orange roll') : ''}
 <div class="row line"><b>爪印留言 · ${p.comments.length}</b></div>
 ${p.comments.map((m) => `<div class="comment"><div class="mark center">${I('paw')}</div><div class="grow"><div class="between"><small>${esc(m.nick)} · ${localDay(new Date(m.created))}</small>${btn('commentMenu:' + p.id + ':' + m.id, I('more'), 'plain', '留言菜单')}</div><p>${esc(m.text)}</p></div></div>`).join('') || '<p class="sub">留个爪印，和' + esc(c.name) + '打声招呼吧。</p>'}
 <p class="sub privacy">昵称和留言会公开，记得给彼此留点温柔哦。</p></div>`
  )
}
export function dock(id) {
  return `<form class="dock row" data-form="comment" data-id="${id}"><input aria-label="昵称" name="nick" required maxlength="12" placeholder="昵称" value="${esc(read('nickname'))}"><input aria-label="留言" name="text" class="grow" required maxlength="180" placeholder="留个爪印…"><button class="orange">发送</button></form>`
}
export function guide() {
  return (
    bar('小镇指南') +
    `<div class="pad help">
 <h2>把小镇放到桌面</h2><p>iPhone 或 iPad 用 Safari 打开本页，轻点分享按钮，选择「添加到主屏幕」。微信里先点右上角「…」，选择在浏览器中打开。安卓可在 Chrome 菜单中选择安装应用。</p>
 <h2>怎样找回小窝？</h2><p>在「我家」里选「找回我家猫猫」，按名字或编号找到小窝，用管理密码认领。桌面图标与浏览器可能不共用管理权限。</p>
 <p>每只猫可用不同的密码。请妥善保存，当前没有邮箱重置。已管理的设备可在小窝菜单备份照片、改密码或删除小窝。</p>
 <h2>公开范围和保存</h2><p>小镇完全公开。资料、照片、昵称与留言会存到云端，链接之外的其他人也可能看到。请只发布有权分享的猫咪照片，不要带上住址和个人隐私。点「…」可举报。</p>
 <p>照片会压缩至最长边 1600 像素并移除定位信息。请自行保留原片。备份 ZIP 供离线浏览，不含管理密码。收藏与管理状态仅保存在本设备的当前浏览器。离线可看上次加载的资料与部分看过的照片，上传或互动需要联网。</p>
 <h2>小镇的秘密</h2><p>轻点太阳或月亮换个时辰，点草坡上的两只猫给它们撑伞。每天 19 点亮灯，早上 6 点天亮。摸摸头像，看看猫咪的反应。</p>
 ${item('go:directory', 'search', '找一只猫')}${item('share:home', 'share', '邀请朋友来玩')}${item('go:moderate', 'key', '小镇管理')}
 </div>`
  )
}
