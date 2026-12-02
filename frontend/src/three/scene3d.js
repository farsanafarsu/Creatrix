/**
 * Safe wrapper for the 3D scene:
 *  - lazy-loads three.js (its own chunk, only on pages that use it)
 *  - shows a static neon orb immediately; the live scene fades in over it
 *    once its first frames have rendered (no blank gap while shaders compile)
 *  - keeps the static orb without WebGL, or if the scene errors
 *  - pauses rendering when scrolled off screen (saves battery)
 *  - renders a single still frame for users who prefer reduced motion
 *
 * scene3d({ variant: 'hero' | 'compact', class }) -> { el, destroy }
 */
import { cx, h, prefersReducedMotion } from '../lib/dom.js'

function hasWebGL() {
  try {
    const canvas = document.createElement('canvas')
    return Boolean(window.WebGL2RenderingContext && canvas.getContext('webgl2')) || Boolean(canvas.getContext('webgl'))
  } catch {
    return false
  }
}

/** Static fallback: CSS-only orb with rings, same palette. */
export function staticOrb() {
  return h(
    'div',
    { class: 'orb', 'aria-hidden': 'true' },
    h('div', { class: 'orb-ring orb-ring-a' }),
    h('div', { class: 'orb-ring orb-ring-b' }),
    h('div', { class: 'orb-glow' }),
    h('div', { class: 'orb-core' }),
  )
}

export function scene3d({ variant = 'hero', class: extra } = {}) {
  const orb = staticOrb()
  const stage = h('div', { class: 'scene-stage' })
  const el = h('div', { class: cx('scene3d', extra) }, orb, stage)

  const reducedMotion = prefersReducedMotion()
  let scene = null
  let visible = true
  let ready = false
  let destroyed = false

  const sync = () => scene?.setActive(visible && !(reducedMotion && ready))

  const io =
    'IntersectionObserver' in window
      ? new IntersectionObserver(
          ([entry]) => {
            visible = entry.isIntersecting
            sync()
          },
          { threshold: 0.01 },
        )
      : null
  io?.observe(el)

  if (hasWebGL()) {
    import('./creator-scene.js')
      .then(({ createCreatorScene }) => {
        if (destroyed) return
        scene = createCreatorScene(stage, {
          variant,
          reducedMotion,
          onReady: () => {
            ready = true
            el.classList.add('is-ready')
            sync()
          },
        })
        sync()
      })
      .catch((err) => {
        // keep the static orb
        console.warn('3D scene unavailable:', err)
      })
  }

  return {
    el,
    destroy() {
      destroyed = true
      io?.disconnect()
      scene?.destroy()
    },
  }
}
