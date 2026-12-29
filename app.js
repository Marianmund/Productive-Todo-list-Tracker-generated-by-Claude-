const KEY='planner.v1';
const blank={tasks:[],sessions:[],intent:{},level:{},last:'',timer:null,cfg:{work:45,rest:5,hours:4}};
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
  return (+t.prio)*3+Math.max(0,10-days)+(t.sched&&t.sched<=day()?5:0)+(t.energy==='high'&&h<12?2:0)+(t.energy==='low'&&h>=15?2:0)+(level()<3&&t.energy==='low'?3:0)+(level()>3&&t.energy==='high'?3:0);
}
const row=t=>`<li class="${t.done?'done':''}"><button class="check" data-a="done" data-id="${t.id}" aria-label="Toggle complete"></button>
<button class="t" data-a="edit" data-id="${t.id}">${esc(t.title)}<div class="mute">${esc([t.project,t.est&&t.est+' min',t.due&&'due '+t.due].filter(Boolean).join(', '))}</div></button>
${t.done?'':`<button class="link" data-a="start" data-id="${t.id}">Start 5 min</button>`}</li>`;
const list=(a,empty)=>a.length?`<ul>${a.map(row).join('')}</ul>`:`<p class="mute">${empty}</p>`;
const LV=[
 ['Minimal','Struggling to start. One task, five minutes is enough.',1,5,.25,0],
 ['Low','A little is possible. Cover what matters.',2,25,.5,0],
 ['Steady','A normal, realistic day.',3,0,1,0],
 ['High','Make real progress, with one optional extra.',3,0,1.15,1],
 ['Maximum','Deep work first, with stretch goals.',3,60,1.3,2]];
const level=()=>db.level[day()]||3;
function plan(){const [name,desc,n,m,f,extra]=LV[level()-1];return{name,desc,n,extra,focus:m?(level()===5?Math.max(m,db.cfg.work):Math.min(m,db.cfg.work)):db.cfg.work,target:Math.round(db.cfg.hours*60*f)}}
const lines=t=>String(t?.steps||'').split('\n').map(x=>x.trim()).filter(Boolean);
const nextStep=t=>lines(t)[0]||`Open what you need for "${t.title}" and do the first two minutes.`;
function suggest(title){
  if(/study|revise|learn|math|exam|lern/i.test(title))return ['Open the relevant chapter','Review the key formulas','Solve the first exercise','Check the result'];
  if(/paper|research|read|write|essay/i.test(title))return ['Open the document','Read the last two paragraphs','Write three sentences for the next section'];
  if(/code|app|bug|program|build/i.test(title))return ['Open the project','Run it and note what is missing','Make one small change and test it'];
  return ['Open what you need','Write down the first result you want','Do the smallest part of it'];
}
const slider=()=>{const p=plan();return `<section class="effort"><label for="effort">Effort today</label><output id="lvname">${p.name}</output>
<input id="effort" type="range" min="1" max="5" step="1" value="${level()}" aria-valuetext="${p.name}" style="--p:${(level()-1)/4}">
<div class="ticks"><span>Minimal</span><span>Steady</span><span>Maximum</span></div>
<p id="lvdesc">${p.desc}</p><p class="mute">${p.n} ${p.n>1?'priorities':'priority'}, ${p.focus} min sessions, ${p.target} min target</p></section>`};
const add=`<form class="row" id="add"><input name="title" placeholder="New task" aria-label="New task" required><button class="primary">Add</button></form>`;

