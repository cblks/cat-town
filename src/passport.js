import QRCode from 'qrcode'
import { Zip, ZipPassThrough, strToU8 } from 'fflate'
import './passport.css'

const themes = [
  ['橘子汽水', '#ed8047', '#fff0cf', '#efa36635'],
  ['草莓牛奶', '#dc7b86', '#ffedf1', '#eb88933d'],
  ['森林小屋', '#60947a', '#e8f1de', '#6b9a7630'],
  ['蓝莓星空', '#7185b0', '#e7eefc', '#879fd03a'],
]
const symbols = {
  back: 'M15.5 19 8.5 12l7-7',
  save: 'M12 3v12m-5-5 5 5 5-5m-14 6v4h18v-4',
  share: 'M12 3v12m-5-7 5-5 5 5M7 11H3v10h18V11h-4',
}
function icon(name) {
  return (
    '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="' +
    symbols[name] +
    '"/></svg>'
  )
}
function filePart(s) {
  return (
    String(s ?? '')
      .normalize('NFC')
      .replace(/[\\/:*?"<>|\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, '_')
      .replace(/[. ]+$/g, '')
      .trim() || '猫猫'
  )
}
function shareFile(button, file, toast) {
  button.hidden = true
  if (!navigator.share || !navigator.canShare) return
  try {
    if (!navigator.canShare({ files: [file] })) return
  } catch {
    return
  }
  button.hidden = false
  button.onclick = async () => {
    try {
      await navigator.share({ files: [file] })
    } catch (e) {
      if (e.name !== 'AbortError') toast('暂时无法分享，请先保存到设备。')
    }
  }
}

// Keep a four-module quiet zone and snap every QR square to integral output pixels.
function paintCode(ctx, url, cx, cy, side) {
  const matrix = QRCode.create(url, { errorCorrectionLevel: 'M' }).modules
  const scale = ctx.getTransform().a
  const unit = Math.floor((side * scale) / (matrix.size + 8))
  if (unit < 2) throw Error('小窝网址太长，无法生成二维码。')
  const cornerX = Math.round(cx * scale - (matrix.size * unit) / 2)
  const cornerY = Math.round(cy * scale - (matrix.size * unit) / 2)
  ctx.save()
  ctx.resetTransform()
  ctx.fillStyle = '#fff'
  ctx.fillRect(
    cornerX - 4 * unit,
    cornerY - 4 * unit,
    (matrix.size + 8) * unit,
    (matrix.size + 8) * unit,
  )
  ctx.fillStyle = '#40291e'
  for (let y = 0; y < matrix.size; y++)
    for (let x = 0; x < matrix.size; x++) {
      if (matrix.get(y, x)) ctx.fillRect(cornerX + x * unit, cornerY + y * unit, unit, unit)
    }
  ctx.restore()
}

function paintCard(cat, photo, url, theme) {
  const [, ink, light] = themes[theme]
  const paper = '#fffef6',
    brown = '#593823'
  const canvas = document.createElement('canvas')
  canvas.width = 1320
  canvas.height = 2016
  const ctx = canvas.getContext('2d')
  if (!ctx) throw Error('图片绘制失败，请释放一些内存后重试。')
  ctx.scale(4, 4)
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  ctx.textAlign = 'center'
  function shape(path, fill, stroke, width = 1) {
    const p = typeof path === 'string' ? new Path2D(path) : path
    if (fill) {
      ctx.fillStyle = fill
      ctx.fill(p)
    }
    if (stroke) {
      ctx.lineWidth = width
      ctx.strokeStyle = stroke
      ctx.stroke(p)
    }
  }
  function oval(x, y, rx, ry, fill, stroke, width) {
    const p = new Path2D()
    p.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2)
    shape(p, fill, stroke, width)
  }
  function label(text, x, y, size, maxWidth, color = brown, bold = true, spacing = 0) {
    const clean = String(text).replace(/\s+/g, ' ').trim()
    ctx.fillStyle = color
    if ('letterSpacing' in ctx) ctx.letterSpacing = spacing + 'px'
    const setSize = () => {
      ctx.font = (bold ? 'bold ' : '') + size + 'px "PingFang SC","Microsoft YaHei",sans-serif'
    }
    setSize()
    while (size > 11 && ctx.measureText(clean).width > maxWidth) {
      size -= 0.5
      setSize()
    }
    const letters = Array.from(clean)
    if (ctx.measureText(clean).width > maxWidth) {
      while (letters.length && ctx.measureText(letters.join('') + '…').width > maxWidth)
        letters.pop()
      letters.push('…')
    }
    ctx.fillText(letters.join(''), x, y, maxWidth)
  }
  shape('M23 0H307Q330 0 330 23V481Q330 504 307 504H23Q0 504 0 481V23Q0 0 23 0Z', paper)
  ctx.setLineDash([4, 4])
  shape('M27 9H303Q321 9 321 27V477Q321 495 303 495H27Q9 495 9 477V27Q9 9 27 9Z', null, ink, 1.2)
  ctx.setLineDash([])
  shape('M20 30Q20 19 33 19H297Q310 19 310 30V242Q162 296 20 242Z', light)
  for (const x of [57, 273]) {
    ctx.save()
    ctx.translate(x, 52)
    shape('M0-9Q1-1 7 0Q1 1 0 9Q-1 1-7 0Q-1-1 0-9Z', ink)
    ctx.restore()
  }
  label('猫猫居民证', 165, 56, 24, 190, brown, true, 4)
  label('CAT TOWN • NO. ' + String(cat.no).padStart(4, '0'), 165, 75, 10, 236, ink, true, 1.8)
  const frame = new Path2D(
    'M135 88H195A69 69 0 0 1 264 157V184A69 69 0 0 1 195 253H135A69 69 0 0 1 66 184V157A69 69 0 0 1 135 88Z',
  )
  shape(frame, 'white', 'white', 10)
  ctx.save()
  ctx.clip(frame)
  const w = photo.naturalWidth,
    h = photo.naturalHeight,
    ratio = Math.max(198 / w, 165 / h)
  ctx.drawImage(photo, 165 - (w * ratio) / 2, 170.5 - (h * ratio) / 2, w * ratio, h * ratio)
  ctx.restore()
  shape('M67 114l-11-9m9 20-16-2m20 13-11 4M263 114l11-9m-9 20 16-2m-20 13 11 4', null, ink, 2.5)
  ctx.save()
  ctx.translate(253, 234)
  ctx.rotate(0.24)
  oval(0, 0, 38, 38, paper, ink, 2.3)
  ctx.setLineDash([3, 2])
  oval(0, 0, 33, 33, null, ink, 1.2)
  ctx.setLineDash([])
  for (const x of [-15, -6, 6, 15]) oval(x, Math.abs(x) === 6 ? -14 : -6, 4.3, 6, ink)
  shape('M-12 3Q0-16 12 3Q18 13 0 10Q-18 13-12 3', ink)
  label('已盖爪', 0, 24, 10, 40, ink)
  ctx.restore()
  label(cat.name, 165, 301, 25, 275)
  label(cat.bio || '初次见面，请多关照！', 165, 324, 13, 270, '#886853', false)
  ctx.setLineDash([4, 4])
  ctx.globalAlpha = 0.68
  shape('M30 340H300M30 401H300', null, ink)
  ctx.globalAlpha = 1
  ctx.setLineDash([])
  const values = [
    cat.breed || '小猫咪',
    cat.birthday?.slice(5).replace('-', '.') || '待揭晓',
    cat.tags?.[0] || '小可爱',
  ]
  ;['品种', '生日', '性格'].forEach((caption, i) => {
    const x = 69 + i * 96
    label(caption, x, 362, 11, 84, '#986f53', false)
    label(values[i], x, 385, 14, 86)
  })
  shape(
    'M49 438q-13-9-6-12 3-1 6 3 7-8 9 0 0 4-9 9m150 0q-13-9-6-12 3-1 6 3 7-8 9 0 0 4-9 9',
    ink,
  )
  label('发点猫猫照片', 124, 438, 15, 132, ink, true, 2.7)
  label('扫码来我的小窝串门', 124, 463, 11, 164, '#886853', false, 1.2)
  paintCode(ctx, url, 261, 448, 80)
  return canvas
}

function readPNG(canvas, name) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      // Release the backing store on iOS before drawing the next card.
      canvas.width = canvas.height = 1
      if (!blob) return reject(Error('居民证生成失败'))
      const reader = new FileReader()
      reader.onerror = () => reject(Error('保存图片失败'))
      reader.onload = () =>
        resolve({ image: reader.result, file: new File([blob], name, { type: 'image/png' }) })
      reader.readAsDataURL(blob)
    }, 'image/png')
  })
}

