/**
 * Login and register pages, with the split layout and the compact 3D scene.
 */
import { ArrowRight, Building2, CircleCheck, Mail, TriangleAlert, User } from 'lucide'
import { errorMessage, fieldErrors } from '../lib/api.js'
import { auth } from '../lib/auth.js'
import { h, icon } from '../lib/dom.js'
import { navigate } from '../lib/router.js'
import { alert, button, field, input, inputOf, logo, passwordInput, setFieldError, setLoading } from '../ui/core.js'
import { scene3d } from '../three/scene3d.js'

// Demo shortcut only for local/dev builds (VITE_SHOW_DEMO=true).
const SHOW_DEMO = import.meta.env.VITE_SHOW_DEMO === 'true'
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Split layout: form on the left, neon graphic panel on the right. */
function authLayout({ title, subtitle, form, footer }, onCleanup) {
  const scene = scene3d({ variant: 'compact', class: 'auth-scene' })
  onCleanup(scene.destroy)
  return h(
    'div',
    { class: 'auth' },
    h(
      'div',
      { class: 'auth-main' },
      logo(),
      h(
        'div',
        { class: 'auth-form' },
        h('h1', null, title),
        h('p', { class: 'mt-2 text-sm muted' }, subtitle),
        h('div', { style: { marginTop: '32px' } }, form),
        footer ? h('div', { class: 'center text-sm muted', style: { marginTop: '32px' } }, footer) : null,
      ),
      h('p', { class: 'text-xs subtle' }, `© ${new Date().getFullYear()} CREATRIX`),
    ),
    h(
      'div',
      { class: 'auth-panel' },
      h('div', { class: 'grid-bg', style: { position: 'absolute', inset: 0 } }),
      h('div', { class: 'blob auth-panel-blob' }),
      h(
        'div',
        { class: 'auth-panel-inner' },
        h('p', { class: 'eyebrow', style: { fontSize: '14px' } }, 'Your creators. Your data.'),
        h('h2', null, 'One database for every creator your agency has ever worked with.'),
        // Live 3D scene (same as the homepage hero, lighter variant)
        scene.el,
        h(
          'ul',
          { class: 'stack-sm text-sm muted' },
          ['Metrics refresh from Instagram every day', 'Tiers, rates and contacts in one table', 'Built for teams, scoped per workspace'].map((t) =>
            h('li', { class: 'row gap-2' }, icon(CircleCheck, 'lime'), t),
          ),
        ),
      ),
    ),
  )
}

/** Shared bits for both forms. */
function formErrorSlot() {
  const slot = h('div')
  return {
    el: slot,
    set: (msg) => slot.replaceChildren(msg ? alert(msg, 'danger', TriangleAlert) : ''),
  }
}

function clearOnInput(wrap) {
  inputOf(wrap._control || wrap).addEventListener('input', () => setFieldError(wrap, ''))
}

/* ------------------------------------------------------------------ login */
export function LoginPage(root, { onCleanup }) {
  document.title = 'Log in · CREATRIX'
  const formError = formErrorSlot()
  const email = field({ label: 'Work email' }, input({ icon: Mail, type: 'email', autocomplete: 'email', placeholder: 'you@agency.com' }))
  const password = field({ label: 'Password' }, passwordInput({ autocomplete: 'current-password', placeholder: 'Your password' }))
  ;[email, password].forEach(clearOnInput)
  const submit = button({ type: 'submit', size: 'lg', class: 'btn-block', iconRight: ArrowRight }, 'Log in')

  const form = h('form', { novalidate: true, class: 'stack-md' }, formError.el, email, password, submit)
  if (SHOW_DEMO) {
    form.append(
      h(
        'button',
        {
          type: 'button',
          class: 'w-full center text-xs subtle hover-lime',
          onClick: () => {
            email._control.value = 'demo@creatrix.com'
            password._control.value = 'Demo@12345'
          },
        },
        'Use the demo account (demo@creatrix.com)',
      ),
    )
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault()
    formError.set('')
    const values = { email: email._control.value.trim(), password: password._control.value }
    let ok = true
    if (!EMAIL_RE.test(values.email)) {
      setFieldError(email, 'Enter a valid email address.')
      ok = false
    }
    if (!values.password) {
      setFieldError(password, 'Enter your password.')
      ok = false
    }
    if (!ok) return
    setLoading(submit, true)
    try {
      await auth.login(values.email, values.password)
      navigate(history.state?.from || '/app/influencers', { replace: true })
    } catch (err) {
      formError.set(errorMessage(err, 'Could not log in. Please try again.'))
      setLoading(submit, false)
    }
  })

  root.replaceChildren(
    authLayout(
      {
        title: 'Welcome back',
        subtitle: 'Log in to your agency workspace.',
        form,
        footer: ['New to CREATRIX? ', h('a', { href: '/register', class: 'link' }, 'Create an account')],
      },
      onCleanup,
    ),
  )
  email._control.focus()
}

