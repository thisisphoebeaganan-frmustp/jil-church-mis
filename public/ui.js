// Overview dashboard, sub-tabs, top bar and leader profiles. Loaded after app.js and people-ui.js.
const view={dash:'overview',hub:'year'};
const tabs=(list,current,pick)=>`<div class="tab-row" role="tablist">${list.map(([k,label])=>`<div class="tab ${k===current?'active':''}" role="tab" onclick="${pick}('${k}')">${label}</div>`).join('')}</div>`;
const pageHead=(title,text)=>`<div class="page-head"><h1>${title}</h1><p>${text}</p></div>`;
function pickDash(k){view.dash=k;renderDashboard();remember();}
function pickHub(k){view.hub=k;renderAdminHub();remember();}

// What is open on the current page, kept in the browser history so Back returns to it
const snapshot=()=>({lv:{...leaderView},dash:view.dash,hub:view.hub,tab:peopleView.tab});
function remember(){
  if(history.state?.page===currentPage) history.replaceState({...history.state,snap:snapshot()},'');
}
function restore(s){
  if(!s) return;
  Object.assign(leaderView,s.lv); view.dash=s.dash; view.hub=s.hub; peopleView.tab=s.tab;
}

// ── Leader photos and contact details ──
const safePhoto=p=>/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(p||'')?p:'';
function face(l,size=36){
  const photo=safePhoto(l?.photo), name=l?.name||'?';
  return photo?`<img class="photo" src="${photo}" alt="" width="${size}" height="${size}">`
    :`<div class="avatar" style="width:${size}px;height:${size}px;background:${avatarColor(name)}">${esc(initials(name))}</div>`;
}
function contactHTML(l){
  return `<div class="text-sm" style="margin:6px 0"><i class="ti ti-phone"></i> ${esc(l?.contact||'No contact number yet')}<br><i class="ti ti-map-pin"></i> ${esc(l?.home_location||'No home location yet')}</div>`;
}
let newPhoto; // undefined = unchanged, '' = remove
function profileFields(l){
  newPhoto=undefined;
  return `<div class="form-row"><label>Profile picture</label><div style="display:flex;gap:12px;align-items:center">
      <span id="pf-preview">${face(l,64)}</span><input type="file" accept="image/*" id="pf-photo" onchange="readPhoto(this)"></div>
      <button type="button" class="btn btn-outline btn-sm mt-8" onclick="newPhoto='';document.getElementById('pf-preview').innerHTML='Removed when you save'">Remove picture</button></div>
    <div class="form-grid-2">
      <div class="form-row"><label>Contact number</label><input id="pf-contact" type="tel" maxlength="60" value="${esc(l?.contact||'')}"></div>
      <div class="form-row"><label>Home location</label><input id="pf-home" maxlength="200" placeholder="Barangay, town" value="${esc(l?.home_location||'')}"></div>
    </div>`;
}
// Crop to a small square before saving, so photos stay light on mobile data
function readPhoto(input){
  const file=input.files[0]; if(!file) return;
  const reader=new FileReader();
  reader.onload=()=>{
    const img=new Image();
    img.onload=()=>{
      const c=document.createElement('canvas'), side=Math.min(img.width,img.height); c.width=c.height=256;
      c.getContext('2d').drawImage(img,(img.width-side)/2,(img.height-side)/2,side,side,0,0,256,256);
      newPhoto=c.toDataURL('image/jpeg',.8);
      document.getElementById('pf-preview').innerHTML=face({photo:newPhoto},64);
    };
    img.onerror=()=>toast('That file is not a picture this phone can read',4000);
    img.src=reader.result;
  };
  reader.readAsDataURL(file);
}
function profileValues(){
  const v={contact:document.getElementById('pf-contact').value.trim()||null,home_location:document.getElementById('pf-home').value.trim()||null};
  if(newPhoto!==undefined) v.photo=newPhoto||null;
  return v;
}
const canEditLeader=id=>id===currentUser.id||isSuperAdmin();
function editLeader(id){
  const l=leaders.find(x=>x.id===id); if(!l) return;
  openModal(`<h3>${esc(l.name)}</h3>${profileFields(l)}
    <button class="btn btn-primary btn-block" onclick="saveLeader('${id}')">Save</button>
    <button class="btn btn-outline btn-block mt-8" onclick="closeModal()">Cancel</button>`);
}
async function saveLeader(id){
  const v=profileValues();
  const {error}=await sb.from('profiles').update(v).eq('id',id).select().single();
  if(error){toast('Not saved: '+error.message,4000);return;}
  Object.assign(leaders.find(l=>l.id===id)||{},v);
  if(id===currentUser.id) Object.assign(userProfile,v);
  closeModal(); toast('Saved ✓'); updateTopbar(); if(currentPage==='leaders') renderLeaders();
}

