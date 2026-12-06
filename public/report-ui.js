// Church Development Network (ministries) and the status Reports screen. Loaded after ui.js.
// Uses sb, esc, toast, openModal, closeModal, people, wsRows, members, attendance, pageHead, tabs from the other files.
const reportView = { church: 'Barra', month: '2026-09', tab: 'progress', ministryChurch: 'Barra' };
let reportInputs = {}, reportError = ''; // {church: {period: {key: value}}}

async function loadReportInputs() {
  reportInputs = {}; reportError = '';
  if (!peopleAllowed()) return;
  for (let from = 0; ; from += 1000) {
    const { data, error } = await sb.from('report_inputs').select('*').order('church').order('period').order('key').range(from, from + 999);
    if (error) { reportError = error.message; break; }
    data.forEach(r => ((reportInputs[r.church] ||= {})[r.period] ||= {})[r.key] = Number(r.value));
    if (data.length < 1000) break;
  }
}
const inputsOf = church => reportInputs[church] || {};

// Life Group attendance rows with the member's category and church, for the month calculation
function lgRows() {
  const rows = [], byId = new Map(members.map(m => [m.id, m]));
  for (const [mid, lgs] of Object.entries(attendance)) {
    const m = byId.get(mid); if (!m || !m.church) continue;
    const cat = (m.category || '').toUpperCase();
    if (!People.CATEGORIES.includes(cat)) continue;
    for (const byYear of Object.values(lgs)) for (const [y, months] of Object.entries(byYear)) for (const [mo, weeks] of Object.entries(months))
      for (const [w, present] of Object.entries(weeks)) rows.push({ category: cat, church: m.church, year: Number(y), month: Number(mo), week: w, present: !!present });
  }
  return rows;
}
function reportCtx(church) {
  return { church, people, wsRows, lgRows: lgRows(), inputs: inputsOf(church) };
}

