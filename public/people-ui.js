// Screens for the two church databases. Uses sb, esc, toast, openModal, closeModal from app.js.
let people = [], peopleError = '';
let wsRows = [], wsError = '', wsPresent = {}, wsCounts = {}; // wsPresent: {date: Set of person ids}
const peopleView = { search: '', category: '', status: '', standing: '', delisted: false, tab: 'sunday', date: '', group: 'all' };

async function loadPeople(){
  const rows=[]; peopleError='';
  if(isAdminLevel()||isSuperAdmin()){
    for(let from=0;;from+=1000){
      const {data,error}=await sb.from('people').select('*').order('surname').order('name').order('id').range(from,from+999);
      if(error){peopleError=error.message;break;}
      rows.push(...data);
      if(data.length<1000) break;
    }
  }
  people=rows;
  await loadWorship();
  if(!wsError) await applyAttendanceStatuses();
}

// Save the new status of anyone whose Sundays have reached 4 or 14
async function applyAttendanceStatuses(only){
  const changed=[];
  for(const p of only||people){
    const status=!p.delisted_at&&People.promotion(p,wsCounts[p.id]||0);
    if(!status) continue;
    const {error}=await sb.from('people').update({status,status_from_attendance:true}).eq('id',p.id);
    if(error){toast('Status not updated: '+error.message,4000);break;}
    Object.assign(p,{status,status_from_attendance:true});
    changed.push(p);
  }
  return changed;
}

async function loadWorship(){
  const rows=[]; wsError='';
  if(peopleAllowed()){
    for(let from=0;;from+=1000){
      const {data,error}=await sb.from('church_attendance').select('person_id,service_date').order('service_date').order('person_id').range(from,from+999);
      if(error){wsError=error.message;break;}
      rows.push(...data);
      if(data.length<1000) break;
    }
  }
  wsRows=rows; indexWorship();
}
function indexWorship(){
  wsPresent={}; wsCounts={};
  wsRows.forEach(r=>{
    (wsPresent[r.service_date]||=new Set()).add(r.person_id);
    wsCounts[r.person_id]=(wsCounts[r.person_id]||0)+1;
  });
}
const standingOf=p=>People.standing(p,wsCounts[p.id]);
const niceDate=d=>new Date(d+'T00:00').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'});
const standingBadge=s=>`<span class="badge ${{Member:'b-member',Attendee:'b-attendee','First Timer':'b-firsttimer'}[s]}">${s}</span>`;

const peopleAllowed=()=>isAdminLevel()||isSuperAdmin();
const churchPeople=church=>people.filter(p=>p.church===church);
const fullName=p=>`${p.surname}, ${p.name}`;
const nameKey=p=>`${p.church}|${p.surname}|${p.name}`.toLowerCase().replace(/\s+/g,' ').trim();

function churchSummaryCard(church,link){
  const s=People.summary(churchPeople(church),new Date(),wsCounts);
  const row=(label,r,bold)=>`<tr${bold?' class="total"':''}><th>${label}</th><td>${r.c1}</td><td>${r.c2}</td><td>${r.lg}</td><td>${r.ft}</td><td>${r.att}</td></tr>`;
  return `<div class="card church-card" style="margin-bottom:12px">
    <div class="card-header"><span class="card-title">JIL ${church.toUpperCase()}</span>
      ${link?`<button class="btn btn-outline btn-sm" onclick="showPage('church-${church}')">Open list</button>`:''}</div>
    <table class="num-table"><thead><tr><th></th><th>Category 1</th><th>Category 2</th><th>LG Members</th><th>First Timer</th><th>Attendee</th></tr></thead>
    <tbody>${People.CATEGORIES.map(c=>row(c,s.rows[c])).join('')}${row('TOTAL MEMBERS',s.total,true)}</tbody></table>
    ${s.other?`<p class="text-xs text-muted" style="margin-top:8px">${s.other} listed with a status or category that is not in these numbers.</p>`:''}
  </div>`;
}

function peopleSummaryHTML(){
  if(!peopleAllowed()) return '';
  if(peopleError) return `<p class="text-muted" style="margin-bottom:12px">Could not load the church lists: ${esc(peopleError)}</p>`;
  return People.CHURCHES.map(c=>churchSummaryCard(c,true)).join('');
}