/* ------------------------------------------------------------------ register */
function passwordChecks(pw) {
  return [
    { ok: pw.length >= 8, label: '8+ characters' },
    { ok: /[A-Za-z]/.test(pw) && /\d/.test(pw), label: 'Letters and numbers' },
    { ok: /[^A-Za-z0-9]/.test(pw), label: 'A symbol' },
  ]
}

export function RegisterPage(root, { onCleanup }) {
  document.title = 'Create your workspace · CREATRIX'
  const formError = formErrorSlot()
  const fields = {
    workspace_name: field({ label: 'Agency / workspace name' }, input({ icon: Building2, placeholder: 'e.g. Northstar Media' })),
    full_name: field({ label: 'Your name' }, input({ icon: User, autocomplete: 'name', placeholder: 'Full name' })),
    email: field({ label: 'Work email' }, input({ icon: Mail, type: 'email', autocomplete: 'email', placeholder: 'you@agency.com' })),
    password: field({ label: 'Password' }, passwordInput({ autocomplete: 'new-password', placeholder: 'Create a password' })),
  }
  Object.values(fields).forEach(clearOnInput)

  // live password checklist under the password field
  const checks = h('div', { class: 'pw-checks' })
  const paintChecks = () =>
    checks.replaceChildren(...passwordChecks(fields.password._control.value).map((c) => h('span', { class: c.ok ? 'ok' : '' }, `${c.ok ? '✓' : '·'} ${c.label}`)))
  fields.password._control.addEventListener('input', paintChecks)
  fields.password._error.before(checks)
  paintChecks()

  const submit = button({ type: 'submit', size: 'lg', class: 'btn-block', iconRight: ArrowRight }, 'Create account')
  const form = h(
    'form',
    { novalidate: true, class: 'stack-md' },
    formError.el,
    Object.values(fields),
    submit,
    h('p', { class: 'center text-2xs subtle' }, 'By continuing you agree to the Terms and Privacy Policy.'),
  )

  form.addEventListener('submit', async (e) => {
    e.preventDefault()
    formError.set('')
    const v = Object.fromEntries(Object.entries(fields).map(([k, f]) => [k, f._control.value]))
    const errors = {}
    if (v.workspace_name.trim().length < 2) errors.workspace_name = 'Enter your agency or workspace name.'
    if (!EMAIL_RE.test(v.email.trim())) errors.email = 'Enter a valid email address.'
    if (v.password.length < 8) errors.password = 'Use at least 8 characters.'
    else if (!/\d/.test(v.password) || !/[A-Za-z]/.test(v.password)) errors.password = 'Mix letters and numbers.'
    Object.entries(fields).forEach(([k, f]) => setFieldError(f, errors[k]))
    if (Object.keys(errors).length) return

    setLoading(submit, true)
    try {
      await auth.register({ ...v, email: v.email.trim() })
      navigate('/app/influencers', { replace: true })
    } catch (err) {
      const fe = fieldErrors(err)
      Object.entries(fields).forEach(([k, f]) => setFieldError(f, fe[k]))
      if (!Object.keys(fe).length || fe.non_field_errors) formError.set(errorMessage(err))
      setLoading(submit, false)
    }
  })

  root.replaceChildren(
    authLayout(
      {
        title: 'Create your workspace',
        subtitle: 'Start building the creator database your agency owns.',
        form,
        footer: ['Already have an account? ', h('a', { href: '/login', class: 'link' }, 'Log in')],
      },
      onCleanup,
    ),
  )
  fields.workspace_name._control.focus()
}

/* ------------------------------------------------------------------ 404 */
export function NotFoundPage(root) {
  document.title = 'Page not found · CREATRIX'
  root.replaceChildren(
    h(
      'div',
      { class: 'grid-bg notfound' },
      logo(),
      h('p', { class: 'big' }, '404'),
      h('p', { class: 'muted', style: { maxWidth: '384px' } }, "This page doesn't exist. It might have moved, or the link is wrong."),
      button({ href: '/' }, 'Back to home'),
    ),
  )
}
