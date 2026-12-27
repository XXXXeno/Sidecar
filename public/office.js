import * as T from './vendor/three.module.min.js'
import { v, PI, tau, clamp, mix, random, put } from './art.js'
import { lighting } from './light.js'
import { makeRoom } from './room.js'
import { makeDesk } from './desk.js'
import { robot } from './robot.js'
import { skyline } from './skyline.js'
import { frameClock, frameLimit } from './timing.js'

export function office(canvas, actions) {
  const handheld = document.body.classList.contains('touch')
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: handheld ? 'low-power' : 'high-performance',
    alpha: false,
  })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFSoftShadowMap
  renderer.outputColorSpace = T.SRGBColorSpace
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(40, innerWidth / innerHeight, 0.045, 85)
  scene.background = new T.Color('#201c38')
  const draw = lighting(renderer)
  const ambient = put(scene, new T.HemisphereLight('#ffebdf', '#d6afc7', 1.39), 0, 4, 0)
  const sun = put(scene, new T.DirectionalLight('#ffd6a6', 1.54), -4, 7, 4)
  sun.castShadow = true
  Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 7, bottom: -7, near: 0.2, far: 24 })
  sun.shadow.mapSize.setScalar(handheld ? 1024 : 2048)
  sun.shadow.bias = -0.00045
  sun.shadow.normalBias = 0.015
  sun.shadow.radius = 3
  const rim = put(scene, new T.DirectionalLight('#87abff', 1.97), 2, 3, -4)
  const sky = skyline(scene, handheld)
  const room = makeRoom(scene)
  const desks = [
    makeDesk(scene, 0, 0, 0.798, 0),
    makeDesk(scene, 1, -3.275, -0.416, 0.185),
    makeDesk(scene, 2, 3.275, -0.416, -0.185),
  ]
  const extras = [robot(scene, 3), robot(scene, 4)]
  const sofa = [-1.192, 1.23].map((x, i) => {
    const space = put(scene, new T.Group(), x, 0.189, 7.141)
    space.rotation.y = PI + (i ? 1 : -1) * 0.21
    space.scale.setScalar(0.916)
    const marker = put(space, new T.Group(), 0, 2.55, 0)
    const hit = put(
      space,
      new T.Mesh(new T.BoxGeometry(1.18, 2.03, 1.09), new T.MeshBasicMaterial({ visible: false })),
      0,
      1.26,
      0.14,
    )
    return { space, marker, hit }
  })
  const items = desks
    .map((d) => d.hit)
    .concat(
      room.whiteboard.screen,
      sofa.map((s) => s.hit),
    )
  let rest = [],
    loungeSeats = []
  const ray = new T.Raycaster(),
    cursor = new T.Vector2(),
    point = v()
  scene.updateMatrixWorld(true)
  const settings = {
    quality: handheld ? 'eco' : 'balanced',
    time: 'auto',
    reduced: false,
    angle: 'front',
  }
  let seats = [],
    at = Date.now(),
    mode = 'office',
    focus = -1,
    hover = -1,
    drawer = false,
    time = 0,
    azimuth = 0,
    tilt = 0,
    zoom = 1
  let width = 0,
    height = 0,
    yaw = 0,
    pitch = -0.186,
    drag = null,
    autoTime = -100,
    shot = 0
  const due = frameClock()
  let inputUntil = 0,
    transitionUntil = 0
  // A short grace period includes the last event even if the pointer was
  // released before the next refresh, and covers trackpad wheel events.
  function steering() {
    inputUntil = performance.now() + 130
  }
  const keys = new Set()
  const pointers = new Map()
  const stick = document.getElementById('joystick')
  let pinch = 0,
    stickId = null,
    sx = 0,
    sy = 0
  const separation = () => {
    const [a, b] = pointers.values()
    return Math.hypot(a.x - b.x, a.y - b.y)
  }
  function updateStick(e) {
    if (e.pointerId !== stickId) return
    const r = stick.getBoundingClientRect()
    const x = e.clientX - r.left - r.width / 2,
      y = e.clientY - r.top - r.height / 2
    const len = Math.max(Math.hypot(x, y), r.width * 0.33)
    sx = x / len
    sy = y / len
    stick.firstElementChild.style.transform =
      'translate(' + sx * r.width * 0.31 + 'px,' + sy * r.height * 0.31 + 'px)'
  }
  function releaseStick(e) {
    if (e && stickId !== e.pointerId) return
    sx = sy = 0
    stickId = null
    stick.firstElementChild.style.transform = ''
  }
  stick.addEventListener('pointerdown', (e) => {
    if (stickId !== null) return
    stickId = e.pointerId
    stick.setPointerCapture(stickId)
    updateStick(e)
  })
  stick.addEventListener('pointermove', updateStick)
  for (const key of ['pointerup', 'pointercancel', 'lostpointercapture'])
    stick.addEventListener(key, releaseStick)
  function resetTouch() {
    keys.clear()
    inputUntil = 0
    drag = null
    pinch = 0
    pointers.clear()
    releaseStick()
  }
  const target = v(),
    wanted = v(),
    eye = v(),
    aim = v(),
    walk = v(0, 1.69, 4.86)
  let fov = 40,
    last = 0,
    initial = true
  function resize() {
    width = canvas.clientWidth
    height = canvas.clientHeight
    if (!width || !height) return
    camera.aspect = width / height
    const cap =
      settings.quality === 'eco'
        ? handheld
          ? 0.82e6
          : 1.3e6
        : settings.quality === 'sharp'
          ? 5e6
          : 2.5e6
    if (handheld) {
      // WebKit can lose a composited WebGL layer if the address bar or a sheet
      // resizes its drawing buffer. Let CSS scale a fixed buffer and adjust the camera.
      if (canvas.width !== 1000 || canvas.height !== 832) renderer.setSize(1000, 832, false)
    } else {
      renderer.setPixelRatio(Math.min(devicePixelRatio, Math.sqrt(cap / (width * height))))
      renderer.setSize(width, height, false)
    }
    camera.updateProjectionMatrix()
  }
  resize()
  const ro = new ResizeObserver(resize)
  ro.observe(canvas)
  function pick(e) {
    if (!e) return -1
    const rect = canvas.getBoundingClientRect()
    cursor.set(((e.clientX - rect.left) / width) * 2 - 1, -((e.clientY - rect.top) / height) * 2 + 1)
    ray.setFromCamera(cursor, camera)
    const hit = ray.intersectObjects(items, false)[0]
    if (!hit) return -1
    const i = items.indexOf(hit.object)
    return i > 3 && !loungeSeats[i - 4] ? -1 : i
  }
  function highlight(k) {
    hover = k
    canvas.style.cursor =
      k === 3 || seats[k] || k >= 4
        ? 'pointer'
        : mode === 'office' || mode === 'walk'
          ? 'grab'
          : 'default'
    actions.hover(k)
  }
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return
    canvas.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pointers.size >= 2) {
      drag = null
      pinch = separation()
      return
    }
    drag = { x: e.clientX, y: e.clientY, moved: false }
  })
  canvas.addEventListener('pointermove', (e) => {
    if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pointers.size >= 2) {
      const span = separation()
      if (mode === 'office' && !drawer && pinch > 0 && span > 0) {
        steering()
        zoom = clamp((zoom * pinch) / span, 0.38, 1.22)
      }
      pinch = span
      return
    }
    if (!drag) {
      if (e.pointerType === 'mouse') highlight(pick(e))
      return
    }
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y
    if (!drag.moved && Math.hypot(dx, dy) < 4) return
    drag.moved = true
    if (mode === 'walk' || mode === 'office') steering()
    if (mode === 'walk') {
      yaw += dx * 0.0045
      pitch = clamp(pitch + dy * 0.004, -1.15, 1.08)
    } else if (mode === 'office') {
      azimuth = clamp(azimuth - dx * 0.005, -1.31, 1.31)
      tilt = clamp(tilt + dy * 0.004, -0.84, 0.919)
    }
    drag.x = e.clientX
    drag.y = e.clientY
    canvas.style.cursor = 'grabbing'
  })
  canvas.addEventListener('pointerup', (e) => {
    pointers.delete(e.pointerId)
    if (!pointers.size) pinch = 0
    if (drag && !drag.moved) {
      const hit = pick(e)
      if (hit === 3) actions.board()
      else if (hit >= 4) actions.worker(loungeSeats[hit - 4].id)
      else if (seats[hit]) actions.inspect(hit)
      else actions.blank()
    }
    drag = null
    highlight(e.pointerType === 'mouse' ? pick(e) : -1)
  })
  canvas.addEventListener('pointercancel', resetTouch)
  canvas.addEventListener('pointerleave', () => {
    if (!drag) highlight(-1)
  })
  canvas.addEventListener(
    'wheel',
    (e) => {
      if (mode === 'office' && !drawer) {
        steering()
        zoom = clamp(zoom * Math.exp(e.deltaY * 0.0008), 0.54, 1.22)
        e.preventDefault()
      }
    },
    { passive: false },
  )
  window.addEventListener('keydown', (e) => {
    if (
      e.ctrlKey ||
      e.metaKey ||
      e.altKey ||
      mode !== 'walk' ||
      drawer ||
      e.target?.matches?.('input,select,textarea') ||
      document.querySelector('dialog[open]')
    )
      return
    if (
      [
        'KeyW',
        'KeyA',
        'KeyS',
        'KeyD',
        'ArrowLeft',
        'ArrowRight',
        'ArrowUp',
        'ArrowDown',
        'ShiftLeft',
      ].includes(e.code)
    ) {
      keys.add(e.code)
      steering()
      e.preventDefault()
    }
  })
  window.addEventListener('keyup', (e) => keys.delete(e.code))
  window.addEventListener('blur', resetTouch)
  document.addEventListener('visibilitychange', resetTouch)
  const obstacles = desks.map(({ g }) => [g.position.x, g.position.z + 0.34, 1.53, 1.35])
  obstacles.push(
    [0, 7.59, 2.65, 1.18],
    [-0.28, 5.89, 1.52, 0.76],
    [-4.72, -3, 2.4, 1.31],
    [4.37, -3, 2.21, 1.26],
  )
  function allowed(x, z) {
    return (
      x > -5.64 &&
      x < 5.64 &&
      z > -3.49 &&
      z < 7.37 &&
      !obstacles.some(([cx, cz, w, d]) => Math.abs(x - cx) < w && Math.abs(z - cz) < d)
    )
  }
  const press = (code) => (keys.has(code) ? 1 : 0)
  function move(dt) {
    yaw += (press('ArrowRight') - press('ArrowLeft')) * 1.55 * dt
    pitch = clamp(pitch + (press('ArrowUp') - press('ArrowDown')) * 1.27 * dt, -1.11, 1.08)
    const forward = press('KeyW') - press('KeyS') - sy,
      right = press('KeyD') - press('KeyA') + sx
    const speed = ((keys.has('ShiftLeft') ? 4.5 : 2.5) * dt) / Math.max(1, Math.hypot(forward, right))
    const x = walk.x + speed * (Math.sin(yaw) * forward + Math.cos(yaw) * right)
    const z = walk.z + speed * (-Math.cos(yaw) * forward + Math.sin(yaw) * right)
    if (allowed(x, walk.z)) walk.x = x
    if (allowed(walk.x, z)) walk.z = z
    wanted.copy(walk)
    target.set(
      walk.x + Math.sin(yaw) * Math.cos(pitch),
      walk.y + Math.sin(pitch),
      walk.z - Math.cos(yaw) * Math.cos(pitch),
    )
    fov = 68
  }
  function view(dt, manual) {
    const a = camera.aspect
    const h = Math.max(5.86, 10.59 / a)
    const pad =
      drawer && width >= 900 && (!handheld || height > 560) ? 394 + Math.min(32, width * 0.02) : 0
    camera.setViewOffset(width, height, pad / 2, 0, width, height)
    if (mode === 'walk') {
      move(dt)
    } else if (mode === 'lounge') {
      wanted.set(-0.5, 2.13, 2.45)
      target.set(0, 1.47, 7.282)
      fov = Math.max(43, Math.min(95, 60 / a))
    } else if (mode === 'board') {
      wanted.set(4.011, 2.025, -1.238)
      target.set(4.97, 1.785, -2.99)
      fov = (2 * Math.atan(Math.max(0.58, 0.675 / (a - pad / height))) * 180) / PI
    } else if (mode === 'desk') {
      const d = desks[focus]
      wanted.copy(d.g.localToWorld(v(focus === 1 ? 0.523 : -0.523, 2.27, 3.89)))
      target.copy(d.g.localToWorld(v(0, 1.398, 0.222)))
      fov = Math.max(37, Math.min(79, (2 * Math.atan(0.47 / (a - pad / height)) * 180) / PI))
    } else if (mode === 'director') {
      if (time - autoTime >= 12) {
        autoTime = time
        const recent = seats
          .map((w, k) => ({ w, k }))
          .filter(({ w }) => w?.events.length && !['idle', 'quiet', 'off'].includes(w.mode))
          .sort((a, b) => b.w.events.at(-1).t - a.w.events.at(-1).t)
        const choices = recent.length ? recent : seats.map((w, k) => ({ w, k })).filter((x) => x.w)
        shot++
        focus = shot % 3 === 0 || !choices.length ? -1 : choices[(shot - 1) % choices.length].k
      }
      const t = (time - autoTime) / 12
      if (focus >= 0) {
        const g = desks[focus].g
        wanted.copy(
          g.localToWorld(
            v((focus === 1 ? -1 : 1) * (0.143 - t * 1.07), 2.287 + 0.16 * t, 4.25 - 0.35 * t),
          ),
        )
        target.copy(g.localToWorld(v(0, 1.431, 0.24)))
        fov = clamp(46 / a, 35, 65)
      } else {
        wanted.set(1.5 - 3 * t, 3.07 + 0.87 * t, 7.87)
        target.set(0, 1.53, 0.184)
        fov = clamp(66 / a, 40, 70)
      }
    } else {
      const angle = clamp((settings.angle === 'above' ? 0.9 : 0.272) + tilt, 0.064, 1.18)
      const dist = 7.88
      wanted.set(
        clamp(Math.sin(azimuth) * Math.cos(angle) * dist, -6.15, 6.15),
        1.439 + dist * Math.sin(angle),
        0.295 + dist * Math.cos(angle) * Math.cos(azimuth),
      )
      target.set(0, 1.439, 0.295)
      fov = clamp(
        (2 * Math.atan((h * zoom * (drawer && pad ? 1.092 : 1)) / (dist * 2)) * 180) / PI,
        20,
        132,
      )
    }
    const f =
      initial || settings.reduced || manual
        ? 1
        : 1 - Math.exp(-dt * (mode === 'walk' ? 15 : mode === 'director' ? 2.04 : 6.33))
    initial = false
    eye.lerp(wanted, f)
    aim.lerp(target, f)
    camera.fov = mix(camera.fov, fov, f)
    camera.position.copy(eye)
    // Lift the camera over the right desk when crossing the row on the way to the board.
    const d = Math.hypot(eye.x - 3.275, eye.z + 0.416)
    if (d < 2.5 && mode !== 'walk')
      camera.position.y += 0.97 * Math.sin(PI * clamp((eye.z + 1.22) / 2.95)) * clamp((2.5 - d) * 2)
    room.ceiling.visible = camera.position.y < 5.08
    camera.lookAt(aim)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
  }
  const linkGate = document.getElementById('linkGate')
  let interacted = performance.now()
  const wake = () => {
    interacted = performance.now()
  }
  for (const type of ['pointerdown', 'wheel', 'keydown', 'resize', 'focus'])
    window.addEventListener(type, wake, { passive: true })
  function tick(ms) {
    requestAnimationFrame(tick)
    if (document.hidden || !linkGate.hidden) return
    const manual =
      (mode === 'office' || mode === 'walk') &&
      (ms < inputUntil || drag?.moved || (mode === 'walk' && (keys.size > 0 || stickId !== null)))
    const active = !!manual || !!drag || ms < transitionUntil
    const idle =
      settings.conserve &&
      !drag &&
      (mode === 'office' || mode === 'desk' || mode === 'board') &&
      ms - interacted > 20000 &&
      seats.every((w) => ['idle', 'off', 'quiet'].includes(w.mode))
    const fps = frameLimit({
      handheld,
      active,
      idle,
      reduced: settings.reduced,
      quality: settings.quality,
    })
    if (!due(ms, fps)) return
    const dt = Math.min(idle ? 0.125 : 0.095, (ms - last) * 0.001)
    last = ms
    time += dt
    const d = new Date()
    const hour =
      settings.time === 'auto'
        ? d.getHours() + d.getMinutes() / 60
        : { day: 12, night: 0, dusk: 19 }[settings.time]
    const t = settings.reduced ? 0 : time
    const daylight = sky(t, hour)
    ambient.intensity = 1.15 + 0.65 * daylight
    sun.intensity = 1.29 + 0.42 * daylight
    rim.intensity = 1.97 + daylight
    view(dt, manual)
    room.animate(t)
    desks.forEach((desk, i) => {
      desk.animate(t, dt, seats[i], hover === i || (focus === i && mode === 'desk'), at)
      desk.over.getWorldPosition(point).project(camera)
      actions.label(
        i,
        ((point.x + 1) * width) / 2,
        ((1 - point.y) * height) / 2,
        point.z < 1 &&
          point.z > -1 &&
          mode !== 'desk' &&
          mode !== 'board' &&
          mode !== 'lounge' &&
          mode !== 'director',
      )
    })
    // Give idle teammates a seat in the lounge. On small teams, move a resting
    // desk robot to the sofa only while the dedicated lounge camera is active.
    const fallback = mode === 'lounge' ? seats.filter((w) => w?.mode === 'idle').reverse() : []
    loungeSeats = [...rest, ...fallback].slice(0, 2)
    const borrowed = new Set()
    sofa.forEach(({ space, marker }, i) => {
      const w = loungeSeats[i],
        idx = seats.indexOf(w)
      const bot = idx >= 0 ? desks[idx].bot : extras[i]
      if (idx >= 0) borrowed.add(idx)
      extras[i].root.visible = !!w && idx < 0
      if (w) {
        if (bot.root.parent !== space) space.add(bot.root)
        if (idx < 0) bot.animate(t, dt, w.mode, hover === i + 4, 1, true)
      }
      marker.getWorldPosition(point).project(camera)
      actions.label(
        3 + i,
        ((point.x + 1) * width) / 2,
        ((1 - point.y) * height) / 2,
        !!w && point.z < 1 && point.z > -1 && (mode === 'lounge' || mode === 'walk'),
        w,
      )
    })
    for (let i = 0; i < desks.length; i++)
      if (!borrowed.has(i) && desks[i].bot.root.parent !== desks[i].g) desks[i].g.add(desks[i].bot.root)
    draw(scene, camera, settings.quality !== 'eco')
  }
  requestAnimationFrame(tick)
  return {
    show(workers, tasks, stats, others = [], clock = Date.now()) {
      at = clock
      seats = workers
      rest = others.filter((w) => w.mode === 'idle' && !workers.includes(w)).slice(0, 2)
      room.whiteboard.update(tasks, stats)
    },
    mode(next, i = -1) {
      resetTouch()
      wake()
      transitionUntil = performance.now() + (next === 'walk' ? 340 : 820)
      mode = next
      focus = i
      hover = -1
      keys.clear()
      if (mode === 'office') {
        tilt = 0
        azimuth = 0
        zoom = 1
      }
      if (mode === 'director') {
        autoTime = -100
        shot = 0
      }
      if (mode === 'walk') {
        yaw = 0
        pitch = -0.186
        walk.set(0, 1.69, 4.86)
      }
    },
    drawer(isOpen) {
      drawer = isOpen
      resetTouch()
    },
    highlight,
    configure(opts) {
      if (settings.angle !== opts.angle) transitionUntil = performance.now() + 820
      const resizeNeeded = settings.quality !== opts.quality
      Object.assign(settings, opts)
      if (resizeNeeded) resize()
    },
  }
}