function renderChurch(church){
  const c=document.getElementById('page-container');
  if(!peopleAllowed()){c.innerHTML=`<div class="card">The church lists are open only to approved leaders. Ask the Super Admin to give you access.</div>`;return;}
  const actions=document.getElementById('topbar-actions');
  if(actions) actions.innerHTML=`<button class="btn btn-primary btn-sm" onclick="openPersonModal('${church}')"><i class="ti ti-plus"></i> Add Person</button>`;
  const opt=(list,sel,all)=>`<option value="">${all}</option>`+list.map(x=>`<option ${x===sel?'selected':''}>${x}</option>`).join('');
  c.innerHTML=`${peopleError?`<p class="text-muted">Could not load: ${esc(peopleError)}</p>`:''}
    ${churchSummaryCard(church)}
    <div class="tab-row">
      <div class="tab ${peopleView.tab==='sunday'?'active':''}" onclick="peopleView.tab='sunday';renderChurch('${church}')">Sunday Attendance</div>
      <div class="tab ${peopleView.tab==='list'?'active':''}" onclick="peopleView.tab='list';renderChurch('${church}')">People List</div>
    </div>
    <button class="btn btn-primary btn-block" style="margin-bottom:10px" onclick="openPersonModal('${church}')"><i class="ti ti-plus"></i> Add Person to JIL ${church}</button>
    <div id="church-body"></div>`;
  const body=document.getElementById('church-body');
  remember();
  if(peopleView.tab==='sunday'){renderSunday(church);return;}
  body.innerHTML=`<div class="search-wrap"><i class="ti ti-search"></i><input id="pp-search" placeholder="Search name, leader, life group" value="${esc(peopleView.search)}" oninput="peopleView.search=this.value;renderPeopleTable('${church}')"></div>
    <div class="form-grid-2" style="margin-bottom:10px">
      <select id="pp-standing" onchange="peopleView.standing=this.value;renderPeopleTable('${church}')">${opt(['Member','Attendee','First Timer'],peopleView.standing,'Members, attendees and first timers')}</select>
      <select onchange="peopleView.category=this.value;renderPeopleTable('${church}')">${opt(People.CATEGORIES,peopleView.category,'All categories')}</select>
      <select onchange="peopleView.status=this.value;renderPeopleTable('${church}')">${opt(People.STATUSES,peopleView.status,'All statuses')}</select>
    </div>
    <label class="text-sm" style="display:flex;gap:8px;margin-bottom:10px"><input type="checkbox" style="width:auto" ${peopleView.delisted?'checked':''} onchange="peopleView.delisted=this.checked;renderPeopleTable('${church}')"> Show delisted people</label>
    <div id="pp-table"></div>`;
  renderPeopleTable(church);
}

const WS_GROUPS={
  all:['Everyone (members, attendees, first timers)',()=>true],
  ws:['Worship service (WSAM/LGAM + WSAM)',p=>p.status==='WSAM/LGAM'||p.status==='WSAM'],
  'WSAM/LGAM':['WSAM/LGAM only',p=>p.status==='WSAM/LGAM'],
  WSAM:['WSAM only',p=>p.status==='WSAM'],
  new:['First timers and attendees',p=>standingOf(p)!=='Member']};

// What a first timer or attendee needs to reach the next status
function nextStep(p){
  const n=wsCounts[p.id]||0, s=standingOf(p);
  if(s==='First Timer') return ` · ${Math.max(4-n,0)} more to Attendee`;
  if(s==='Attendee') return ` · ${Math.max(14-n,0)} more to Member`;
  return '';
}
function renderSunday(church){
  const body=document.getElementById('church-body');
  const dates=People.sundays().reverse();
  if(wsError){body.innerHTML=`<p class="text-muted">Could not load Sunday attendance: ${esc(wsError)}</p>`;return;}
  if(!dates.length){body.innerHTML=`<p class="text-muted">Attendance starts on ${niceDate(People.FIRST_SUNDAY)}.</p>`;return;}
  if(!dates.includes(peopleView.date)) peopleView.date=dates[0];
  const date=peopleView.date, present=wsPresent[date]||new Set();
  const month=People.personAverages(churchPeople(church),wsRows,date.slice(0,7));
  const inMonth=Object.fromEntries(month.list.map(x=>[x.person.id,x]));
  const all=churchPeople(church);
  const shown=all.filter(p=>(!p.delisted_at&&WS_GROUPS[peopleView.group][1](p)));
  const groups=People.CATEGORIES.map(c=>{
    const list=shown.filter(p=>People.category(p)===c);
    if(!list.length) return '';
    return `<div class="card ws-cat" style="margin-bottom:10px;padding:10px 14px">
      <div class="card-title" style="margin-bottom:4px">${c} · ${list.filter(p=>present.has(p.id)).length} of ${list.length} present</div>
      ${list.map(p=>`<label class="ws-row"><input type="checkbox" data-id="${p.id}" ${present.has(p.id)?'checked':''} onchange="toggleWorship('${church}',this)">
        <span style="flex:1">${esc(fullName(p))}${originHTML(p)}<span class="text-xs text-muted" style="display:block">${wsCounts[p.id]||0} Sundays in total · this month ${inMonth[p.id]?.present||0}/${month.sundays}${nextStep(p)}</span></span>${standingBadge(standingOf(p))}</label>`).join('')}
    </div>`;
  }).join('');
  const total=all.filter(p=>present.has(p.id)).length;
  body.innerHTML=`<div class="form-row"><label>Sunday</label><select id="ws-date" onchange="peopleView.date=this.value;renderSunday('${church}')">${dates.map(d=>`<option value="${d}" ${d===date?'selected':''}>${niceDate(d)}</option>`).join('')}</select></div>
    <div class="form-row"><label>Show</label><select id="ws-group" onchange="peopleView.group=this.value;renderSunday('${church}')">${Object.entries(WS_GROUPS).map(([k,v])=>`<option value="${k}" ${k===peopleView.group?'selected':''}>${v[0]}</option>`).join('')}</select></div>
    <p class="fw-700" style="margin-bottom:8px">${total} present on ${niceDate(date)} <span class="text-xs text-muted">(all groups)</span></p>
    ${groups||'<p class="text-muted">No one in this group.</p>'}
    <p class="text-xs text-muted">Ticks save right away. 14 Sundays = Member, 4 or more = Attendee, fewer = First Timer. Members already on the list stay members.</p>`;
}

