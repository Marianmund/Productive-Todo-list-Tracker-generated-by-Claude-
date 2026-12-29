const DEF={start:'09:00',end:'18:00',days:[1,2,3,4,5],gap:10,fixed:'13:00-14:00 Lunch',week:1,auto:false};
const DN=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
let mode='day',sel=day(),proposal=null;
const ensure=()=>{db.pref={...DEF,...db.pref};db.plans||={};db.obj||={}};
const toM=s=>{const [h,m]=s.split(':');return +h*60+ +m};
const hm=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
const date=s=>new Date(s+'T12:00');
const shift=(s,n)=>{const d=date(s);d.setDate(d.getDate()+n);return day(d)};
const works=s=>db.pref.days.includes(date(s).getDay());
function fixed(s){
  return db.pref.fixed.split('\n').map(l=>l.match(/^\s*(?:(Sun|Mon|Tue|Wed|Thu|Fri|Sat)\s+)?(\d\d?:\d\d)\s*-\s*(\d\d?:\d\d)\s*(.*)/i)).filter(m=>m&&(!m[1]||m[1].toLowerCase()===DN[date(s).getDay()].toLowerCase())).map(m=>({at:toM(m[2]),end:toM(m[3]),title:m[4]||'Busy'}));
}
function capacity(s){
  if(!works(s))return 0;
  const a=toM(db.pref.start),b=toM(db.pref.end),busy=fixed(s).reduce((n,f)=>n+Math.max(0,Math.min(b,f.end)-Math.max(a,f.at)),0);
  return Math.max(0,Math.min(plan().target,b-a-busy));
}
function generate(s){
  let at=toM(db.pref.start),left=capacity(s);
  if(s===day()){const n=new Date();at=Math.max(at,Math.ceil((n.getHours()*60+n.getMinutes())/5)*5)}
  const end=toM(db.pref.end),busy=fixed(s).sort((a,b)=>a.at-b.at),out=[];
  const urgent=t=>t.due&&t.due<=shift(s,1)?1:0;
  const tasks=db.tasks.filter(t=>!t.done&&(!t.sched||t.sched<=s)).sort((a,b)=>urgent(b)-urgent(a)||score(b)-score(a));
  for(const t of tasks){
    let need=+t.est||plan().focus;
    while(need>0&&left>0){
      let len=Math.min(need,plan().focus,left);
      const hit=busy.find(f=>at<f.end&&at+len>f.at);
      if(hit){if(hit.at-at>=15)len=hit.at-at;else{at=hit.end;continue}}
      if(at+len>end)len=end-at;
      if(len<5)break;
      out.push({key:Math.random().toString(36).slice(2),id:t.id,at,len});
      at+=len+Math.max(db.cfg.rest,db.pref.gap);need-=len;left-=len;
    }
  }
  db.plans[s]=out;
}
/* Proposes days for unscheduled and overdue tasks; nothing changes until approved */
function suggestDays(){
  const load={},out=[];
  db.tasks.filter(t=>!t.done&&(!t.sched||t.sched<day())).sort((a,b)=>score(b)-score(a)).forEach(t=>{
    const need=+t.est||plan().focus;
    for(let i=0;i<14;i++){
      const s=shift(day(),i);
      load[s]??=mins(db.tasks.filter(x=>!x.done&&x.sched===s));
      if(load[s]+need<=capacity(s)){load[s]+=need;out.push({id:t.id,s,late:t.due&&s>t.due});break}
    }
  });
  return out;
}
function dayView(){
  if(db.pref.auto&&sel===day()&&!db.plans[sel]){generate(sel);save()}
  const blocks=(db.plans[sel]||[]).filter(b=>find(b.id));
  const items=[...fixed(sel),...blocks.map(b=>({...b,end:b.at+b.len}))].sort((a,b)=>a.at-b.at);
  const used=blocks.reduce((n,b)=>n+b.len,0),cap=capacity(sel);
  let prev=toM(db.pref.start),html='';
  for(const i of items){
    if(i.at-prev>=20)html+=`<div class="gap">${hm(prev)} free, ${i.at-prev} min</div>`;
    const t=i.id&&find(i.id);
    html+=t?`<div class="block ${t.done?'done':''}" draggable="true" data-drag="${i.key}" data-drop="${i.key}"><input type="time" data-time="${i.key}" value="${hm(i.at)}" aria-label="Start time">
    <button class="check" data-a="done" data-id="${t.id}" aria-label="Toggle complete"></button><button class="t" data-a="edit" data-id="${t.id}">${esc(t.title)}<div class="mute">${i.len} min, until ${hm(i.end)}${i.at<prev?', overlaps':''}</div></button>
    <button class="link" data-a="start" data-id="${t.id}">Start</button><button data-a="drop" data-id="${i.key}" aria-label="Remove from plan">✕</button></div>`
    :`<div class="block fixed"><span>${hm(i.at)}</span><span>${esc(i.title)}, until ${hm(i.end)}</span></div>`;
    prev=Math.max(prev,i.end);
  }
  return `<input type="date" id="sel" value="${sel}" aria-label="Plan date">
  <p>${used} of ${cap} min planned, ${Math.max(0,cap-used)} min remaining</p><progress max="${cap||1}" value="${used}"></progress>
  ${used>cap?'<p>This is more than your capacity. Remove a block or move a task to another day.</p>':''}
  ${works(sel)?'':'<p class="mute">Rest day. Nothing is planned automatically.</p>'}
  <button class="primary" data-a="gen">${db.plans[sel]?'Regenerate':'Generate plan'}</button>
  <div class="line">${html||'<p class="mute">No plan yet.</p>'}</div>`;
}
function weekView(){
  const first=shift(sel,-((date(sel).getDay()-db.pref.week+7)%7)),days=[...Array(7)].map((_,i)=>shift(first,i));
  const cap=days.reduce((n,s)=>n+capacity(s),0);
  const card=t=>`<div class="block" draggable="true" data-drag="${t.id}"><button class="t" data-a="edit" data-id="${t.id}">${esc(t.title)}</button><input type="date" data-move="${t.id}" value="${t.sched||''}" aria-label="Move ${esc(t.title)}"></div>`;
  const loose=db.tasks.filter(t=>!t.done&&!t.sched);
  return `<h2>Weekly objectives</h2>${[0,1,2].map(i=>`<input data-obj="${first}|${i}" value="${esc(db.obj[first]?.[i])}" placeholder="Objective ${i+1}" aria-label="Objective ${i+1}">`).join('')}
  <p class="mute">Focus target this week: ${(cap/60).toFixed(1)} h</p>
  <button class="link" data-a="suggest">Suggest days for open tasks</button>
  ${proposal?`<div class="cue">${proposal.map(p=>`<p>${esc(find(p.id)?.title)}: ${p.s}${p.late?' (after its deadline)':''}</p>`).join('')||'<p>Nothing to move, or no room in the next 14 days.</p>'}<button class="primary" data-a="apply">Apply</button><button data-a="cancel">Cancel</button></div>`:''}
  ${days.map(s=>{const a=db.tasks.filter(t=>t.sched===s),m=mins(a.filter(t=>!t.done)),due=db.tasks.filter(t=>!t.done&&t.due===s);
    return `<section class="dayrow" data-drop="${s}"><h3>${DN[date(s).getDay()]} ${date(s).getDate()} <span class="mute">${works(s)?`${m} / ${capacity(s)} min${m>capacity(s)?', overbooked':''}`:'Rest'}</span></h3>
    ${due.map(t=>`<p class="mute">Deadline: ${esc(t.title)}</p>`).join('')}${a.map(card).join('')}</section>`}).join('')}
  ${loose.length?`<h2>Unscheduled</h2>${loose.map(card).join('')}`:''}`;
}
views.planner=()=>`<h1>Planner</h1><div class="seg">${['day','week'].map(m=>`<button class="${m===mode?'on':''}" data-a="mode" data-id="${m}">${m==='day'?'Daily':'Weekly'}</button>`).join('')}</div>${mode==='day'?dayView():weekView()}`;
views.settings=()=>{const p=db.pref,f=(k,l,type)=>`<label>${l}<input type="${type}" data-pref="${k}" value="${p[k]}"></label>`;
  return `<h1>Settings</h1>${f('start','Work starts','time')}${f('end','Work ends','time')}${f('gap','Minimum transition (min)','number')}
  <label>Working days</label><div class="seg">${DN.map((n,i)=>`<button class="${p.days.includes(i)?'on':''}" aria-pressed="${p.days.includes(i)}" data-a="wd" data-id="${i}">${n}</button>`).join('')}</div>
  <label>Fixed commitments, one per line (e.g. Tue 17:00-19:00 Band)<textarea data-pref="fixed" rows="4">${esc(p.fixed)}</textarea></label>
  <label>Week starts<select data-pref="week"><option value="1">Monday</option><option value="0" ${p.week==0?'selected':''}>Sunday</option></select></label>
  <label>Plan each day<select data-pref="auto"><option value="">Manually</option><option value="1" ${p.auto?'selected':''}>Automatically</option></select></label>
  <p class="mute">Session length, breaks and daily focus hours are on the Focus page.</p>`};

