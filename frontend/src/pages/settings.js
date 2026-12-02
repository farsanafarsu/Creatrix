/**
 * Settings: workspace, members, Instagram, tags and account tabs (?tab=).
 */
import { Building2, Check, Mail, Pencil, Plus, Tag, Trash2, User, UserPlus, Users, X } from 'lucide'
import { syncBanner } from '../components/influencers/sync-banner.js'
import api, { errorMessage, fieldErrors } from '../lib/api.js'
import { auth } from '../lib/auth.js'
import { cx, h, icon } from '../lib/dom.js'
import { formatDate } from '../lib/format.js'
import { query, setQuery } from '../lib/router.js'
import { avatar, button, emptyState, field, input, inputOf, instagramIcon, passwordInput, select, setFieldError, setLoading, skeleton, statusBadge } from '../ui/core.js'
import { confirmDialog, toast } from '../ui/overlays.js'

/** Two-column settings block: title + description on the left, controls on the right. */
const settingsSection = (title, description, ...children) =>
  h('section', { class: 'set-section' }, h('div', null, h('h2', null, title), description ? h('p', { class: 'mt-1 text-sm muted' }, description) : null), h('div', { class: 'min-w-0' }, children))

const adminOnlyNote = () => h('p', { class: 'mt-3 text-xs subtle' }, 'Only workspace owners and admins can change this.')

/* ------------------------------------------------------------------ workspace */
function workspaceTab(box, { canManage }) {
  box.replaceChildren(skeleton({ height: '96px', margin: '24px' }))
  api
    .get('/workspace/')
    .then(({ data }) => {
      let ws = data
      const nameField = field({}, input({ value: ws.name, disabled: !canManage, 'aria-label': 'Workspace name' }))
      const nameInput = nameField._control
      const save = button({ type: 'submit', disabled: true }, 'Save')
      const sync = () => (save.disabled = nameInput.value.trim() === ws.name || nameInput.value.trim().length < 2)
      nameInput.addEventListener('input', () => {
        setFieldError(nameField, '')
        sync()
      })
      const form = h('form', { class: 'inline-form max-w-lg' }, h('div', { class: 'grow' }, nameField), canManage ? save : null)
      form.addEventListener('submit', async (e) => {
        e.preventDefault()
        if (!canManage) return
        setLoading(save, true)
        try {
          const { data: updated } = await api.patch('/workspace/', { name: nameInput.value })
          ws = updated
          await auth.refreshUser()
          toast.success('Workspace renamed')
        } catch (err) {
          setFieldError(nameField, fieldErrors(err).name || errorMessage(err))
        } finally {
          setLoading(save, false)
          sync()
        }
      })
      box.replaceChildren(
        settingsSection('Workspace name', 'Shown in the workspace switcher and to everyone on your team.', form, canManage ? null : adminOnlyNote()),
        settingsSection(
          'Details',
          null,
          h(
            'dl',
            { class: 'set-dl' },
            h('dt', { class: 'subtle' }, 'Your role'),
            h('dd', null, statusBadge(ws.role)),
            h('dt', { class: 'subtle' }, 'Members'),
            h('dd', { class: 'heading' }, String(ws.member_count ?? '')),
            h('dt', { class: 'subtle' }, 'Workspace ID'),
            h('dd', { class: 'mono text-xs muted' }, ws.slug || ''),
            h('dt', { class: 'subtle' }, 'Created'),
            h('dd', { class: 'heading' }, formatDate(ws.created_at)),
          ),
        ),
      )
    })
    .catch((err) => box.replaceChildren(emptyState({ title: "Couldn't load the workspace", description: errorMessage(err), compact: true })))
}

/* ------------------------------------------------------------------ members */
const ROLE_OPTIONS = [
  { value: 'member', label: 'Member' },
  { value: 'admin', label: 'Admin' },
]