async function toggleWorship(church,box){
  const person_id=box.dataset.id, service_date=peopleView.date, on=box.checked;
  box.disabled=true;
  const {error}=on
    ? await sb.from('church_attendance').upsert({person_id,service_date},{onConflict:'person_id,service_date',ignoreDuplicates:true})
    : await sb.from('church_attendance').delete().eq('person_id',person_id).eq('service_date',service_date);
  if(error){box.checked=!on;box.disabled=false;toast('Not saved: '+error.message,4000);return;}
  wsRows=wsRows.filter(r=>!(r.person_id===person_id&&r.service_date===service_date));
  if(on) wsRows.push({person_id,service_date});
  indexWorship();
  const person=people.find(p=>p.id===person_id);
  const [moved]=await applyAttendanceStatuses(person?[person]:[]);
  if(moved) toast(`${fullName(moved)} is now ${moved.status}`,4000);
  if(currentPage==='church-'+church){const y=window.scrollY;renderChurch(church);window.scrollTo(0,y);}
}

// ── Admin Hub: monthly summary ──
function monthSummaryHTML(){
  const months=[...new Set(People.sundays().map(d=>d.slice(0,7)))].reverse();
  if(!months.length) return '';
  if(!months.includes(fyView.summaryMonth)) fyView.summaryMonth=months.find(m=>wsRows.some(r=>r.service_date.startsWith(m)))||months[0];
  const month=fyView.summaryMonth;
  const label=m=>new Date(m+'-01T00:00').toLocaleDateString('en-US',{month:'long',year:'numeric'});
  const tables=People.CHURCHES.map(church=>{
    const s=People.monthSummary(churchPeople(church),wsRows,month);
    const row=(name,r,cls='')=>`<tr class="${cls}"><th>${name}</th><td>${r.total}</td><td>${r.first}</td></tr>`;
    return `<div class="fw-700" style="margin-top:12px">JIL ${church} <span class="text-xs text-muted">${s.sundays} Sunday${s.sundays===1?'':'s'} recorded</span></div>
      <table class="num-table month-table"><thead><tr><th>Category</th><th>Total attendance</th><th>First timers</th></tr></thead>
      <tbody>${People.CATEGORIES.map(c=>row(c,s.rows[c])).join('')}${row('TOTAL',s.total,'total')}</tbody></table>`;
  }).join('');
  const averages=People.CHURCHES.map(church=>{
    const a=People.personAverages(churchPeople(church),wsRows,month);
    const rows=a.list.sort((x,y)=>y.average-x.average||fullName(x.person).localeCompare(fullName(y.person))).map(x=>`<tr>
      <th>${esc(fullName(x.person))}<span class="text-xs text-muted" style="display:block">${People.category(x.person)||''} · ${x.person.status}</span></th>
      <td>${x.present} / ${a.sundays}</td><td><strong>${x.average.toFixed(2)}</strong></td><td>${Math.round(x.average*100)}%</td></tr>`).join('');
    return `<details class="avg-list"><summary>JIL ${church}: average per person (${a.list.length})</summary>
      ${rows?`<table class="num-table avg-table"><thead><tr><th>Name</th><th>Present</th><th>Average</th><th>%</th></tr></thead><tbody>${rows}</tbody></table>`:''}
      <p class="text-xs text-muted">${a.none} people had no attendance this month.</p></details>`;
  }).join('');
  return `<div class="card" style="margin-bottom:12px">
    <div class="card-title" style="margin-bottom:10px">Monthly Attendance Summary</div>
    <select id="sum-month" onchange="fyView.summaryMonth=this.value;renderAdminHub()">${months.map(m=>`<option value="${m}" ${m===month?'selected':''}>${label(m)}</option>`).join('')}</select>
    ${tables}
    ${averages}
    <p class="text-xs text-muted" style="margin-top:8px">Average per person = Sundays present ÷ Sundays in the month so far.</p>
    <p class="text-xs text-muted" style="margin-top:8px">Total attendance adds up every Sunday of the month, so one person present 4 Sundays counts as 4. First timers are the part of that total from people on their 1st to 3rd visit.</p>
  </div>`;
}

