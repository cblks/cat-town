import { I } from './icons.js'
import { db, read, store, saved, catBy } from './data.js'
export { I }
export const $ = (selector) => document.querySelector(selector)
export const esc = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  )
export const btn = (action, body, cls = '', label = '') =>
  `<button type="button" data-do="${esc(action)}" class="${cls}" ${label ? 'aria-label="' + esc(label) + '"' : ''}>${body}</button>`
export const link = (route, body, cls = '', label = '') => btn('go:' + route, body, cls, label)
export const round = (a, i, l) => btn(a, I(i), 'round center', l)
export const bar = (title, more = '', back = 'back') =>
  `<div class="bar">${round(back, 'back', '返回')}<strong>${title}</strong>${more || '<span></span>'}</div>`
export const pic = (src, cls = '', alt = '猫咪照片', lazy = true) =>
  `<img src="${esc(src)}" class="${cls}" alt="${esc(alt)}" decoding="async" ${lazy ? 'loading="lazy"' : ''}>`
export const num = (n) => String(n).padStart(4, '0')
export const title = (name, icon = 'paw', right = '') =>
  `<div class="heading between"><h2 class="row">${I(icon)}${name}</h2>${right}</div>`
export const empty = (message, cta = '') =>
  `<section class="nothing">${I('cat')}<p>${message}</p>${cta}</section>`
export const item = (a, icon, label, cls = '') =>
  btn(a, I(icon) + '<span>' + label + '</span>' + I('right'), 'option row ' + cls)
export const plus = () =>
  link('join', '<div class="plus center">' + I('plus') + '</div>入驻', 'active')
export const face = (c) =>
  link(
    'cat/' + c.id,
    pic(c.thumb || c.avatar, '', c.name) + '<span>' + esc(c.name) + '</span>',
    'resident',
  )
export function residents(cats, invite = true) {
  return '<div class="residents">' + cats.map(face).join('') + (invite ? plus() : '') + '</div>'
}
export function nav(route) {
  return (
    '<nav class="nav between" aria-label="主导航">' +
    ['小镇', '吸猫', '晒猫', '收藏', '我家']
      .map((a, i) => {
        const dest = ['home', 'random', 'new', 'saved', 'mine'][i]
        return link(
          dest,
          (i === 2
            ? '<div class="raised center">' + I('plus') + '</div>'
            : I(['home', 'dice', '', 'heart', 'cat'][i])) + a,
          dest === route ? 'on' : '',
          a,
        )
      })
      .join('') +
    '</nav>'
  )
}
export const fish = (p) =>
  btn(
    'fish:' + p.id,
    I('fish') + p.fish,
    'row fish' + (saved('fed', p.id) ? ' fed' : ''),
    '喂小鱼干，已收到 ' + p.fish + ' 条',
  )
export function tiles(posts) {
  return (
    '<div class="flow">' +
    [0, 1]
      .map(
        (k) =>
          '<div>' +
          posts
            .filter((_, i) => i % 2 === k)
            .map((p, n) => {
              const c = catBy(p.catId)
              if (!c) return ''
              const body =
                pic(p.thumb || p.image, '', p.title || c.name, n > 1) +
                (p.title || p.text ? '<div>' + esc(p.title || p.text) + '</div>' : '')
              return (
                '<article class="tile ' +
                (k === n % 2 ? 'short' : 'tall') +
                '">' +
                link('photo/' + p.id, body, 'tilePhoto', '查看' + c.name + '的照片') +
                '<div class="between">' +
                link(
                  'cat/' + c.id,
                  pic(c.thumb || c.avatar, 'mini', '') + '<span>' + esc(c.name) + '</span>',
                  'row who',
                ) +
                fish(p) +
                '</div></article>'
              )
            })
            .join('') +
          '</div>',
      )
      .join('') +
    '</div>'
  )
}
export const grid = (posts) =>
  '<div class="grid">' +
  posts
    .map((p) => link('photo/' + p.id, pic(p.thumb || p.image, '', p.title || '查看照片')))
    .join('') +
  '</div>'
let timer
export function toast(msg) {
  clearTimeout(timer)
  const feedback = $('#feedback')
  feedback.textContent = msg
  feedback.classList.add('shown')
  timer = setTimeout(() => feedback.classList.remove('shown'), 2700)
}
export const sheet = () => $('#sheet')
export function openSheet(title, html) {
  const d = sheet()
  d.innerHTML =
    '<div class="between"><h2>' +
    esc(title) +
    '</h2>' +
    round('close', 'close', '关闭') +
    '</div>' +
    html +
    '<p class="error" role="alert"></p>'
  if (!d.open) d.showModal()
}
export function errorMsg(msg) {
  const error = sheet().open ? $('#sheet .error') : $('#app .error')
  if (error) {
    error.textContent = msg
    error.scrollIntoView({ block: 'nearest' })
  } else toast(msg)
}
export const submit = (label) =>
  '<button type="submit" class="orange center submit">' + label + '</button>'
export const field = (
  label,
  name,
  value = '',
  max = 40,
  extra = '',
  placeholder = '',
  type = 'text',
) =>
  `<label>${label}<input name="${name}" type="${type}" value="${esc(value)}" maxlength="${max}" ${extra} placeholder="${esc(placeholder)}"></label>`
export const pw = (label = '管理密码', name = 'password', auto = 'current-password') =>
  field(
    label,
    name,
    '',
    64,
    'minlength="6" required autocomplete="' + auto + '"',
    '6 至 64 位，只给猫咪主人使用',
    'password',
  )
export const publicLink = (route) => location.origin + '/#' + route
export async function share(title, url) {
  try {
    if (navigator.share) {
      await navigator.share({ title, text: title, url })
      return
    }
  } catch (e) {
    if (e.name === 'AbortError') return
  }
  try {
    await navigator.clipboard.writeText(url)
    toast('分享链接已复制')
  } catch {
    openSheet('分享给朋友', '<p>长按复制下方链接</p><input readonly value="' + esc(url) + '">')
  }
}
