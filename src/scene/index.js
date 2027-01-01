import landscape from './town.svg'
import './town.css'

// A single scene travels between the town square and the cat's home.
const template = document.createElement('template')
template.innerHTML = landscape.trim()
const calm = window.matchMedia('(prefers-reduced-motion: reduce)')
let art, skyButton, showerButton
let previewNight = null
let scheduledNight
let showers = false
let festivalDay = ''
let decoration = ''
let onScreen = true
let clock

function festival(date) {
  const month = date.getMonth() + 1
  const day = date.getDate()
  if (month === 12 && day >= 24 && day <= 26) return 'christmas'
  if ((month === 12 && day === 31) || (month === 1 && day === 1))
    return 'lanterns'
  // Show lanterns from lunar December 29 through the fifth day of the new year.
  if (month < 3) {
    try {
      const lunar = new Intl.DateTimeFormat('en-u-ca-chinese', {
        month: 'numeric',
        day: 'numeric',
      })
      if (lunar.resolvedOptions().calendar === 'chinese') {
        const fields = lunar.formatToParts(date)
        const number = (type) =>
          Number(fields.find((part) => part.type === type)?.value)
        const lunarMonth = number('month')
        const lunarDay = number('day')
        if (
          (lunarMonth === 12 && lunarDay >= 29) ||
          (lunarMonth === 1 && lunarDay <= 5)
        ) {
          return 'lanterns'
        }
      }
    } catch {
      // The rest of the scene still works on browsers without a lunar calendar.
    }
  }
  return ''
}

function describe(button, label) {
  if (!button) return
  button.title = label
  button.setAttribute('aria-label', label)
}

function updateSky() {
  const now = new Date()
  const localNight = now.getHours() >= 19 || now.getHours() < 6
  if (scheduledNight !== localNight) {
    scheduledNight = localNight
    previewNight = null
  }
  const night = previewNight ?? localNight
  document.documentElement.classList.toggle('night', night)
  if (!art) return

  if (festivalDay !== now.toDateString()) {
    festivalDay = now.toDateString()
    decoration = festival(now)
  }
  art.dataset.festival = decoration
  art.classList.toggle('showers', showers)
  describe(
    skyButton,
    previewNight === null
      ? night
        ? '看看白天的小镇'
        : '看看夜晚的小镇'
      : '恢复自动昼夜',
  )
  describe(showerButton, showers ? '让小雨停下来' : '给猫猫撑伞，下一场小雨')
  showerButton?.setAttribute('aria-pressed', String(showers))
}

function motion() {
  if (!art) return
  const pause = calm.matches || document.hidden || !onScreen
  art.classList.toggle('rest', pause)
  if (pause) {
    art.pauseAnimations?.()
    if (calm.matches) art.setCurrentTime?.(0)
  } else {
    art.unpauseAnimations?.()
  }
}

const observer =
  typeof IntersectionObserver === 'undefined'
    ? null
    : new IntersectionObserver((entries) => {
        for (const entry of entries) {
          if (entry.target !== art) continue
          onScreen = entry.isIntersecting
          motion()
        }
      })

function control(hero, cls, act) {
  const el = document.createElement('button')
  el.type = 'button'
  el.className = cls
  el.addEventListener('click', act)
  hero.append(el)
  return el
}

export function mountTown(hero, toast) {
  observer?.disconnect()
  art?.remove()
  skyButton?.remove()
  showerButton?.remove()
  art = skyButton = showerButton = null
  if (!hero) return

  art = template.content.firstElementChild.cloneNode(true)
  hero.prepend(art)
  if (!hero.classList.contains('banner')) {
    skyButton = control(hero, 'skyButton', () => {
      previewNight = previewNight === null ? !scheduledNight : null
      updateSky()
      toast?.(
        previewNight === null
          ? '已恢复自动昼夜'
          : previewNight
            ? '小镇亮灯啦，再点月亮恢复自动'
            : '早安喵，再点太阳恢复自动',
      )
    })
    showerButton = control(hero, 'showerButton', () => {
      showers = !showers
      updateSky()
      toast?.(
        showers ? '下小雨啦，挤一挤，刚好一把伞。' : '雨停啦，出来踩水坑！',
      )
    })
  }
  onScreen = true
  observer?.observe(art)
  updateSky()
  motion()
}

// One clock for the whole application. Sleep while the app is in the background.
function tick() {
  clearTimeout(clock)
  if (!document.hidden) {
    updateSky()
    clock = setTimeout(tick, 60010 - (Date.now() % 60000))
  }
  motion()
}
if (calm.addEventListener) calm.addEventListener('change', motion)
else calm.addListener(motion)
document.addEventListener('visibilitychange', tick)
window.addEventListener('pageshow', tick)
window.addEventListener('focus', tick)
tick()