// ── Admin Hub: fiscal year (September to August) ──
const fyView={year:null,church:'Barra',month:null};
function fiscalHubHTML(){
  if(!peopleAllowed()) return '';
  const dates=People.sundays();
  const now=new Date(), current=now.getFullYear()-(now.getMonth()>=8?0:1);
  const years=[]; for(let y=2026;y<=Math.max(2026,current);y++) years.push(y);
  fyView.year??=years.at(-1);
  const members=churchPeople(fyView.church), ids=new Map(members.map(p=>[p.id,People.category(p)]));
  const months=[8,9,10,11,0,1,2,3,4,5,6,7].map(m=>`${m>=8?fyView.year:fyView.year+1}-${String(m+1).padStart(2,'0')}`);
  const label=m=>new Date(m+'-01T00:00').toLocaleDateString('en-US',{month:'short',year:'numeric'});
  const here=d=>[...(wsPresent[d]||[])].filter(id=>ids.has(id));
  const rows=months.map(m=>{
    const rec=dates.filter(d=>d.startsWith(m)&&here(d).length);
    const avg=c=>rec.length?Math.round(rec.reduce((n,d)=>n+here(d).filter(id=>!c||ids.get(id)===c).length,0)/rec.length):'–';
    const open=dates.some(d=>d.startsWith(m));
    return `<tr class="${fyView.month===m?'total':''}" ${open?`onclick="fyView.month='${m}';renderAdminHub()" style="cursor:pointer"`:'style="color:var(--hint)"'}>
      <th>${label(m)}</th><td>${rec.length||'–'}</td>${People.CATEGORIES.map(c=>`<td>${avg(c)}</td>`).join('')}<td><strong>${avg()}</strong></td></tr>`;
  }).join('');
  const inYear=dates.filter(d=>People.fiscalYear(d)===fyView.year);
  if(!fyView.month||!months.includes(fyView.month)) fyView.month=inYear.at(-1)?.slice(0,7)||null;
  const weekRows=dates.filter(d=>fyView.month&&d.startsWith(fyView.month)).map(d=>`<div class="ws-row">
    <span style="flex:1">${niceDate(d)}<span class="text-xs text-muted" style="display:block">${here(d).length?here(d).length+' present':'Not recorded yet'}</span></span>
    <button class="btn btn-outline btn-sm" onclick="editSunday('${d}')">Edit</button></div>`).join('');
  const active=members.filter(p=>!p.delisted_at), count=s=>active.filter(p=>standingOf(p)===s).length;
  return `<div class="card" style="margin-bottom:12px">
    <div class="card-title" style="margin-bottom:10px">Worship Service · Fiscal Year (Sep–Aug)</div>
    <div class="form-grid-2" style="margin-bottom:10px">
      <select id="fy-year" onchange="fyView.year=+this.value;fyView.month=null;renderAdminHub()">${years.map(y=>`<option value="${y}" ${y===fyView.year?'selected':''}>FY ${y}–${y+1}</option>`).join('')}</select>
      <select id="fy-church" onchange="fyView.church=this.value;renderAdminHub()">${People.CHURCHES.map(c=>`<option value="${c}" ${c===fyView.church?'selected':''}>JIL ${c}</option>`).join('')}</select>
    </div>
    ${wsError?`<p class="text-muted">Could not load Sunday attendance: ${esc(wsError)}</p>`:''}
    <p class="text-sm" style="margin-bottom:8px">Today: <strong>${count('Member')}</strong> members · <strong>${count('Attendee')}</strong> attendees · <strong>${count('First Timer')}</strong> first timers</p>
    <div class="table-wrap"><table class="num-table fy-table"><thead><tr><th>Month</th><th>Sun.</th><th>Men</th><th>Wom.</th><th>YAN</th><th>KKB</th><th>Child</th><th>Total</th></tr></thead><tbody>${rows}</tbody></table></div>
    <p class="text-xs text-muted" style="margin:8px 0">Average present per recorded Sunday. Tap a month to see its Sundays.</p>
    ${fyView.month?`<div class="fw-600" style="margin-top:8px">${label(fyView.month)}</div>${weekRows}`:''}
  </div>`;
}
function editSunday(d){
  peopleView.tab='sunday'; peopleView.date=d; peopleView.group='all';
  showPage('church-'+fyView.church);
}

function renderPeopleTable(church){
  const all=churchPeople(church), counts={};
  all.filter(p=>!p.delisted_at).forEach(p=>counts[nameKey(p)]=(counts[nameKey(p)]||0)+1);
  const q=peopleView.search.trim().toLowerCase();
  const list=all.filter(p=>!!p.delisted_at===peopleView.delisted
    &&(!peopleView.category||People.category(p)===peopleView.category)
    &&(!peopleView.status||p.status===peopleView.status)
    &&(!peopleView.standing||standingOf(p)===peopleView.standing)
    &&(!q||[p.surname,p.name,p.leader,p.lifegroup_name].join(' ').toLowerCase().includes(q)));
  const flag=t=>`<div class="text-xs" style="color:var(--amber)">${t}</div>`;
  const rows=list.map(p=>`<tr onclick="openPersonModal('${church}','${p.id}')" style="cursor:pointer">
    <td class="fw-600">${esc(p.surname)}${originHTML(p)}</td>
    <td>${esc(p.name)}${counts[nameKey(p)]>1?flag('possible duplicate'):''}</td>
    <td>${esc(p.gender||'')}</td>
    <td>${esc(p.birthday||'')}${p.birthday_unverified?flag('please verify'):''}</td>
    <td>${People.age(p.birthday)??''}</td>
    <td>${esc(People.category(p)||'')}</td>
    <td>${esc(p.leader||'')}</td>
    <td>${esc(p.mobile||'')}</td>
    <td>${esc(p.lifegroup_name||'')}</td>
    <td>${esc(p.status||'')}<div>${standingBadge(standingOf(p))}</div></td>
    <td>${esc(p.ministry||'')}</td><td>${esc(p.membership_level||'')}</td></tr>`).join('');
  document.getElementById('pp-table').innerHTML=`<p class="text-xs text-muted" style="margin-bottom:6px">${list.length} ${peopleView.delisted?'delisted':'listed'} · tap a row to edit · swipe sideways for more columns</p>
    <div class="table-wrap card" style="padding:0"><table class="data-table people-table">
    <thead><tr>${['Surname','Name','Gender','Birthday','Age','Category','Life Group Leader','Mobile Number','Life Group Name','Status','Ministry','Membership Level'].map(h=>`<th>${h}</th>`).join('')}</tr></thead>
    <tbody>${rows||'<tr><td colspan="12">No one to show.</td></tr>'}</tbody></table></div>`;
}