function membersTab(box, { canManage }) {
  const list = h('div', null, skeleton({ height: '128px' }))
  const countNote = h('p', { class: 'mt-1 text-sm muted' })

  async function loadMembers() {
    try {
      const { data: members } = await api.get('/workspace/members/')
      countNote.textContent = `${members.length} ${members.length === 1 ? 'person has' : 'people have'} access to this workspace.`
      list.replaceChildren(
        h(
          'ul',
          { class: 'list-box' },
          members.map((m) => {
            const isMe = m.email === auth.user?.email
            const editable = canManage && m.role !== 'owner' && !isMe
            let controls = statusBadge(m.role)
            if (editable) {
              const roleSel = h(
                'select',
                { class: 'mini-select', 'aria-label': `Role for ${m.email}` },
                ROLE_OPTIONS.map((o) => h('option', { value: o.value }, o.label)),
              )
              roleSel.value = m.role
              roleSel.addEventListener('change', async () => {
                try {
                  await api.patch(`/workspace/members/${m.id}/`, { role: roleSel.value })
                  toast.success(`${m.email} is now ${roleSel.value === 'admin' ? 'an admin' : 'a member'}`)
                  loadMembers()
                } catch (err) {
                  toast.error(errorMessage(err))
                  roleSel.value = m.role
                }
              })
              controls = [roleSel, h('button', { class: 'icon-btn is-danger', 'aria-label': `Remove ${m.email}`, onClick: () => remove(m) }, icon(X))]
            }
            return h(
              'li',
              { class: 'list-row wrap' },
              avatar({ name: m.full_name, handle: m.email, size: 34 }),
              h(
                'div',
                { class: 'grow' },
                h('p', { class: 'truncate text-sm medium heading' }, m.full_name || m.email.split('@')[0], ' ', isMe ? h('span', { class: 'text-xs subtle', style: { fontWeight: 400 } }, '(you)') : null),
                h('p', { class: 'truncate text-xs muted' }, `${m.email} · joined ${formatDate(m.joined_at)}`),
              ),
              controls,
            )
          }),
        ),
      )
    } catch (err) {
      list.replaceChildren(h('p', { class: 'text-sm danger' }, errorMessage(err)))
    }
  }

  function remove(m) {
    confirmDialog({
      title: `Remove ${m.email}?`,
      message: 'They lose access to this workspace immediately. Their account and any other workspaces are unaffected.',
      confirmLabel: 'Remove',
      onConfirm: async () => {
        try {
          await api.delete(`/workspace/members/${m.id}/`)
          toast.success(`${m.email} removed`)
          loadMembers()
        } catch (err) {
          toast.error(errorMessage(err))
          throw err
        }
      },
    })
  }

  let addForm = adminOnlyNote()
  if (canManage) {
    const emailField = field({ class: 'grow' }, input({ icon: Mail, type: 'email', placeholder: 'teammate@agency.com', 'aria-label': 'Teammate email' }))
    const email = emailField._control
    const role = select({ options: ROLE_OPTIONS, value: 'member', class: 'w-32', 'aria-label': 'Role' })
    const add = button({ type: 'submit', icon: UserPlus, disabled: true }, 'Add')
    email.addEventListener('input', () => {
      setFieldError(emailField, '')
      add.disabled = !email.value.trim()
    })
    addForm = h('form', { class: 'inline-form max-w-xl' }, emailField, role, add)
    addForm.addEventListener('submit', async (e) => {
      e.preventDefault()
      setLoading(add, true)
      try {
        const { data } = await api.post('/workspace/members/', { email: email.value, role: inputOf(role).value })
        toast.success(`${data.email} added as ${data.role}`)
        email.value = ''
        inputOf(role).value = 'member'
        loadMembers()
      } catch (err) {
        setFieldError(emailField, fieldErrors(err).email || errorMessage(err))
      } finally {
        setLoading(add, false)
        add.disabled = !email.value.trim()
      }
    })
  }

  const membersSection = settingsSection('Members', null, list)
  membersSection.firstChild.append(countNote)
  box.replaceChildren(
    settingsSection('Add a teammate', 'They need a CREATRIX account first. Admins can manage the team and Instagram connection; members can do everything else.', addForm),
    membersSection,
  )
  loadMembers()
}

/* ------------------------------------------------------------------ instagram */
function instagramTab(box, { canManage, onCleanup }) {
  const banner = syncBanner()
  onCleanup(banner.destroy)
  const li = (title, ...rest) => h('li', null, h('b', { class: 'heading' }, title), ' ', rest)
  box.replaceChildren(
    settingsSection('Connection', 'The agency Instagram Business or Creator account CREATRIX reads public creator data through.', banner.el, canManage ? null : adminOnlyNote()),
    settingsSection(
      'How syncing works',
      null,
      h(
        'ul',
        { class: 'max-w-2xl stack-sm text-sm muted' },
        li('Daily:', 'every connected workspace is refreshed once a day by the scheduler (', h('code', { class: 'code' }, 'manage.py run_scheduler'), ' or a cron job).'),
        li('On demand:', '“Sync latest” refreshes every Instagram creator in the background. You can keep working while it runs.'),
        li(
          'Demo vs live:',
          'without an access token, syncs use realistic demo data. Add a long-lived Graph API token to pull real metrics. Only Business and Creator profiles are visible to the API; personal accounts are flagged as “not found”.',
        ),
        li('Failures', 'mark the creator as needing attention and are listed per run in ', h('a', { href: '/app/sync-history', class: 'link' }, 'Sync history'), '.'),
      ),
    ),
  )
}