// ── Top bar and sidebar extras ──
function updateTopbar(){
  const bar=document.querySelector('.topbar');
  if(!document.getElementById('top-me')){
    document.getElementById('topbar-actions').insertAdjacentHTML('afterend',
      `<div class="top-search" id="top-search"><input placeholder="Search people…" aria-label="Search people" oninput="topSearch(this.value)"><div class="top-results" id="top-results"></div></div>
       <button class="me" id="top-me" onclick="showPage('settings')"></button>`);
    bar.querySelector('h2').style.flex='1';
  }
  document.getElementById('top-search').classList.toggle('hidden',!peopleAllowed());
  document.getElementById('top-me').innerHTML=`${face(userProfile,36)}<span><strong>${esc(userProfile?.name||'Leader')}</strong><br><span class="text-xs text-muted">${isSuperAdmin()?'Super Admin':isAdminLevel()?'Admin':'Leader'}</span></span>`;
  document.querySelectorAll('.quick').forEach(q=>q.remove());
  const quick=[['ti-user-plus','Add member','openAddMemberModal()'],['ti-users-plus','New life group','openAddLGModal()'],['ti-book-2','Log study','openLogBSModal()']];
  ['sidebar-nav','drawer-nav'].forEach(id=>document.getElementById(id).insertAdjacentHTML('afterend',
    `<div class="quick"><b>Quick actions</b>${quick.map(([i,l,f])=>`<button onclick="closeDrawer();${f}"><i class="ti ${i}"></i>${l}</button>`).join('')}</div>`));
}
function topSearch(q){
  const words=plainName(q).split(' ').filter(Boolean);
  const found=words.length?people.filter(p=>!p.delisted_at&&words.every(w=>plainName(fullName(p)).includes(w))).slice(0,8):[];
  document.getElementById('top-results').innerHTML=found.map(p=>`<button onclick="openFound('${p.id}')">${esc(fullName(p))} <span class="text-xs text-muted">JIL ${p.church}</span></button>`).join('');
}
function openFound(id){
  const p=people.find(x=>x.id===id);
  document.querySelector('#top-search input').value=''; document.getElementById('top-results').innerHTML='';
  showPage('church-'+p.church); openPersonModal(p.church,id);
}

