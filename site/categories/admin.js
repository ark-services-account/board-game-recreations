const $ = (selector, parent = document) => parent.querySelector(selector)
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => '&#' + char.charCodeAt(0) + ';')
const alphabet = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ']
let overview, entries = [], offset = 0, selected, busy = false, tab = 'entries'
let categoryDraft
const empty = { id:'',name:'',source:'',description:'',categories:[],scope:'all',aliases:[],hints:[],enabled:true }

function say(text) { $('#notice').textContent = text }

async function api(action,data = {}) {
  const response = await fetch('/api/categories',{
    method:'POST', headers:{ 'Content-Type':'application/json','X-Ark':'1' },
    body:JSON.stringify({ ...data,action }),
  })
  const result = await response.json()
  if (!response.ok) throw Error(result.error || 'Request failed.')
  return result
}

async function run(operation) {
  if (busy) return
  busy = true
  say('')
  try { await operation() }
  catch (error) { say(error.message) }
  finally { busy = false }
}

function filters() {
  return Object.fromEntries(new FormData($('#search')))
}

async function search() {
  const result = await api('adminSearch',{ ...filters(),offset })
  entries = result.entries
  $('#entries-list').innerHTML = entries.length ? `<ul class="player-list">${entries.map((entry,i) =>
    `<li><span class="label">${esc(entry.name)}<small style="display:block">${esc(entry.categories.join(', '))}${entry.enabled ? '' : ' · disabled'}</small></span>
    <button class="quiet" data-edit="${i}" aria-label="Edit ${esc(entry.name)}">Edit</button></li>`).join('')}</ul>` : '<p>No matching answers.</p>'
  $('#prev').disabled = offset === 0
  $('#next').disabled = !result.more
  $('#page').textContent = 'Page ' + (offset/50+1)
}

function edit(entry = empty) {
  selected = entry.id || null
  const form = $('#entry')
  $('#edit-title').textContent = selected ? 'Edit ' + entry.name : 'Add verified answer'
  form.elements.id.value = entry.id
  form.elements.id.readOnly = Boolean(selected)
  form.elements.label.value = entry.name
  for (const key of ['description','source','scope']) form.elements[key].value = entry[key]
  for (const key of ['enabled','verified','familiar']) form.elements[key].checked = Boolean(entry[key])
  form.elements.aliases.value = entry.aliases.join('\n')
  form.elements.hints.value = entry.hints.map(hint => hint.level + ' | ' + hint.clue).join('\n')
  $('#memberships').innerHTML = overview.categories.map(category =>
    `<label class="check"><input type="checkbox" name="category" value="${esc(category.id)}" ${entry.categories.includes(category.id) ? 'checked' : ''}>${esc(category.label)}</label>`).join('')
  $('#disable').disabled = !selected || !entry.enabled
}

function entryForm(form) {
  const values = new FormData(form)
  const lines = key => String(values.get(key)).split('\n').map(line => line.trim()).filter(Boolean)
  return {
    id: values.get('id').trim(), name: values.get('label').trim(), source: values.get('source').trim(),
    description: values.get('description').trim(), scope: values.get('scope'),
    categories: values.getAll('category'), aliases: lines('aliases'),
    hints: lines('hints').map(line => {
      const split = line.indexOf('|')
      return { level: line.slice(0,split).trim(), clue: line.slice(split+1).trim() }
    }),
    enabled: values.has('enabled'), verified: values.has('verified'), familiar: values.has('familiar'),
  }
}

function renderCoverage() {
  $('#coverage-table').innerHTML = `<table><caption>Verified entries per category. Cells show total and commonly recognised counts.</caption>
    <thead><tr><th scope="col">Letter</th><th scope="col">Coverage</th><th scope="col">Difficulty</th>
      ${overview.categories.filter(c => c.enabled).map(c => `<th scope="col">${esc(c.label)}</th>`).join('')}</tr></thead>
    <tbody>${overview.coverage.map(row => `<tr><th scope="row">${row.letter}</th>
      <td>${row.covered}/${row.total}${row.eligible ? ' ✓' : ''}</td><td>${row.difficulty.toFixed(2)}</td>
      ${Object.values(row.byCategory).map(x => `<td>${x.total} · ${x.common}</td>`).join('')}</tr>`).join('')}</tbody></table>`
}

function renderReview() {
  $('#review-rows').innerHTML = overview.rejections.length ? `<div class="summary-table"><table><thead><tr>
    <th>Answer</th><th>Category</th><th>Rejected</th><th>Reported</th><th>Review</th></tr></thead><tbody>
    ${overview.rejections.map((row,i) => `<tr><th scope="row">${esc(row.sample)}</th><td>${esc(row.category)}</td>
      <td>${row.count}</td><td>${row.reports}</td><td><div class="actions">
      <button class="quiet" data-review="${i}" data-state="reviewed">Reviewed</button>
      <button class="quiet" data-review="${i}" data-state="dismissed">Dismiss</button></div></td></tr>`).join('')}</tbody></table></div>`
    : '<p>There are no open submissions.</p>'
}

function categoryRow(category,i) {
  return `<tr><td><label><span class="muted">Position</span><input type="number" name="order" min="1" max="60" required value="${i+1}"></label></td>
    <td><input name="id" aria-label="Category ID" required pattern="[a-z][a-z0-9\\-]{0,29}" maxlength="30"
      ${category.id ? 'readonly' : ''} value="${esc(category.id)}"></td>
    <td><input name="label" aria-label="Category label" required maxlength="70" value="${esc(category.label)}"></td>
    <td><textarea name="policy" aria-label="Eligibility policy" required maxlength="500">${esc(category.policy)}</textarea></td>
    <td><input name="enabled" aria-label="Category enabled" type="checkbox" ${category.enabled ? 'checked' : ''}></td></tr>`
}

