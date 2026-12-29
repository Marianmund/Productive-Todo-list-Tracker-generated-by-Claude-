const KEY='planner.v1';
const blank={tasks:[],sessions:[],intent:{},timer:null,cfg:{work:45,rest:5,hours:4}};
let db=blank;
try{db={...blank,...JSON.parse(localStorage.getItem(KEY))}}catch{}
let tab='today',filter='';
const $=s=>document.querySelector(s);
const day=(d=new Date())=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>`&#${c.charCodeAt(0)};`);
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(db))}catch{alert('Could not save. Export a backup now.')}};
const find=id=>db.tasks.find(t=>t.id===id);
const mins=list=>list.reduce((a,x)=>a+(+x.est||0),0);
const spent=list=>Math.round(list.reduce((a,s)=>a+s.sec,0)/60);

/* Higher score = do sooner */
function score(t){
  const days=t.due?(new Date(t.due)-new Date(day()))/864e5:30;
  const h=new Date().getHours();
  return (+t.prio)*3+Math.max(0,10-days)+(t.sched&&t.sched<=day()?5:0)+(t.energy==='high'&&h<12?2:0)+(t.energy==='low'&&h>=15?2:0);
}
const row=t=>`<li class="${t.done?'done':''}"><button class="check" data-a="done" data-id="${t.id}" aria-label="Toggle complete"></button>
<button class="t" data-a="edit" data-id="${t.id}">${esc(t.title)}<div class="mute">${esc([t.project,t.est&&t.est+' min',t.due&&'due '+t.due].filter(Boolean).join(', '))}</div></button>
${t.done?'':`<button class="link" data-a="start" data-id="${t.id}">Start</button>`}</li>`;
const list=(a,empty)=>a.length?`<ul>${a.map(row).join('')}</ul>`:`<p class="mute">${empty}</p>`;
const add=`<form class="row" id="add"><input name="title" placeholder="New task" aria-label="New task" required><button class="primary">Add</button></form>`;

const views={
today(){
  const d=day(),h=new Date().getHours();
  const open=db.tasks.filter(t=>!t.done).sort((a,b)=>score(b)-score(a));
  const top=open.filter(t=>!t.sched||t.sched<=d).slice(0,3);
  const today=open.filter(t=>t.sched&&t.sched<=d&&!top.includes(t));
  const done=db.tasks.filter(t=>t.done===d);
  const focused=spent(db.sessions.filter(s=>s.day===d));
  const soon=open.filter(t=>t.due&&!top.includes(t)).sort((a,b)=>a.due.localeCompare(b.due)).slice(0,3);
  const left=Math.max(0,db.cfg.hours*60-focused),planned=mins([...top,...today]);
  return `<p class="mute">${new Date().toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long'})}</p>
  <h1>Good ${h<12?'morning':h<18?'afternoon':'evening'}</h1>
  <input id="intent" placeholder="What is today for?" aria-label="Daily intention" value="${esc(db.intent[d])}">
  <p class="mute">${done.length} done, ${focused} min focused, ${left} min of focus time left</p>
  <progress max="${db.cfg.hours*60}" value="${focused}"></progress>
  ${planned>left?`<p>Your plan needs ${planned} min but ${left} remain. Consider moving a task.</p>`:''}
  ${add}<h2>Priorities</h2>${list(top,'Add a task to choose your first priority.')}
  ${today.length?'<h2>Also today</h2>'+list(today):''}
  ${soon.length?'<h2>Upcoming deadlines</h2>'+list(soon):''}
  ${done.length?'<h2>Completed</h2>'+list(done):''}`;
},
projects(){
  const names=[...new Set(db.tasks.map(t=>t.project).filter(Boolean))].sort();
  const shown=db.tasks.filter(t=>!filter||t.project===filter).sort((a,b)=>!!a.done-!!b.done||score(b)-score(a));
  return `<h1>Projects</h1><select id="filter" aria-label="Project"><option value="">All tasks</option>${names.map(n=>`<option ${n===filter?'selected':''}>${esc(n)}</option>`).join('')}</select>
  <p class="mute">${shown.filter(t=>t.done).length} of ${shown.length} complete</p><progress max="${shown.length||1}" value="${shown.filter(t=>t.done).length}"></progress>
  ${add}${list(shown,'No tasks yet.')}`;
},
focus(){
  const c=db.timer;
  if(c)return `<section class="focus"><p class="mute">${c.rest?'Break':'Focusing on'}</p><h2>${esc(c.title)}</h2><p>${c.rest?'':esc(c.notes)}</p>
  <div class="time" id="time"></div><button class="primary" data-a="pause">${c.end?'Pause':'Resume'}</button>
  <button data-a="stop">${c.rest?'End break':'End session'}</button>
  ${c.rest?'':`<p><button class="mute" data-a="distract">I got distracted (${c.distract})</button></p>`}</section>`;
  const log=db.sessions.slice(-8).reverse();
  return `<h1>Focus</h1><button class="primary" data-a="start">Start ${db.cfg.work} min session</button>
  <p class="mute">${spent(db.sessions)} min focused in total</p>
  <h2>History</h2>${log.length?`<ul>${log.map(s=>`<li><span class="t">${esc(s.title)}<div class="mute">${s.day}, ${Math.round(s.sec/60)} min${s.note?', '+esc(s.note):''}</div></span></li>`).join('')}</ul>`:'<p class="mute">Finished sessions appear here.</p>'}
  <h2>Settings</h2>${[['work','Work minutes'],['rest','Break minutes'],['hours','Focus hours per day']].map(([k,l])=>`<label>${l}<input type="number" min="1" data-cfg="${k}" value="${db.cfg[k]}"></label>`).join('')}
  <p><button class="link" data-a="export">Export backup</button><label>Import backup<input type="file" id="import" accept=".json"></label></p>`;
}};

