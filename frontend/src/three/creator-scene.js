/**
 * "Creator universe": the 3D hero scene, in plain three.js.
 *
 *  - a glass core with a glowing lime heart and a rotating wireframe shell
 *  - neon orbit rings on different axes
 *  - creator cards (drawn to a canvas texture) orbiting the core, always facing the camera
 *  - sparkles + bloom for the neon glow, a soft vignette for depth
 *  - the camera drifts toward the mouse for parallax
 *
 * Colors come from the CSS theme tokens, so changing --lime in tokens.css
 * also re-themes the 3D scene.
 *
 * Loaded lazily (see scene3d.js): three.js never ships with the dashboard.
 */
import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'

function token(name, fallback) {
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
  return value || fallback
}

const CREATORS = [
  { initials: 'KM', handle: 'kiara.style', followers: '84.2K', er: '5.8%', tier: 'Micro', ugc: true },
  { initials: 'RI', handle: 'rohan.travels', followers: '412K', er: '3.1%', tier: 'Macro' },
  { initials: 'AI', handle: 'theananyaiyer', followers: '2.4M', er: '1.7%', tier: 'Mega' },
  { initials: 'DN', handle: 'dev.fit', followers: '56.9K', er: '6.4%', tier: 'Micro' },
  { initials: 'MS', handle: 'meher.glow', followers: '188K', er: '4.0%', tier: 'Macro', ugc: true },
]

/* ------------------------------------------------------------------ creator card texture */
const CARD_W = 2.6 // world units
const CARD_H = CARD_W * (256 / 640)

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

/** Draw one creator card (640x256 px) into a canvas. */
function drawCard(canvas, creator, colors) {
  const W = 640
  const H = 256
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  ctx.clearRect(0, 0, W, H)
  const tier = colors.tiers[creator.tier] || colors.lime

  // glass body + border
  roundRect(ctx, 4, 4, W - 8, H - 8, 34)
  const body = ctx.createLinearGradient(0, 0, W, H)
  body.addColorStop(0, 'rgba(26,26,26,0.95)')
  body.addColorStop(1, 'rgba(8,8,8,0.95)')
  ctx.fillStyle = body
  ctx.fill()
  ctx.lineWidth = 3
  ctx.strokeStyle = 'rgba(255,255,255,0.14)'
  ctx.stroke()
  // lime highlight along the top edge
  const edge = ctx.createLinearGradient(60, 0, W - 60, 0)
  edge.addColorStop(0, 'rgba(0,0,0,0)')
  edge.addColorStop(0.5, colors.lime)
  edge.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.strokeStyle = edge
  ctx.globalAlpha = 0.6
  ctx.beginPath()
  ctx.moveTo(60, 5)
  ctx.lineTo(W - 60, 5)
  ctx.stroke()
  ctx.globalAlpha = 1

  // avatar with initials
  const av = ctx.createLinearGradient(48, 72, 160, 184)
  av.addColorStop(0, colors.lime)
  av.addColorStop(1, colors.cyan)
  ctx.globalAlpha = 0.8
  ctx.fillStyle = av
  ctx.beginPath()
  ctx.arc(104, 128, 56, 0, Math.PI * 2)
  ctx.fill()
  ctx.globalAlpha = 1
  ctx.fillStyle = '#0a0a0a'
  ctx.font = '700 40px "Plus Jakarta Sans", Inter, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(creator.initials, 104, 130)

  // handle + stats
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = '#ececec'
  ctx.font = '600 38px Inter, sans-serif'
  ctx.fillText(`@${creator.handle}`, 190, 104)
  ctx.fillStyle = '#9a9aa3'
  ctx.font = '500 29px Inter, sans-serif'
  ctx.fillText(`${creator.followers} followers · ${creator.er} ER`, 190, 152)

  // tier pill (+ UGC)
  const pill = (label, color, x) => {
    ctx.font = '800 22px Inter, sans-serif'
    const w = ctx.measureText(label).width + 36
    roundRect(ctx, x, 180, w, 42, 21)
    ctx.fillStyle = `${color}22`
    ctx.fill()
    ctx.lineWidth = 2
    ctx.strokeStyle = `${color}aa`
    ctx.stroke()
    ctx.fillStyle = color
    ctx.fillText(label, x + 18, 209)
    return x + w + 12
  }
  const next = pill(creator.tier.toUpperCase(), tier, 190)
  if (creator.ugc) pill('UGC', colors.ugc, next)
}

