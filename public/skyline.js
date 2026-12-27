import * as T from './vendor/three.module.min.js'
import { canvas, group, panel, box, ball, halo, PI, random, tau, smooth, clamp } from './art.js'
function daylight(hour) {
  return smooth(5, 8, hour) * (1 - smooth(17.5, 20.5, hour))
}
const color = (a, b, t) => '#' + new T.Color(a).lerp(new T.Color(b), t).getHexString()
function paintSky(c, w, h, hour) {
  const day = daylight(hour),
    twilight = Math.sin(day * PI),
    rand = random(149)
  const gradient = c.createLinearGradient(0, 200, 0, 948)
  ;[
    [0, '#090e2d', '#558add'],
    [0.4, '#151a50', '#76b7fc'],
    [0.68, '#444894', '#ffd5af'],
    [0.87, '#925c95', '#ffb581'],
    [1, '#fb9488', '#ffd2b3'],
  ].forEach(([a, b, d]) => {
    gradient.addColorStop(a, color(color(b, d, day), '#fc7857', twilight * a * 0.56))
  })
  c.fillStyle = gradient
  c.fillRect(0, 0, w, h)
  c.globalAlpha = (1 - day) * 0.85
  for (let k = 0; k < 1800; k++) {
    let x = rand() * w,
      y = rand() * 820,
      r = rand() ** 3 * 1.6 + 0.3
    c.fillStyle = k % 2 ? '#fffbd8' : '#cde3ff'
    c.fillRect(x, y, r, r)
    if (k % 29 === 0) {
      c.fillRect(x - 3, y, 7, 0.8)
      c.fillRect(x, y - 3, 0.8, 7)
    }
  }
  c.globalAlpha = 1
  function glow(x, y, r, col) {
    const grad = c.createRadialGradient(x, y, 0, x, y, r)
    grad.addColorStop(0, col)
    grad.addColorStop(1, 'transparent')
    c.fillStyle = grad
    c.fillRect(x - r, y - r, r * 2, r * 2)
  }
  const x = w * 0.569,
    y = 626 + twilight * 98,
    r = day > 0.5 ? 65 : 47
  glow(x, y, r * 7, 'rgba(255,192,174,.27)')
  glow(x, y, r * 2, 'rgba(255,233,173,.44)')
  c.beginPath()
  c.arc(x, y, r, 0, tau)
  c.fillStyle = '#fff3cf'
  c.fill()
  if (day < 0.5) {
    c.fillStyle = '#fbe6c3'
    for (let [dx, dy, r] of [
      [-15, -20, 6],
      [10, 23, 10],
      [17, 1, 4],
      [-25, -6, 3],
    ]) {
      c.beginPath()
      c.arc(x + dx, y + dy, r, 0, tau)
      c.fill()
    }
  }
  for (let k = 0; k < 55; k++) {
    const left = rand() * w,
      top = 475 + rand() * 354,
      width = 70 + rand() * 385
    c.fillStyle = color('#9e87ce', '#fffbee', day)
    c.globalAlpha = 0.045 + rand() * 0.13 + day * 0.23
    c.beginPath()
    c.moveTo(left, top)
    for (let i = 0; i < 8; i++)
      c.lineTo(left + (width * i) / 8, top - Math.sin((PI * i) / 8) * rand() * 26)
    c.lineTo(left + width, top)
    c.fill()
    c.fillRect(left + width * 0.3, top + 5, width * 0.36, 2)
  }
  c.globalAlpha = 1
  for (let k = 0; k < 3; k++) {
    c.fillStyle = color(['#665590', '#494e85', '#373f77'][k], ['#d99da1', '#ad90a9', '#9686a3'][k], day)
    c.beginPath()
    c.moveTo(0, h)
    for (let x = 0; x <= w + 30; x += 28)
      c.lineTo(
        x,
        850 + k * 38 + Math.sin(x * 0.014 + k * 16) * 21 + Math.sin(x * 0.004 + k) * 27 - rand() * 20,
      )
    c.lineTo(w, h)
    c.fill()
  }
}
function buildings(c, w, h, hour, near) {
  const day = daylight(hour),
    rand = random(near ? 277 : 12)
  c.clearRect(0, 0, w, h)
  const layer = (k, start, height, width) => {
    const gap = k === 0 ? 8 : k === 1 ? 12 : 17
    for (let x = -10; x < w; ) {
      const cols = 3 + Math.floor(rand() * width),
        bw = gap * (cols + 1)
      let top = start - rand() ** 1.4 * height
      if (!near && x < 1815 && x + bw >= 1815 && k === 1) top = 687
      const tower = !near && top === 687
      const base = color(
        color(['#514b88', '#343469', '#1d2856'][k], ['#73629a', '#484181', '#313965'][k], rand()),
        ['#c38f9a', '#987e9c', '#796f90'][k],
        day,
      )
      c.fillStyle = base
      c.fillRect(x, top, bw, h - top)
      c.fillRect(x + bw * 0.17, top - 6, bw * 0.61, 7)
      if (rand() < 0.55 || tower) {
        const tx = x + bw * 0.52,
          sp = tower ? 100 : rand() * 31 + 12
        if (tower) {
          c.fillRect(x + 9, top - 21, bw - 18, 21)
          c.fillRect(x + 16, top - 40, bw - 32, 27)
        }
        c.fillRect(tx, top - sp, 2, sp)
        c.fillRect(tx - 7, top - sp * 0.39, 15, sp * 0.39)
        if (day < 0.65) {
          c.fillStyle = '#ff7878'
          c.fillRect(tx - 1, top - sp, 4, 4)
        }
      }
      c.fillStyle = 'rgba(11,13,42,.27)'
      c.fillRect(x + bw * 0.76, top, bw * 0.24, h - top)
      c.fillStyle = 'rgba(255,140,170,.27)'
      c.fillRect(x, top, 2, h - top)
      let type = rand(),
        lit = 0.18 + rand() * 0.42
      for (let y = top + gap; y < h; y += gap * 1.22) {
        if (type < 0.2) {
          c.fillStyle = rand() > 0.8 ? '#fcaf85' : '#7985c8'
          c.globalAlpha = 0.8 - day * 0.6
          c.fillRect(x + 4, y, bw * 0.69, 3)
        } else
          for (let j = 1; j <= cols; j++) {
            if (rand() > lit) continue
            c.fillStyle =
              rand() < (type > 0.68 ? 0.28 : 0.64) ? '#ffcb8b' : rand() > 0.5 ? '#a2c8ff' : '#ea9fae'
            c.globalAlpha = (0.32 + rand() * 0.68) * (1 - day * 0.7)
            c.fillRect(x + gap * j - 3, y, gap * 0.49, gap * 0.61)
          }
      }
      c.globalAlpha = 1
      if (k === 2 && rand() < 0.35) {
        c.fillStyle = rand() > 0.5 ? '#fa8c74' : '#66d9ed'
        c.fillRect(x + 4, top + 4, bw * 0.65, 3)
      }
      x += bw + Math.round(rand() * 8)
    }
  }
  if (near) layer(2, 1060, 208, 6)
  else {
    layer(0, 933, 166, 6)
    layer(1, 982, 258, 7)
  }
}
export function skyline(parent, handheld = false) {
  const scale = handheld ? 0.5 : 1
  const g = group(parent),
    sky = canvas(4096 * scale, 1536 * scale),
    far = canvas(4096 * scale, 1536 * scale),
    near = canvas(4096 * scale, 1536 * scale)
  panel(g, sky, 0, 0, -31, 96, 36)
  const layer = panel(g, far, 0, 0.9, -21, 72, 27, false, true)
  const front = panel(g, near, 0, 1.8, -11.6, 48, 18, false, true)
  layer.renderOrder = -4
  front.renderOrder = -3
  const plane = group(g)
  box(plane, '!#ffeed5', 0, 0, 0, 0.15, 0.035, 0.035)
  halo(plane, '#ffad80', 0, 0, 0, 0.5, 0.7)
  const blink = ball(plane, '!#ff7557', -0.12, 0, 0, 0.048)
  const train = group(g)
  for (let i = -3; i <= 3; i++) {
    box(train, '!#343655', i * 1.14, 0, 0, 1.12, 0.22, 0.12, 0.04)
    for (let j = -2; j <= 2; j++)
      box(train, '!#ffd584', i * 1.14 + j * 0.19, 0.02, 0.063, 0.145, 0.088, 0.01)
  }
  box(g, '!#23284c', 0, -0.31, -10, 35, 0.12, 0.32)
  for (let i = -5; i <= 5; i++) box(g, '!#23284c', i * 3, -1.36, -10, 0.25, 2, 0.25)
  let old = -1
  return (t, hour) => {
    const sun = daylight(hour)
    if (Math.abs(old - sun) > 0.025 || (sun !== old && (sun === 0 || sun === 1))) {
      old = sun
      for (const [tex, draw, nearby] of [
        [sky, paintSky],
        [far, buildings, false],
        [near, buildings, true],
      ]) {
        const c = tex.image
        const ctx = c.getContext('2d')
        ctx.setTransform(scale, 0, 0, scale, 0, 0)
        draw(ctx, 4096, 1536, hour, nearby)
        tex.needsUpdate = true
      }
    }
    plane.position.set(((t * 0.38 + 7) % 42) - 21, 3.68 + Math.sin(t * 0.07) * 0.25, -18)
    blink.visible = t % 1.8 < 0.23
    train.position.set(19 - ((t * 1.45 + 5) % 58), -0.145, -10)
    return sun
  }
}