async function refreshOverview() {
  overview = await api('adminOverview',{ worldwide:$('#worldwide').checked })
  const select = $('#search select[name=category]')
  const previous = select.value
  select.innerHTML = '<option value="">All categories</option>' + overview.categories.map(c =>
    `<option value="${esc(c.id)}">${esc(c.label)}</option>`).join('')
  select.value = previous
  if (!categoryDraft) {
    $('#category-rows').innerHTML = overview.categories.map(categoryRow).join('')
  }
  if (tab === 'coverage') renderCoverage()
  if (tab === 'review') renderReview()
  if (tab === 'audit') $('#audit-rows').innerHTML = overview.audit.map(item =>
    `<details><summary>${esc(new Date(item.stamp).toLocaleString())} · ${esc(item.actor)} · ${esc(item.action)} · ${esc(item.target)}</summary><pre>${esc(item.detail)}</pre></details>`).join('')
    || '<p>No changes recorded.</p>'
}

$('#admin').addEventListener('click',event => {
  const button = event.target.closest('button')
  if (!button) return
  const { tab: section, edit: item, review, state } = button.dataset
  if (section) void run(async () => {
    tab = section
    for (const control of document.querySelectorAll('[data-tab]')) {
      const active = control.dataset.tab === tab
      control.setAttribute('aria-pressed',String(active))
      $('#' + control.dataset.tab).hidden = !active
    }
    if (['review','coverage','audit'].includes(tab)) await refreshOverview()
  })
  if (item !== undefined) {
    edit(entries[Number(item)])
    $('#entry input[name=label]').focus()
  }
  if (review !== undefined) void run(async () => {
    const { category, normalized } = overview.rejections[Number(review)]
    await api('adminReview',{ category,normalized,state })
    await refreshOverview()
    say('Review saved.')
  })
})
$('#search').onsubmit = event => { event.preventDefault(); void run(async () => { offset = 0; await search() }) }
$('#prev').onclick = () => run(async () => { offset = Math.max(0,offset-50); await search() })
$('#next').onclick = () => run(async () => { offset += 50; await search() })
$('#new').onclick = () => { edit(); $('#entry input[name=id]').focus() }
$('#entry').onsubmit = event => {
  event.preventDefault()
  const entry = entryForm(event.currentTarget)
  void run(async () => {
    await api('adminSave',{ entry })
    edit(entry)
    await search()
    say('Answer saved.')
  })
}
$('#disable').onclick = () => run(async () => {
  await api('adminDisable',{ id:selected })
  const entry = entryForm($('#entry'))
  edit({ ...entry,enabled:false })
  await search()
  say('Answer disabled.')
})
$('#merge').onsubmit = event => {
  event.preventDefault()
  const form = event.currentTarget
  const fields = Object.fromEntries(new FormData(form))
  void run(async () => {
    await api('adminMerge',fields)
    form.reset()
    edit()
    await search()
    say('Entries merged.')
  })
}
$('#worldwide').onchange = () => run(refreshOverview)
$('#category-form').oninput = () => { categoryDraft = true }
$('#new-category').onclick = () => {
  const table = $('#category-rows')
  if (table.children.length >= 60) return say('Maximum 60 categories.')
  table.insertAdjacentHTML('beforeend',categoryRow({ id:'',label:'',policy:'',enabled:false },table.children.length))
  table.lastElementChild.querySelector('[name=id]').focus()
  categoryDraft = true
}
$('#category-form').onsubmit = event => {
  event.preventDefault()
  const categories = [...$('#category-rows').rows].map(row => ({
    id:$('[name=id]',row).value.trim(),label:$('[name=label]',row).value.trim(),
    policy:$('[name=policy]',row).value.trim(),enabled:$('[name=enabled]',row).checked,
    ordinal:Number($('[name=order]',row).value),
  })).sort((a,b) => a.ordinal - b.ordinal)
  void run(async () => {
    await api('adminCategories',{ categories })
    categoryDraft = false
    await refreshOverview()
    edit()
    say('Categories saved.')
  })
}
$('#export').onclick = () => run(async () => {
  const result = await api('adminExport')
  const url = URL.createObjectURL(new Blob([JSON.stringify(result,null,2)],{ type:'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = '20-categories-answer-bank.json'
  link.click()
  setTimeout(() => URL.revokeObjectURL(url),1000)
  say('Answer bank exported.')
})
$('#import').onsubmit = event => {
  event.preventDefault()
  const form = event.currentTarget
  const file = form.querySelector('input[type=file]').files[0]
  void run(async () => {
    const dataset = JSON.parse(await file.text())
    const entries = Array.isArray(dataset) ? dataset : dataset.entries
    if (!Array.isArray(entries) || !entries.length || entries.length > 500) throw Error('Choose a file with 1–500 answer records.')
    await api('adminImport',{ entries })
    form.reset()
    say('Import completed.')
  })
}

$('#search select[name=letter]').innerHTML = '<option value="">All letters</option>' +
  alphabet.map(letter => `<option>${letter}</option>`).join('')
void run(async () => {
  const config = await api('config')
  if (!config.admin) { say('Sign in with a Game Room administrator account, then reload this page.'); return }
  await refreshOverview()
  $('#admin').hidden = false
  edit()
  await search()
})
