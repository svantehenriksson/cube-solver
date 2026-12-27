import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { parseMove } from '../cube/notation.js'
import { createSolvedCube } from './cubeModel.js'
import { PATTERN_BY_FACE, TEXTURE_SIZE, UNAFFECTED_COLOR, drawSticker } from './stickerTexture.js'

// Same cube geometry and camera framing as the solver, so both cubes look the same size.
const DEFAULT_CAMERA_POSITION = new THREE.Vector3(5.6, 5.0, 7.8)
const BODY_SIZE = 0.98
const STICKER_SIZE = 0.84

const TURN_MS = 750
const PAUSE_MS = 700

// Which way is "up" for the text on each face, so labels read naturally from the default view.
const LABEL_UP = {
  U: new THREE.Vector3(0, 0, -1),
  D: new THREE.Vector3(0, 0, 1),
  R: new THREE.Vector3(0, 1, 0),
  L: new THREE.Vector3(0, 1, 0),
  F: new THREE.Vector3(0, 1, 0),
  B: new THREE.Vector3(0, 1, 0),
}

const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)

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

function stickerGeometry() {
  const geometry = new THREE.ShapeGeometry(roundedSquare(STICKER_SIZE, 0.12), 4)
  // ShapeGeometry's UVs are raw shape coordinates; map them to 0..1 so the texture fills the sticker.
  const { position, uv } = geometry.attributes
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, position.getX(i) / STICKER_SIZE + 0.5, position.getY(i) / STICKER_SIZE + 0.5)
  }
  return geometry
}

/**
 * Applies an algorithm to a cube with pastel, labelled stickers, starting from solved.
 * `colors` maps affected cubelet ids to colours; every other cubelet is drawn grey.
 * `focus` (optional) is the id of the cubelet the algorithm is about; it gets a light body.
 * `onChange({ index, running, applied })` reports the move being executed (-1 when idle),
 * whether an application is playing, and how many applications have completed.
 */