const views={
today(){
  const d=day(),h=new Date().getHours();
  const open=db.tasks.filter(t=>!t.done).sort((a,b)=>score(b)-score(a));
  const p=plan();
  const urgent=t=>t.due&&(new Date(t.due)-new Date(d))/864e5<=1;
  const top=open.filter(t=>!t.sched||t.sched<=d).sort((a,b)=>!!urgent(b)-!!urgent(a)).slice(0,p.n);
  const extra=open.filter(t=>!top.includes(t)&&!t.sched).slice(0,p.extra);
  const now=new Date().toTimeString().slice(0,5);
  const cue=open.find(t=>t.when&&t.when<=now&&(!t.sched||t.sched<=d));
  const last=find(db.last);
  const week=new Set(db.sessions.filter(s=>(new Date(d)-new Date(s.day))/864e5<7).map(s=>s.day)).size;
  const today=open.filter(t=>t.sched&&t.sched<=d&&!top.includes(t));
  const done=db.tasks.filter(t=>t.done===d);
  const focused=spent(db.sessions.filter(s=>s.day===d));
  const soon=open.filter(t=>t.due&&!top.includes(t)).sort((a,b)=>a.due.localeCompare(b.due)).slice(0,3);
  const left=Math.max(0,p.target-focused),planned=mins([...top,...today]);
  return `<p class="mute">${new Date().toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long'})}</p>
  <h1>Good ${h<12?'morning':h<18?'afternoon':'evening'}</h1>
  <input id="intent" placeholder="What is today for?" aria-label="Daily intention" value="${esc(db.intent[d])}">
  ${slider()}
  ${cue?`<div class="cue"><p>It is past ${esc(cue.when)}${cue.where?', '+esc(cue.where):''}. ${esc(nextStep(cue))}</p><button class="primary" data-a="start" data-id="${cue.id}">Start 5 min</button></div>`:''}
  ${last&&!last.done&&!db.timer?`<p><button class="link" data-a="resume" data-id="${last.id}">Resume ${esc(last.title)}</button></p>`:''}
  <p class="mute">Focus on ${week} of the last 7 days. ${done.length} done, ${focused} min focused, ${left} min of focus time left</p>
  <progress aria-label="Daily focus target" max="${p.target}" value="${focused}"></progress>
  ${planned>left?`<p>Your plan needs ${planned} min but ${left} remain. Consider moving a task.</p>`:''}
  ${add}<h2>Priorities</h2>${list(top,'Add a task to choose your first priority.')}
  ${extra.length?'<h2>Optional stretch</h2>'+list(extra):''}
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
  if(c)return `<section class="focus"><p class="mute">${c.rest?'Break':'Focusing on'}</p><h2>${esc(c.title)}</h2>${!c.rest&&find(c.id)?`<p>${esc(nextStep(find(c.id)))}</p>${lines(find(c.id)).length?'<button class="link" data-a="step">Step done</button>':''}<p class="mute">${esc(find(c.id).plan)}</p>`:''}
  ${c.more?'<p class="mute">Five minutes to begin. It carries on by itself.</p>':''}
  <div class="time" id="time"></div><button class="primary" data-a="pause">${c.end?'Pause':'Resume'}</button>
  <button data-a="stop">${c.rest?'End break':'End session'}</button>
  ${c.rest?'':`<p><button class="mute" data-a="distract">I got distracted (${c.distract})</button></p><form class="row" id="park"><input name="title" placeholder="Park a thought for later" aria-label="Park a thought" required><button>Save</button></form>`}</section>`;
  const log=db.sessions.slice(-8).reverse();
  return `<h1>Focus</h1><button class="primary" data-a="full">Start ${plan().focus} min session</button>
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
function begin(t,rest,full){
  const goal=plan().focus*60,sec=rest?db.cfg.rest*60:t&&!full?Math.min(300,goal):goal;
  if(t)db.last=t.id;
  db.timer={rest,id:t?.id,title:rest?'Step away from the screen':t?.title||'Open session',total:sec,left:sec,end:Date.now()+sec*1000,distract:0,more:rest?0:goal-sec};
}
function finish(){
  const c=db.timer,sec=c.total-remaining(c);db.timer=null;
  if(!c.rest&&sec>=60){
    const s={day:day(),sec,title:c.title,task:c.id,distract:c.distract};db.sessions.push(s);
    const t=find(c.id);if(t)t.actual=(t.actual||0)+Math.round(sec/60);
    sheet(`<h2>${Math.round(sec/60)} min on ${esc(c.title)}</h2><label>Did you complete your objective? What distracted you?<textarea name="note"></textarea></label>
    <div class="actions"><button value="skip">Skip</button><button value="ok">Save</button><button value="break">Take a break</button><button class="primary" value="go">Continue</button></div>`,(data,v)=>{if(v!=='skip')s.note=data.note;if(v==='break')begin(null,true);if(v==='go'){begin(find(c.id),false,true);tab='focus'}});
  }
  save();render();
}
function tick(){
  const c=db.timer;if(!c)return;
  const s=remaining(c);
  if($('#time'))$('#time').textContent=`${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`;
  if(!s){
    if(c.more&&Date.now()-c.end<60000){c.total+=c.more;c.end+=c.more*1000;c.more=0;save();render()}else finish();
  }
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
  <label>Actions, one per line (first is next)<textarea name="steps" rows="4">${esc(t.steps)}</textarea></label><button type="button" class="link" data-a="split" data-id="${t.id}">Suggest steps</button>
  ${f('when','If it is (time)','time')}${f('where','and I am (place)')}${f('plan','If I want to postpone, I will')}
  <label>Objective and notes<textarea name="notes">${esc(t.notes)}</textarea></label>
  <div class="actions"><button value="del" formnovalidate>Delete</button><button value="tom" formnovalidate>Tomorrow</button><button value="skip" formnovalidate>Cancel</button><button class="primary" value="ok">Save</button></div>`,(data,v)=>{
    if(v==='ok')Object.assign(t,data);
    if(v==='tom')t.sched=day(new Date(Date.now()+864e5));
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
  if(a==='start'||a==='full'||a==='resume'){if(!c)begin(t,false,a!=='start');tab='focus'}
  if(a==='split'){const x=$('#sheet [name=steps]');if(!x.value.trim())x.value=suggest($('#sheet [name=title]').value).join('\n');return}
  if(a==='step'){const k=find(c.id),[first,...rest]=lines(k);k.stepsDone=[...(k.stepsDone||[]),first];k.steps=rest.join('\n')}
  if(a==='pause'){if(c.end){c.left=remaining(c);c.end=0}else c.end=Date.now()+c.left*1000}
  if(a==='stop')return finish();
  if(a==='distract')c.distract++;
  if(a==='export'){const l=document.createElement('a');l.href=URL.createObjectURL(new Blob([JSON.stringify(db)],{type:'application/json'}));l.download=`planner-${day()}.json`;l.click()}
  save();render();
});
document.addEventListener('submit',e=>{
  if(e.target.id==='park'){e.preventDefault();db.tasks.push({id:Date.now().toString(36),title:e.target.title.value.trim(),prio:1,energy:'low',done:''});save();return e.target.reset()}
  if(e.target.id!=='add')return;
  e.preventDefault();
  const title=e.target.title.value.trim();if(!title)return;
  db.tasks.push({id:Date.now().toString(36),title,prio:2,energy:'medium',est:'',project:tab==='projects'?filter:'',sched:tab==='today'?day():'',due:'',notes:'',done:''});
  save();render();
});
document.addEventListener('input',e=>{
  const el=e.target;if(el.id!=='effort')return;
  db.level[day()]=+el.value;const p=plan();
  el.style.setProperty('--p',(el.value-1)/4);el.setAttribute('aria-valuetext',p.name);
  $('#lvname').textContent=p.name;$('#lvdesc').textContent=p.desc;
});
document.addEventListener('change',async e=>{
  const el=e.target;
  if(el.id==='effort'){save();render();return $('#effort').focus({preventScroll:true})}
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
