/**
 * CSV import in three steps: upload -> map columns + preview -> result.
 * openImportModal({ onImported })
 */
import { ArrowRight, CircleCheck, FileSpreadsheet, TriangleAlert, Upload } from 'lucide'
import api, { errorMessage, saveBlob } from '../../lib/api.js'
import { cx, h, icon } from '../../lib/dom.js'
import { alert, button, checkbox, setLoading } from '../../ui/core.js'
import { openModal } from '../../ui/overlays.js'

const FIELD_LABELS = {
  handle: 'Handle *',
  name: 'Name',
  platform: 'Platform',
  followers: 'Followers',
  following: 'Following',
  posts_count: 'Posts',
  avg_likes: 'Avg likes',
  avg_comments: 'Avg comments',
  engagement_rate: 'Engagement %',
  categories: 'Categories',
  tags: 'Tags',
  location: 'Location',
  phone: 'Phone',
  email: 'Email',
  rate_reel: 'Reel rate',
  rate_story: 'Story rate',
  rate_post: 'Post rate',
  rate_currency: 'Currency',
  is_ugc: 'UGC (yes/no)',
  notes: 'Notes',
}

const TEMPLATE =
  'handle,name,followers,category,city,email,phone,reel rate,story rate,post rate,tags,ugc\n' +
  'kiara.style,Kiara Mehta,84200,fashion;beauty,Mumbai,kiara@example.com,+91 9800000000,15000,5000,10000,diwali-2026,yes\n'

