import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

// White down, green front. The rest follows the standard (BOY) color scheme.
export const FACE_COLORS = {
  U: '#ffd500',
  D: '#ffffff',
  F: '#009b48',
  B: '#0046ad',
  R: '#ff5800',
  L: '#b71234',
}

// Outward axis of each face in the cube's own frame (x = right, y = up, z = front).
const FACES = {
  R: { axis: 'x', sign: 1 },
  L: { axis: 'x', sign: -1 },
  U: { axis: 'y', sign: 1 },
  D: { axis: 'y', sign: -1 },
  F: { axis: 'z', sign: 1 },
  B: { axis: 'z', sign: -1 },
}

const AXES = ['x', 'y', 'z']
const AXIS_VECTORS = {
  x: new THREE.Vector3(1, 0, 0),
  y: new THREE.Vector3(0, 1, 0),
  z: new THREE.Vector3(0, 0, 1),
}
const QUARTER = Math.PI / 2
const DEFAULT_CAMERA_POSITION = new THREE.Vector3(5.6, 5.0, 7.8)
const DRAG_THRESHOLD_PX = 8
const MOVE_DURATION_MS = 220
const SCRAMBLE_MOVE_DURATION_MS = 90

export function parseMove(move) {
  const face = FACES[move[0]]
  if (!face) throw new Error(`Unknown move: ${move}`)
  const suffix = move.slice(1)
  // A clockwise turn (seen from outside the face) is a negative rotation about the outward normal.
  const turns = suffix === "'" ? 1 : suffix === '2' ? -2 : -1
  return { axis: face.axis, layer: face.sign, angle: turns * face.sign * QUARTER }
}

export function invertMove(move) {
  if (move.endsWith('2')) return move
  return move.endsWith("'") ? move[0] : `${move[0]}'`
}

function moveFromTurns(axis, layer, quarterTurns) {
  let n = ((quarterTurns % 4) + 4) % 4
  if (n === 0) return null
  if (n === 3) n = -1
  const letter = Object.keys(FACES).find(
    (key) => FACES[key].axis === axis && FACES[key].sign === layer,
  )
  if (n === 2) return `${letter}2`
  return n * layer === -1 ? letter : `${letter}'`
}

function roundedSquare(size, radius) {
  const s = size / 2
  const shape = new THREE.Shape()
  shape.moveTo(-s + radius, -s)
  shape.lineTo(s - radius, -s)
  shape.quadraticCurveTo(s, -s, s, -s + radius)
  shape.lineTo(s, s - radius)
  shape.quadraticCurveTo(s, s, s - radius, s)
  shape.lineTo(-s + radius, s)
  shape.quadraticCurveTo(-s, s, -s, s - radius)
  shape.lineTo(-s, -s + radius)
  shape.quadraticCurveTo(-s, -s, -s + radius, -s)
  return shape
}

const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)
const easeOut = (t) => 1 - (1 - t) ** 3

