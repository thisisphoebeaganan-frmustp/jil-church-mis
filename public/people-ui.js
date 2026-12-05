// Screens for the two church databases. Uses sb, esc, toast, openModal, closeModal from app.js.
let people = [], peopleError = '';
const peopleView = { search: '', category: '', status: '', delisted: false };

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
}

const peopleAllowed=()=>isAdminLevel()||isSuperAdmin();
const churchPeople=church=>people.filter(p=>p.church===church);
const fullName=p=>`${p.surname}, ${p.name}`;
const nameKey=p=>`${p.church}|${p.surname}|${p.name}`.toLowerCase().replace(/\s+/g,' ').trim();

function churchSummaryCard(church,link){
  const s=People.summary(churchPeople(church));
  const row=(label,r,bold)=>`<tr${bold?' class="total"':''}><th>${label}</th><td>${r.c1}</td><td>${r.c2}</td><td>${r.lg}</td><td>${r.ft}</td></tr>`;
  return `<div class="card church-card" style="margin-bottom:12px">
    <div class="card-header"><span class="card-title">JIL ${church.toUpperCase()}</span>
      ${link?`<button class="btn btn-outline btn-sm" onclick="showPage('church-${church}')">Open list</button>`:''}</div>
    <table class="num-table"><thead><tr><th></th><th>Category 1</th><th>Category 2</th><th>LG Members</th><th>First Timer</th></tr></thead>
    <tbody>${People.CATEGORIES.map(c=>row(c,s.rows[c])).join('')}${row('TOTAL MEMBERS',s.total,true)}</tbody></table>
    ${s.other?`<p class="text-xs text-muted" style="margin-top:8px">${s.other} listed with a status or category that is not in these four numbers.</p>`:''}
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
    <button class="btn btn-primary btn-block" style="margin-bottom:10px" onclick="openPersonModal('${church}')"><i class="ti ti-plus"></i> Add Person to JIL ${church}</button>
    <div class="search-wrap"><i class="ti ti-search"></i><input id="pp-search" placeholder="Search name, leader, life group" value="${esc(peopleView.search)}" oninput="peopleView.search=this.value;renderPeopleTable('${church}')"></div>
    <div class="form-grid-2" style="margin-bottom:10px">
      <select onchange="peopleView.category=this.value;renderPeopleTable('${church}')">${opt(People.CATEGORIES,peopleView.category,'All categories')}</select>
      <select onchange="peopleView.status=this.value;renderPeopleTable('${church}')">${opt(People.STATUSES,peopleView.status,'All statuses')}</select>
    </div>
    <label class="text-sm" style="display:flex;gap:8px;margin-bottom:10px"><input type="checkbox" style="width:auto" ${peopleView.delisted?'checked':''} onchange="peopleView.delisted=this.checked;renderPeopleTable('${church}')"> Show delisted people</label>
    <div id="pp-table"></div>`;
  renderPeopleTable(church);
}

function renderPeopleTable(church){
  const all=churchPeople(church), counts={};
  all.filter(p=>!p.delisted_at).forEach(p=>counts[nameKey(p)]=(counts[nameKey(p)]||0)+1);
  const q=peopleView.search.trim().toLowerCase();
  const list=all.filter(p=>!!p.delisted_at===peopleView.delisted
    &&(!peopleView.category||People.category(p)===peopleView.category)
    &&(!peopleView.status||p.status===peopleView.status)
    &&(!q||[p.surname,p.name,p.leader,p.lifegroup_name].join(' ').toLowerCase().includes(q)));
  const flag=t=>`<div class="text-xs" style="color:var(--amber)">${t}</div>`;
  const rows=list.map(p=>`<tr onclick="openPersonModal('${church}','${p.id}')" style="cursor:pointer">
    <td class="fw-600">${esc(p.surname)}</td>
    <td>${esc(p.name)}${counts[nameKey(p)]>1?flag('possible duplicate'):''}</td>
    <td>${esc(p.gender||'')}</td>
    <td>${esc(p.birthday||'')}${p.birthday_unverified?flag('please verify'):''}</td>
    <td>${People.age(p.birthday)??''}</td>
    <td>${esc(People.category(p)||'')}</td>
    <td>${esc(p.leader||'')}</td>
    <td>${esc(p.mobile||'')}</td>
    <td>${esc(p.lifegroup_name||'')}</td>
    <td>${esc(p.status||'')}</td></tr>`).join('');
  document.getElementById('pp-table').innerHTML=`<p class="text-xs text-muted" style="margin-bottom:6px">${list.length} ${peopleView.delisted?'delisted':'listed'} · tap a row to edit · swipe sideways for more columns</p>
    <div class="table-wrap card" style="padding:0"><table class="data-table people-table">
    <thead><tr>${['Surname','Name','Gender','Birthday','Age','Category','Life Group Leader','Mobile Number','Life Group Name','Status'].map(h=>`<th>${h}</th>`).join('')}</tr></thead>
    <tbody>${rows||'<tr><td colspan="10">No one to show.</td></tr>'}</tbody></table></div>`;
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
    <button class="btn btn-primary btn-block" onclick="savePerson('${church}','${id||''}')">Save</button>
    ${id?`<button class="btn ${p.delisted_at?'btn-outline':'btn-danger'} btn-block mt-8" onclick="setDelisted('${id}',${!p.delisted_at})">${p.delisted_at?'Restore to the list':'Delist'}</button>`:''}
    <button class="btn btn-outline btn-block mt-8" onclick="closeModal()">Cancel</button>`);
}

async function savePerson(church,id){
  const val=f=>document.getElementById('pp-'+f).value.trim()||null;
  const old=people.find(x=>x.id===id);
  const row={church};
  ['surname','name','gender','birthday','category','leader','mobile','lifegroup_name','status'].forEach(f=>row[f]=val(f));
  if(!row.surname||!row.name||!row.status){toast('Surname, name and status are required');return;}
  row.category=People.category(row);
  if(!row.category){toast('Add a birthday and gender, or choose a category');return;}
  // A changed or confirmed birthday no longer needs checking
  row.birthday_unverified=!!old?.birthday_unverified&&row.birthday===old.birthday&&!document.getElementById('pp-confirm')?.checked;
  const q=id?sb.from('people').update(row).eq('id',id):sb.from('people').insert(row);
  const {error}=await q.select().single();
  if(error){toast('Not saved: '+error.message);return;}
  await loadPeople(); closeModal(); renderChurch(church); toast('Saved ✓');
}

async function setDelisted(id,delist){
  const p=people.find(x=>x.id===id);
  if(delist&&!confirm(`Delist ${fullName(p)}? The record is kept and can be restored.`)) return;
  const {error}=await sb.from('people').update({delisted_at:delist?new Date().toISOString():null}).eq('id',id).select().single();
  if(error){toast('Not saved: '+error.message);return;}
  await loadPeople(); closeModal(); renderChurch(p.church); toast(delist?'Delisted':'Restored ✓');
}