/* ------------------------------------------------------------------ sparkles */
/** Soft glowing dots drifting inside a box (like drei's <Sparkles>). */
function makeSparkles({ count, scale, size, speed, color, opacity, pixelRatio }) {
  const positions = new Float32Array(count * 3)
  const seeds = new Float32Array(count)
  const sizes = new Float32Array(count)
  for (let i = 0; i < count; i++) {
    positions[i * 3] = (Math.random() - 0.5) * scale[0]
    positions[i * 3 + 1] = (Math.random() - 0.5) * scale[1]
    positions[i * 3 + 2] = (Math.random() - 0.5) * scale[2]
    seeds[i] = Math.random() * 100
    sizes[i] = size * (0.5 + Math.random() * 0.8)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geometry.setAttribute('seed', new THREE.BufferAttribute(seeds, 1))
  geometry.setAttribute('size', new THREE.BufferAttribute(sizes, 1))
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    uniforms: {
      uTime: { value: 0 },
      uSpeed: { value: speed },
      uColor: { value: new THREE.Color(color).multiplyScalar(1.6) },
      uOpacity: { value: opacity },
      uPixelRatio: { value: pixelRatio },
    },
    vertexShader: /* glsl */ `
      attribute float seed;
      attribute float size;
      uniform float uTime;
      uniform float uSpeed;
      uniform float uPixelRatio;
      varying float vTwinkle;
      void main() {
        vec3 p = position;
        float t = uTime * uSpeed;
        p.x += sin(t + seed) * 0.25;
        p.y += cos(t * 0.8 + seed * 1.3) * 0.35;
        p.z += sin(t * 0.6 + seed * 0.7) * 0.25;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = size * 22.0 * uPixelRatio / -mv.z;
        vTwinkle = 0.55 + 0.45 * sin(uTime * 1.7 + seed * 5.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying float vTwinkle;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.0, d);
        gl_FragColor = vec4(uColor, a * a * uOpacity * vTwinkle);
      }
    `,
  })
  return new THREE.Points(geometry, material)
}

