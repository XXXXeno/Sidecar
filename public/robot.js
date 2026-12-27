import {
  PI,
  tau,
  clamp,
  v,
  group,
  box,
  ball,
  rod,
  tube,
  ring,
  cable,
  shadow,
  halo,
  batch,
  live,
  paint,
  mix,
} from './art.js'
import { ink, metal, gold, cream, teal } from './props.js'
export const styles = [
  { shell: '#ff7838', dark: '#b84621', glow: '#ff9e69', eye: '#ffe090', name: 'Claude' },
  { shell: '#3bccbd', dark: '#206775', glow: '#67f3db', eye: '#7affef', name: 'Scout' },
  { shell: '#9986f8', dark: '#5848a5', glow: '#bfa5ff', eye: '#cbb5ff', name: 'Pixel' },
  { shell: '#e56f83', dark: '#932d52', glow: '#ff93b0', eye: '#ffbcb3', name: 'Pip' },
  { shell: '#f7bd3b', dark: '#b4611c', glow: '#ffd364', eye: '#ffe982', name: 'Zip' },
]
const ivory = '#fff0d5',
  plastic = '#22203a',
  rubber = '#17172c'
function badge(g, x, y, z, size, col) {
  const a = group(g, x, y, z)
  for (let j = 0; j < 6; j++)
    box(a, col, 0, 0, 0, size * 0.127, size, 0.011, 0.005).rotation.z = (PI * j) / 6
}
function headset(g, k, style) {
  const { shell, dark, glow } = style
  for (let i of [-1, 1]) {
    const side = group(g, i * 0.51, 0, 0, (i * PI) / 2)
    for (const [z, r, d, c] of [
      [0, 0.232, 0.117, plastic],
      [0.07, 0.206, 0.098, ivory],
      [0.117, 0.157, 0.039, dark],
      [0.133, 0.127, 0.035, shell],
    ]) {
      tube(side, c, 0, 0, z, r, d, r, 32).rotation.x = PI / 2
    }
    ring(side, '!' + glow, 0, 0, 0.156, 0.101, 0.009)
    if (k === 0) badge(side, 0, 0, 0.164, 0.122, ivory)
    else
      for (let n = -1; n <= 1; n++)
        box(side, ivory, n * 0.035, 0, 0.16, 0.017, n ? 0.058 : 0.109, 0.014, 0.006)
    if (k === 0 || k === 2) {
      box(g, ivory, i * 0.496, 0.155, -0.033, 0.081, 0.29, 0.107, 0.035, 2).rotation.z = i * 0.05
      box(g, dark, i * 0.518, 0.253, -0.033, 0.063, 0.13, 0.094, 0.024)
    }
  }
  if (k === 1 || k === 4) {
    // Little radio fins.
    for (let i of [-1, 1]) {
      const ear = group(g, i * 0.352, 0.347, -0.036)
      ear.rotation.z = -i * 0.37
      box(ear, dark, 0, 0.066, 0, 0.147, 0.255, 0.116, 0.052, 3)
      box(ear, '!' + glow, 0, 0.081, 0.06, 0.075, 0.129, 0.012, 0.005)
    }
  } else {
    const ant = group(g, k === 0 ? 0 : 0.26, 0.372, -0.076)
    ant.rotation.z = k === 0 ? -0.14 : -0.31
    tube(ant, plastic, 0, 0.091, 0, 0.025, 0.181)
    tube(ant, dark, 0, 0.023, 0, 0.066, 0.075, 0.068)
    ball(ant, '!' + glow, 0, 0.2, 0, 0.125, 0.125, 0.125, 20)
    halo(ant, glow, 0, 0.205, 0.025, 0.34, 0.48)
  }
  if (k === 2) {
    cable(
      g,
      ivory,
      [
        [0.551, -0.04, 0.136],
        [0.526, -0.213, 0.384],
        [0.331, -0.217, 0.481],
      ],
      0.018,
    )
    ball(g, plastic, 0.3, -0.217, 0.48, 0.148, 0.08, 0.075, 16)
  }
}
function face(head, k, style) {
  const { shell, dark, eye } = style
  const base = paint(shell, 0.44)
  box(head, base, 0, 0, 0, 1.062, 0.819, 0.743, 0.235, 5)
  box(head, dark, 0, -0.007, 0.22, 0.989, 0.721, 0.383, 0.182, 5)
  box(head, ivory, 0, 0.005, 0.244, 0.982, 0.719, 0.379, 0.18, 5)
  box(head, paint('#0f1323', 0.24, 0.13), 0, 0.002, 0.325, 0.904, 0.608, 0.258, 0.128, 6)
  box(head, '!#293044', -0.218, 0.238, 0.437, 0.26, 0.017, 0.023, 0.008).rotation.z = 0.025
  ball(head, '!#53637b', -0.33, 0.207, 0.434, 0.049, 0.032, 0.02)
  for (let i of [-1, 1]) {
    for (let j = 0; j < 3; j++)
      box(head, dark, i * (0.219 + j * 0.046), -0.349, 0.329, 0.019, 0.054, 0.015, 0.005).rotation.x =
        0.63
    for (let j of [-1, 1])
      box(
        head,
        k === 1 ? '!#5badbb' : '!#e38877',
        0.301 * i + 0.016 * j,
        -0.109,
        0.445,
        0.016,
        0.047,
        0.011,
        0.005,
      ).rotation.z = -0.38
  }
  const eyes = [],
    closed = []
  for (let i of [-1, 1]) {
    const eyeRoot = live(group(head, i * 0.179, 0.025, 0.459))
    box(eyeRoot, '!' + eye, 0, 0, 0, 0.082, 0.177, 0.054, 0.027, 3)
    box(eyeRoot, '!' + eye, 0, 0, 0, 0.076, 0.196, 0.036, 0.018, 2)
    ball(eyeRoot, '!#fff9e6', -0.009, 0.05, 0.028, 0.034, 0.046, 0.01)
    halo(eyeRoot, eye, 0, 0, 0.011, 0.255, 0.27)
    eyes.push(eyeRoot)
    closed.push(
      live(
        cable(
          head,
          '!' + eye,
          [
            [i * 0.103, 0.014, 0.46],
            [i * 0.177, -0.016, 0.462],
            [i * 0.249, 0.014, 0.46],
          ],
          0.014,
          8,
        ),
      ),
    )
  }
  const smile = live(
    cable(
      head,
      '!' + eye,
      [
        [-0.057, -0.081, 0.46],
        [0, -0.107, 0.462],
        [0.057, -0.081, 0.46],
      ],
      0.012,
      10,
    ),
  )
  const worry = live(ball(head, '!' + eye, 0, -0.106, 0.46, 0.052, 0.062, 0.021))
  headset(head, k, style)
  return (t, open, sleep, focus, wave, alert) => {
    const dx = 0.026 * Math.sin(1.46 * t + k * 2) - focus * 0.044 + wave * 0.023
    for (let i = 0; i < 2; i++) {
      eyes[i].scale.y = open * (alert ? 1.19 : 1)
      eyes[i].position.x = (i ? 1 : -1) * 0.179 + dx
      eyes[i].visible = !sleep
      closed[i].visible = sleep
    }
    smile.visible = !alert
    worry.visible = alert
  }
}
export function robot(parent, k, style = styles[k]) {
  const root = live(group(parent))
  const { shell, dark, glow } = style
  const body = group(root, 0, 0.948, 0),
    head = live(group(body, 0, 0.789, 0))
  const updateFace = face(head, k, style)
  box(body, dark, 0, 0.176, 0, 0.636, 0.661, 0.529, 0.166, 3)
  box(body, shell, 0, 0.205, 0.024, 0.634, 0.61, 0.533, 0.179, 3)
  box(body, ivory, 0, 0.196, 0.225, 0.492, 0.435, 0.185, 0.092, 3)
  tube(body, plastic, 0, 0.482, 0, 0.195, 0.122)
  tube(body, dark, 0, 0.423, 0, 0.253, 0.075)
  box(body, plastic, 0, 0.258, 0.321, 0.21, 0.091, 0.03, 0.015)
  for (let j = -1; j <= 1; j++)
    box(body, j ? '!' + glow : ivory, 0.055 * j, 0.257, 0.34, 0.039, 0.045, 0.015, 0.007)
  const arms = []
  for (let i of [-1, 1]) {
    const hip = group(root, 0.203 * i, 0.836, 0.074)
    box(hip, plastic, 0, -0.04, 0.2, 0.268, 0.269, 0.53, 0.115, 2)
    ball(hip, dark, 0, -0.051, 0.423, 0.28)
    box(hip, metal, 0, -0.256, 0.456, 0.214, 0.448, 0.187, 0.079, 2).rotation.x = -0.2
    box(hip, ivory, 0, -0.483, 0.579, 0.31, 0.246, 0.411, 0.115, 3)
    box(hip, dark, 0, -0.571, 0.58, 0.316, 0.092, 0.423, 0.044, 2)
    ball(body, ivory, 0.316 * i, 0.292, 0.032, 0.24, 0.228, 0.23, 16)
    const shoulder = v(0.345 * i, 0.289, 0.057),
      elbow = v(0.441 * i, 0.126, 0.244)
    rod(body, plastic, shoulder, elbow, 0.094, 0.088)
    ball(body, dark, elbow.x, elbow.y, elbow.z, 0.213)
    const limb = live(rod(body, shell, elbow, v(0.29 * i, 0.19, 0.63), 0.085, 0.09, 16))
    const hand = live(group(body))
    box(hand, ivory, 0, 0, 0, 0.21, 0.127, 0.179, 0.056, 3)
    for (let j = -1; j <= 1; j++)
      box(hand, ivory, j * 0.066, -0.035, 0.078, 0.059, 0.105, 0.125, 0.027, 2).rotation.x = 0.38
    ball(hand, ivory, -0.092 * i, -0.014, 0.022, 0.094, 0.085, 0.124)
    arms.push({ i, elbow, hand, limb })
    batch(hand)
  }
  batch(head)
  batch(root)
  let energy = 0,
    sleep = 0,
    look = 0,
    waved = false,
    waveTime = -10
  const wrist = v(),
    axis = v(0, 1, 0),
    direction = v()
  function animate(t, dt, mode, hover, side = 1, resting = false) {
    const active = ['work', 'read', 'command', 'think', 'talk'].includes(mode)
    const alert = ['input', 'error'].includes(mode)
    const f = 1 - Math.exp(-dt * 4.2)
    const q = t + k * 2.184
    if (hover && !waved) waveTime = t
    waved = hover
    const greeting = hover && t - waveTime < 1.63 && t > 0
    const rest = !active && !alert && !greeting
    const nap = rest && Math.sin(q * 0.224 + k * 2) < -0.23
    energy = mix(energy, active && !greeting ? 1 : 0, f)
    sleep = mix(sleep, nap ? 1 : 0, f * 0.64)
    look = mix(look, greeting ? 1 : 0, f)
    const thinking = mode === 'think',
      reading = mode === 'read'
    const typing = energy * (reading || thinking ? 0.12 : 1)
    const wave = look * (0.94 + 0.06 * Math.sin(t * 5))
    const breath = Math.sin(q * 2.25)
    body.position.y = 0.948 + breath * 0.011 - sleep * 0.036 + alert * 0.012 * Math.sin(t * 6)
    head.rotation.x =
      0.03 +
      sleep * 0.254 +
      energy * (reading ? 0.095 : thinking ? -0.128 : 0.135) +
      breath * 0.035 -
      wave * 0.06
    head.rotation.z =
      0.033 * Math.sin(q * 1.3) +
      sleep * (k === 1 ? -0.137 : 0.133) +
      wave * 0.085 +
      alert * 0.075 * Math.sin(t * 4)
    head.rotation.y =
      side * energy * (reading ? 0.4 : 0.163) +
      (1 - look) * (0.083 * Math.sin(q * 0.782) + 0.046 * Math.sin(q * 0.312)) +
      (k === 1 ? 0.15 : k === 2 ? -0.15 : 0) * look
    const blink = Math.min(1, Math.abs((q % 4.7) - 2.2) * 11)
    updateFace(q, 0.055 + 0.945 * blink, sleep > 0.49, reading ? 1 : 0, wave, alert)
    for (const { i, elbow, hand, limb } of arms) {
      const tap = Math.max(0, Math.sin(q * 15 + i * 1.7) + 0.24 * Math.cos(q * 25)) * typing
      const raise = i === -side ? wave : 0
      wrist.set(
        i * (0.231 + 0.027 * Math.sin(q * 3.52 + i) * typing) +
          i * raise * (0.459 + Math.sin(t * 7.55) * 0.093),
        0.188 + 0.055 * tap + 0.006 * breath + raise * 0.413,
        0.765 + 0.039 * typing * Math.sin(q * 3.37 + i) - raise * 0.266,
      )
      if (resting && !raise) wrist.set(0.21 * i, 0.086 + 0.014 * breath, 0.456)
      hand.position.copy(wrist)
      hand.rotation.set(0.06 - raise * 1.31, -i * 0.13, raise * Math.sin(t * 7.55) * 0.41)
      limb.position.copy(elbow).lerp(wrist, 0.5)
      limb.scale.y = elbow.distanceTo(wrist)
      limb.quaternion.setFromUnitVectors(axis, direction.subVectors(wrist, elbow).normalize())
    }
  }
  return { root, animate }
}