function openPersonModal(church,id){
  const p=people.find(x=>x.id===id)||{church,status:'FIRST TIMER'};
  const text=(f,label,type='text')=>`<div class="form-row"><label>${label}</label><input id="pp-${f}" type="${type}" value="${esc(p[f]||'')}"></div>`;
  const select=(f,label,list,val)=>`<div class="form-row"><label>${label}</label><select id="pp-${f}"><option value="">—</option>${list.map(x=>`<option ${x===val?'selected':''}>${x}</option>`).join('')}</select></div>`;
  openModal(`<h3>${id?'Edit':'Add'} person · JIL ${church}</h3>
    <div class="form-grid-2">${text('surname','Surname *')}${text('name','Name *')}</div>
    <div class="form-grid-2">${select('gender','Gender',['M','F'],p.gender)}${text('birthday','Birthday','date')}</div>
    ${p.birthday_unverified?`<label class="text-sm" style="display:flex;gap:8px;margin-bottom:12px"><input type="checkbox" id="pp-confirm" style="width:auto"> This birthday is correct</label>`:''}
    ${select('category','Category (used only when birthday is blank; otherwise set by age)',People.CATEGORIES,People.category(p))}
    ${text('leader','Life Group Leader')}${text('mobile','Mobile Number','tel')}${text('lifegroup_name','Life Group Name')}
    ${select('status','Status *',People.STATUSES,p.status)}
    <div class="form-grid-2"><div class="form-row"><label>Ministry (Church Development Network)</label><select id="pp-ministry"><option value="">None</option>${Report.NETWORKS.map(n=>`<optgroup label="${n.name}">${n.list.map(([l])=>`<option ${l===p.ministry?'selected':''}>${esc(l)}</option>`).join('')}</optgroup>`).join('')}</select></div>
    <div class="form-row"><label>Membership Level</label><select id="pp-membership_level"><option value="">—</option>${Report.LEVELS.map(l=>`<option ${l===p.membership_level?'selected':''}>${l}</option>`).join('')}</select></div></div>
    <button class="btn btn-primary btn-block" onclick="savePerson('${church}','${id||''}')">Save</button>
    ${id?`<button class="btn ${p.delisted_at?'btn-outline':'btn-danger'} btn-block mt-8" onclick="setDelisted('${id}',${!p.delisted_at})">${p.delisted_at?'Restore to the list':'Delist'}</button>`:''}
    <button class="btn btn-outline btn-block mt-8" onclick="closeModal()">Cancel</button>`);
}

async function savePerson(church,id){
  const val=f=>document.getElementById('pp-'+f).value.trim()||null;
  const old=people.find(x=>x.id===id);
  const row={church};
  ['surname','name','gender','birthday','category','leader','mobile','lifegroup_name','status','ministry','membership_level'].forEach(f=>row[f]=val(f));
  if(row.ministry&&!row.membership_level){toast('Choose a Membership Level for the ministry');return;}
  if(!row.ministry) row.membership_level=null;
  if(!people.length||!('ministry' in people[0])){delete row.ministry;delete row.membership_level;} // database not updated yet
  if(!row.surname||!row.name||!row.status){toast('Surname, name and status are required');return;}
  row.category=People.category(row);
  if(!row.category){toast('Add a birthday and gender, or choose a category');return;}
  // A changed or confirmed birthday no longer needs checking
  row.birthday_unverified=!!old?.birthday_unverified&&row.birthday===old.birthday&&!document.getElementById('pp-confirm')?.checked;
  const q=id?sb.from('people').update(row).eq('id',id):sb.from('people').insert(row);
  const {error}=await q.select().single();
  if(error){toast('Not saved: '+error.message);return;}
  await loadPeople(); if(id) await syncLinkedMembers(id); closeModal(); afterPersonChange(church); toast('Saved ✓');
}

async function setDelisted(id,delist){
  const p=people.find(x=>x.id===id);
  if(delist&&!confirm(`Delist ${fullName(p)}? The record is kept and can be restored.`)) return;
  const {error}=await sb.from('people').update({delisted_at:delist?new Date().toISOString():null}).eq('id',id).select().single();
  if(error){toast('Not saved: '+error.message);return;}
  await loadPeople(); closeModal(); afterPersonChange(p.church); toast(delist?'Delisted':'Restored ✓');
}

// ── Add Life Group members from the church database ──
const pick={lg:'',church:'',category:'',search:'',chosen:new Set()};
const MEMBER_CATEGORY={MEN:'Men',WOMEN:'Women',YAN:'YAN',KKB:'KKB',CHILDREN:'Children'};
const plainName=s=>(s||'').toLowerCase().replace(/[^\p{L}\p{N} ]/gu,' ').split(' ').filter(Boolean).sort().join(' ');