/* ------------------------------------------------------------------ tags */
function tagsTab(box) {
  const listBox = h('div', null, skeleton({ height: '160px' }))
  const newTag = input({ placeholder: 'New tag, e.g. diwali-2026', 'aria-label': 'New tag' })
  const add = button({ type: 'submit', icon: Plus, disabled: true }, 'Add')
  newTag.addEventListener('input', () => (add.disabled = !newTag.value.trim()))
  const form = h('form', { class: 'row gap-2 mb-4 max-w-md' }, newTag, add)
  form.addEventListener('submit', async (e) => {
    e.preventDefault()
    setLoading(add, true)
    try {
      await api.post('/tags/', { name: newTag.value })
      newTag.value = ''
      load()
    } catch (err) {
      toast.error(fieldErrors(err).name || errorMessage(err))
    } finally {
      setLoading(add, false)
      add.disabled = !newTag.value.trim()
    }
  })

  let editing = null
  let tags = []

  async function load() {
    try {
      const { data } = await api.get('/tags/')
      tags = data
      paint()
    } catch (err) {
      listBox.replaceChildren(h('p', { class: 'text-sm danger' }, errorMessage(err)))
    }
  }

  function remove(t) {
    confirmDialog({
      title: `Delete #${t.name}?`,
      message: `It will be removed from ${t.usage || 0} ${t.usage === 1 ? 'creator' : 'creators'}. The creators themselves are not affected.`,
      confirmLabel: 'Delete tag',
      onConfirm: async () => {
        try {
          await api.delete(`/tags/${t.id}/`)
          toast.success(`#${t.name} deleted`)
          load()
        } catch (err) {
          toast.error(errorMessage(err))
          throw err
        }
      },
    })
  }

  function paint() {
    if (!tags.length) {
      listBox.replaceChildren(emptyState({ icon: Tag, title: 'No tags yet', description: 'Add one above, or tag creators from the influencer table.', compact: true }))
      return
    }
    listBox.replaceChildren(
      h(
        'ul',
        { class: 'list-box' },
        tags.map((t) => {
          if (editing === t.id) {
            const name = input({ value: t.name, class: 'input-sm', 'aria-label': 'Tag name', autofocus: true })
            const renameForm = h(
              'form',
              { class: 'row gap-2 grow' },
              name,
              button({ type: 'submit', size: 'icon', variant: 'secondary', 'aria-label': 'Save' }, icon(Check)),
              button({ size: 'icon', variant: 'ghost', 'aria-label': 'Cancel', onClick: () => ((editing = null), paint()) }, icon(X)),
            )
            renameForm.addEventListener('submit', async (e) => {
              e.preventDefault()
              try {
                await api.patch(`/tags/${t.id}/`, { name: name.value })
                toast.success('Tag renamed on every creator')
                editing = null
                load()
              } catch (err) {
                toast.error(fieldErrors(err).name || errorMessage(err))
              }
            })
            queueMicrotask(() => name.focus())
            return h('li', { class: 'list-row', style: { padding: '10px 16px' } }, renameForm)
          }
          return h(
            'li',
            { class: 'list-row', style: { padding: '10px 16px' } },
            h('span', { class: 'tag-chip' }, `#${t.name}`),
            h('a', { href: `/app/influencers?search=${encodeURIComponent(t.name)}`, class: 'grow text-xs muted hover-heading' }, `${t.usage} ${t.usage === 1 ? 'creator' : 'creators'}`),
            h('button', { class: 'icon-btn', 'aria-label': `Rename ${t.name}`, onClick: () => ((editing = t.id), paint()) }, icon(Pencil, 'icon-sm')),
            h('button', { class: 'icon-btn is-danger', 'aria-label': `Delete ${t.name}`, onClick: () => remove(t) }, icon(Trash2, 'icon-sm')),
          )
        }),
      ),
    )
  }

  box.replaceChildren(
    settingsSection(
      'Tags',
      'Shared labels for grouping creators (e.g. a season, a client, “repeat-collab”). Renaming or deleting a tag updates every creator that has it.',
      form,
      listBox,
    ),
  )
  load()
}