export class RubiksCube {
  constructor(container, { onChange } = {}) {
    this.container = container
    this.onChange = onChange
    this.history = []
    this.queue = []
    this.anim = null
    this.drag = null
    this.activeTurn = null
    this.cubies = []

    this.#setupScene()
    this.#setupMaterials()
    this.#buildCubies()

    // Registered before OrbitControls so a face grab can disable orbiting for that gesture.
    const canvas = this.renderer.domElement
    this.onPointerDown = this.onPointerDown.bind(this)
    this.onPointerMove = this.onPointerMove.bind(this)
    this.onPointerUp = this.onPointerUp.bind(this)
    canvas.addEventListener('pointerdown', this.onPointerDown)
    canvas.addEventListener('pointermove', this.onPointerMove)
    canvas.addEventListener('pointerup', this.onPointerUp)
    canvas.addEventListener('pointercancel', this.onPointerUp)

    this.controls = new OrbitControls(this.camera, canvas)
    this.controls.enablePan = false
    this.controls.enableDamping = true
    this.controls.dampingFactor = 0.12
    this.controls.rotateSpeed = 0.9
    this.controls.minDistance = 5
    this.controls.maxDistance = 18

    this.onResize = this.onResize.bind(this)
    this.resizeObserver = new ResizeObserver(this.onResize)
    this.resizeObserver.observe(container)
    this.onResize()

    this.renderer.setAnimationLoop((now) => this.#tick(now))
    this.#emitChange()
  }

  #setupScene() {
    this.renderer = new THREE.WebGLRenderer({ antialias: true })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    this.renderer.domElement.style.touchAction = 'none'
    this.renderer.domElement.style.display = 'block'
    this.container.appendChild(this.renderer.domElement)

    this.scene = new THREE.Scene()
    this.scene.background = new THREE.Color(0x16171d)
    this.camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100)
    this.camera.position.copy(DEFAULT_CAMERA_POSITION)
    this.scene.add(this.camera)

    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x445566, 1.6))
    // Light rides along with the camera so whichever side faces the viewer is lit.
    const key = new THREE.DirectionalLight(0xffffff, 1.8)
    key.position.set(2, 3, 4)
    this.camera.add(key)

    this.cubeGroup = new THREE.Group()
    this.scene.add(this.cubeGroup)
    this.pivot = new THREE.Object3D()
    this.cubeGroup.add(this.pivot)

    this.raycaster = new THREE.Raycaster()
  }

  #setupMaterials() {
    this.bodyGeometry = new RoundedBoxGeometry(0.98, 0.98, 0.98, 3, 0.08)
    this.bodyMaterial = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.6 })
    this.stickerGeometry = new THREE.ShapeGeometry(roundedSquare(0.84, 0.12), 4)
    this.stickerMaterials = Object.fromEntries(
      Object.entries(FACE_COLORS).map(([face, color]) => [
        face,
        new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0 }),
      ]),
    )
  }

  #buildCubies() {
    for (const cubie of this.cubies) cubie.removeFromParent()
    this.cubies = []
    const forward = new THREE.Vector3(0, 0, 1)

    for (let x = -1; x <= 1; x++) {
      for (let y = -1; y <= 1; y++) {
        for (let z = -1; z <= 1; z++) {
          if (x === 0 && y === 0 && z === 0) continue
          const cubie = new THREE.Group()
          cubie.position.set(x, y, z)
          cubie.add(new THREE.Mesh(this.bodyGeometry, this.bodyMaterial))

          for (const [face, { axis, sign }] of Object.entries(FACES)) {
            if (cubie.position[axis] !== sign) continue
            const normal = AXIS_VECTORS[axis].clone().multiplyScalar(sign)
            const sticker = new THREE.Mesh(this.stickerGeometry, this.stickerMaterials[face])
            sticker.position.copy(normal).multiplyScalar(0.495)
            sticker.quaternion.setFromUnitVectors(forward, normal)
            sticker.userData.face = face
            cubie.add(sticker)
          }

          this.cubeGroup.add(cubie)
          this.cubies.push(cubie)
        }
      }
    }
  }

  // ---- Public API -------------------------------------------------------

  move(move, { record = true, duration = MOVE_DURATION_MS } = {}) {
    this.queue.push({ move, record, duration })
  }

  scramble(length = 25) {
    const letters = Object.keys(FACES)
    const suffixes = ['', "'", '2']
    let prev = null
    for (let i = 0; i < length; i++) {
      let letter
      do {
        letter = letters[Math.floor(Math.random() * letters.length)]
      } while (letter === prev || (prev && FACES[letter].axis === FACES[prev].axis && Math.random() < 0.5))
      prev = letter
      const suffix = suffixes[Math.floor(Math.random() * suffixes.length)]
      this.move(letter + suffix, { duration: SCRAMBLE_MOVE_DURATION_MS })
    }
  }

  undo() {
    if (this.isBusy()) return
    const last = this.history.pop()
    if (!last) return
    this.move(invertMove(last), { record: false })
    this.#emitChange()
  }

  reset() {
    this.queue.length = 0
    this.anim = null
    this.drag = null
    this.activeTurn = null
    this.pivot.rotation.set(0, 0, 0)
    this.controls.enabled = true
    this.history = []
    this.#buildCubies()
    this.#emitChange()
  }

  resetView() {
    this.camera.position.copy(DEFAULT_CAMERA_POSITION)
    this.controls.target.set(0, 0, 0)
    this.controls.update()
  }

  isBusy() {
    return Boolean(this.anim || this.queue.length || this.activeTurn)
  }

  dispose() {
    this.renderer.setAnimationLoop(null)
    this.resizeObserver.disconnect()
    const canvas = this.renderer.domElement
    canvas.removeEventListener('pointerdown', this.onPointerDown)
    canvas.removeEventListener('pointermove', this.onPointerMove)
    canvas.removeEventListener('pointerup', this.onPointerUp)
    canvas.removeEventListener('pointercancel', this.onPointerUp)
    this.controls.dispose()
    this.bodyGeometry.dispose()
    this.bodyMaterial.dispose()
    this.stickerGeometry.dispose()
    Object.values(this.stickerMaterials).forEach((m) => m.dispose())
    this.renderer.dispose()
    canvas.remove()
  }

  // ---- Layer turning ----------------------------------------------------

  #beginTurn(axis, layer) {
    this.pivot.rotation.set(0, 0, 0)
    this.pivot.updateMatrixWorld()
    const members = this.cubies.filter((c) => Math.round(c.position[axis]) === layer)
    members.forEach((c) => this.pivot.attach(c))
    this.activeTurn = { axis, layer, members }
  }

  #setTurnAngle(angle) {
    this.pivot.rotation.set(0, 0, 0)
    this.pivot.rotation[this.activeTurn.axis] = angle
  }

  #endTurn() {
    this.pivot.updateMatrixWorld()
    const rotation = new THREE.Matrix4()
    for (const cubie of this.activeTurn.members) {
      this.cubeGroup.attach(cubie)
      cubie.position.set(
        Math.round(cubie.position.x),
        Math.round(cubie.position.y),
        Math.round(cubie.position.z),
      )
      // Remove floating-point drift so cubies stay perfectly axis-aligned.
      rotation.makeRotationFromQuaternion(cubie.quaternion)
      const e = rotation.elements
      for (const i of [0, 1, 2, 4, 5, 6, 8, 9, 10]) e[i] = Math.round(e[i])
      cubie.quaternion.setFromRotationMatrix(rotation)
    }
    this.pivot.rotation.set(0, 0, 0)
    this.activeTurn = null
  }

  #tick(now) {
    if (!this.anim && !this.drag && this.queue.length) {
      const { move, record, duration } = this.queue.shift()
      const { axis, layer, angle } = parseMove(move)
      this.#beginTurn(axis, layer)
      this.anim = {
        from: 0,
        to: angle,
        start: now,
        duration: Math.abs(angle) > QUARTER ? duration * 1.5 : duration,
        ease: easeInOut,
        done: () => record && this.history.push(move),
      }
    }

    if (this.anim) {
      const { from, to, start, duration, ease, done } = this.anim
      const t = Math.min(1, (now - start) / duration)
      this.#setTurnAngle(from + (to - from) * ease(t))
      if (t >= 1) {
        this.#endTurn()
        this.anim = null
        done?.()
        this.#emitChange()
      }
    }

    this.controls.update()
    this.renderer.render(this.scene, this.camera)
  }

  isSolved() {
    const seen = {}
    const normal = new THREE.Vector3()
    const q = new THREE.Quaternion()
    for (const cubie of this.cubies) {
      for (const sticker of cubie.children) {
        if (!sticker.userData.face) continue
        q.multiplyQuaternions(cubie.quaternion, sticker.quaternion)
        normal.set(0, 0, 1).applyQuaternion(q)
        const key = AXES.map((a) => Math.round(normal[a])).join(',')
        seen[key] ??= sticker.userData.face
        if (seen[key] !== sticker.userData.face) return false
      }
    }
    return true
  }

  #emitChange() {
    this.onChange?.({
      history: [...this.history],
      solved: this.isSolved(),
    })
  }

  // ---- Pointer interaction ---------------------------------------------

  #toNdc(event) {
    const rect = this.renderer.domElement.getBoundingClientRect()
    return new THREE.Vector2(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1,
    )
  }

  #toScreen(point) {
    const rect = this.renderer.domElement.getBoundingClientRect()
    const p = point.clone().applyMatrix4(this.cubeGroup.matrixWorld).project(this.camera)
    return new THREE.Vector2(((p.x + 1) / 2) * rect.width, ((1 - p.y) / 2) * rect.height)
  }

  onPointerDown(event) {
    if (this.drag || !event.isPrimary) return
    this.raycaster.setFromCamera(this.#toNdc(event), this.camera)
    const hit = this.raycaster.intersectObjects(this.cubies, true)[0]
    if (!hit) return // Background: let OrbitControls rotate the whole cube.

    this.controls.enabled = false
    this.renderer.domElement.setPointerCapture(event.pointerId)

    const point = this.cubeGroup.worldToLocal(hit.point.clone())
    // The face that was grabbed is the one whose axis the hit point extends furthest along.
    const normalAxis = AXES.reduce((best, a) => (Math.abs(point[a]) > Math.abs(point[best]) ? a : best))
    const normal = AXIS_VECTORS[normalAxis].clone().multiplyScalar(Math.sign(point[normalAxis]))

    let cubie = hit.object
    while (cubie.parent !== this.cubeGroup && cubie.parent !== this.pivot) cubie = cubie.parent

    this.drag = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      point,
      normal,
      cubiePosition: cubie.position.clone(),
      mode: this.isBusy() ? 'blocked' : 'pending',
    }
  }

  onPointerMove(event) {
    const drag = this.drag
    if (!drag || event.pointerId !== drag.pointerId) return
    const dx = event.clientX - drag.startX
    const dy = event.clientY - drag.startY

    if (drag.mode === 'pending') {
      if (Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return
      this.#chooseDragTurn(drag, dx, dy)
    }

    if (drag.mode === 'turning') {
      const along = dx * drag.screenDir.x + dy * drag.screenDir.y
      this.#setTurnAngle(along * drag.radiansPerPixel)
    }
  }

  // Pick which of the two in-face directions the drag follows, then turn the layer that
  // moves the grabbed sticker in that direction.
  #chooseDragTurn(drag, dx, dy) {
    const dragDir = new THREE.Vector2(dx, dy).normalize()
    const origin = this.#toScreen(drag.point)
    let best = null

    for (const axis of AXES) {
      if (Math.abs(drag.normal[axis]) > 0.5) continue
      const dir3 = AXIS_VECTORS[axis]
      const screen = this.#toScreen(drag.point.clone().add(dir3)).sub(origin)
      const length = screen.length()
      if (length < 1e-3) continue
      const alignment = screen.clone().divideScalar(length).dot(dragDir)
      if (!best || Math.abs(alignment) > Math.abs(best.alignment)) {
        best = { dir3, screen, length, alignment }
      }
    }
    if (!best) {
      drag.mode = 'blocked'
      return
    }

    const sign = Math.sign(best.alignment)
    const moveDir = best.dir3.clone().multiplyScalar(sign)
    // A positive rotation about (normal × moveDir) carries the grabbed surface point along moveDir.
    const rotationAxis = new THREE.Vector3().crossVectors(drag.normal, moveDir)
    const axis = AXES.reduce((b, a) => (Math.abs(rotationAxis[a]) > Math.abs(rotationAxis[b]) ? a : b))
    const axisSign = Math.sign(rotationAxis[axis])
    const layer = Math.round(drag.cubiePosition[axis])

    // Middle slices would move the centers and break the "white is down" frame of reference.
    if (layer === 0) {
      drag.mode = 'blocked'
      return
    }

    this.#beginTurn(axis, layer)
    drag.mode = 'turning'
    drag.screenDir = best.screen.clone().divideScalar(best.length).multiplyScalar(sign)
    // Dragging roughly 1.6 cubie-widths on screen equals a quarter turn.
    drag.radiansPerPixel = (axisSign * QUARTER) / (best.length * 1.6)
  }

  onPointerUp(event) {
    const drag = this.drag
    if (!drag || event.pointerId !== drag.pointerId) return
    this.drag = null
    this.controls.enabled = true
    if (this.renderer.domElement.hasPointerCapture(event.pointerId)) {
      this.renderer.domElement.releasePointerCapture(event.pointerId)
    }

    if (drag.mode !== 'turning') return
    const { axis, layer } = this.activeTurn
    const current = this.pivot.rotation[axis]
    const quarterTurns = Math.round(current / QUARTER)
    this.anim = {
      from: current,
      to: quarterTurns * QUARTER,
      start: performance.now(),
      duration: 160,
      ease: easeOut,
      done: () => {
        const move = moveFromTurns(axis, layer, quarterTurns)
        if (move) this.history.push(move)
      },
    }
  }

  onResize() {
    const { clientWidth: width, clientHeight: height } = this.container
    if (!width || !height) return
    this.renderer.setSize(width, height)
    const aspect = width / height
    this.camera.aspect = aspect
    // Keep the cube fully visible on portrait screens by widening the vertical FOV.
    const baseFov = 35
    this.camera.fov =
      aspect >= 1
        ? baseFov
        : THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(baseFov / 2)) / aspect))
    this.camera.updateProjectionMatrix()
  }
}