function openPickModal(lgId){
  const lg=lifegroups.find(l=>l.id===lgId)||lifegroups[0];
  if(!lg){toast('Create a life group first');return;}
  // Start with the church and category suggested by the group's name and place
  const hint=`${lg.name} ${lg.location||''}`.toUpperCase();
  Object.assign(pick,{lg:lg.id,church:People.CHURCHES.find(c=>hint.includes(c.toUpperCase()))||'',
    category:['CHILDREN','WOMEN','KKB','YAN','MEN'].find(c=>new RegExp(`\\b${c}\\b`).test(hint))||'',search:'',chosen:new Set()});
  const opt=(list,sel,all,label=x=>x)=>`<option value="">${all}</option>`+list.map(x=>`<option value="${x}" ${x===sel?'selected':''}>${label(x)}</option>`).join('');
  openModal(`<h3>Add from church database</h3>
    <div class="form-row"><label>Add to Life Group</label><select id="pk-lg" onchange="pick.lg=this.value;pick.chosen.clear();renderPickList()">${lifegroups.map(l=>`<option value="${l.id}" ${l.id===lg.id?'selected':''}>${esc(l.name)}</option>`).join('')}</select></div>
    <div class="form-grid-2">
      <div class="form-row"><label>Church</label><select id="pk-church" onchange="pick.church=this.value;renderPickList()">${opt(People.CHURCHES,pick.church,'Both churches',c=>'JIL '+c)}</select></div>
      <div class="form-row"><label>Category</label><select id="pk-category" onchange="pick.category=this.value;renderPickList()">${opt(People.CATEGORIES,pick.category,'All categories')}</select></div>
    </div>
    <div class="search-wrap"><i class="ti ti-search"></i><input id="pk-search" placeholder="Search by name" oninput="pick.search=this.value;renderPickList()"></div>
    <div id="pk-list"></div>
    <button class="btn btn-primary btn-block mt-8" id="pk-add" onclick="addPicked()"></button>
    <button class="btn btn-outline btn-block mt-8" onclick="closeModal();openAddMemberModal(pick.lg,true)">Not in the database? Type the details</button>
    <button class="btn btn-outline btn-block mt-8" onclick="closeModal()">Cancel</button>`);
  renderPickList();
}

function inGroup(p){
  const names=[plainName(`${p.name} ${p.surname}`)];
  return members.some(m=>m.lifegroup_id===pick.lg&&(m.person_id===p.id||(!m.person_id&&names.includes(plainName(m.name)))));
}
function pickMatches(){
  const words=plainName(pick.search).split(' ').filter(Boolean);
  return people.filter(p=>!p.delisted_at&&(!pick.church||p.church===pick.church)
    &&(!pick.category||People.category(p)===pick.category)
    &&words.every(w=>plainName(`${p.surname} ${p.name}`).includes(w)));
}
function renderPickList(){
  const list=pickMatches();
  const rows=list.map(p=>{
    const added=inGroup(p);
    const other=members.find(m=>m.person_id===p.id&&m.lifegroup_id!==pick.lg);
    const group=other&&lifegroups.find(l=>l.id===other.lifegroup_id)?.name;
    return `<label class="ws-row"><input type="checkbox" value="${p.id}" ${added?'checked disabled':pick.chosen.has(p.id)?'checked':''} onchange="this.checked?pick.chosen.add(this.value):pick.chosen.delete(this.value);updatePickButton()">
      <span style="flex:1">${esc(fullName(p))}<span class="text-xs text-muted" style="display:block">JIL ${p.church} · ${People.category(p)||''} · ${p.status}${added?' · already in this group':group?' · also in '+esc(group):''}</span></span></label>`;
  }).join('');
  document.getElementById('pk-list').innerHTML=`
    <div style="display:flex;justify-content:space-between;align-items:center"><span class="text-xs text-muted">${list.length} found</span>
      <button class="btn btn-outline btn-sm" onclick="pickMatches().filter(p=>!inGroup(p)).forEach(p=>pick.chosen.add(p.id));renderPickList()">Select all shown</button></div>
    <div class="pick-scroll">${rows||'<p class="text-muted">No one found.</p>'}</div>`;
  updatePickButton();
}
function updatePickButton(){
  const b=document.getElementById('pk-add');
  b.textContent=`Add ${pick.chosen.size} to this group`; b.disabled=!pick.chosen.size;
}