export function renderPassport(container, cat, url, { back, toast }) {
  const root = document.createElement('div')
  root.className = 'ct-passport'
  root.innerHTML =
    '<header><button type="button" aria-label="返回">' +
    icon('back') +
    '</button><b>猫猫居民证</b></header>' +
    '<div class="ct-ticket"><img alt="猫猫居民证"><span role="status">正在盖爪印…</span></div>' +
    '<strong aria-live="polite"></strong><div class="ct-tones" role="group" aria-label="证件配色"></div>' +
    '<div class="ct-actions"><a>' +
    icon('save') +
    '保存居民证</a><button type="button" hidden>' +
    icon('share') +
    '分享</button></div>' +
    '<p>也可以长按居民证保存图片</p>'
  container.replaceChildren(root)
  const el = (s) => root.querySelector(s)
  el('header button').onclick = back
  const photo = new Image()
  const output = el('img'),
    save = el('a'),
    share = el('.ct-actions button')
  let theme = 0,
    request = 0
  const draw = async (i) => {
    const id = ++request
    theme = i
    root.style.setProperty('--check', themes[i][3])
    el('strong').textContent = themes[i][0]
    el('.ct-tones')
      .querySelectorAll('button')
      .forEach((btn, j) => btn.setAttribute('aria-pressed', String(i === j)))
    share.hidden = true
    save.removeAttribute('href')
    save.setAttribute('aria-disabled', 'true')
    if (!photo.naturalWidth) return
    try {
      const result = await readPNG(
        paintCard(cat, photo, url, i),
        filePart(cat.name) + '的居民证.png',
      )
      if (id !== request || !root.parentNode) return
      output.src = result.image
      el('[role=status]').hidden = true
      save.download = result.file.name
      save.href = result.image
      save.removeAttribute('aria-disabled')
      shareFile(share, result.file, toast)
    } catch {
      el('[role=status]').textContent = '盖爪印失败，请返回后重试。'
      toast('图片生成失败，请重新打开居民证。')
    }
  }
  themes.forEach(([name, color], i) => {
    const option = document.createElement('button')
    option.type = 'button'
    option.setAttribute('aria-label', name)
    option.style.setProperty('--ink', color)
    option.onclick = () => draw(i)
    el('.ct-tones').append(option)
  })
  draw(0)
  photo.onload = () => draw(theme)
  photo.onerror = () => {
    el('[role=status]').textContent = '头像加载失败，请联网后重试。'
  }
  photo.src = cat.avatar
}

