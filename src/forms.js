import {
  db,
  store,
  catBy,
  myCats,
  postBy,
  when,
  api,
  localDay,
  encodePhoto,
  shotDate,
  save,
} from './data.js'
import {
  I,
  esc,
  btn,
  link,
  pic,
  bar,
  field,
  submit,
  pw,
  empty,
  openSheet,
  toast,
  $,
} from './ui.js'
import { missing } from './pages.js'
const notice =
  '<p class="notice">小镇对所有人开放。请只发布有权分享的猫咪照片，避开住址、人脸和其他隐私。</p>'
const start = (name, id = '') => `<form class="pad form" data-form="${name}" data-id="${id}">`
const end = (t) => '<p class="error" role="alert"></p>' + submit(t) + '</form>'
const txt = (label, name, value, max, ph) =>
  `<label>${label}<textarea name="${name}" rows="3" maxlength="${max}" placeholder="${ph}">${esc(value)}</textarea></label>`
const uploader = (avatar, current) =>
  `<label class="upload">${I('camera')}${current ? '更换头像' : avatar ? '选一张头像' : '选照片 · 最多 9 张'}<input aria-label="${avatar ? '猫咪头像' : '选择照片'}" type="file" accept="image/*" id="files" ${avatar ? '' : 'multiple'}></label><div id="previews">${current ? pic(current, 'previewPic') : ''}</div>`
export function catForm(id) {
  const c = id ? catBy(id) : {}
  if (!c) return missing()
  if (id && !store.token(id)) return loginPage(c)
  return (
    bar(id ? '打扮小窝' : '搬进猫猫小镇') +
    start(id ? 'editCat' : 'createCat', id) +
    notice +
    uploader(true, c.avatar) +
    (!id ? '<p class="sub">头像也会成为小窝里的第一张照片。</p>' : '') +
    field('猫咪名字', 'name', c.name, 10, 'required', '它叫什么名字？') +
    (!id
      ? pw('管理密码', 'password', 'new-password') +
        '<p class="sub">本机自动记住管理权限。换设备要用到密码，请保存好。暂不支持忘记密码找回。</p>'
      : '') +
    txt('猫咪简介', 'bio', c.bio, 80, '一句话介绍你家小猫') +
    field('品种', 'breed', c.breed, 20, '', '比如橘猫、奶牛猫') +
    field('生日', 'birthday', c.birthday, 10, 'max="' + localDay() + '"', '', 'date') +
    field('性格标签', 'tags', c.tags?.join(' '), 50, '', '用空格隔开，最多 4 个') +
    '<div class="chips row">' +
    ['粘人精', '小话痨', '干饭王', '睡神', '小怂包', '拆家高手']
      .map((t) => btn('tag:' + t, '＋ ' + t, 'pill'))
      .join('') +
    '</div>' +
    '<fieldset><legend>小窝配色</legend>' +
    Object.entries({ cream: '奶油', peach: '蜜桃', forest: '森林', sky: '晴空' })
      .map(
        ([key, v]) =>
          '<label class="' +
          key +
          '"><input type="radio" name="theme" value="' +
          key +
          '" ' +
          ((c.theme || 'cream') === key ? 'checked' : '') +
          '><span>' +
          v +
          '</span></label>',
      )
      .join('') +
    '</fieldset>' +
    end(id ? '保存资料' : '给猫咪安个家')
  )
}
export function loginPage(c) {
  return (
    bar('找回小窝') +
    empty('这台设备还没有管理权限。', btn('login:' + c.id, '这是我家猫猫', 'soft'))
  )
}
export function loginPrompt(c) {
  openSheet(
    '找回「' + c.name + '」的小窝',
    start('login', c.id) + pw() + submit('在这台设备上管理') + '</form>',
  )
}
export function postForm(id, editing) {
  const p = editing ? postBy(id) : {}
  if (!p) return missing()
  const cats = myCats(),
    cat = catBy(p.catId || id) || cats[0]
  if (cat && !store.token(cat.id)) return loginPage(cat)
  if (!cats.length)
    return (
      bar('晒晒猫') +
      empty('先让你家的猫猫搬进小镇吧。', link('join', '猫猫入驻', 'orange')) +
      '<div class="center">' +
      link('directory', '找回已有小窝', 'soft') +
      '</div>'
    )
  const albums = [
    ...new Set(
      db.posts.filter((p) => cats.some((c) => p.catId === c.id) && p.album).map((p) => p.album),
    ),
  ]
  return (
    bar(editing ? '编辑照片' : '晒晒猫') +
    start(editing ? 'editPost' : 'addPost', p.id) +
    notice +
    (editing
      ? pic(p.thumb, 'previewPic')
      : `<label>我家的猫<select name="catId">${cats.map((c) => '<option value="' + c.id + '" ' + (cat.id === c.id ? 'selected' : '') + '>' + esc(c.name) + '</option>').join('')}</select></label>` +
        uploader(false) +
        '<p class="sub">多张照片共用标题、描述和相册。日期留空时，每张优先读取拍摄日期，读不到就用当天。</p>') +
    field('照片标题', 'title', p.title, 36, '', '今天发生了什么？') +
    field('拍摄日期', 'date', p.date, 10, 'max="' + localDay() + '"', '', 'date') +
    txt('想说的话', 'text', p.text, 280, '记下这一刻…') +
    field('相册', 'album', p.album, 16, 'list="albums"', '选已有相册或直接输入新名字') +
    '<datalist id="albums">' +
    albums.map((a) => '<option value="' + esc(a) + '"></option>').join('') +
    '</datalist>' +
    end(editing ? '保存更改' : '公开晒猫')
  )
}