async function addPicked(){
  const lg=lifegroups.find(l=>l.id===pick.lg);
  const chosen=people.filter(p=>pick.chosen.has(p.id)&&!inGroup(p));
  if(!chosen.length) return;
  document.getElementById('pk-add').disabled=true;
  const {data,error}=await sb.from('members').insert(chosen.map(p=>({
    person_id:p.id, church:p.church, lifegroup_id:lg.id, name:`${p.name} ${p.surname}`, phone:p.mobile||'',
    birthdate:p.birthday||null, category:MEMBER_CATEGORY[People.category(p)]||null,
    lg_only:p.status==='LGAM', ws_only:p.status==='WSAM', lg_and_ws:p.status==='WSAM/LGAM', ws_invited:false
  }))).select();
  if(error){toast('Not added: '+error.message,4000);updatePickButton();return;}
  members.push(...data);
  // Record the group (and leader, when it is your own group) on the church database
  const info={lifegroup_name:lg.name};
  if(lg.leader_id===currentUser.id&&userProfile?.name) info.leader=userProfile.name;
  const {error:e2}=await sb.from('people').update(info).in('id',chosen.map(p=>p.id));
  if(!e2) chosen.forEach(p=>Object.assign(p,info));
  closeModal(); expandedLGId=lg.id; showPage(currentPage,true);
  toast(e2?'Added, but the church list was not updated':`${chosen.length} added ✓`);
}

// Keep linked Life Group records in step with edits made in the church database
async function syncLinkedMembers(id){
  const p=people.find(x=>x.id===id); if(!p) return;
  const info={name:`${p.name} ${p.surname}`,phone:p.mobile||'',birthdate:p.birthday||null,category:MEMBER_CATEGORY[People.category(p)]||null};
  const {error}=await sb.from('members').update(info).eq('person_id',id);
  if(error){toast('Saved, but life group records were not updated');return;}
  members.filter(m=>m.person_id===id).forEach(m=>Object.assign(m,info));
}

// ── Admin: life groups of each leader account ──
let leaders = [], leadersError = '';
async function loadLeaders(){
  leaders=[]; leadersError='';
  if(!peopleAllowed()) return;
  const {data,error}=await sb.from('profiles').select('*').order('name');
  if(error) leadersError=error.message; else leaders=[].concat(data||[]);
}
const leaderName=id=>leaders.find(l=>l.id===id)?.name||'Unknown leader';

// Where a church record came from, when a Life Group added or moved it
function originHTML(p){
  if(!p.source) return '';
  const fresh=p.source_at&&Date.now()-new Date(p.source_at)<60*86400000;
  return `<span class="new-tag" style="display:block">${fresh?'NEW · ':''}${esc(p.source)}</span>`;
}

const leaderView={church:'',leader:'',group:''};
const leaderChurch=l=>People.CHURCHES.find(c=>(l?.church||'').toLowerCase().includes(c.toLowerCase()))||'Other';
const sortedLeaders=()=>{
  const missing=lifegroups.map(g=>g.leader_id).filter(id=>!leaders.some(l=>l.id===id));
  return [...leaders,...[...new Set(missing)].map(id=>({id,name:'Unknown leader',church:''}))]
    .sort((a,b)=>(a.name||'').localeCompare(b.name||''));
};
const leaderOptions=selected=>sortedLeaders().map(l=>`<option value="${l.id}" ${l.id===selected?'selected':''}>${esc(l.name)} (${esc(l.church||'church not set')})</option>`).join('');
const statusTally=list=>['member','attendee','firsttimer'].map(s=>`${statusLabel(s)}: ${list.filter(m=>calcStatus(m.id)===s).length}`).join(' · ');