/* ------------------------------------------------------------------ post: vignette + alpha */
// Runs after OutputPass. Darkens the edges and lets glow show over the
// transparent canvas (alpha follows brightness so bloom isn't cut off).
const FinishShader = {
  uniforms: { tDiffuse: { value: null }, offset: { value: 0.25 }, darkness: { value: 0.75 } },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float offset;
    uniform float darkness;
    varying vec2 vUv;
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      vec2 uv = (vUv - 0.5) * vec2(offset + 1.0);
      float v = clamp(1.0 - dot(uv, uv) * darkness, 0.0, 1.0);
      // fade to fully transparent near the canvas border so glow never ends in a hard edge
      float edge = min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y));
      float fade = smoothstep(0.0, 0.14, edge);
      c.rgb *= v * fade;
      float a = max(c.a, max(c.r, max(c.g, c.b)));
      gl_FragColor = vec4(c.rgb, a * v * fade);
    }
  `,
}

/* ------------------------------------------------------------------ environment */
/** Local studio lighting for the glass (no network request). */
function makeEnvironment(renderer, lime, cyan) {
  const env = new THREE.Scene()
  const panel = (geometry, color, intensity, position, scale) => {
    const m = new THREE.Mesh(
      geometry,
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity), side: THREE.DoubleSide, toneMapped: false }),
    )
    m.position.set(...position)
    m.scale.set(...scale)
    m.lookAt(0, 0, 0)
    env.add(m)
  }
  const plane = new THREE.PlaneGeometry(1, 1)
  panel(plane, lime, 2.5, [0, 4, -6], [10, 2, 1])
  panel(plane, cyan, 1.5, [-6, -1, 2], [4, 8, 1])
  panel(new THREE.RingGeometry(0.35, 0.5, 48), '#ffffff', 2, [5, 2, 4], [3, 3, 3])
  const pmrem = new THREE.PMREMGenerator(renderer)
  const target = pmrem.fromScene(env, 0.04)
  pmrem.dispose()
  env.traverse((o) => o.material?.dispose())
  plane.dispose()
  return target
}

/* ------------------------------------------------------------------ scene */
/**
 * createCreatorScene(container, { variant, reducedMotion, onReady })
 * Returns { setActive(bool), destroy() }.
 */
export function createCreatorScene(container, { variant = 'hero', reducedMotion = false, onReady } = {}) {
  const compact = variant === 'compact'
  const lime = token('--lime', '#b6ff00')
  const cyan = token('--cyan', '#00f0ff')
  const colors = {
    lime,
    cyan,
    ugc: token('--tier-ugc', '#fbbf24'),
    tiers: {
      Micro: token('--tier-micro', '#00f0ff'),
      Macro: token('--tier-macro', '#b6ff00'),
      Mega: token('--tier-mega', '#ff4dff'),
    },
  }

  /* renderer */
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' })
  const pixelRatio = Math.min(window.devicePixelRatio || 1, 1.75)
  renderer.setPixelRatio(pixelRatio)
  renderer.setClearColor(0x000000, 0)
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.NoToneMapping
  renderer.domElement.setAttribute('aria-hidden', 'true')
  renderer.domElement.style.cssText = 'display:block;width:100%;height:100%'
  container.append(renderer.domElement)

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100)
  camera.position.set(0, 0.3, 11)

  const envTarget = makeEnvironment(renderer, lime, cyan)
  scene.environment = envTarget.texture

  /* lights */
  scene.add(new THREE.AmbientLight(0xffffff, 0.35))
  const heartLight = new THREE.PointLight(lime, 18, 8)
  scene.add(heartLight)
  const sun = new THREE.DirectionalLight(0xffffff, 1.2)
  sun.position.set(4, 5, 6)
  scene.add(sun)

  /* everything that should scale to fit the canvas */
  const fit = new THREE.Group()
  scene.add(fit)

  /* core */
  const core = new THREE.Group()
  fit.add(core)
  const heart = new THREE.Mesh(
    new THREE.SphereGeometry(0.55, 48, 48),
    new THREE.MeshStandardMaterial({ color: lime, emissive: lime, emissiveIntensity: 2.4, toneMapped: false }),
  )
  const glass = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.25, 4),
    new THREE.MeshPhysicalMaterial({
      color: '#0d0d0d',
      transmission: 1,
      thickness: 1.6,
      roughness: 0.12,
      ior: 1.45,
      clearcoat: 1,
      clearcoatRoughness: 0.1,
      attenuationColor: new THREE.Color(lime),
      attenuationDistance: 2.2,
    }),
  )
  const shell = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1, 1),
    new THREE.MeshBasicMaterial({ color: cyan, wireframe: true, transparent: true, opacity: 0.22, toneMapped: false }),
  )
  shell.scale.setScalar(1.48)
  core.add(heart, glass, shell)

  /* rings */
  const rings = new THREE.Group()
  fit.add(rings)
  const ringDefs = [
    { r: 2.4, color: lime, tilt: [1.2, 0.2, 0], opacity: 0.9 },
    { r: 3.1, color: cyan, tilt: [1.45, -0.5, 0.3], opacity: 0.55 },
    { r: 3.9, color: lime, tilt: [1.0, 0.6, -0.4], opacity: 0.35 },
  ]
  for (const def of ringDefs) {
    // HDR color (x2.4) so the rings pass the bloom threshold and glow
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(def.r, 0.012, 16, 200),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(def.color).multiplyScalar(2.4), transparent: true, opacity: def.opacity, toneMapped: false }),
    )
    ring.rotation.set(...def.tilt)
    rings.add(ring)
  }

  /* creator cards on tilted elliptical orbits */
  const creators = compact ? CREATORS.slice(0, 3) : CREATORS
  const radius = compact ? 3.0 : 3.2
  const cardGeometry = new THREE.PlaneGeometry(CARD_W, CARD_H)
  const cards = creators.map((creator, i) => {
    const canvas = document.createElement('canvas')
    drawCard(canvas, creator, colors)
    const texture = new THREE.CanvasTexture(canvas)
    texture.colorSpace = THREE.SRGBColorSpace
    texture.anisotropy = 8
    // slightly under white so text stays crisp under bloom
    const mesh = new THREE.Mesh(cardGeometry, new THREE.MeshBasicMaterial({ map: texture, transparent: true, color: '#dedede', toneMapped: false, depthWrite: false }))
    fit.add(mesh)
    return {
      mesh,
      canvas,
      texture,
      creator,
      phase: (i / creators.length) * Math.PI * 2,
      speed: 0.12 + (i % 3) * 0.025,
      r: radius + (i % 2) * 0.55,
      y: ((i % 3) - 1) * 0.9,
    }
  })
  // Redraw once web fonts load, so the text uses Inter / Plus Jakarta Sans.
  document.fonts?.ready.then(() => {
    if (disposed) return
    cards.forEach((c) => {
      drawCard(c.canvas, c.creator, colors)
      c.texture.needsUpdate = true
    })
  })

  /* sparkles (outside the fit group, like the original) */
  const sparkA = makeSparkles({ count: compact ? 50 : 90, scale: [12, 7, 6], size: 2.2, speed: 0.35, color: lime, opacity: 0.7, pixelRatio })
  const sparkB = makeSparkles({ count: compact ? 25 : 45, scale: [12, 7, 6], size: 1.6, speed: 0.25, color: cyan, opacity: 0.5, pixelRatio })
  scene.add(sparkA, sparkB)

  /* post-processing */
  const composer = new EffectComposer(renderer)
  composer.setPixelRatio(pixelRatio)
  composer.addPass(new RenderPass(scene, camera))
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.95, 0.6, 0.9)
  composer.addPass(bloom)
  composer.addPass(new OutputPass())
  composer.addPass(new ShaderPass(FinishShader))

  /* sizing: fit the whole composition into the canvas, whatever its aspect ratio */
  const FIT_WIDTH = 10.2
  function resize() {
    const w = Math.max(1, container.clientWidth)
    const h = Math.max(1, container.clientHeight)
    renderer.setSize(w, h, false)
    composer.setSize(w, h)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    const dist = camera.position.length()
    const vh = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * dist
    const vw = vh * camera.aspect
    fit.scale.setScalar(Math.min(1.15, vw / FIT_WIDTH, vh / (FIT_WIDTH * 0.72)))
    if (!running) renderFrame(0)
  }
  const ro = new ResizeObserver(resize)
  ro.observe(container)

  /* pointer parallax (pointer is -1..1 across the canvas, like R3F) */
  const pointer = new THREE.Vector2()
  const onPointer = (e) => {
    const rect = renderer.domElement.getBoundingClientRect()
    pointer.x = THREE.MathUtils.clamp(((e.clientX - rect.left) / rect.width) * 2 - 1, -1, 1)
    pointer.y = THREE.MathUtils.clamp(-(((e.clientY - rect.top) / rect.height) * 2 - 1), -1, 1)
  }
  if (!reducedMotion) window.addEventListener('pointermove', onPointer, { passive: true })
  const rigStrength = compact ? 0.35 : 0.6

  /* animation */
  const clock = new THREE.Clock()
  let elapsed = 0
  let frames = 0
  let readyFired = false
  let running = false
  let raf = 0
  let disposed = false

  function renderFrame(delta) {
    elapsed += delta
    const t = elapsed

    // core: float, spin the shell, breathe the heart
    const ft = t * 1.4
    core.rotation.x = (Math.cos(ft / 4) / 8) * 0.25
    core.rotation.y = (Math.sin(ft / 4) / 8) * 0.25
    core.rotation.z = (Math.sin(ft / 4) / 20) * 0.25
    core.position.y = (Math.sin(ft / 1.5) / 10) * 0.6
    shell.rotation.y += delta * 0.18
    shell.rotation.x += delta * 0.07
    heart.material.emissiveIntensity = 2.2 + Math.sin(t * 1.6) * 0.6

    rings.children.forEach((ring, i) => {
      ring.rotation.z += delta * (0.06 + i * 0.03) * (i % 2 ? -1 : 1)
    })

    // camera rig
    if (!reducedMotion) {
      camera.position.x = THREE.MathUtils.damp(camera.position.x, pointer.x * rigStrength * 2, 2.5, delta)
      camera.position.y = THREE.MathUtils.damp(camera.position.y, 0.4 + pointer.y * rigStrength, 2.5, delta)
    }
    camera.lookAt(0, 0, 0)

    // cards orbit and always face the camera; cards behind the core get smaller
    for (const o of cards) {
      const a = o.phase + t * o.speed
      o.mesh.position.set(Math.cos(a) * o.r, o.y + Math.sin(a * 2) * 0.15, Math.sin(a) * o.r * 0.55)
      o.mesh.scale.setScalar(THREE.MathUtils.mapLinear(o.mesh.position.z, -o.r * 0.55, o.r * 0.55, 0.8, 1.08))
      o.mesh.quaternion.copy(camera.quaternion)
    }

    sparkA.material.uniforms.uTime.value = t
    sparkB.material.uniforms.uTime.value = t

    composer.render(delta)

    if (!readyFired && ++frames > 3) {
      readyFired = true
      onReady?.()
    }
  }

  function loop() {
    if (!running) return
    renderFrame(Math.min(clock.getDelta(), 0.1))
    raf = requestAnimationFrame(loop)
  }

  function setActive(on) {
    if (disposed || on === running) return
    running = on
    if (on) {
      clock.getDelta() // skip the paused time
      raf = requestAnimationFrame(loop)
    } else {
      cancelAnimationFrame(raf)
    }
  }

  resize()

  return {
    setActive,
    destroy() {
      disposed = true
      setActive(false)
      ro.disconnect()
      window.removeEventListener('pointermove', onPointer)
      scene.traverse((o) => {
        o.geometry?.dispose()
        if (o.material) {
          o.material.map?.dispose()
          o.material.dispose()
        }
      })
      envTarget.dispose()
      composer.dispose()
      bloom.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
      renderer.domElement.remove()
    },
  }
}
