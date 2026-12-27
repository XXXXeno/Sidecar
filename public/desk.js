import {
  PI,
  tau,
  group,
  box,
  ball,
  rod,
  tube,
  ring,
  cable,
  v,
  shadow,
  halo,
  paint,
  canvas,
  panel,
  rect,
  textFit,
  random,
  batch,
  live,
  lamp,
} from './art.js'
import { ink, metal, gold, oak, walnut, cream, teal, plant, mug, books, lightStand } from './props.js'
import { action } from './model.js'
import { robot, styles } from './robot.js'
const black = '#181928'
function chair(g, style) {
  const a = group(g)
  shadow(a, 0, 0.016, 0, 1.73, 1.56, 0.79)
  for (let i = 0; i < 5; i++) {
    const leg = group(a, 0, 0, 0, (2 * PI * i) / 5)
    box(leg, ink, 0, 0.157, 0.233, 0.084, 0.055, 0.518, 0.024).rotation.x = 0.14
    tube(leg, black, 0, 0.081, 0.472, 0.066, 0.083).rotation.z = PI / 2
  }
  tube(a, metal, 0, 0.385, 0, 0.069, 0.41)
  tube(a, ink, 0, 0.55, 0, 0.11, 0.21)
  box(a, style.dark, 0, 0.687, 0, 0.969, 0.215, 0.88, 0.103, 3)
  box(a, ink, 0, 1.13, -0.345, 1.013, 1.26, 0.23, 0.11, 3).rotation.x = -0.16
  box(a, style.dark, 0, 1.12, -0.27, 0.947, 1.166, 0.219, 0.109, 3).rotation.x = -0.16
  for (const i of [-1, 1]) {
    box(a, ink, 0.513 * i, 0.771, -0.05, 0.056, 0.359, 0.093, 0.026)
    box(a, metal, 0.518 * i, 0.934, -0.03, 0.117, 0.077, 0.506, 0.032)
  }
}
function keyboard(g, style) {
  const a = group(g, 0, 1.024, 0.849)
  box(a, ink, 0, -0.014, 0, 0.948, 0.054, 0.37, 0.021)
  for (let k = 0; k < 4; k++)
    for (let j = 0; j < 12; j++) {
      if (k === 3 && j > 2 && j < 9) continue
      box(
        a,
        (j === 0 && k === 0) || (j === 11 && k === 2) ? style.shell : (j + k) % 3 ? '#f8dcbc' : '#ac9aa7',
        (j - 5.5) * 0.073,
        0.026,
        (k - 1.5) * 0.076,
        0.063,
        0.044,
        0.069,
        0.007,
      )
    }
  box(a, style.shell, 0, 0.027, 0.115, 0.425, 0.042, 0.07, 0.008)
}
function monitor(g, sign, style, k) {
  const a = group(g, sign * 0.986, 1, 0.958, -sign * 0.19)
  shadow(a, 0, 0, 0, 1.076, 0.61)
  box(a, ink, 0, 0.026, 0, 0.473, 0.055, 0.338, 0.027)
  box(a, metal, 0, 0.23, -0.047, 0.093, 0.45, 0.085, 0.021)
  box(a, black, 0, 0.548, 0, 1.018, 0.717, 0.098, 0.047, 3)
  box(a, '#474459', 0, 0.55, 0.045, 0.969, 0.666, 0.02, 0.009)
  box(a, '!' + style.glow, 0, 0.219, 0.055, 0.134, 0.012, 0.005)
  const screen = canvas(640, 411)
  panel(a, screen, 0, 0.558, 0.057, 0.933, 0.603)
  panel(a, screen, 0, 0.558, -0.052, 0.933, 0.603).rotation.y = PI
  const glow = halo(a, style.glow, 0, 0.54, 0.38, 1.26, 0.08)
  const c = screen.image.getContext('2d')
  let lastKey = ''
  return (t, worker, mode, at) => {
    const active = !['off', 'idle', 'quiet'].includes(mode)
    const e = worker?.events.at(-1)
    const key = [
      worker?.id,
      worker?.label,
      e?.t,
      e?.file,
      worker?.masked,
      worker?.calls,
      mode,
      active ? Math.floor(t * 1.83) : Math.floor(at / 60000),
    ].join()
    if (lastKey === key) return
    lastKey = key
    const col = mode === 'input' ? '#ffcc72' : mode === 'error' ? '#ff8875' : style.glow
    glow.material.color.set(col)
    glow.material.opacity = active ? 0.14 : 0.045
    const gr = c.createLinearGradient(0, 0, 640, 411)
    gr.addColorStop(0, '#2b2947')
    gr.addColorStop(1, '#12162d')
    c.fillStyle = gr
    c.fillRect(0, 0, 640, 411)
    c.fillStyle = '#383752'
    c.fillRect(0, 0, 640, 52)
    for (let i = 0; i < 3; i++) {
      c.fillStyle = ['#ff876b', '#ffc663', '#61d4b7'][i]
      c.beginPath()
      c.arc(26 + i * 31, 27, 8, 0, tau)
      c.fill()
    }
    c.font = 'bold 24px monospace'
    c.fillStyle = '#e4daff'
    textFit(c, worker ? worker.model || 'claude code' : 'standby', 138, 35, 465)
    if (!active && k && worker && worker.events.length) {
      const calls = worker.events.filter((e) => e.kind === 'call' || (e.kind === 'question' && e.tool))
      const bins = Array(18).fill(0)
      const start = worker.events[0].t,
        span = Math.max(1, worker.last - start)
      for (const event of calls) bins[Math.min(17, Math.floor(((event.t - start) / span) * 18))]++
      const peak = Math.max(...bins, 1)
      c.font = 'bold 54px monospace'
      c.fillStyle = col
      textFit(c, worker.calls + (worker.calls === 1 ? ' tool call' : ' tool calls'), 32, 131, 580)
      for (let i = 0; i < bins.length; i++) {
        const h = 6 + Math.round((bins[i] / peak) * 107)
        rect(c, 33 + 32 * i, 272 - h, 22, h, 5, bins[i] ? col : '#535571')
      }
      c.font = 'bold 27px monospace'
      c.fillStyle = '#dedbee'
      textFit(
        c,
        worker.commands + ' commands  ·  ' + worker.errors + (worker.errors === 1 ? ' error' : ' errors'),
        32,
        328,
        583,
      )
    } else if (!active) {
      const date = new Date(at)
      c.textAlign = 'center'
      c.fillStyle = col
      c.font = 'bold 103px monospace'
      c.fillText(
        worker
          ? date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
          : '—',
        320,
        209,
      )
      c.font = 'bold 32px monospace'
      c.fillStyle = '#dedbee'
      textFit(c, worker?.label || 'Desk open', 320, 279, 556)
      c.textAlign = 'left'
    } else {
      c.font = 'bold 43px monospace'
      c.fillStyle = col
      textFit(c, '> ' + (worker?.label || 'Working'), 32, 125, 581)
      c.font = 'bold 34px monospace'
      c.fillStyle = '#fff0dc'
      textFit(c, e?.file || e?.tool || worker?.role || 'Session', 34, 185, 570)
      if (Math.floor(t * 1.83) % 2 === 0)
        rect(
          c,
          34 + Math.min(545, c.measureText(e?.file || e?.tool || worker?.role || 'Session').width) + 6,
          158,
          15,
          32,
          1,
          col,
        )
      c.font = 'bold 26px monospace'
      const recent = worker.events.slice(-4, -1).reverse()
      for (const [i, entry] of recent.entries()) {
        c.fillStyle = entry.kind === 'error' ? '#ff9e8c' : entry.kind === 'ok' ? '#8deace' : '#9a98bd'
        const sub = [action(entry, worker.agent), entry.file].filter(Boolean).join(' ')
        textFit(c, '› ' + sub, 35, 243 + i * 38, 570)
      }
    }
    rect(c, 0, 362, 640, 49, 0, col)
    c.fillStyle = black
    c.font = 'bold 26px monospace'
    c.fillText('●  ' + (worker?.name || 'Sidecar'), 25, 396)
    c.textAlign = 'right'
    c.fillText(
      worker ? worker.files.length + (worker.files.length === 1 ? ' file' : ' files') : '—',
      613,
      396,
    )
    c.textAlign = 'left'
    screen.needsUpdate = true
  }
}
function tower(g, x, style) {
  const a = group(g, x, 0, 0.968)
  box(a, ink, 0, 0.458, 0, 0.504, 0.841, 0.727, 0.056, 2)
  box(a, black, 0, 0.458, 0.358, 0.432, 0.72, 0.034, 0.017)
  for (let y of [0.296, 0.593]) {
    ring(a, style.dark, 0, y, 0.38, 0.117, 0.022)
    ring(a, '!' + style.glow, 0, y, 0.387, 0.117, 0.011)
    tube(a, metal, 0, y, 0.386, 0.047, 0.018).rotation.x = PI / 2
    halo(a, style.glow, 0, y, 0.396, 0.39, 0.13)
  }
  box(a, '!' + style.glow, 0.144, 0.778, 0.38, 0.079, 0.017, 0.009)
  shadow(a, 0, 0.014, 0, 1, 0.98)
}
export function makeDesk(scene, k, x, z, rot) {
  const g = group(scene, x, 0, z, rot),
    style = styles[k]
  const sign = k === 1 ? -1 : 1
  chair(g, style)
  const bot = robot(g, k)
  shadow(g, 0, 0.015, 0.8, 3.9, 2.78, 0.7)
  const d = group(g, 0, 0, 0.912)
  box(d, walnut, 0, 0.92, 0, 2.849, 0.101, 1.075, 0.045, 2)
  box(d, '#d68b58', 0, 0.97, 0, 2.88, 0.058, 1.091, 0.029, 3)
  box(d, ink, 0, 0.834, -0.408, 2.58, 0.16, 0.096, 0.019)
  for (let i of [-1, 1]) {
    const a = group(d, i * 1.27, 0, 0)
    for (let j of [-1, 1]) {
      box(a, ink, 0, 0.49, j * 0.398, 0.1, 0.824, 0.103, 0.023)
      box(a, gold, 0, 0.114, j * 0.398, 0.105, 0.079, 0.108, 0.018)
      shadow(a, 0, 0.016, j * 0.398, 0.544, 0.49, 0.68)
    }
    box(a, ink, 0, 0.081, 0, 0.123, 0.083, 1.021, 0.039)
    box(a, metal, 0, 0.879, 0, 0.152, 0.079, 1, 0.029)
  }
  box(d, metal, 0, 0.668, -0.381, 2.36, 0.421, 0.071, 0.032)
  for (let j = -3; j <= 3; j++) box(d, black, j * 0.16, 0.66, -0.336, 0.071, 0.164, 0.018, 0.009)
  box(d, '!' + style.glow, 0, 0.902, 0.539, 2.56, 0.014, 0.012)
  box(d, ink, 0, 1.004, 0, 1.365, 0.012, 0.701, 0.006)
  keyboard(g, style)
  ball(g, cream, -sign * 0.559, 1.065, 0.861, 0.139, 0.092, 0.23)
  const screen = monitor(g, sign, style, k)
  tower(g, sign * 0.887, style)
  const cup = mug(g, -sign * 0.87, 1.011, 1.046, k === 1 ? cream : style.shell)
  for (let j of [-1, 1]) ball(cup, ink, j * 0.034, 0.131, 0.105, 0.022, 0.034, 0.016)
  if (k === 0) {
    lightStand(g, -1.207, 1, 0.665, 1.05)
    lamp(g, '#ffab5c', -1.197, 1.43, 0.83, 0.87, 1.78)
    for (let i = 0; i < 2; i++)
      box(g, i ? teal : cream, -1.153, 1.032 + i * 0.062, 1.158, 0.43, 0.061, 0.312, 0.01).rotation.y =
        i * 0.16
  } else {
    plant(g, -sign * 1.208, 1.003, 0.84, 0.45, cream, 1)
    box(
      g,
      k === 1 ? cream : style.shell,
      -sign * 0.935,
      1.016,
      1.297,
      0.435,
      0.029,
      0.179,
      0.012,
    ).rotation.y = 0.052
  }
  const steam = []
  for (let i = 0; i < 3; i++) {
    const s = live(
      cable(
        cup,
        '!#fff4dc',
        [
          [0, 0, 0],
          [0.026, 0.049, 0],
          [0, 0.105, 0],
          [-0.014, 0.149, 0],
        ],
        0.008,
      ),
    )
    s.material = s.material.clone()
    s.material.transparent = true
    s.material.depthWrite = false
    steam.push(s)
  }
  const hit = live(box(g, ink, 0, 1.147, 0.308, 2.69, 2.253, 1.86))
  hit.material = hit.material.clone()
  hit.material.visible = false
  hit.castShadow = false
  batch(g)
  const over = group(g, 0, 2.478, 0.017)
  function animate(t, dt, worker, hover, at) {
    const mode = worker?.mode || 'off'
    bot.root.visible = !!worker
    if (worker) bot.animate(t, dt, mode, hover, sign, bot.root.parent !== g)
    screen(t, worker, mode, at)
    steam.forEach((s, j) => {
      const f = (t * 0.5 + j / 3 + k * 0.18) % 1
      s.position.set(0.047 * Math.sin(t * 3 + j), 0.224 + f * 0.32, 0.017)
      s.material.opacity = 0.32 * Math.sin(f * PI)
      s.scale.y = 0.51 + f * 0.43
    })
  }
  return { g, hit, animate, over, bot }
}