export class LabCube {
  constructor(container, { moves, colors, focus = null, onChange }) {
    this.container = container
    this.moves = moves
    this.colors = colors
    this.focus = focus
    this.onChange = onChange
    this.options = { showLabels: true, showTextures: true, highlight: null }
    this.cubies = []
    this.stickers = []

    this.#setupScene()
    this.bodyGeometry = new RoundedBoxGeometry(BODY_SIZE, BODY_SIZE, BODY_SIZE, 3, 0.08)
    this.bodyMaterial = new THREE.MeshStandardMaterial({ color: 0x1b1c22, roughness: 0.6 })
    this.focusBodyMaterial = new THREE.MeshStandardMaterial({ color: 0xf1ece0, roughness: 0.5 })
    this.stickerGeometry = stickerGeometry()

    this.controls = new OrbitControls(this.camera, this.renderer.domElement)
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

    this.reset()
    this.renderer.setAnimationLoop((now) => this.#tick(now))
  }

  // ---- Public API -------------------------------------------------------

  // Queues one more application of the algorithm; pressing again while playing queues another.
  apply() {
    if (this.script.length) this.script.push({ wait: PAUSE_MS })
    this.moves.forEach((move, index) => {
      if (index) this.script.push({ wait: PAUSE_MS })
      this.script.push({ move, index })
    })
    this.script.push({ applied: true })
    this.#emitChange()
  }

  reset() {
    this.#buildCubies()
    this.turn = null
    this.pivot.rotation.set(0, 0, 0)
    this.script = []
    this.stepStart = null
    this.currentIndex = -1
    this.applied = 0
    this.controls.enabled = true
    this.#emitChange()
  }

  setOptions(options) {
    this.options = { ...this.options, ...options }
    this.#paintStickers()
  }

  dispose() {
    this.renderer.setAnimationLoop(null)
    this.resizeObserver.disconnect()
    this.controls.dispose()
    this.#disposeStickers()
    this.bodyGeometry.dispose()
    this.bodyMaterial.dispose()
    this.focusBodyMaterial.dispose()
    this.stickerGeometry.dispose()
    this.renderer.dispose()
    this.renderer.domElement.remove()
  }

  // ---- Scene ------------------------------------------------------------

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

    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x556677, 2.2))
    const key = new THREE.DirectionalLight(0xffffff, 1.2)
    key.position.set(2, 3, 4)
    this.camera.add(key)

    this.cubeGroup = new THREE.Group()
    this.scene.add(this.cubeGroup)
    this.pivot = new THREE.Object3D()
    this.cubeGroup.add(this.pivot)
  }

  #buildCubies() {
    this.cubies.forEach((cubie) => cubie.removeFromParent())
    this.#disposeStickers()
    this.cubies = []
    this.stickers = []
    this.focusBody = null
    const maxAnisotropy = this.renderer.capabilities.getMaxAnisotropy()

    for (const { id, home, stickers } of createSolvedCube().cubies) {
      const cubie = new THREE.Group()
      cubie.position.set(...home)
      const body = new THREE.Mesh(this.bodyGeometry, this.bodyMaterial)
      if (id === this.focus) this.focusBody = body
      cubie.add(body)

      for (const { id: stickerId, face, homeNormal } of stickers) {
        const normal = new THREE.Vector3(...homeNormal)
        const up = LABEL_UP[face]
        const right = new THREE.Vector3().crossVectors(up, normal)

        const canvas = document.createElement('canvas')
        canvas.width = canvas.height = TEXTURE_SIZE
        const texture = new THREE.CanvasTexture(canvas)
        texture.colorSpace = THREE.SRGBColorSpace
        texture.anisotropy = maxAnisotropy
        const material = new THREE.MeshStandardMaterial({ map: texture, roughness: 0.55 })

        const mesh = new THREE.Mesh(this.stickerGeometry, material)
        mesh.position.copy(normal).multiplyScalar(BODY_SIZE / 2 + 0.005)
        mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, up, normal))
        cubie.add(mesh)

        this.stickers.push({ cubieId: id, stickerId, face, canvas, texture, material })
      }

      this.cubeGroup.add(cubie)
      this.cubies.push(cubie)
    }
    this.#paintStickers()
  }

  #paintStickers() {
    const { showLabels, showTextures, highlight } = this.options
    // The focus cubelet's light body makes it stand out, except while another cubelet is highlighted.
    if (this.focusBody) {
      const prominent = !highlight || highlight === this.focus
      this.focusBody.material = prominent ? this.focusBodyMaterial : this.bodyMaterial
    }
    for (const sticker of this.stickers) {
      // A cubelet counts as affected exactly when it got a colour from the algorithm's net effect.
      const affected = sticker.cubieId in this.colors
      const visible = highlight ? sticker.cubieId === highlight : true
      drawSticker(sticker.canvas.getContext('2d'), {
        color: (visible && affected && this.colors[sticker.cubieId]) || UNAFFECTED_COLOR,
        pattern: showTextures ? PATTERN_BY_FACE[sticker.face] : 'solid',
        // NO-SHOW LABELS: cubelets the algorithm doesn't move (net) never get a label, whatever
        // "Show labels" says. Their stickers are drawn without text, so there's nothing to toggle on.
        label: showLabels && affected ? sticker.stickerId : null,
      })
      sticker.texture.needsUpdate = true
    }
  }

  #disposeStickers() {
    for (const { texture, material } of this.stickers) {
      texture.dispose()
      material.dispose()
    }
  }

  // ---- Playback ---------------------------------------------------------

  #beginTurn(move) {
    const { axis, layer, angle } = parseMove(move)
    this.pivot.rotation.set(0, 0, 0)
    this.pivot.updateMatrixWorld()
    const members = this.cubies.filter((c) => Math.round(c.position[axis]) === layer)
    members.forEach((c) => this.pivot.attach(c))
    this.turn = { axis, angle, members }
  }

  #setTurnProgress(t) {
    this.pivot.rotation.set(0, 0, 0)
    this.pivot.rotation[this.turn.axis] = this.turn.angle * easeInOut(t)
  }

  #endTurn() {
    this.#setTurnProgress(1)
    this.pivot.updateMatrixWorld()
    const rotation = new THREE.Matrix4()
    for (const cubie of this.turn.members) {
      this.cubeGroup.attach(cubie)
      cubie.position.round()
      // Remove floating-point drift so cubies stay perfectly axis-aligned.
      rotation.makeRotationFromQuaternion(cubie.quaternion)
      const e = rotation.elements
      for (const i of [0, 1, 2, 4, 5, 6, 8, 9, 10]) e[i] = Math.round(e[i])
      cubie.quaternion.setFromRotationMatrix(rotation)
    }
    this.pivot.rotation.set(0, 0, 0)
    this.turn = null
  }

  #emitChange() {
    this.onChange?.({ index: this.currentIndex, running: this.script.length > 0, applied: this.applied })
  }

  // The script is a queue of steps: { move, index }, { wait } or { applied } (end of one application).
  #advanceScript(now) {
    const step = this.script[0]
    if (!step) return
    // The camera stays put while the algorithm plays.
    this.controls.enabled = false

    if (step.applied) {
      this.applied++
      this.currentIndex = -1
      this.#finishStep()
      return
    }

    if (this.stepStart === null) {
      this.stepStart = now
      if (step.move) {
        this.#beginTurn(step.move)
        this.currentIndex = step.index
        this.#emitChange()
      }
    }

    const t = Math.min(1, (now - this.stepStart) / (step.move ? TURN_MS : step.wait))
    if (step.move) this.#setTurnProgress(t)
    if (t < 1) return

    if (step.move) this.#endTurn()
    this.#finishStep()
  }

  #finishStep() {
    this.script.shift()
    this.stepStart = null
    if (!this.script.length) this.controls.enabled = true
    this.#emitChange()
  }

  #tick(now) {
    this.#advanceScript(now)
    if (this.controls.enabled) this.controls.update()
    this.renderer.render(this.scene, this.camera)
  }

  onResize() {
    const { clientWidth: width, clientHeight: height } = this.container
    if (!width || !height) return
    this.renderer.setSize(width, height)
    const aspect = width / height
    this.camera.aspect = aspect
    const baseFov = 35
    this.camera.fov =
      aspect >= 1
        ? baseFov
        : THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(baseFov / 2)) / aspect))
    this.camera.updateProjectionMatrix()
  }
}