const NAV=[['today','☀︎','Today'],['planner','▦','Planner'],['projects','✓','Tasks'],['focus','◎','Focus'],['settings','⚙︎','Settings']];
const base=render;
render=function(){
  ensure();base();
  $('#nav').innerHTML=`<button class="collapse" data-a="slim" aria-label="Toggle sidebar">☰</button>`+NAV.map(([id,i,n])=>`<button class="${id===tab?'on':''}" data-a="tab" data-id="${id}" aria-label="${n}" ${id===tab?'aria-current="page"':''}><span aria-hidden="true">${i}</span><span class="label">${n}</span></button>`).join('')+`<button class="primary fab" data-a="capture" aria-label="Quick add task">＋</button>`;
  document.body.classList.toggle('slim',!!db.slim);
};
function move(id,s){const t=find(id);if(!t)return;if(t.sched&&db.plans[t.sched])db.plans[t.sched]=db.plans[t.sched].filter(b=>b.id!==id);t.sched=s}
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-a]');if(!b)return;const {a,id}=b.dataset;
  if(a==='mode')mode=id;
  else if(a==='gen')generate(sel);
  else if(a==='drop')db.plans[sel]=db.plans[sel].filter(x=>x.key!==id);
  else if(a==='suggest')proposal=suggestDays();
  else if(a==='apply'){proposal.forEach(p=>move(p.id,p.s));proposal=null}
  else if(a==='cancel')proposal=null;
  else if(a==='slim')db.slim=!db.slim;
  else if(a==='wd'){const d=+id,x=db.pref.days;db.pref.days=x.includes(d)?x.filter(v=>v!==d):[...x,d]}
  else if(a==='capture')return sheet(`<label>New task<input name="title" autofocus></label><div class="actions"><button value="skip">Cancel</button><button class="primary" value="ok">Add</button></div>`,(d,v)=>{if(v==='ok'&&d.title.trim())db.tasks.push({id:Date.now().toString(36),title:d.title.trim(),prio:2,energy:'medium',done:''})});
  else return;
  save();render();
});
document.addEventListener('change',e=>{
  const el=e.target,x=el.dataset;
  if(el.id==='sel')sel=el.value||day();
  else if(x.pref)db.pref[x.pref]=x.pref==='auto'?!!el.value:x.pref==='week'||x.pref==='gap'?+el.value:el.value||DEF[x.pref];
  else if(x.time&&el.value)db.plans[sel].find(b=>b.key===x.time).at=toM(el.value);
  else if(x.move)move(x.move,el.value);
  else if(x.obj){const [w,i]=x.obj.split('|');(db.obj[w]||=[])[i]=el.value}
  else return;
  save();render();
});
let dragged;
document.addEventListener('dragstart',e=>{const d=e.target.closest?.('[data-drag]');if(d){dragged=d.dataset.drag;e.dataTransfer.setData('text',dragged)}});
document.addEventListener('dragover',e=>{if(e.target.closest?.('[data-drop]'))e.preventDefault()});
document.addEventListener('drop',e=>{
  const z=e.target.closest?.('[data-drop]');if(!z)return;e.preventDefault();
  if(mode==='week')move(dragged,z.dataset.drop);
  else{const p=db.plans[sel],a=p.find(b=>b.key===dragged),b=p.find(b=>b.key===z.dataset.drop);if(a&&b)[a.at,b.at]=[b.at,a.at]}
  save();render();
});
render();
