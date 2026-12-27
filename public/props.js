import {
  PI,
  tau,
  random,
  v,
  put,
  group,
  box,
  ball,
  rod,
  tube,
  ring,
  cable,
  canvas,
  panel,
  shadow,
  halo,
  paint,
  rect,
} from './art.js'
export const ink = '#272439',
  metal = '#393851',
  gold = '#e09e58',
  oak = '#bb754c',
  walnut = '#74402f',
  cream = '#ffe2b7',
  teal = '#42958a'
const rng = random(327)
export function plant(g, x, y, z, s = 1, pot = cream, type = 0) {
  const a = group(g, x, y, z, rng() * tau)
  a.scale.setScalar(s)
  shadow(a, 0, 0, 0, 0.96, 0.82)
  tube(a, pot, 0, 0.204, 0, 0.29, 0.408, 0.204, 20)
  tube(a, pot, 0, 0.391, 0, 0.31, 0.075, 0.31, 20)
  tube(a, '#392637', 0, 0.43, 0, 0.275, 0.02)
  tube(a, gold, 0, 0.073, 0, 0.23, 0.034)
  const colors = type
    ? ['#409277', '#9fcb64', '#76af64', '#428156']
    : ['#318175', '#4caa82', '#629d64', '#21685b']
  for (let i = 0; i < 13; i++) {
    const angle = i * 2.4,
      radial = 0.105 + (i / 13) * 0.46,
      high = 0.83 + rng() * 0.39 - i / 22
    const end = v(radial * Math.cos(angle), 0.4 + high, radial * Math.sin(angle))
    if (type) end.y = 0.52 + high * 0.53
    const base = v(0.05 * Math.cos(angle), 0.42, 0.05 * Math.sin(angle)),
      mid = base.clone().lerp(end, 0.55)
    rod(a, colors[0], base, mid, 0.014)
    const blade = ball(
      a,
      colors[i % 4],
      mid.x,
      mid.y,
      mid.z,
      type ? 0.26 : 0.202,
      end.distanceTo(base) * 0.95,
      0.092,
      9,
    )
    blade.quaternion.setFromUnitVectors(v(0, 1, 0), end.clone().sub(base).normalize())
    blade.rotateY(-angle + 0.5)
  }
  return a
}
export function hanging(g, x, y, z, s = 1) {
  const a = group(g, x, y, z)
  a.scale.setScalar(s)
  tube(a, '#bf7a52', 0, 0, 0, 0.25, 0.33, 0.19)
  for (let i = -1; i <= 1; i += 2) rod(a, '#b98b5e', v(i * 0.22, 0.11, 0), v(0, 1, 0), 0.012)
  for (let j = 0; j < 8; j++) {
    let x = (rng() - 0.5) * 0.65,
      z = rng() * 0.39
    for (let k = 0; k < 3 + 8 * rng(); k++) {
      const y = 0.18 - k * 0.131
      ball(a, k % 3 === 1 ? '#60ac77' : '#337c62', x, y, z, 0.22, 0.24, 0.16, 8).rotation.z =
        k % 2 ? -0.6 : 0.6
      x += 0.047 * Math.sin(k + j)
    }
  }
}
export function books(g, x, y, z, n, scale = 1) {
  const a = group(g, x, y, z)
  a.scale.setScalar(scale)
  let dx = 0
  for (let i = 0; i < n; i++) {
    const col = ['#d47749', '#5d8591', '#e9bb78', '#b04840', '#4d5471', '#ffa565', '#648972'][
      Math.floor(rng() * 7)
    ]
    const w = 0.072 + rng() * 0.075,
      h = 0.33 + rng() * 0.19
    const b = group(a, dx + w * 0.5, 0, 0)
    box(b, col, 0, h / 2, 0, w, h, 0.31, 0.014)
    box(b, '#e1c797', 0, h * 0.76, 0.156, w * 0.8, 0.015, 0.008)
    box(b, '#e1c797', 0, h * 0.18, 0.156, w * 0.8, 0.02, 0.008)
    if (i === n - 1) b.rotation.z = -0.28
    dx += w + 0.012
  }
}
export function mug(g, x, y, z, color = cream) {
  const a = group(g, x, y, z, -0.25)
  shadow(a, 0, 0, 0, 0.43, 0.34, 0.6)
  tube(a, color, 0, 0.115, 0, 0.111, 0.222, 0.098, 24)
  tube(a, '#391f1b', 0, 0.224, 0, 0.098, 0.005, 0.098, 24)
  ring(a, color, 0.111, 0.126, 0, 0.068, 0.02)
  ring(a, color, 0, 0.225, 0, 0.105, 0.008).rotation.x = PI / 2
  return a
}
export function lightStand(g, x, y, z, scale = 1) {
  const a = group(g, x, y, z)
  a.scale.setScalar(scale)
  shadow(a, 0, 0, 0, 0.64, 0.58, 0.68)
  tube(a, ink, 0, 0.028, 0, 0.158, 0.055, 0.184)
  tube(a, gold, 0, 0.254, 0, 0.022, 0.48)
  tube(a, '!#ffb05d', 0, 0.53, 0, 0.136, 0.252, 0.252, 24)
  tube(a, '!#ffe4a2', 0, 0.408, 0, 0.255, 0.024, 0.255, 24)
  halo(a, '#ff8d3a', 0, 0.48, 0.21, 1.55, 0.54)
}
export function pendant(g, x, y, z, size) {
  const a = group(g, x, y, z)
  a.scale.setScalar(size)
  tube(a, ink, 0, 1.16, 0, 0.014, 2.4)
  tube(a, gold, 0, 0.21, 0, 0.069, 0.19)
  tube(a, ink, 0, 0.06, 0, 0.144, 0.244, 0.39, 24)
  tube(a, '!#ffbd68', 0, -0.065, 0, 0.39, 0.032, 0.39, 24)
  ball(a, '!#ffecaf', 0, -0.074, 0, 0.41, 0.228, 0.41)
  halo(a, '#ff973e', 0, -0.16, 0.07, 2, 0.74)
}
export function rug(g, x, z, w, d, dark = '#2b344e', trim = '#cc765b') {
  const map = canvas(1536, 768, (c, W, H) => {
    rect(c, 0, 0, W, H, 42, dark)
    for (let k = 0; k < 3; k++) {
      c.beginPath()
      c.strokeStyle = trim
      c.lineWidth = [4, 1.5, 2][k]
      let a = [17, 25, 69][k]
      c.roundRect(a, a, W - a * 2, H - a * 2, 33 - k * 8)
      c.stroke()
    }
    c.globalAlpha = 0.5
    for (let i = 0; i < 42; i++)
      for (let j = 0; j < 21; j++) {
        const x = i * 36 + 27,
          y = j * 36 + 24
        if (x < 38 || y < 36 || x > W - 38 || y > H - 36) continue
        if (j === 1 || j === 19 || i === 1 || i === 40) {
          c.save()
          c.translate(x, y - 4)
          c.rotate(PI / 4)
          c.strokeRect(-7, -7, 14, 14)
          c.restore()
        } else {
          c.fillStyle = trim
          c.fillRect(x, y, 2, 2)
        }
      }
    c.globalAlpha = 0.052
    for (let k = 0; k < H; k += 2) {
      c.fillStyle = k % 4 ? '#fff' : '#000'
      c.fillRect(0, k, W, 1)
    }
  })
  const a = panel(g, map, x, 0.012, z, w, d, true, true)
  a.rotation.x = -PI / 2
  a.material.alphaTest = 0.5
  a.material.transparent = false
  return a
}
export function picture(g, x, y, z, w, h, kind = 0) {
  box(g, '#443145', x, y, z, w + 0.09, h + 0.09, 0.078, 0.025)
  const map = canvas(460, 560, (c, W, H) => {
    c.fillStyle = '#fff2d2'
    c.fillRect(0, 0, W, H)
    c.save()
    c.beginPath()
    c.rect(24, 24, W - 48, H - 48)
    c.clip()
    c.fillStyle = kind ? '#484673' : '#ff995c'
    c.fillRect(20, 20, W, H)
    c.fillStyle = kind ? '#fec07b' : '#fff3c2'
    c.beginPath()
    c.arc(W * 0.54, 181, 98, 0, tau)
    c.fill()
    const cols = kind
      ? ['#cc83ad', '#a2537b', '#642e63', '#352653']
      : ['#fa6e3a', '#ca4748', '#5c365c', '#252745']
    for (let j = 0; j < 4; j++) {
      c.fillStyle = cols[j]
      c.beginPath()
      c.moveTo(0, H)
      for (let a = 0; a <= W + 10; a += 6)
        c.lineTo(a, 235 + 54 * j + Math.sin(a / 64 + j * 1.2) * 68 + Math.sin(a / 39 + j) * 23)
      c.lineTo(W, H)
      c.fill()
    }
    c.restore()
  })
  panel(g, map, x, y, z + 0.041, w, h, true)
}
