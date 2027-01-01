import { randomBytes, createHash, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import jpeg from 'jpeg-js'

export class TownError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}
export function requireThat(value, message, status = 400) {
  if (!value) throw new TownError(status, message)
}
export const digest = (s) => createHash('sha256').update(s).digest('base64url')
export const randomKey = () => randomBytes(32).toString('base64url')
export const same = (a, b) => timingSafeEqual(Buffer.from(digest(a)), Buffer.from(digest(b)))
const derive = promisify(scrypt)
export async function passwordHash(password, salt = randomKey()) {
  requireThat(
    typeof password === 'string' && password.trim().length >= 6 && password.length <= 64,
    '管理密码需为 6 至 64 个字符',
  )
  const hash = await derive(password, salt, 32, {
    N: 32768,
    r: 8,
    p: 3,
    maxmem: 64 * 1024 * 1024,
  })
  return { salt, hash: hash.toString('base64url') }
}

export function str(value, label, max, required = false) {
  const out = value == null ? '' : value
  requireThat(
    typeof out === 'string' &&
      out.length <= max &&
      !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(out),
    label + '格式有误或超过 ' + max + ' 个字符',
  )
  const text = out.trim()
  requireThat(!required || text.length, '请填写' + label)
  return text
}
function date(value, label) {
  if (value == null || value === '') return ''
  const fmt = str(value, label, 10, true)
  const d = new Date(fmt)
  requireThat(
    /^\d{4}-\d{2}-\d{2}$/.test(fmt) &&
      Number.isFinite(d.valueOf()) &&
      d.toISOString().slice(0, 10) === fmt,
    label + '格式有误',
  )
  return fmt
}
export function catFields(b) {
  const tags = b.tags ?? []
  requireThat(Array.isArray(tags) && tags.length <= 4, '标签最多 4 个')
  const theme = b.theme ?? 'cream'
  requireThat(['cream', 'forest', 'peach', 'sky'].includes(theme), '小窝主题不存在')
  return {
    name: str(b.name, '猫咪名字', 10, true),
    birthday: date(b.birthday, '生日'),
    breed: str(b.breed, '品种', 20),
    tags: [...new Set(tags.map((t) => str(t, '标签', 10, true)))],
    theme,
    bio: str(b.bio, '简介', 80),
  }
}
export function postFields(b) {
  return {
    title: str(b.title, '标题', 36),
    text: str(b.text, '描述', 280),
    date: date(b.date, '日期'),
    album: str(b.album, '相册名', 16),
  }
}

// Decode and re-encode the pixels only. Never keep the original EXIF, GPS, comments or trailing bytes.
export function safeJPEG(source) {
  const prefix = 'data:image/jpeg;base64,'
  requireThat(typeof source === 'string' && source.startsWith(prefix), '请上传 JPEG 照片')
  const encoded = source.slice(prefix.length)
  requireThat(encoded.length <= 2097152, '请先将照片压缩到 1.5 MB 以内', 413)
  requireThat(encoded.length % 4 === 0 && /^[A-Za-z0-9+/]+={0,2}$/.test(encoded), '照片数据有误')
  const data = Buffer.from(encoded, 'base64')
  requireThat(data[0] === 255 && data[1] === 216, '照片数据有误')
  let image
  try {
    image = jpeg.decode(data, {
      maxResolutionInMP: 2.56,
      maxMemoryUsageInMB: 96,
      tolerantDecoding: false,
      useTArray: true,
    })
  } catch {
    throw new TownError(400, '无法读取照片，请重新选择较小的 JPEG 照片')
  }
  const { width, height } = image
  requireThat(
    width >= 1 && height >= 1 && width <= 1600 && height <= 1600,
    '照片长边不能超过 1600 像素',
  )
  // Reconstruct the shape explicitly, as jpeg-js can also write image.exifBuffer and image.comments.
  const pixels = { width, height, data: image.data }
  const normalized = jpeg.encode(pixels, 85).data
  const full = new Uint8Array(
    normalized.length > 1572864 ? jpeg.encode(pixels, 72).data : normalized,
  ).buffer
  const ratio = Math.max(width, height) / 480
  if (ratio <= 1) return { full }
  const w = Math.max(1, Math.round(width / ratio)),
    h = Math.max(1, Math.round(height / ratio))
  const small = Buffer.alloc(w * h * 4)
  // Average source pixels in each target cell. No native addons are needed on the function host.
  for (let y = 0; y < h; y++) {
    const top = Math.floor((y * height) / h),
      bottom = Math.floor(((y + 1) * height) / h)
    for (let x = 0; x < w; x++) {
      const left = Math.floor((x * width) / w),
        right = Math.floor(((x + 1) * width) / w)
      const count = (right - left) * (bottom - top)
      let r = 0,
        g = 0,
        b = 0
      for (let row = top; row < bottom; row++)
        for (let col = left; col < right; col++) {
          const idx = (row * width + col) * 4
          r += image.data[idx]
          g += image.data[idx + 1]
          b += image.data[idx + 2]
        }
      const out = (y * w + x) * 4
      small[out] = Math.round(r / count)
      small[out + 1] = Math.round(g / count)
      small[out + 2] = Math.round(b / count)
      small[out + 3] = 255
    }
  }
  return {
    full,
    thumb: new Uint8Array(jpeg.encode({ data: small, width: w, height: h }, 82).data).buffer,
  }
}