export function openImportModal({ onImported } = {}) {
  let file = null
  let preview = null
  let mapping = {}
  let updateExisting = true

  const errorSlot = h('div')
  const setError = (msg) => errorSlot.replaceChildren(msg ? h('div', { class: 'mb-4' }, alert(msg, 'danger', TriangleAlert)) : '')
  const stepBox = h('div')

  const m = openModal({
    size: 'xl',
    title: 'Import influencers from CSV',
    description: 'Upload a spreadsheet export, map its columns, check the preview, then import.',
    content: [errorSlot, stepBox],
  })

  /* ---------------- step 1: upload ---------------- */
  function showUpload() {
    file = null
    preview = null
    mapping = {}
    setError('')
    m.setFooter()
    const tile = h('div', { class: 'icon-tile' }, icon(FileSpreadsheet, 'icon-lg'))
    const title = h('p', { class: 'medium heading' }, 'Drop a CSV here or click to browse')
    const picker = h('input', { type: 'file', accept: '.csv,text/csv', class: 'hidden' })
    const zone = h(
      'div',
      { class: 'dropzone', role: 'button', tabindex: '0' },
      tile,
      title,
      h('p', { class: 'mt-1 text-sm muted' }, 'Up to 5 MB / 5,000 rows. Existing handles are updated, not duplicated.'),
      picker,
    )

    async function choose(picked) {
      if (!picked) return
      if (!picked.name.toLowerCase().endsWith('.csv')) return setError('Please choose a .csv file.')
      setError('')
      tile.replaceChildren(icon(Upload, 'icon-lg bouncing'))
      title.textContent = 'Reading file…'
      file = picked
      try {
        const body = new FormData()
        body.append('file', picked)
        const { data } = await api.post('/influencers/import/preview/', body)
        preview = data
        mapping = { ...data.suggested_mapping }
        showMap()
      } catch (err) {
        setError(errorMessage(err, 'Could not read that file.'))
        tile.replaceChildren(icon(FileSpreadsheet, 'icon-lg'))
        title.textContent = 'Drop a CSV here or click to browse'
      }
    }

    zone.addEventListener('click', () => picker.click())
    zone.addEventListener('keydown', (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), picker.click()))
    picker.addEventListener('change', () => choose(picker.files?.[0]))
    zone.addEventListener('dragover', (e) => {
      e.preventDefault()
      zone.classList.add('is-drag')
    })
    zone.addEventListener('dragleave', () => zone.classList.remove('is-drag'))
    zone.addEventListener('drop', (e) => {
      e.preventDefault()
      zone.classList.remove('is-drag')
      choose(e.dataTransfer.files?.[0])
    })

    const template = h('button', { class: 'mt-4 text-sm link', type: 'button' }, 'Download a template CSV')
    template.addEventListener('click', () => saveBlob(new Blob([TEMPLATE], { type: 'text/csv' }), 'creatrix-import-template.csv'))
    stepBox.replaceChildren(zone, template)
  }

  /* ---------------- step 2: map + preview ---------------- */
  function showMap() {
    const back = button({ variant: 'secondary', onClick: showUpload }, 'Back')
    const run = button({ iconRight: ArrowRight }, `Import ${preview.row_count} rows`)
    run.addEventListener('click', () => runImport(run))
    m.setFooter(back, run)

    const tableBox = h('div', { class: 'scroll-thin mt-3 table-scroll', style: { border: '1px solid var(--border)', borderRadius: 'var(--radius)' } })
    const paintPreview = () => {
      run.disabled = !mapping.handle
      const mapped = Object.keys(FIELD_LABELS).filter((k) => mapping[k])
      tableBox.replaceChildren(
        h(
          'table',
          { class: 'preview-table' },
          h('thead', null, h('tr', null, mapped.map((k) => h('th', null, FIELD_LABELS[k])))),
          h(
            'tbody',
            null,
            preview.sample.map((row) => h('tr', null, mapped.map((k) => h('td', null, row[mapping[k]] || h('span', { class: 'subtle' }, '—'))))),
          ),
        ),
        mapped.length ? null : h('p', { class: 'center text-xs subtle', style: { padding: '16px' } }, 'Map at least the handle column.'),
      )
    }

    const selects = Object.entries(FIELD_LABELS).map(([key, label]) => {
      const name = h('span', { class: 'shrink-0' }, label)
      const sel = h('select', { class: 'map-select truncate' }, h('option', { value: '' }, '— skip —'), preview.headers.map((hd) => h('option', { value: hd }, hd)))
      sel.value = mapping[key] || ''
      const paint = () => {
        sel.classList.toggle('is-mapped', Boolean(mapping[key]))
        name.className = cx('shrink-0', mapping[key] ? 'heading' : 'muted')
      }
      sel.addEventListener('change', () => {
        mapping = { ...mapping, [key]: sel.value || null }
        paint()
        paintPreview()
      })
      paint()
      return h('label', { class: 'row justify-between gap-3 text-sm' }, name, sel)
    })

    const update = checkbox({ checked: updateExisting, label: 'Update existing', onChange: (v) => update.set((updateExisting = v)) })

    stepBox.replaceChildren(
      h(
        'div',
        { class: 'stack-lg' },
        h(
          'div',
          null,
          h('h3', { class: 'text-sm semibold' }, 'Map columns'),
          h(
            'p',
            { class: 'mt-1 text-xs muted' },
            'We matched what we could from ',
            h('b', { class: 'body' }, file.name),
            '. Only ',
            h('b', { class: 'body' }, 'Handle'),
            ' is required. Blank cells never overwrite existing data.',
          ),
          h('div', { class: 'map-grid' }, selects),
        ),
        h('div', null, h('h3', { class: 'text-sm semibold' }, `Preview (first ${preview.sample.length} of ${preview.row_count} rows)`), tableBox),
        h('label', { class: 'check-label' }, update, 'Update creators that are already in the workspace'),
      ),
    )
    paintPreview()
  }

  async function runImport(btn) {
    setError('')
    setLoading(btn, true)
    try {
      const body = new FormData()
      body.append('file', file)
      body.append('mapping', JSON.stringify(mapping))
      body.append('update_existing', String(updateExisting))
      const { data } = await api.post('/influencers/import/', body)
      showDone(data)
      onImported?.()
    } catch (err) {
      setError(errorMessage(err, 'Import failed.'))
      setLoading(btn, false)
    }
  }

  /* ---------------- step 3: result ---------------- */
  function showDone(result) {
    m.setFooter(button({ onClick: m.close }, 'Done'))
    stepBox.replaceChildren(
      h(
        'div',
        { class: 'center', style: { padding: '24px 0' } },
        h('div', { class: 'done-icon' }, icon(CircleCheck, 'icon-xl')),
        h('h3', { class: 'text-lg' }, 'Import complete'),
        h(
          'div',
          { class: 'result-grid' },
          [
            ['Created', result.created, 'lime'],
            ['Updated', result.updated, 'cyan'],
            ['Errors', result.error_count, result.error_count ? 'danger' : 'muted'],
          ].map(([label, n, color]) => h('div', { class: 'card', style: { padding: '12px' } }, h('p', { class: cx('display semibold', color), style: { fontSize: '24px' } }, String(n)), h('p', { class: 'text-xs subtle' }, label))),
        ),
        result.errors?.length
          ? h(
              'div',
              { class: 'err-list' },
              result.errors.map((e) => h('p', null, h('span', { class: 'subtle' }, `Row ${e.row}: `), h('span', { class: 'danger' }, e.error))),
            )
          : null,
        h('p', { class: 'mt-5 text-xs muted' }, 'New creators fill in metrics on the next Instagram sync.'),
      ),
    )
  }

  showUpload()
  return m
}
