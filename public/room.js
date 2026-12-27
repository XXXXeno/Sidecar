import * as T from './vendor/three.module.min.js'
import {
  PI,
  tau,
  v,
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
  lamp,
  paint,
  random,
  batch,
  live,
  rect,
  textFit,
} from './art.js'
import {
  ink,
  metal,
  gold,
  oak,
  walnut,
  cream,
  teal,
  books,
  plant,
  mug,
  hanging,
  pendant,
  lightStand,
  picture,
  rug,
} from './props.js'
const rand = random(375)
function flooring(g) {
  const map = canvas(2048, 2048, (c, W, H) => {
    c.fillStyle = '#472a30'
    c.fillRect(0, 0, W, H)
    for (let j = 0; j < 32; j++)
      for (let i = -1; i < 5; i++) {
        const x = i * 512 + (j % 3) * 163,
          y = j * 64
        c.fillStyle = ['#b66d48', '#be7954', '#a96248', '#ba7453', '#b77149', '#ae6749'][
          Math.floor(rand() * 6)
        ]
        c.fillRect(x + 1, y + 1, 510, 62)
        for (let k = 0; k < 26; k++) {
          c.fillStyle = rand() < 0.4 ? '#0000000d' : '#ffffff0b'
          c.fillRect(x + rand() * 220, y + 2 + rand() * 58, rand() * 285, rand() * 1.9)
        }
      }
    const v = c.createRadialGradient(1016, 1070, 420, 1016, 1070, 1300)
    v.addColorStop(0, '#1a143100')
    v.addColorStop(1, '#1a143186')
    c.fillStyle = v
    c.fillRect(0, 0, W, H)
  })
  const a = panel(g, map, 0, 0, 2, 13.6, 13.6, true)
  a.rotation.x = -PI / 2
  rug(g, 0, 0.41, 9.85, 4.82, '#353954', '#db996d')
}
function windows(g) {
  const z = -4.58
  box(g, metal, 0, 0.394, z, 13.6, 0.79, 0.21)
  box(g, oak, 0, 0.812, z + 0.06, 13.6, 0.115, 0.48, 0.024)
  box(g, ink, 0, 0.88, z, 13.6, 0.088, 0.18)
  box(g, '!#ffb470', 0, 0.746, z + 0.139, 13.36, 0.026, 0.04)
  for (let i = -2.5; i <= 2.5; i++) {
    const x = i * 2.68
    box(g, ink, x, 3, z, 0.106, 4.38, 0.19, 0.016)
    box(g, '#474363', x - 0.06, 3, z, 0.023, 4.38, 0.101)
    box(g, walnut, x, 3, z + 0.116, 0.065, 4.38, 0.074)
  }
  box(g, ink, 0, 4.32, z, 13.46, 0.092, 0.175)
  for (let i = 0; i < 2; i++) {
    const x = i ? 3.34 : -3.34
    const curve = new T.QuadraticBezierCurve3(
      v(x - 3.34, 4.67, z + 0.35),
      v(x, 3.1, z + 0.34),
      v(x + 3.34, 4.67, z + 0.35),
    )
    const p = curve.getPoints(21)
    for (let j = 1; j < p.length; j++) {
      rod(g, '#271d32', p[j - 1], p[j], 0.014, 0.014, 5)
      const a = p[j],
        y = a.y - 0.075
      tube(g, ink, a.x, y + 0.031, a.z, 0.025, 0.082)
      ball(g, j % 4 === 0 ? '!#ff9762' : '!#ffdfa2', a.x, y - 0.056, a.z, 0.093, 0.12, 0.093, 9)
      halo(g, '#ff943c', a.x, y - 0.061, a.z + 0.04, 0.56, 0.61)
    }
  }
  for (let i of [-1, 1]) {
    hanging(g, 5 * i, 3.7, -4.06, 1.42)
    pendant(g, 4.23 * i, 3.68, -2.37, 1.12)
    plant(g, 2.6 * i, 0.873, -4.35, 0.54, i < 0 ? teal : cream)
  }
}
function shelf(g, x, y, z, w = 2.36) {
  const a = group(g, x, y, z)
  box(a, '#543441', 0, 1.5, -0.22, w, 3, 0.16, 0.03)
  for (let k = 0; k <= 4; k++) {
    const y = k * 0.725 + 0.11
    box(a, oak, 0, y, 0, w, 0.09, 0.54, 0.019)
    if (k) box(a, '!#ffa153', 0, y - 0.054, 0.154, w - 0.1, 0.018, 0.038)
  }
  for (let i of [-1, 0, 1]) box(a, walnut, (w / 2 - 0.05) * i, 1.55, 0, 0.084, 2.96, 0.517, 0.016)
  for (let k = 0; k < 4; k++) {
    let h = k * 0.725 + 0.16
    for (let i of [-1, 1]) {
      const x = w * 0.25 * i
      shadow(a, x, h, 0, 1, 0.5, 0.49)
      switch ((k * 3 + i + 4) % 5) {
        case 0:
          plant(a, x, h, 0, 0.43, gold, 1)
          break
        case 1:
          box(a, '#684e51', x, h + 0.21, 0, 0.88, 0.42, 0.435, 0.04)
          box(a, cream, x, h + 0.24, 0.222, 0.24, 0.089, 0.02, 0.01)
          box(a, ink, x, h + 0.24, 0.234, 0.13, 0.037, 0.01)
          break
        case 2:
          for (let j = 0; j < 4; j++)
            box(
              a,
              [cream, '#d67646', '#735e72', teal][j],
              x + j * 0.036,
              h + 0.054 + j * 0.11,
              0.034,
              0.58,
              0.107,
              0.39,
              0.013,
            ).rotation.y = j * 0.065
          break
        default:
          books(a, x - 0.44, h, 0.049, 6, 1.03)
      }
    }
  }
  plant(a, -0.57, 3.06, 0, 0.58, '#e89466')
  books(a, 0.07, 3.06, 0, 5, 0.83)
  return a
}
function cabin(g, x, z, width = 2.2) {
  const a = group(g, x, 0, z)
  shadow(a, 0, 0, 0, width * 1.38, 1.6, 0.76)
  box(a, walnut, 0, 0.436, 0, width, 0.76, 0.76, 0.064)
  box(a, oak, 0, 0.829, 0, width + 0.06, 0.094, 0.82, 0.029)
  for (let i of [-0.5, 0.5]) {
    box(a, '#b66641', i * width * 0.49, 0.447, 0.39, width * 0.48, 0.677, 0.052, 0.024)
    box(a, gold, i * width * 0.12, 0.59, 0.44, 0.116, 0.046, 0.052, 0.014)
  }
  return a
}
function board(g) {
  const a = group(g, 4.97, 0, -2.99, -0.51)
  shadow(a, 0, 0, 0, 3.15, 1.2)
  for (let i of [-1, 1]) {
    tube(a, ink, i * 0.86, 0.64, 0, 0.038, 1.15)
    box(a, ink, i * 0.86, 0.09, 0, 0.079, 0.07, 0.74, 0.025)
    for (let z of [-0.31, 0.31]) ball(a, metal, 0.86 * i, 0.054, z, 0.125)
  }
  box(a, oak, 0, 1.89, 0, 2.43, 1.72, 0.106, 0.05)
  const map = canvas(768, 512)
  const screen = panel(a, map, 0, 1.89, 0.056, 2.324, 1.596)
  box(a, walnut, 0, 1.067, 0.115, 2.4, 0.065, 0.178, 0.018)
  for (let i = 0; i < 3; i++)
    box(a, [ink, teal, '#df5151'][i], -0.84 + 0.31 * i, 1.13, 0.119, 0.26, 0.041, 0.049, 0.01)
  const c = map.image.getContext('2d')
  let key = ''
  function update(tasks, stats) {
    const next = JSON.stringify([tasks, stats])
    if (next === key) return
    key = next
    c.fillStyle = '#f3ddbe'
    c.fillRect(0, 0, 768, 512)
    c.fillStyle = '#382839'
    c.font = 'bold 39px Manrope, sans-serif'
    c.fillText('Project board', 37, 66)
    c.fillStyle = '#79584c'
    c.font = 'bold 22px Manrope, sans-serif'
    c.fillText(
      stats.files +
        (stats.files === 1 ? ' file' : ' files') +
        '   /   ' +
        stats.calls +
        (stats.calls === 1 ? ' call' : ' calls'),
      494,
      62,
    )
    c.fillRect(34, 88, 695, 3)
    const cols = ['#ffac62', '#ff947c', '#6fc4ac']
    ;['OPEN', 'IN PROGRESS', 'DONE'].forEach((label, i) => {
      const x = 35 + i * 237
      c.fillStyle = '#624a54'
      c.font = 'bold 21px Manrope, sans-serif'
      c.fillText(label, x, 133)
      tasks
        .filter((t) => t.status === ['pending', 'in_progress', 'completed'][i])
        .slice(0, 3)
        .forEach((task, j) => {
          c.save()
          c.translate(x + 100, 203 + j * 107)
          c.rotate((j % 2 ? 0.04 : -0.05) * (i % 2 ? -1 : 1))
          rect(c, -99, -41, 207, 92, 4, '#2a1d2a3e')
          rect(c, -103, -45, 207, 92, 4, cols[i])
          rect(c, -31, -54, 63, 20, 1, '#ffeaaa99')
          c.fillStyle = ink
          c.font = 'bold 23px Manrope, sans-serif'
          let first = task.subject || 'Task'
          if (c.measureText(first).width <= 182) c.fillText(first, -91, 9)
          else {
            let cut = first.length
            while (cut > 1 && c.measureText(first.slice(0, cut)).width > 182) cut--
            const space = first.lastIndexOf(' ', cut)
            if (space > cut / 2) cut = space
            c.fillText(first.slice(0, cut), -91, -1)
            textFit(c, first.slice(cut).trim(), -91, 27, 182)
          }
          c.restore()
        })
    })
    map.needsUpdate = true
  }
  return { screen, update }
}
function lounge(g) {
  const a = group(g, 0, 0, 8.43, PI)
  rug(a, 0, 1.72, 6.6, 3.22, '#ab5845', '#f0ae69')
  box(a, '#38314a', 0, 2.6, -0.266, 13.6, 5.35, 0.185)
  for (let j = -1; j <= 1; j++) picture(a, j * 1.41, 2.62, -0.116, 1.1, 1.45, Math.abs(j))
  shadow(a, 0, 0.012, 0.86, 6.1, 2.43, 0.83)
  for (const i of [-1, 1]) {
    box(a, '#2b535d', i * 2.03, 0.682, 0.84, 0.36, 1.04, 1.45, 0.148, 3)
    plant(a, 2.97 * i, 0, 0.71, 1.18, cream)
    shelf(a, 4.88 * i, 0, 0.15)
    pendant(a, i * 2.26, 3.51, 1.39, 1.05)
    lamp(a, '#ff9e55', i * 2.26, 3, 1.39, 5, 5)
    box(a, '#f69a43', 1.692 * i, 0.99, 0.75, 0.48, 0.61, 0.24, 0.108, 3).rotation.z = i * -0.23
  }
  box(a, '#234651', 0, 0.401, 0.787, 4.09, 0.46, 1.37, 0.13)
  for (let j = -1; j <= 1; j++) {
    box(a, '#428785', 1.22 * j, 0.704, 0.967, 1.21, 0.29, 1.07, 0.105, 2)
    box(a, '#376f76', 1.22 * j, 1.09, 0.393, 1.21, 1.11, 0.36, 0.131, 2).rotation.x = -0.119
  }
  shadow(a, 0.28, 0.015, 2.54, 3.53, 1.69, 0.79)
  box(a, oak, 0.28, 0.5, 2.54, 2.51, 0.123, 1.09, 0.058, 3)
  for (let i of [-1, 1]) box(a, walnut, 0.28 + i, 0.258, 2.54, 0.104, 0.461, 0.84, 0.042)
  mug(a, -0.35, 0.565, 2.56, cream)
  plant(a, 0.18, 0.565, 2.34, 0.33, teal, 1)
  box(a, teal, 0.9, 0.609, 2.64, 0.6, 0.086, 0.4, 0.018).rotation.y = 0.2
  // A sleepy curled-up studio cat.
  const cat = live(group(a, 0.062, 0.866, 1.021))
  ball(cat, '#e18139', 0, 0.17, 0, 1.11, 0.485, 0.62, 22)
  for (let i = -1; i <= 1; i++)
    ball(cat, '#bb5e32', 0.1 + i * 0.194, 0.35, 0.02, 0.089, 0.142, 0.305).rotation.x = 0.02
  const head = group(cat, -0.368, 0.23, 0.22, 0.23)
  ball(head, '#f69b4f', 0, 0, 0, 0.607, 0.526, 0.474, 20)
  for (let i of [-1, 1]) {
    tube(head, '#e18139', 0.205 * i, 0.238, 0, 0.012, 0.235, 0.125, 4).rotation.z = -i * 0.17
    ball(head, '#ffcf8d', i * 0.069, -0.066, 0.202, 0.188, 0.135, 0.081)
    cable(
      head,
      ink,
      [
        [i * 0.058, -0.002, 0.234],
        [i * 0.128, -0.024, 0.216],
        [i * 0.186, 0, 0.181],
      ],
      0.012,
    )
  }
  ball(head, '#60323a', 0, -0.053, 0.253, 0.066, 0.053, 0.04)
  cable(
    cat,
    '#d57233',
    [
      [0.442, 0.16, 0],
      [0.56, 0.133, 0.169],
      [0.41, 0.102, 0.33],
      [0.18, 0.108, 0.389],
      [0.021, 0.12, 0.387],
    ],
    0.088,
  )
  ball(cat, cream, 0.011, 0.125, 0.381, 0.23, 0.18, 0.18)
  batch(cat)
  return cat
}
export function makeRoom(scene) {
  const g = group(scene)
  flooring(g)
  windows(g)
  const ceiling = live(box(g, '#3b3546', 0, 5.29, 2, 13.6, 0.15, 13.6))
  ceiling.castShadow = false
  for (let i of [-1, 1]) {
    const wall = group(g, 6.74 * i, 0, 2, (-PI / 2) * i)
    box(wall, '#42425b', 0, 2.58, 0, 13.5, 5.3, 0.19)
    box(wall, walnut, 0, 0.235, 0.122, 13.49, 0.47, 0.1)
    for (let j = 0; j < 29; j++) box(wall, '#95705d', -6.21 + j * 0.42, 2.74, 0.13, 0.044, 5.08, 0.09)
    for (let j of [-1, 0, 1]) picture(wall, j * 1.48, 2.39, 0.254, 1.2, 1.54, j === 0 ? 0 : 1)
    const side = cabin(wall, 0, 0.568, 4.3)
    lightStand(side, 1.61, 0.883, 0, 1.5)
    books(side, -0.4, 0.883, 0, 7, 1.09)
    plant(side, -1.53, 0.883, 0, 0.85)
    plant(g, i * 5.23, 0.01, 0.416, 1.53, i < 0 ? '#dd8151' : '#e4ceb1')
    plant(g, i * 4.95, 0.01, 3.32, 1.01, teal, 1)
    pendant(g, 4.85 * i, 3.48, 2.5, 1)
  }
  shelf(g, -5.16, 0.002, -3.12, 2.47).rotation.y = 0.42
  const bench = cabin(g, -2.97, -3.535, 2.05)
  lightStand(bench, 0.672, 0.88, 0, 1.22)
  box(bench, '#e4814b', -0.319, 1.15, 0, 1.02, 0.526, 0.412, 0.074, 3)
  box(bench, ink, -0.314, 1.15, 0.211, 0.88, 0.37, 0.02, 0.01)
  for (let i of [-1, 1])
    tube(bench, '#78535c', -0.318 + 0.28 * i, 1.15, 0.238, 0.134, 0.035).rotation.x = PI / 2
  box(bench, '!#7ff1c4', -0.311, 1.21, 0.24, 0.193, 0.061, 0.017)
  const right = cabin(g, 2.99, -3.57)
  books(right, -0.88, 0.88, 0, 6, 0.97)
  plant(right, 0.55, 0.88, 0, 0.7, teal)
  for (let i of [-1, 1]) lamp(g, '#ffa65e', i * 4.23, 3.23, -2.21, 6.8, 5.98)
  const whiteboard = board(g),
    cat = lounge(g)
  batch(g)
  return {
    whiteboard,
    ceiling,
    animate: (t) => {
      cat.scale.y = 1 + Math.sin(t * 2.5) * 0.04
    },
  }
}
