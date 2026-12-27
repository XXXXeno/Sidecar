import * as T from './vendor/three.module.min.js'
import { RoundedBoxGeometry } from './vendor/RoundedBoxGeometry.js'
export const PI = Math.PI,
  tau = PI * 2,
  v = (...a) => new T.Vector3(...a)
export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x))
export const mix = (a, b, t) => a + (b - a) * t
export const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}
export function random(seed = 1) {
  return () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
}
export function put(parent, o, x = 0, y = 0, z = 0) {
  parent.add(o)
  o.position.set(x, y, z)
  return o
}
export function group(p, x, y, z, ry = 0) {
  let g = put(p, new T.Group(), x, y, z)
  g.rotation.y = ry
  return g
}
const geos = new Map(),
  mats = new Map()
function geometry(key, fn) {
  if (!geos.has(key)) geos.set(key, fn())
  return geos.get(key)
}
export function paint(color, rough = 0.73, metal = 0) {
  if (color?.isMaterial) return color
  const key = [color, rough, metal].join('/')
  if (!mats.has(key)) {
    const m =
      typeof color === 'string' && color[0] === '!'
        ? new T.MeshBasicMaterial({ color: color.slice(1) })
        : new T.MeshStandardMaterial({ color, roughness: rough, metalness: metal })
    m.userData.batch = true
    mats.set(key, m)
  }
  return mats.get(key)
}
export function mesh(g, geo, col, x, y, z) {
  const a = put(g, new T.Mesh(geo, paint(col)), x, y, z)
  a.castShadow = !a.material.isMeshBasicMaterial
  a.receiveShadow = a.castShadow
  return a
}
export function box(g, col, x, y, z, w, h, d, r = 0, segments = 1) {
  if (!r) {
    const o = mesh(
      g,
      geometry('box', () => new T.BoxGeometry()),
      col,
      x,
      y,
      z,
    )
    o.scale.set(w, h, d)
    return o
  }
  const geo = geometry(
    [w, h, d, r, segments].join('/'),
    () => new RoundedBoxGeometry(w, h, d, segments, r),
  )
  return mesh(g, geo, col, x, y, z)
}
export function ball(g, col, x, y, z, w, h = w, d = w, detail = 12) {
  const o = mesh(
    g,
    geometry('s' + detail, () => new T.SphereGeometry(1, detail, Math.ceil(detail * 0.7))),
    col,
    x,
    y,
    z,
  )
  o.scale.set(w / 2, h / 2, d / 2)
  return o
}
export function tube(g, col, x, y, z, r, h, b = r, segments = 16) {
  const geo = geometry(
    'c' + [r / b, segments].join(),
    () => new T.CylinderGeometry(r / b, 1, 1, segments),
  )
  const o = mesh(g, geo, col, x, y, z)
  o.scale.set(b, h, b)
  return o
}
export function rod(g, col, a, b, r, rb = r, n = 10) {
  const m = a.clone().lerp(b, 0.5)
  const t = tube(g, col, m.x, m.y, m.z, rb, a.distanceTo(b), r, n)
  t.quaternion.setFromUnitVectors(v(0, 1, 0), b.clone().sub(a).normalize())
  return t
}
export function cable(g, col, pts, r = 0.013, seg = 16) {
  const curve = new T.CatmullRomCurve3(pts.map((a) => v(...a)))
  return mesh(g, new T.TubeGeometry(curve, seg, r, 6, false), col, 0, 0, 0)
}
export function ring(g, col, x, y, z, r, b = 0.012) {
  return mesh(
    g,
    geometry('t' + [r, b].join(), () => new T.TorusGeometry(r, b, 7, 28)),
    col,
    x,
    y,
    z,
  )
}
export function canvas(w, h, draw) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw?.(c.getContext('2d'), w, h)
  let tex = new T.CanvasTexture(c)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}