// ── Charts ──
const SERIES={Barra:'#2563eb',Alubijid:'#0d9488'};
function sundayCounts(church){
  const ids=new Set(churchPeople(church).map(p=>p.id));
  // Only Sundays someone has recorded, so unrecorded weeks do not look like zero attendance
  return People.sundays().filter(d=>wsPresent[d]?.size).slice(-12).map(d=>({d,n:[...wsPresent[d]].filter(id=>ids.has(id)).length}));
}
function lineChart(){
  const data=Object.keys(SERIES).map(c=>[c,sundayCounts(c)]);
  const dates=data[0][1].map(x=>x.d);
  if(!dates.length) return '<p class="text-muted">No Sunday attendance recorded yet.</p>';
  const max=Math.max(4,...data.flatMap(([,s])=>s.map(x=>x.n)));
  const x=i=>dates.length===1?180:30+i*320/(dates.length-1), y=n=>130-n*115/max;
  const grid=[0,.5,1].map(f=>`<line x1="30" x2="350" y1="${y(max*f)}" y2="${y(max*f)}" stroke="#eceff6"/><text x="0" y="${y(max*f)+3}" font-size="9" fill="#8e9bb5">${Math.round(max*f)}</text>`).join('');
  const lines=data.map(([c,s])=>`<polyline fill="none" stroke="${SERIES[c]}" stroke-width="2" points="${s.map((p,i)=>x(i)+','+y(p.n)).join(' ')}"/>${s.map((p,i)=>`<circle cx="${x(i)}" cy="${y(p.n)}" r="3" fill="${SERIES[c]}"><title>JIL ${c}, ${niceDate(p.d)}: ${p.n}</title></circle>`).join('')}`).join('');
  const short=d=>new Date(d+'T00:00').toLocaleDateString('en-US',{month:'short',day:'numeric'});
  return `<div class="legend">${data.map(([c,s])=>`<span><i style="background:${SERIES[c]}"></i>JIL ${c} (latest ${s.at(-1).n})</span>`).join('')}</div>
    <svg class="line-chart" viewBox="0 0 360 150" role="img" aria-label="Sunday attendance by church">${grid}${lines}
    <text x="30" y="147" font-size="9" fill="#8e9bb5">${short(dates[0])}</text>${dates.length>1?`<text x="350" y="147" font-size="9" fill="#8e9bb5" text-anchor="end">${short(dates.at(-1))}</text>`:''}</svg>`;
}
const spark=v=>v.length<2?'':`<svg viewBox="0 0 100 28" preserveAspectRatio="none" aria-hidden="true"><polyline fill="none" stroke="#2563eb" stroke-width="1.5" vector-effect="non-scaling-stroke" points="${v.map((n,i)=>`${i*100/(v.length-1)},${26-n*24/Math.max(1,...v)}`).join(' ')}"/></svg>`;