function archiveIndex({ cat, posts }) {
  const escape = (s) =>
    String(s ?? '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
  return (
    '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<title>' +
    escape(cat.name) +
    '的小窝</title><style>body{margin:36px auto;padding:0 18px;max-width:600px;background:#fffbf4;color:#50382b;font:16px/1.6 system-ui;overflow-wrap:anywhere}header{text-align:center}header img{width:96px;height:96px;border-radius:50%;object-fit:cover}article{margin:24px 0;background:white;padding:20px;border-radius:25px}article img{max-width:100%;border-radius:16px;display:block;margin:auto}p{white-space:pre-wrap}small{color:#916953}</style>' +
    '<header><img alt="头像" src="头像.jpg"><h1>' +
    escape(cat.name) +
    '的小窝</h1><p>' +
    escape(cat.bio) +
    '</p><small>发点猫猫照片 · ' +
    posts.length +
    ' 张照片</small></header>' +
    posts
      .map(
        (p) =>
          '<article><img alt="猫咪照片" loading="lazy" src="' +
          encodeURI(p.image).replaceAll('#', '%23') +
          '"><h2>' +
          escape(p.title || '日常') +
          '</h2><small>' +
          escape([p.date, p.album, p.fish + ' 条小鱼干'].filter(Boolean).join(' · ')) +
          '</small><p>' +
          escape(p.text) +
          '</p>' +
          p.comments
            .map((c) => '<p><b>' + escape(c.nick) + '</b>　' + escape(c.text) + '</p>')
            .join('') +
          '</article>',
      )
      .join('') +
    '</html>'
  )
}

// Explicit field lists keep browser-side management credentials out of the archive.
function archiveData(cat, posts) {
  const { id, no, name, birthday, breed, tags, bio, theme, created } = cat
  return {
    format: 1,
    exportedAt: new Date().toISOString(),
    cat: { id, no, name, birthday, breed, tags, bio, theme, created, avatar: '头像.jpg' },
    posts: posts.map(
      ({ id, catId, title, text, date, album, fish, created, comments = [] }, i) => ({
        id,
        catId,
        title,
        text,
        date,
        album,
        fish,
        created,
        image:
          '照片/' +
          String(i + 1).padStart(4, '0') +
          '-' +
          filePart(title || date || '日常') +
          '.jpg',
        comments: comments.map(({ id, nick, text, created }) => ({ id, nick, text, created })),
      }),
    ),
  }
}

async function pack(cat, posts, signal, progress) {
  const data = archiveData(cat, posts)
  const parts = []
  const zip = new Zip((err, chunk) => {
    if (err) throw err
    parts.push(new Blob([chunk]))
  })
  function append(name, bytes) {
    const entry = new ZipPassThrough(name)
    zip.add(entry)
    entry.push(bytes, true)
  }
  append('资料.json', strToU8(JSON.stringify(data, null, 2)))
  append('打开相册.html', strToU8(archiveIndex(data)))
  const photos = [
    [cat.avatar, data.cat.avatar],
    ...posts.map((p, i) => [p.image, data.posts[i].image]),
  ]
  for (const [i, [url, name]] of photos.entries()) {
    const response = await fetch(url, { signal, mode: 'same-origin' })
    if (!response.ok) throw Error('照片暂时无法下载')
    const bytes = new Uint8Array(await response.arrayBuffer())
    if (bytes[0] !== 255 || bytes[1] !== 216) throw Error('照片格式异常')
    append(name, bytes)
    progress(i + 1, photos.length)
  }
  zip.end()
  return new File(parts, filePart(cat.name) + '的小窝-' + data.exportedAt.slice(0, 10) + '.zip', {
    type: 'application/zip',
  })
}

export async function downloadBackup(cat, posts, toast) {
  if (document.querySelector('.ct-backup')) return
  const dialog = document.createElement('dialog')
  dialog.className = 'ct-backup'
  dialog.setAttribute('aria-label', '备份小窝')
  dialog.innerHTML =
    '<strong>备份小窝</strong><p role="status">正在整理照片…</p><progress></progress>' +
    '<div class="ct-actions" hidden><a>' +
    icon('save') +
    '保存 ZIP</a><button type="button" hidden>' +
    icon('share') +
    '分享</button></div>' +
    '<button type="button" class="ct-close">取消</button>'
  const el = (s) => dialog.querySelector(s)
  const abort = new AbortController()
  let objectURL
  const close = () => {
    abort.abort()
    if (objectURL) setTimeout(() => URL.revokeObjectURL(objectURL), 60000)
    dialog.remove()
  }
  dialog.addEventListener('cancel', (e) => {
    e.preventDefault()
    close()
  })
  el('.ct-close').onclick = close
  window.addEventListener('hashchange', close, { once: true, signal: abort.signal })
  document.body.append(dialog)
  if (dialog.showModal) dialog.showModal()
  else dialog.setAttribute('open', '')
  try {
    const file = await pack(cat, posts, abort.signal, (done, total) => {
      el('progress').value = done / total
      el('p').textContent = '正在打包头像和照片，已完成 ' + done + ' / ' + total
    })
    if (abort.signal.aborted) return
    el('p').textContent =
      '已打包头像、资料和 ' + posts.length + ' 张照片。解压后打开「打开相册.html」就能离线浏览。'
    el('a').download = file.name
    el('a').href = objectURL = URL.createObjectURL(file)
    shareFile(el('.ct-actions button'), file, toast)
    el('.ct-actions').hidden = false
    el('a').focus()
  } catch {
    if (!abort.signal.aborted)
      el('p').textContent = '有照片没有下载成功。请确认网络连接，刷新小窝后再试。'
  } finally {
    if (!abort.signal.aborted) {
      el('progress').hidden = true
      el('.ct-close').textContent = '关闭'
    }
  }
}