function render(){
  $('#nav').innerHTML=['today','focus','projects'].map(t=>`<button class="${t===tab?'on':''}" data-a="tab" data-id="${t}">${t[0].toUpperCase()+t.slice(1)}</button>`).join('');
  document.body.classList.toggle('running',!!db.timer&&tab==='focus');
  $('#view').innerHTML=views[tab]();
  tick();
}
const remaining=c=>c.end?Math.max(0,Math.ceil((c.end-Date.now())/1000)):c.left;
function begin(t,rest){
  const sec=db.cfg[rest?'rest':'work']*60;
  db.timer={rest,id:t?.id,title:rest?'Step away from the screen':t?.title||'Open session',notes:t?.notes||'',total:sec,left:sec,end:Date.now()+sec*1000,distract:0};
}
function finish(){
  const c=db.timer,sec=c.total-remaining(c);db.timer=null;
  if(!c.rest&&sec>=60){
    const s={day:day(),sec,title:c.title,task:c.id,distract:c.distract};db.sessions.push(s);
    const t=find(c.id);if(t)t.actual=(t.actual||0)+Math.round(sec/60);
    sheet(`<h2>Session saved</h2><label>Did you complete your objective? What distracted you?<textarea name="note"></textarea></label>
    <div class="actions"><button value="skip">Skip</button><button value="ok">Save</button><button class="primary" value="break">Save and take a break</button></div>`,(data,v)=>{if(v!=='skip')s.note=data.note;if(v==='break')begin(null,true)});
  }
  save();render();
}
function tick(){
  const c=db.timer;if(!c)return;
  const s=remaining(c);
  if($('#time'))$('#time').textContent=`${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`;
  if(!s)finish();
}
function sheet(html,done){
  const d=$('#sheet');d.innerHTML=`<form method="dialog">${html}</form>`;d.returnValue='skip';
  d.onclose=()=>{done(Object.fromEntries(new FormData(d.firstChild)),d.returnValue||'skip');save();render()};
  d.showModal();
}
function edit(t){
  const f=(k,l,type='text')=>`<label>${l}<input name="${k}" type="${type}" value="${esc(t[k])}" ${k==='title'?'required':''}></label>`;
  const s=(k,l,o)=>`<label>${l}<select name="${k}">${o.map(([v,n])=>`<option value="${v}" ${t[k]==v?'selected':''}>${n}</option>`).join('')}</select></label>`;
  sheet(`${f('title','Title')}${f('project','Project')}${f('due','Due date','date')}${f('sched','Scheduled date','date')}${f('est','Estimated minutes','number')}
  ${s('prio','Priority',[[1,'Low'],[2,'Medium'],[3,'High']])}${s('energy','Concentration needed',[['low','Low'],['medium','Medium'],['high','High']])}
  <label>Objective and notes<textarea name="notes">${esc(t.notes)}</textarea></label>
  <div class="actions"><button value="del" formnovalidate>Delete</button><button value="skip" formnovalidate>Cancel</button><button class="primary" value="ok">Save</button></div>`,(data,v)=>{
    if(v==='ok')Object.assign(t,data);
    if(v==='del'){db.tasks=db.tasks.filter(x=>x!==t);
      $('#toast').innerHTML='<button>Undo delete</button>';
      $('#toast').onclick=()=>{db.tasks.push(t);$('#toast').innerHTML='';$('#toast').onclick=null;save();render()};
      setTimeout(()=>$('#toast').innerHTML='',8000);}
  });
}
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-a]');if(!b)return;
  const {a,id}=b.dataset,t=find(id),c=db.timer;
  if(a==='tab')tab=id;
  if(a==='done')t.done=t.done?'':day();
  if(a==='edit')return edit(t);
  if(a==='start'){if(!c)begin(t);tab='focus'}
  if(a==='pause'){if(c.end){c.left=remaining(c);c.end=0}else c.end=Date.now()+c.left*1000}
  if(a==='stop')return finish();
  if(a==='distract')c.distract++;
  if(a==='export'){const l=document.createElement('a');l.href=URL.createObjectURL(new Blob([JSON.stringify(db)],{type:'application/json'}));l.download=`planner-${day()}.json`;l.click()}
  save();render();
});
document.addEventListener('submit',e=>{
  if(e.target.id!=='add')return;
  e.preventDefault();
  const title=e.target.title.value.trim();if(!title)return;
  db.tasks.push({id:Date.now().toString(36),title,prio:2,energy:'medium',est:'',project:tab==='projects'?filter:'',sched:tab==='today'?day():'',due:'',notes:'',done:''});
  save();render();
});
document.addEventListener('change',async e=>{
  const el=e.target;
  if(el.id==='intent')db.intent[day()]=el.value;
  else if(el.id==='filter')filter=el.value;
  else if(el.dataset.cfg)db.cfg[el.dataset.cfg]=Math.max(1,+el.value||1);
  else if(el.id==='import'){
    try{const x=JSON.parse(await el.files[0].text());if(!Array.isArray(x.tasks)||!Array.isArray(x.sessions))throw 0;db={...blank,...x}}
    catch{return alert('That file is not a planner backup.')}
  }else return;
  save();render();
});
setInterval(tick,500);
if(db.timer)tab='focus';
render();
if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js');