// Move between the list, a leader and a group; Back undoes one step
function openLeader(leader,group=''){
  Object.assign(leaderView,{leader,group});
  history.pushState({page:'leaders',depth:(history.state?.depth??0)+1,snap:snapshot()},'','#leaders');
  updateBackButtons(); renderLeaders(); window.scrollTo(0,0);
}
function renderLeaders(){
  const c=document.getElementById('page-container');
  if(!peopleAllowed()){c.innerHTML='<div class="card">Only admins can see all leaders.</div>';return;}
  remember();
  const group=lifegroups.find(g=>g.id===leaderView.group);
  const leader=sortedLeaders().find(l=>l.id===leaderView.leader);
  c.innerHTML=(leadersError?`<p class="text-muted">Could not load leaders: ${esc(leadersError)}</p>`:'')
    +(group||leader?`<button class="btn btn-outline btn-sm" style="margin-bottom:10px" onclick="history.back()">&#8592; ${group?'Back to leader':'All leaders'}</button>`:'')
    +(group?groupHTML(group):leader?leaderHTML(leader):leaderListHTML());
}
function leaderListHTML(){
  const all=sortedLeaders();
  const chips=['',...People.CHURCHES,'Other'].map(x=>`<button class="btn btn-sm ${leaderView.church===x?'btn-primary':'btn-outline'}" onclick="leaderView.church='${x}';renderLeaders()">${x?(x==='Other'?'Other':'JIL '+x):'All'}</button>`).join('');
  const sections=[...People.CHURCHES,'Other'].filter(ch=>!leaderView.church||leaderView.church===ch).map(ch=>{
    const list=all.filter(l=>leaderChurch(l)===ch);
    if(!list.length) return leaderView.church?'<p class="text-muted">No leaders here yet.</p>':'';
    return `<div class="card" style="margin-bottom:12px"><div class="card-title">${ch==='Other'?'Church not set':'JIL '+ch} · ${list.length} leader${list.length===1?'':'s'}</div>
      ${list.map(l=>{
        const groups=lifegroups.filter(g=>g.leader_id===l.id);
        const own=members.filter(m=>groups.some(g=>g.id===m.lifegroup_id));
        return `<div class="leader-row list-row" role="button" onclick="openLeader('${l.id}')">${face(l,44)}<div class="grow"><div class="fw-700">${esc(l.name)}</div>
          <div class="text-xs text-muted">${groups.length} life group${groups.length===1?'':'s'} · ${own.length} member${own.length===1?'':'s'}</div>
          <div class="text-xs">${statusTally(own)}</div></div></div>`;
      }).join('')}</div>`;
  }).join('');
  return `<div class="chip-row">${chips}</div>${sections}<p class="text-xs text-muted">Leaders appear after they create an account and fill in their profile.</p>`;
}
function leaderHTML(l){
  const groups=lifegroups.filter(g=>g.leader_id===l.id);
  return `<div class="card"><div style="display:flex;gap:12px;align-items:center">${face(l,64)}<div><div class="card-title">${esc(l.name)}</div>
    <div class="text-xs text-muted">${esc(l.church||'Church not set')}</div></div></div>${contactHTML(l)}
    ${canEditLeader(l.id)&&leaders.some(x=>x.id===l.id)?`<div class="form-row"><label>Leader's church</label><select id="ld-church" onchange="setLeaderChurch('${l.id}',this.value)"><option value="">Not set</option>${People.CHURCHES.map(c=>`<option value="JIL ${c}" ${leaderChurch(l)===c?'selected':''}>JIL ${c}</option>`).join('')}</select></div>`:''}
    ${canEditLeader(l.id)?`<button class="btn btn-outline btn-sm" style="margin-bottom:8px" onclick="editLeader('${l.id}')">Edit photo and contact</button>`:''}
    ${groups.map(g=>{
      const list=members.filter(m=>m.lifegroup_id===g.id);
      return `<div class="leader-row group-row" role="button" style="cursor:pointer" onclick="openLeader('${l.id}','${g.id}')"><div class="fw-600">${esc(g.name)}</div>
        <div class="text-xs text-muted">${esc([g.day,g.time,g.location].filter(Boolean).join(' · '))}</div><div class="text-xs">${statusTally(list)}</div></div>`;
    }).join('')||'<p class="text-muted">No life group yet.</p>'}
    <button class="btn btn-outline btn-block mt-8" onclick="openAddLGModal('${l.id}')">New life group for this leader</button></div>`;
}
function groupHTML(g){
  const list=members.filter(m=>m.lifegroup_id===g.id);
  return `<div class="card"><div class="card-title">${esc(g.name)}</div>
    <div class="form-row"><label>Assigned leader</label><select id="grp-leader" onchange="assignLeader('${g.id}',this.value)">${leaderOptions(g.leader_id)}</select></div>
    <button class="btn btn-primary btn-block" onclick="openAddMemberModal('${g.id}')"><i class="ti ti-plus"></i> Add member</button>
    ${list.some(needsChurch)?`<div class="form-row mt-8"><label>Set one church for all ${list.filter(needsChurch).length} without one</label><select id="grp-church" onchange="setGroupChurch('${g.id}',this.value)"><option value="">Choose church</option>${People.CHURCHES.map(c=>`<option value="${c}">JIL ${c}</option>`).join('')}</select></div>`:''}
    ${list.map(m=>`<div class="ws-row"><span style="flex:1" onclick="openMemberDetail('${m.id}')">${esc(m.name)}<span class="text-xs text-muted" style="display:block">${m.church?'JIL '+esc(m.church):'Church not set'}</span></span>${needsChurch(m)?`<button class="btn btn-outline btn-sm" onclick="askChurch('${m.id}','${m.status_override||''}')">Set church</button>`:''}${statusSelect(m)}</div>`).join('')||'<p class="text-muted mt-8">No members yet.</p>'}</div>`;
}
const needsChurch=m=>!m.church&&!m.person_id;
async function setLeaderChurch(id,church){
  const {error}=await sb.from('profiles').update({church}).eq('id',id).select().single();
  if(error){alert('Not saved: '+error.message);renderLeaders();return;}
  Object.assign(leaders.find(l=>l.id===id),{church});
  if(id===currentUser.id){userProfile.church=church;updateSidebarUser();}
  toast('Church saved ✓'); renderLeaders();
}
async function setGroupChurch(groupId,church){
  const list=members.filter(m=>m.lifegroup_id===groupId&&needsChurch(m));
  if(!church||!confirm(`Set JIL ${church} for ${list.length} member${list.length===1?'':'s'}?`)){renderLeaders();return;}
  const {error}=await sb.from('members').update({church}).in('id',list.map(m=>m.id));
  if(error){alert('Not saved: '+error.message);renderLeaders();return;}
  list.forEach(m=>m.church=church); await refreshChurchLists(); toast('Church saved ✓'); renderLeaders();
}
async function assignLeader(groupId,leaderId){
  const g=lifegroups.find(x=>x.id===groupId); if(!g||g.leader_id===leaderId) return;
  if(!confirm(`Give "${g.name}" to ${leaderName(leaderId)}?`)){renderLeaders();return;}
  const {error}=await sb.from('lifegroups').update({leader_id:leaderId}).eq('id',groupId);
  if(error){alert('Not saved: '+error.message);renderLeaders();return;}
  g.leader_id=leaderId; leaderView.leader=leaderId; toast('Leader assigned ✓'); renderLeaders();
}
