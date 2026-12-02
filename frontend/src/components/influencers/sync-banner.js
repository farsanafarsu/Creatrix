/**
 * Instagram sync bar: connected handle, "Sync latest", "Disconnect".
 * "Sync latest" starts a background job; we poll its SyncLog until done.
 *
 * syncBanner({ onSynced }) -> { el, destroy }
 */
import { LoaderCircle, RefreshCw, Unlink } from 'lucide'
import api, { errorMessage, fieldErrors } from '../../lib/api.js'
import { h } from '../../lib/dom.js'
import { timeAgo } from '../../lib/format.js'
import { button, field, input, instagramIcon, setFieldError, setLoading, skeleton } from '../../ui/core.js'
import { confirmDialog, openModal, toast } from '../../ui/overlays.js'

export function syncBanner({ onSynced } = {}) {
  const el = h('div')
  let state = null // { connected, connection, running_sync }
  let log = null // active sync log while running
  let timer = null
  let destroyed = false

  async function load() {
    try {
      const { data } = await api.get('/instagram/connection/')
      state = data
      if (data.running_sync) {
        log = data.running_sync
        poll()
      }
    } catch (err) {
      state = { connected: false, error: errorMessage(err) }
    }
    paint()
  }

  function poll() {
    clearInterval(timer)
    if (!log || log.status !== 'running') return
    timer = setInterval(async () => {
      try {
        const { data } = await api.get(`/instagram/sync-logs/${log.id}/`)
        if (destroyed) return
        log = data
        paint()
        if (data.status !== 'running') {
          clearInterval(timer)
          if (data.status === 'success') toast.success(data.message)
          else if (data.status === 'partial') toast.info(`${data.message} ${data.failed} need attention.`)
          else toast.error(data.message || 'Sync failed')
          load()
          onSynced?.()
        }
      } catch {
        clearInterval(timer)
      }
    }, 1200)
  }

  async function sync(btn) {
    setLoading(btn, true)
    try {
      const { data } = await api.post('/instagram/sync/', {})
      log = data
      poll()
      paint()
    } catch (err) {
      toast.error(errorMessage(err))
      setLoading(btn, false)
    }
  }

  function disconnect() {
    confirmDialog({
      title: 'Disconnect Instagram?',
      message: 'Your creators and their data stay. Daily syncs stop until you connect again.',
      confirmLabel: 'Disconnect',
      onConfirm: async () => {
        try {
          await api.delete('/instagram/connection/')
          toast.success('Instagram disconnected')
          load()
        } catch (err) {
          toast.error(errorMessage(err))
          throw err
        }
      },
    })
  }

  function paint() {
    if (destroyed) return
    if (!state) {
      el.replaceChildren(h('div', { class: 'card row gap-4', style: { padding: '16px' } }, skeleton({ width: '40px', height: '40px', borderRadius: '9999px' }), skeleton({ width: '256px' })))
      return
    }
    const running = log?.status === 'running'
    const c = state.connection
    const info = state.connected
      ? h(
          'div',
          { class: 'min-w-0' },
          h(
            'p',
            { class: 'row wrap gap-2 text-sm medium heading' },
            'Connected as ',
            h('span', { class: 'lime' }, `@${c.username}`),
            c.mode === 'mock' ? h('span', { class: 'demo-flag' }, 'Demo data') : null,
          ),
          h(
            'p',
            { class: 'text-xs muted', style: { marginTop: '2px' } },
            running ? `Syncing ${log.succeeded + log.failed} of ${log.total || '…'} profiles…` : `Data refreshes daily · last sync ${timeAgo(c.last_synced_at)}`,
          ),
        )
      : h(
          'div',
          null,
          h('p', { class: 'text-sm medium heading' }, 'Connect Instagram to auto-sync metrics'),
          h('p', { class: 'text-xs muted', style: { marginTop: '2px' } }, 'Followers, engagement and recent posts refresh daily. No token? Connect in demo mode.'),
        )

    let actions
    if (state.connected) {
      const syncBtn = button({ icon: running ? LoaderCircle : RefreshCw, disabled: running }, running ? 'Syncing…' : 'Sync latest')
      if (running) syncBtn.querySelector('.icon')?.classList.add('spin')
      syncBtn.addEventListener('click', () => sync(syncBtn))
      const discBtn = button({ variant: 'secondary', icon: Unlink, disabled: running, onClick: disconnect }, h('span', { class: 'label-sm' }, 'Disconnect'))
      actions = [syncBtn, discBtn]
    } else {
      const connectBtn = button({ onClick: connect }, instagramIcon(), 'Connect Instagram')
      actions = [connectBtn]
    }

    const pct = running ? (log.total ? ((log.succeeded + log.failed) / log.total) * 100 : 8) : 0
    el.replaceChildren(
      h(
        'div',
        { class: 'card sync-banner' },
        h('div', { class: 'blob sync-banner-blob' }),
        h(
          'div',
          { class: 'sync-banner-inner' },
          h('div', { class: 'row gap-3 grow' }, h('div', { class: 'icon-tile' }, instagramIcon('icon-lg')), info),
          h('div', { class: 'row gap-2 shrink-0' }, actions),
        ),
        running ? h('div', { class: 'progress' }, h('div', { style: { width: `${pct}%` } })) : null,
      ),
    )
  }

  function connect() {
    const username = field({ label: 'Instagram username' }, input({ placeholder: 'youragency', autofocus: true }))
    const igId = field({ label: 'IG user id (optional)', hint: 'The Instagram Business account id from the Graph API.' }, input({ placeholder: '17841400000000000' }))
    const token = field(
      { label: 'Long-lived access token (optional)', hint: 'Stored server-side and never shown again. Without it, sync runs in demo mode.' },
      input({ type: 'password', placeholder: 'EAAG…' }),
    )
    const cancel = button({ variant: 'secondary' }, 'Cancel')
    const submitLabel = h('span', null, 'Connect in demo mode')
    const submit = button({ type: 'submit', disabled: true }, submitLabel)
    const form = h('form', { class: 'stack-md' }, username, igId, token, h('div', { class: 'form-actions', style: { paddingTop: '8px' } }, cancel, submit))
    const m = openModal({
      title: 'Connect Instagram',
      description: "Use your agency's Instagram Business or Creator account. Leave the token empty to use realistic demo data.",
      content: form,
    })
    cancel.addEventListener('click', m.close)
    const refreshSubmit = () => {
      submit.disabled = !username._control.value.trim()
      submitLabel.textContent = token._control.value ? 'Verify & connect' : 'Connect in demo mode'
    }
    form.addEventListener('input', refreshSubmit)

    form.addEventListener('submit', async (e) => {
      e.preventDefault()
      ;[username, igId, token].forEach((f) => setFieldError(f, ''))
      setLoading(submit, true)
      try {
        const { data } = await api.post('/instagram/connection/', {
          username: username._control.value,
          ig_user_id: igId._control.value,
          access_token: token._control.value,
        })
        state = data
        paint()
        m.close()
        toast.success(`Connected @${data.connection.username}`)
      } catch (err) {
        const fe = fieldErrors(err)
        if (Object.keys(fe).length) {
          setFieldError(username, fe.username)
          setFieldError(igId, fe.ig_user_id)
          setFieldError(token, fe.access_token)
        } else setFieldError(username, errorMessage(err))
        setLoading(submit, false)
      }
    })
  }

  paint()
  load()

  return {
    el,
    destroy() {
      destroyed = true
      clearInterval(timer)
    },
  }
}