// ── Dashboard ──
function renderDashboard(){
  const actions=document.getElementById('topbar-actions');
  if(actions) actions.innerHTML=`<button class="btn btn-primary btn-sm" onclick="openAddMemberModal()"><i class="ti ti-plus"></i> Add Member</button>`;
  const c=document.getElementById('page-container');
  const admin=peopleAllowed();
  const current=admin?view.dash:'ministry';
  c.innerHTML=pageHead('Overview Dashboard',admin?'Church attendance, members and life groups at a glance.':'Your life groups and follow-ups.')
    +(admin?tabs([['overview','Overview'],['numbers','Church numbers'],['ministry','My Ministry']],current,'pickDash'):'')
    +'<div id="dash-body" class="mt-12"></div>';
  const body=document.getElementById('dash-body');
  if(current==='ministry') renderMinistry(body);
  else if(current==='numbers') body.innerHTML=`<div class="panels">${People.CHURCHES.map(ch=>churchSummaryCard(ch,true)).join('')}</div>`;
  else body.innerHTML=overviewHTML();
}
function overviewHTML(){
  if(peopleError) return `<p class="text-muted">Could not load the church lists: ${esc(peopleError)}</p>`;
  const listed=people.filter(p=>!p.delisted_at), count=s=>listed.filter(p=>standingOf(p)===s).length;
  const totals=People.sundays().filter(d=>wsPresent[d]?.size).slice(-12).map(d=>wsPresent[d].size);
  const last=totals.at(-1), prev=totals.at(-2);
  const kpi=(icon,label,num,sub,go,extra='')=>`<div class="kpi" onclick="${go}"><div class="kpi-top"><div class="kpi-icon"><i class="ti ${icon}"></i></div><div><div class="kpi-label">${label}</div><div class="kpi-num">${num}</div></div></div><div class="kpi-sub">${sub}</div>${extra}</div>`;
  const kpis=kpi('ti-users','People listed',listed.length,People.CHURCHES.map(c=>`${c} ${listed.filter(p=>p.church===c).length}`).join(' · '),"pickDash('numbers')")
    +kpi('ti-user-check','Members',count('Member'),`${count('Attendee')} attendees`,"pickDash('numbers')")
    +kpi('ti-calendar-check','Last recorded Sunday',last??'–',prev===undefined?'present':`${last-prev>=0?'▲':'▼'} ${Math.abs(last-prev)} vs the Sunday before`,"view.hub='year';showPage('admin-hub')",spark(totals))
    +kpi('ti-sparkles','First timers',count('First Timer'),`${lifegroups.length} life group${lifegroups.length===1?'':'s'}`,"showPage('leaders')");

  const churchMembers=listed.filter(p=>standingOf(p)==='Member');
  const bars=People.CATEGORIES.map(c=>{
    const n=churchMembers.filter(p=>People.category(p)===c).length, pct=churchMembers.length?n*100/churchMembers.length:0;
    return `<div class="bar-row"><span>${c}</span><strong>${n}</strong><div class="bar"><span style="width:${pct}%"></span></div><span class="text-muted">${pct.toFixed(1)}%</span></div>`;
  }).join('');

  const recent=[...listed].sort((a,b)=>String(b.source_at||b.created_at||'').localeCompare(String(a.source_at||a.created_at||''))).slice(0,5)
    .map(p=>`<div class="list-row" onclick="openPersonModal('${p.church}','${p.id}')"><div class="grow">${esc(fullName(p))}<small>JIL ${p.church} · ${esc(p.source||People.category(p)||'')}</small></div>${standingBadge(standingOf(p))}</div>`).join('');
  const size=l=>members_of(l.id).length;
  const top=sortedLeaders().sort((a,b)=>size(b)-size(a)).slice(0,5)
    .map(l=>`<div class="list-row" onclick="showPage('leaders');openLeader('${l.id}')">${face(l)}<div class="grow">${esc(l.name)}<small>${esc(l.church||'Church not set')}</small></div><div style="text-align:right"><strong>${size(l)}</strong><small>members</small></div></div>`).join('');
  const keys={}; listed.forEach(p=>keys[nameKey(p)]=(keys[nameKey(p)]||0)+1);
  const checks=[
    ['Birthdays to verify',listed.filter(p=>p.birthday_unverified).length,"peopleView.tab='list';showPage('church-Barra')"],
    ['Possible duplicate names',listed.filter(p=>keys[nameKey(p)]>1).length,"peopleView.tab='list';showPage('church-Alubijid')"],
    ['LG members without a church',members.filter(m=>!m.church&&!m.person_id).length,"showPage('members')"],
    ['Leaders without contact details',leaders.filter(l=>!l.contact).length,"showPage('leaders')"],
  ].map(([label,n,go])=>`<div class="list-row" onclick="${go}"><div class="grow">${label}</div><strong>${n}</strong><span class="pill ${n?'':'ok'}">${n?'Review':'Clear'}</span></div>`).join('');

  const card=(title,body,link='')=>`<div class="card"><div class="card-header"><span class="card-title">${title}</span>${link}</div>${body}</div>`;
  const more=(label,go)=>`<button class="btn btn-outline btn-sm" onclick="${go}">${label}</button>`;
  return `<div class="kpis">${kpis}</div>
    <div class="panels">${card('Sunday attendance over time',lineChart())}${card('Members by category',bars,more('All numbers',"pickDash('numbers')"))}</div>
    <div class="panels">${People.CHURCHES.map(ch=>churchSummaryCard(ch,true)).join('')}</div>
    <div class="panels-3">${card('Recently added or updated',recent||'<p class="text-muted">Nothing yet.</p>')}
      ${card('Life group leaders',top||'<p class="text-muted">No leaders yet.</p>',more('View all',"showPage('leaders')"))}
      ${card('Needs attention',checks)}</div>`;
}

const members_of=leaderId=>{const ids=new Set(lifegroups.filter(g=>g.leader_id===leaderId).map(g=>g.id));return members.filter(m=>ids.has(m.lifegroup_id));};