export function panel(g, map, x, y, z, w, h, lit = false, alpha = false) {
  const mat = lit
    ? new T.MeshStandardMaterial({ map, transparent: alpha, roughness: 0.9 })
    : new T.MeshBasicMaterial({ map, transparent: alpha })
  const o = mesh(
    g,
    geometry('plane', () => new T.PlaneGeometry()),
    mat,
    x,
    y,
    z,
  )
  o.scale.set(w, h, 1)
  o.castShadow = false
  return o
}
export function radial(stops) {
  return canvas(128, 128, (c) => {
    const a = c.createRadialGradient(64, 64, 0, 64, 64, 64)
    for (let [k, col] of stops) a.addColorStop(k, col)
    c.fillStyle = a
    c.fillRect(0, 0, 128, 128)
  })
}
const shadeMap = radial([
  [0, '#17102c'],
  [0.38, 'rgba(18,9,31,.75)'],
  [0.72, 'rgba(16,6,30,.2)'],
  [1, 'rgba(16,6,30,0)'],
])
const lightMap = radial([
  [0, 'white'],
  [0.12, 'rgba(255,255,255,.61)'],
  [0.3, 'rgba(255,255,255,.26)'],
  [0.64, 'rgba(255,255,255,.055)'],
  [1, 'rgba(255,255,255,0)'],
])
export function shadow(g, x, y, z, w, d, o = 0.55) {
  const a = panel(g, shadeMap, x, y + 0.003, z, w, d, false, true)
  a.rotation.x = -PI / 2
  a.material.opacity = o
  a.material.depthWrite = false
  a.renderOrder = 1
  return a
}
export function halo(g, col, x, y, z, w, opacity = 0.6) {
  const m = new T.SpriteMaterial({
    map: lightMap,
    color: col,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    opacity,
  })
  const sprite = put(g, new T.Sprite(m), x, y, z)
  sprite.scale.set(w, w, 1)
  sprite.renderOrder = 3
  return sprite
}
export function lamp(g, col, x, y, z, power, range) {
  return put(g, new T.PointLight(col, power, range, 1.7), x, y, z)
}
export function live(g) {
  g.userData.dynamic = true
  return g
}
// Bake fixed parts into a handful of colored triangle buffers. Moving joints stay separate.
export function batch(root) {
  root.updateWorldMatrix(true, true)
  const inv = root.matrixWorld.clone().invert()
  const sets = new Map(),
    remove = []
  function walk(o) {
    if (o.userData.dynamic && o !== root) return
    if (o.isMesh && o.material.userData.batch) {
      const m = o.material,
        key = [m.type, m.roughness, m.metalness, o.castShadow, o.receiveShadow].join('/')
      if (!sets.has(key)) sets.set(key, [])
      sets.get(key).push(o)
      remove.push(o)
    } else for (const c of o.children) walk(c)
  }
  walk(root)
  const p = v(),
    n = v(),
    world = new T.Matrix4(),
    nm = new T.Matrix3()
  for (const set of sets.values()) {
    let count = 0,
      icount = 0
    for (const o of set) {
      count += o.geometry.attributes.position.count
      icount += o.geometry.index?.count || o.geometry.attributes.position.count
    }
    const pos = new Float32Array(count * 3),
      norm = new Float32Array(count * 3),
      color = new Float32Array(count * 3),
      indices = new (count > 65535 ? Uint32Array : Uint16Array)(icount)
    let iv = 0,
      ii = 0
    for (const o of set) {
      world.multiplyMatrices(inv, o.matrixWorld)
      nm.getNormalMatrix(world)
      const src = o.geometry.attributes,
        index = o.geometry.index
      for (let i = 0; i < (index?.count || src.position.count); i++)
        indices[ii++] = iv + (index ? index.getX(i) : i)
      for (let i = 0; i < src.position.count; i++) {
        p.fromBufferAttribute(src.position, i)
          .applyMatrix4(world)
          .toArray(pos, iv * 3)
        n.fromBufferAttribute(src.normal, i)
          .applyNormalMatrix(nm)
          .toArray(norm, iv * 3)
        o.material.color.toArray(color, iv * 3)
        iv++
      }
    }
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.BufferAttribute(pos, 3))
    geo.setAttribute('normal', new T.BufferAttribute(norm, 3))
    geo.setAttribute('color', new T.BufferAttribute(color, 3))
    geo.setIndex(new T.BufferAttribute(indices, 1))
    const mat = set[0].material.clone()
    mat.color.set(0xffffff)
    mat.vertexColors = true
    mat.userData.batch = false
    const item = mesh(root, geo, mat, 0, 0, 0)
    item.castShadow = set[0].castShadow
    item.receiveShadow = set[0].receiveShadow
  }
  for (const o of remove) o.removeFromParent()
}
export function textFit(c, str, x, y, width) {
  let s = String(str || '')
  if (c.measureText(s).width > width) {
    while (s.length && c.measureText(s + '…').width > width) s = s.slice(0, -1)
    s += '…'
  }
  c.fillText(s, x, y)
}
export function rect(c, x, y, w, h, r, col) {
  c.fillStyle = col
  c.beginPath()
  c.roundRect(x, y, w, h, r)
  c.fill()
}