// ───────────── Ministries ─────────────
function afterPersonChange(church) { if (currentPage === 'ministries') renderMinistries(); else renderChurch(church); }
function renderMinistries() {
  const c = document.getElementById('page-container');
  if (!peopleAllowed()) { c.innerHTML = '<div class="card">Only admins can see the ministries.</div>'; return; }
  const church = reportView.ministryChurch;
  const mine = churchPeople(church).filter(p => !p.delisted_at);
  const chips = People.CHURCHES.map(x => `<button class="btn btn-sm ${church === x ? 'btn-primary' : 'btn-outline'}" onclick="reportView.ministryChurch='${x}';renderMinistries()">JIL ${x}</button>`).join('');
  const levelBadge = l => `<span class="badge ${l === 'Head' ? 'b-member' : l === 'Member' ? 'b-attendee' : 'b-firsttimer'}">${l || 'No level'}</span>`;
  const none = mine.filter(p => !p.ministry).length;
  c.innerHTML = pageHead('Church Development Network', 'Every ministry in the report, with the people who serve in it.') +
    `<div class="chip-row">${chips}</div>
     <p class="text-sm" style="margin-bottom:10px"><strong>${mine.length - none}</strong> of ${mine.length} people are in a ministry. Open a person from the church list to set their <em>Ministry</em> and <em>Membership Level</em>, or use <strong>+ Add</strong> below.</p>` +
    Report.NETWORKS.map(n => `<div class="card" style="margin-bottom:12px"><div class="card-title">${n.name}</div>` +
      n.list.map(([label]) => {
        const mi = Report.MINISTRIES.findIndex(x => x.label === label);
        const rank = l => { const i = Report.LEVELS.indexOf(l); return i < 0 ? 9 : i; };
        const list = mine.filter(p => p.ministry === label).sort((a, b) => rank(a.membership_level) - rank(b.membership_level) || a.surname.localeCompare(b.surname));
        const n3 = l => list.filter(p => p.membership_level === l).length;
        return `<details class="leader-row"><summary>${esc(label.replace(/^[A-Z]+: /, ''))} · ${list.length}
            <span class="text-xs text-muted">Head ${n3('Head')} · Member ${n3('Member')} · Aspirant ${n3('Aspirant')}</span></summary>
          ${list.map(p => `<div class="list-row" role="button" onclick="openPersonModal('${church}','${p.id}')" style="padding:6px 0"><div class="grow">${esc(fullName(p))}</div>${levelBadge(p.membership_level)}</div>`).join('') || '<p class="text-xs text-muted">No one yet.</p>'}
          <button class="btn btn-outline btn-sm mt-8" onclick="openMinistryAdd('${church}',${mi})">+ Add</button></details>`;
      }).join('') + '</div>').join('') +
    `<p class="text-xs text-muted">The report counts Heads and Members. Aspirants are listed here but not counted until they become Members.</p>`;
  remember();
}
function openMinistryAdd(church, mi) {
  const label = Report.MINISTRIES[mi].label;
  const mine = churchPeople(church).filter(p => !p.delisted_at && p.ministry !== label).sort((a, b) => fullName(a).localeCompare(fullName(b)));
  openModal(`<h3>Add to ${esc(label)}</h3>
    <div class="form-row"><label>Person</label><select id="mn-person"><option value="">Choose…</option>${mine.map(p => `<option value="${p.id}">${esc(fullName(p))}${p.ministry ? ' (now ' + esc(p.ministry) + ')' : ''}</option>`).join('')}</select></div>
    <div class="form-row"><label>Membership Level</label><select id="mn-level">${Report.LEVELS.map(l => `<option ${l === 'Member' ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
    <button class="btn btn-primary btn-block" onclick="saveMinistryAdd('${church}',${mi})">Save</button>
    <button class="btn btn-outline btn-block mt-8" onclick="closeModal()">Cancel</button>`);
}
async function saveMinistryAdd(church, mi) {
  const label = Report.MINISTRIES[mi].label;
  const id = document.getElementById('mn-person').value, level = document.getElementById('mn-level').value;
  if (!id) { toast('Choose a person'); return; }
  const { error } = await sb.from('people').update({ ministry: label, membership_level: level }).eq('id', id).select().single();
  if (error) { toast('Not saved: ' + error.message, 4000); return; }
  Object.assign(people.find(p => p.id === id), { ministry: label, membership_level: level });
  closeModal(); renderMinistries(); toast('Saved ✓');
}

// ───────────── Reports ─────────────
const fmt = n => (n === undefined || n === null || Number.isNaN(n)) ? '' : Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 });
const monthLabel = m => `${Report.MONTH_NAMES[Number(m.slice(5)) - 1][0]}${Report.MONTH_NAMES[Number(m.slice(5)) - 1].slice(1).toLowerCase()} ${m.slice(0, 4)}`;
const FY_MONTHS = ['2026-09', '2026-10', '2026-11', '2026-12', '2027-01', '2027-02', '2027-03', '2027-04', '2027-05', '2027-06', '2027-07', '2027-08'];

function renderReports() {
  const c = document.getElementById('page-container');
  if (!peopleAllowed()) { c.innerHTML = '<div class="card">Only admins can see the reports.</div>'; return; }
  const church = reportView.church;
  const chips = People.CHURCHES.map(x => `<button class="btn btn-sm ${church === x ? 'btn-primary' : 'btn-outline'}" onclick="reportView.church='${x}';renderReports()">JIL ${x}</button>`).join('');
  c.innerHTML = pageHead('Status Reports', 'Monthly status report numbers and the First Quarter export.') +
    (reportError ? `<p class="text-muted">Could not load report numbers: ${esc(reportError)}. Run migration 011 first.</p>` : '') +
    `<div class="chip-row">${chips}</div>` +
    tabs([['progress', 'Progress'], ['month', 'Month'], ['targets', 'Last year & targets'], ['export', 'Quarter export']], reportView.tab, 'pickReportTab') +
    `<div id="rp-body">${reportView.tab === 'progress' ? progressHTML(church) : reportView.tab === 'month' ? monthHTML(church) : reportView.tab === 'targets' ? targetsHTML(church) : exportHTML(church)}</div>`;
  remember();
}
function pickReportTab(k) { reportView.tab = k; renderReports(); }


// ───────────── Progress tracker ─────────────
function progressHTML(church) {
  const ctx = reportCtx(church), p = Report.progress(ctx, FY_MONTHS);
  const hasTargets = Object.keys(inputsOf(church).TARGET || {}).length > 0;
  if (!hasTargets) return '<div class="card">Enter last year\'s accomplishments under <strong>Last year &amp; targets</strong> first. The targets are worked out from them.</div>';
  const now = new Date(), elapsed = Math.min(100, Math.max(0, ((now.getFullYear() - 2026) * 12 + now.getMonth() - 8 + now.getDate() / 31) / 12 * 100));
  const counted = p.rows.filter(r => r.pct !== null);
  const overall = counted.length ? counted.reduce((a, r) => a + Math.min(r.pct, 100), 0) / counted.length : 0;
  const done = counted.filter(r => r.pct >= 100).length;
  const num = (r, v) => r.money ? '₱' + fmt(Math.round(v)) : fmt(Math.round(v * 10) / 10);
  const colour = pc => pc >= 100 ? 'var(--sage)' : pc >= elapsed ? 'var(--navy-light)' : 'var(--amber)';
  const groups = [...new Set(p.rows.map(r => r.group))];
  return `<div class="card" style="margin-bottom:12px">
      <div class="card-title">FY 2026–2027 · JIL ${church}</div>
      <div style="display:flex;gap:16px;flex-wrap:wrap;margin:8px 0">
        <div><div class="stat-num">${Math.round(overall)}%</div><div class="text-xs text-muted">average of all targets</div></div>
        <div><div class="stat-num">${done}<span class="text-sm text-muted"> / ${counted.length}</span></div><div class="text-xs text-muted">targets reached</div></div>
        <div><div class="stat-num">${Math.round(elapsed)}%</div><div class="text-xs text-muted">of the fiscal year gone</div></div>
      </div>
      <p class="text-xs text-muted">Counted from ${p.months.length ? p.months.map(monthLabel).join(', ') : 'no months yet'}. A bar in amber is behind where the year should be; blue is on pace; green means the yearly target is reached.</p></div>` +
    groups.map(g => `<div class="card" style="margin-bottom:12px"><div class="card-title">${g}</div>` + p.rows.filter(r => r.group === g).map(r => {
      const pc = r.pct === null ? 0 : r.pct;
      return `<div style="padding:10px 0;border-top:1px solid var(--border)">
        <div style="display:flex;justify-content:space-between;gap:8px"><span class="fw-600">${r.label}</span><span class="fw-700" style="color:${colour(pc)}">${r.pct === null ? '—' : Math.round(pc) + '%'}</span></div>
        <div style="background:var(--border);border-radius:6px;height:10px;margin:6px 0;position:relative;overflow:hidden"><div style="width:${Math.min(pc, 100)}%;height:100%;background:${colour(pc)}"></div>
          <div style="position:absolute;left:${elapsed}%;top:0;bottom:0;width:2px;background:var(--text)"></div></div>
        <div class="text-xs text-muted" style="display:grid;grid-template-columns:repeat(4,1fr);gap:4px">
          <span>Last year<br><strong style="color:var(--text)">${r.last === null ? '—' : num(r, r.last)}</strong></span>
          <span>Target<br><strong style="color:var(--text)">${num(r, r.target)}</strong></span>
          <span>Done<br><strong style="color:var(--text)">${num(r, r.done)}</strong></span>
          <span>Still needed<br><strong style="color:var(--text)">${num(r, r.left)}</strong></span></div></div>`;
    }).join('') + '</div>').join('') +
    `<p class="text-xs text-muted">Target = this fiscal year's annual target from your CHURCH TARGET sheet. "Done" follows the quarter sheet: membership, Life Groups, workers and areas use the latest month; attendance and tithers are averages; first timers, trainings, finances and evangelism are added up. The black marker shows how far through the fiscal year we are.</p>`;
}

function monthHTML(church) {
  const m = reportView.month, calc = Report.monthCalc(reportCtx(church), m), cells = calc.cells, typed = inputsOf(church)[m] || {};
  const idx = Report.FIRST_QUARTER.indexOf(m);
  const total = (r, col = 'D', n = 5) => Array.from({ length: n }, (_, i) => cells[col + (r + i)] || 0).reduce((a, b) => a + b, 0);
  const table = (title, head, body) => `<div class="card" style="margin-bottom:12px"><div class="card-title">${title}</div>
    <div class="table-wrap"><table class="num-table"><thead><tr><th></th>${head.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table></div></div>`;
  const labels = ['Men', 'Women', 'Y-AM', 'KKB/CYN', 'Children'], ages = ['Senior', 'Adult', 'Youth', 'Children'];
  const pair = (r1, r2, l) => l.map((n, i) => `<tr><th>${n}</th><td>${fmt(cells['D' + (r1 + i)])}</td><td>${fmt(cells['H' + (r2 + i)])}</td></tr>`).join('');
  const auto = `
    ${table('Membership at end of month', ['Category 1', 'Category 2'], labels.map((n, i) => `<tr><th>${n}</th><td>${fmt(cells['D' + (16 + i)])}</td><td>${fmt(cells['D' + (24 + i)])}</td></tr>`).join('') +
      `<tr class="total"><th>Total</th><td>${fmt(total(16))}</td><td>${fmt(total(24))}</td></tr>`)}
    ${table('New membership demographics', ['Category 1', 'Category 2'], ages.map((n, i) => `<tr><th>${n}</th><td>${fmt(cells['H' + (17 + i)])}</td><td>${fmt(cells['H' + (25 + i)])}</td></tr>`).join(''))}
    <p class="text-sm" style="margin:-4px 0 12px">Delisted this month: <strong>${fmt(cells.E31)}</strong></p>
    ${table('Sunday service (average per Sunday, ' + (calc.detail.sundays.length) + ' recorded)', ['Attendance', 'First timers'], pair(35, 35, labels) +
      `<tr class="total"><th>Total</th><td>${fmt(total(35))}</td><td>${fmt(total(35, 'H'))}</td></tr>`)}
    ${table('Sunday service by age group', ['Attendance', 'First timers'], pair(42, 42, ages))}
    ${table('Life Groups (app records)', ['Members', 'Attendance'], labels.map((n, i) => `<tr><th>${n}</th><td>${fmt(cells[String.fromCharCode(68 + i) + 111])}</td><td>${fmt(cells[String.fromCharCode(68 + i) + 112])}</td></tr>`).join(''))}
    ${table('Church Development Network (Heads + Members)', ['Count'], Report.MINISTRIES.map(x => `<tr><th>${esc(x.label)}</th><td>${fmt(cells[x.cell])}</td></tr>`).join(''))}`;
  const input = f => `<div class="form-row"><label>${f.label}</label><input class="rp-in" data-cell="${f.cell}" type="number" inputmode="decimal" step="any" min="0"
      value="${typed[f.cell] ?? ''}" placeholder="${f.cell === 'I9' ? fmt(calc.cells.I9) : ''}"></div>`;
  const groups = []; let last;
  Report.SECTIONS.forEach(s => { if (s.group && s.group === last) groups[groups.length - 1].items.push(s); else { groups.push({ group: s.group, items: [s] }); } last = s.group; });
  const form = groups.map(g => `${g.group ? `<div class="fw-700" style="margin:12px 0 6px;color:var(--navy)">${g.group}</div>` : ''}${g.items.map(s => `
    <details class="leader-row"${!g.group && !s.optional && Object.keys(typed).some(k => s.fields.some(f => f.cell === k)) ? ' open' : ''}><summary>${s.title}${s.optional ? ' <span class="text-xs text-muted">optional</span>' : ''}</summary>
      ${s.note ? `<p class="text-xs text-muted">${s.note}</p>` : ''}<div class="form-grid-2">${s.fields.map(input).join('')}</div></details>`).join('')}`).join('');
  const quarter = idx < 0 ? '' : `<details class="leader-row"><summary>Quarter sheet extras</summary><div class="form-grid-2">${Report.QUARTER_FIELDS.map(([l, r]) =>
    `<div class="form-row"><label>${l}</label><input class="rp-in" data-cell="Q:${r}" type="number" inputmode="decimal" step="any" min="0" value="${typed['Q:' + r] ?? ''}"></div>`).join('')}</div></details>`;
  const mon = FY_MONTHS.map(x => `<option value="${x}" ${x === m ? 'selected' : ''}>${monthLabel(x)}</option>`).join('');
  return `<div class="form-row"><label>Month</label><select onchange="reportView.month=this.value;renderReports()">${mon}</select></div>
    ${calc.notes.length ? `<div class="card" style="margin-bottom:12px;border-left:4px solid var(--amber)"><div class="card-title">Please check</div>${calc.notes.map(n => `<p class="text-sm">${esc(n)}</p>`).join('')}</div>` : ''}
    <h3 style="margin:8px 0">Worked out by the app</h3>${auto}
    <h3 style="margin:16px 0 4px">Numbers you type in</h3>
    <p class="text-xs text-muted" style="margin-bottom:6px">Open a section, type the numbers for ${monthLabel(m)} and press Save. Leave a box empty if there is nothing to report.</p>
    ${form}${quarter}
    <button class="btn btn-primary btn-block mt-8" onclick="saveReportMonth()">Save ${monthLabel(m)}</button>`;
}

async function saveReportInputs(church, period, entries) {
  const save = [], drop = [];
  for (const [key, raw] of entries) {
    const s = String(raw).trim();
    if (s === '') drop.push(key);
    else if (Number.isFinite(Number(s)) && Number(s) >= 0) save.push({ church, period, key, value: Number(s) });
    else return 'Check the number for ' + key;
  }
  if (save.length) { const { error } = await sb.from('report_inputs').upsert(save, { onConflict: 'church,period,key' }); if (error) return error.message; }
  if (drop.length) { const { error } = await sb.from('report_inputs').delete().eq('church', church).eq('period', period).in('key', drop); if (error) return error.message; }
  const bucket = ((reportInputs[church] ||= {})[period] ||= {});
  save.forEach(r => bucket[r.key] = r.value); drop.forEach(k => delete bucket[k]);
  return '';
}
async function saveReportMonth() {
  const entries = [...document.querySelectorAll('.rp-in')].map(i => [i.dataset.cell, i.value]);
  const err = await saveReportInputs(reportView.church, reportView.month, entries);
  if (err) { toast('Not saved: ' + err, 4000); return; }
  toast('Saved ✓'); renderReports();
}

function targetsHTML(church) {
  const t = inputsOf(church).TARGET || {};
  return `<p class="text-sm" style="margin-bottom:8px">These feed the <strong>CHURCH TARGET</strong> sheet: last fiscal year's accomplishments (column B) and the three target settings. The targets and the quarter's % are worked out by your workbook's own formulas.</p>
    <div class="form-grid-2">${Report.TARGET_FIELDS.map(([cell, label]) => `<div class="form-row"><label>${label}</label>
      <input class="rp-in" data-cell="${cell}" type="number" inputmode="decimal" step="any" min="0" value="${t[cell] ?? ''}"></div>`).join('')}</div>
    <button class="btn btn-primary btn-block mt-8" onclick="saveReportTargets()">Save</button>`;
}
async function saveReportTargets() {
  const err = await saveReportInputs(reportView.church, 'TARGET', [...document.querySelectorAll('.rp-in')].map(i => [i.dataset.cell, i.value]));
  if (err) { toast('Not saved: ' + err, 4000); return; }
  toast('Saved ✓');
}

function exportHTML(church) {
  const ctx = reportCtx(church), notes = Report.FIRST_QUARTER.flatMap(m => Report.monthCalc(ctx, m).notes.map(n => `${monthLabel(m)}: ${n}`));
  return `<div class="card"><div class="card-title">First Quarter · September–November 2026</div>
    <p class="text-sm" style="margin:8px 0">Downloads your own status report workbook for <strong>JIL ${church}</strong>: the CHURCH TARGET sheet, the September, October and November reports, and the CHURCH 1ST QUARTER KPI summary, all with your formulas. Two extra sheets are added at the end: <em>KEY DATA</em> (the flat by-month table) and <em>MINISTRY ROSTER</em>.</p>
    ${notes.length ? `<div style="border-left:4px solid var(--amber);padding-left:10px;margin:8px 0">${notes.map(n => `<p class="text-sm">${esc(n)}</p>`).join('')}</div>` : '<p class="text-sm">No warnings.</p>'}
    <button class="btn btn-primary btn-block" id="rp-export" onclick="exportQuarter()"><i class="ti ti-download"></i> Download First Quarter (.xlsx)</button>
    <p class="text-xs text-muted" style="margin-top:8px">Open it in Excel or Google Sheets. The totals calculate when it opens.</p></div>`;
}
function loadScript(src) {
  return new Promise((ok, no) => { if (window.ExcelJS) return ok(); const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('Could not load ' + src)); document.head.appendChild(s); });
}
async function exportQuarter() {
  const btn = document.getElementById('rp-export'), church = reportView.church;
  btn.disabled = true; btn.textContent = 'Preparing…';
  try {
    await loadScript('/vendor/exceljs.min.js');
    const tpl = await (await fetch('/f1q-template.xlsx', { cache: 'no-cache' })).arrayBuffer();
    const ctx = reportCtx(church), months = {};
    Report.FIRST_QUARTER.forEach(m => months[m] = Report.monthCalc(ctx, m));
    const roster = [];
    for (const n of Report.NETWORKS) for (const [label] of n.list) churchPeople(church).filter(p => !p.delisted_at && p.ministry === label)
      .sort((a, b) => Report.LEVELS.indexOf(a.membership_level) - Report.LEVELS.indexOf(b.membership_level) || a.surname.localeCompare(b.surname))
      .forEach(p => roster.push([n.name, label, p.membership_level || '', p.surname, p.name]));
    const buf = await Report.buildQuarter(ExcelJS, tpl, { church, pastor: { Barra: 'PTR. RENATO AGANAN', Alubijid: 'PTR. CYNTHIA AGANAN' }[church] || '', months, inputs: ctx.inputs, targets: inputsOf(church).TARGET, roster });
    const url = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    const a = document.createElement('a'); a.href = url; a.download = `JIL ${church} F1Q 2026 Status Report.xlsx`; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    toast('Downloaded ✓');
  } catch (e) { toast('Could not make the file: ' + e.message, 5000); }
  btn.disabled = false; btn.innerHTML = '<i class="ti ti-download"></i> Download First Quarter (.xlsx)';
}