/* ------------------------------------------------------------------ account */
function accountTab(box) {
  const user = auth.user || {}
  const nameField = field({ label: 'Full name' }, input({ value: user.full_name || '', placeholder: 'Your name' }))
  const name = nameField._control
  const saveName = button({ type: 'submit', disabled: true }, 'Save profile')
  name.addEventListener('input', () => (saveName.disabled = name.value.trim() === (auth.user?.full_name || '')))
  const profileForm = h(
    'form',
    { class: 'max-w-md stack-md' },
    nameField,
    field({ label: 'Email', hint: "Your login email can't be changed here." }, input({ value: user.email || '', disabled: true })),
    saveName,
  )
  profileForm.addEventListener('submit', async (e) => {
    e.preventDefault()
    setLoading(saveName, true)
    try {
      await api.patch('/auth/me/', { full_name: name.value })
      await auth.refreshUser()
      toast.success('Name updated')
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setLoading(saveName, false)
      saveName.disabled = name.value.trim() === (auth.user?.full_name || '')
    }
  })

  const pw = {
    current_password: field({ label: 'Current password' }, passwordInput({ autocomplete: 'current-password' })),
    new_password: field({ label: 'New password' }, passwordInput({ autocomplete: 'new-password' })),
    confirm: field({ label: 'Confirm new password' }, passwordInput({ autocomplete: 'new-password' })),
  }
  Object.values(pw).forEach((w) => w._control.addEventListener('input', () => setFieldError(w, '')))
  const savePw = button({ type: 'submit' }, 'Change password')
  const pwForm = h('form', { novalidate: true, class: 'max-w-md stack-md' }, Object.values(pw), savePw)
  pwForm.addEventListener('submit', async (e) => {
    e.preventDefault()
    const v = Object.fromEntries(Object.entries(pw).map(([k, w]) => [k, w._control.value]))
    const errs = {}
    if (!v.current_password) errs.current_password = 'Enter your current password.'
    if (v.new_password.length < 8) errs.new_password = 'Use at least 8 characters.'
    else if (v.new_password !== v.confirm) errs.confirm = 'Passwords don’t match.'
    Object.entries(pw).forEach(([k, w]) => setFieldError(w, errs[k]))
    if (Object.keys(errs).length) return
    setLoading(savePw, true)
    try {
      await api.post('/auth/password/', { current_password: v.current_password, new_password: v.new_password })
      Object.values(pw).forEach((w) => (w._control.value = ''))
      toast.success('Password changed')
    } catch (err) {
      const fe = fieldErrors(err)
      Object.entries(pw).forEach(([k, w]) => setFieldError(w, fe[k]))
      if (!Object.keys(fe).length) toast.error(errorMessage(err))
    } finally {
      setLoading(savePw, false)
    }
  })

  box.replaceChildren(
    settingsSection('Profile', 'How you appear to teammates.', profileForm),
    settingsSection('Password', 'Use 8+ characters with letters, numbers and a symbol.', pwForm),
    settingsSection('Session', null, button({ variant: 'secondary', onClick: () => auth.logout() }, 'Log out of CREATRIX')),
  )
}

/* ------------------------------------------------------------------ page */
const TABS = [
  { key: 'workspace', label: 'Workspace', icon: Building2, render: workspaceTab },
  { key: 'members', label: 'Members', icon: Users, render: membersTab },
  { key: 'instagram', label: 'Instagram', icon: 'instagram', render: instagramTab },
  { key: 'tags', label: 'Tags', icon: Tag, render: tagsTab },
  { key: 'account', label: 'Account', icon: User, render: accountTab },
]

export default function SettingsPage(root) {
  document.title = 'Settings · CREATRIX'
  const canManage = ['owner', 'admin'].includes(auth.workspace?.role)
  const nav = h('nav', { class: 'settings-tabs scroll-thin', 'aria-label': 'Settings sections' })
  const panel = h('div', { class: 'card' })
  let tabCleanups = []

  function show(q) {
    const active = TABS.find((t) => t.key === q.get('tab')) || TABS[0]
    nav.replaceChildren(
      ...TABS.map((t) =>
        h(
          'button',
          { class: cx('seg-btn', t.key === active.key && 'is-active'), onClick: () => setQuery({ tab: t.key }, { resetPage: false }) },
          t.icon === 'instagram' ? instagramIcon() : icon(t.icon),
          t.label,
        ),
      ),
    )
    tabCleanups.forEach((fn) => fn())
    tabCleanups = []
    active.render(panel, { canManage, onCleanup: (fn) => tabCleanups.push(fn) })
  }

  root.replaceChildren(
    h(
      'div',
      { class: 'stack' },
      h('div', { class: 'page-head' }, h('div', null, h('h1', null, 'Settings'), h('p', null, `Manage ${auth.workspace?.name || 'your workspace'}, your team and your account.`))),
      nav,
      panel,
    ),
  )
  show(query())

  return {
    update: ({ query: q }) => show(q),
    destroy: () => tabCleanups.forEach((fn) => fn()),
  }
}