let chosen = [],
  generation = 0
let preparing = Promise.resolve()
export function resetSelection() {
  generation++
  chosen = []
  preparing = Promise.resolve()
}
function previews() {
  const box = $('#previews')
  if (!box) return
  box.innerHTML = chosen
    .map((f, i) =>
      btn(
        'removeFile:' + i,
        (f.src ? pic(f.src, '', '所选照片') : f.problem ? '请换张照片' : '处理照片中…') +
          '<span>×</span>',
        'picked',
        '移除第 ' + (i + 1) + ' 张',
      ),
    )
    .join('')
}
export function removeFile(i) {
  chosen.splice(i, 1)
  previews()
}
export function choose(input) {
  const files = Array.from(input.files)
  if (!files.length) return
  if (files.length > 9) toast('一次最多 9 张，已选择前 9 张。')
  resetSelection()
  const batch = generation
  const entries = files.slice(0, 9).map((file) => ({ file }))
  chosen = [...entries]
  const date = input.form.elements.namedItem('date')
  if (date && date.dataset.exif === date.value) {
    date.value = ''
    delete date.dataset.exif
  }
  previews()
  preparing = (async () => {
    for (const entry of entries) {
      if (generation !== batch) return
      if (!chosen.includes(entry)) continue
      try {
        entry.src = await encodePhoto(entry.file)
        if (date) entry.day = await shotDate(entry.file)
        if (generation !== batch) return
        if (date && entries.length === 1 && entry.day && !date.value) {
          date.value = entry.day
          date.dataset.exif = entry.day
        }
      } catch (e) {
        entry.problem = e.message
        if (generation === batch) toast('有一张照片无法处理，请移除后换一张。')
      }
      entry.file = null
      if (generation === batch) previews()
    }
    if (generation === batch) input.value = ''
  })()
}
export function addTag(tag) {
  const input = $('input[name="tags"]')
  const tags = new Set(input.value.split(/[、,，\s]+/).filter(Boolean))
  if (tags.has(tag)) tags.delete(tag)
  else if (tags.size < 4) tags.add(tag)
  else return toast('最多选 4 个性格标签')
  input.value = [...tags].join(' ')
}
export function reportPrompt([catId, postId = '', commentId = '']) {
  openSheet(
    '举报内容',
    `<form data-form="report" data-id="${catId}" data-post="${postId}" data-comment="${commentId}"><label>仅管理员可见<textarea name="reason" required rows="3" maxlength="180" placeholder="请说明原因，比如广告、侵权或不当内容"></textarea></label>${submit('提交举报')}</form>`,
  )
}
export function changePrompt(id) {
  openSheet(
    '更改管理密码',
    start('changePassword', id) +
      pw('原密码') +
      pw('新密码', 'newPassword', 'new-password') +
      '<p class="sub">其他设备需要用新密码重新认领。</p>' +
      submit('更改密码') +
      '</form>',
  )
}
export async function sendForm(form, progress) {
  const action = form.dataset.form,
    id = form.dataset.id
  await preparing
  if (chosen.some((entry) => !entry.src))
    throw Error('请先移除无法读取的照片，换一张 JPG 或 PNG 再试。')
  const data = Object.fromEntries(new FormData(form))
  const token = store.token(id)
  switch (action) {
    case 'createCat':
    case 'editCat': {
      if (!id && !chosen.length) throw Error('请先选择猫咪头像')
      data.tags = data.tags
        .trim()
        .split(/[、,，\s]+/)
        .filter(Boolean)
      if (chosen.length) data.avatar = chosen[0].src
      const result = await api(action, id ? { ...data, catId: id, token } : data)
      if (!id) store.auth(result.catId, result.token)
      return [
        'cat/' + (id || result.catId),
        id ? '资料已更新' : '欢迎新邻居！记得保管好管理密码。',
      ]
    }
    case 'changePassword':
    case 'login': {
      const result = await api(action, { ...data, catId: id, token })
      store.auth(id, result.token)
      return ['cat/' + id, action === 'login' ? '认领成功，欢迎回家！' : '管理密码已更新']
    }
    case 'addPost': {
      if (!chosen.length) throw Error('先选一张猫猫照片吧')
      const count = chosen.length
      let done = 0,
        postId
      try {
        while (chosen.length) {
          progress('正在晒猫 ' + (done + 1) + ' / ' + count)
          const first = chosen[0],
            date = data.date || first.day || localDay()
          const image = first.src
          const result = await api(action, {
            ...data,
            image,
            date,
            token: store.token(data.catId),
          })
          postId = result.postId
          chosen.shift()
          done++
          previews()
        }
      } catch (e) {
        if (done) e.message = '已保存 ' + done + ' 张。剩余照片可重试。' + e.message
        throw e
      }
      return [count === 1 ? 'photo/' + postId : 'cat/' + data.catId, '已晒出 ' + done + ' 张照片']
    }
    case 'editPost':
      await api(action, { ...data, postId: id, token: store.token(postBy(id).catId) })
      return ['photo/' + id, '照片已更新']
    case 'comment':
      await api(action, { postId: id, ...data })
      save('nickname', data.nick.trim())
      return [null, '留言已送达']
    case 'report':
      await api(action, {
        ...data,
        catId: id,
        postId: form.dataset.post || undefined,
        commentId: form.dataset.comment || undefined,
      })
      return [null, '已提交，感谢你照看小镇']
    default:
      throw Error('操作未完成')
  }
}
