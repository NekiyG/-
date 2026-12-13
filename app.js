{
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad=n=>String(n).padStart(2,'0');
const dkey=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const num=v=>{const n=Number(v);return isFinite(n)&&n>0?n:0};
const r0=Math.round;

let day=new Date(),meals=[],goal=2000,settings={goal:2000},blob=null,thumb='',items=[];

/* ---------- зберігання на пристрої ---------- */
const store={
 all(){try{return JSON.parse(localStorage.getItem('kcal-meals')||'[]')}catch{return[]}},
 save(a){localStorage.setItem('kcal-meals',JSON.stringify(a))},
 day(date){return this.all().filter(m=>m.date===date).sort((x,y)=>x.at-y.at)},
 put(m){const a=this.all();a.push(m);this.save(a)},
 del(id){this.save(this.all().filter(m=>m.id!==id))},
 getS(){try{return JSON.parse(localStorage.getItem('kcal-settings')||'null')||{goal:num(localStorage.getItem('kcal-goal'))||2000}}catch{return{goal:2000}}},
 setS(o){try{localStorage.setItem('kcal-settings',JSON.stringify(o))}catch{}},
 month(a,b){return this.all().filter(m=>m.date>=a&&m.date<=b)}
};
function load(){meals=store.day(dkey(day));draw()}

/* ---------- малювання ---------- */
function sum(a){return a.reduce((s,m)=>({kcal:s.kcal+num(m.kcal),p:s.p+num(m.p),f:s.f+num(m.f),c:s.c+num(m.c)}),{kcal:0,p:0,f:0,c:0})}
function draw(){
 const s=sum(meals);
 $('eaten').textContent=r0(s.kcal);
 const left=goal-s.kcal;
 $('left').textContent=left>=0?'з '+goal+' ккал · ще '+r0(left):'перевищено на '+r0(-left);
 $('arc').setAttribute('stroke-dasharray',(Math.min(1,s.kcal/goal)*270.2)+' 270.2');
 $('arc').setAttribute('stroke',left<0?'#fff':'#ffc93c');$('arc').style.opacity=s.kcal>0?1:0;
 const tg=macrosFor(goal,settings.prof);
 for(const k of['p','f','c']){$('b'+k).style.width=Math.min(100,s[k]/tg[k]*100)+'%';$('v'+k).textContent=r0(s[k])+' / '+r0(tg[k])+' г'}
 const today=dkey(new Date()),dk=dkey(day);
 $('dlabel').textContent=dk===today?'Сьогодні':day.toLocaleDateString('uk-UA',{day:'numeric',month:'long'});
 $('next').disabled=dk>=today;
 drawDay();calFollow();
 $('list').innerHTML=meals.length?groups(m=>`<div class="meal">${m.thumb&&String(m.thumb).startsWith('data:image/')?`<img src="${esc(m.thumb)}" alt="">`:'<div class="ph"></div>'}<div><div class="t">${esc(m.type)} · ${esc(new Date(m.at).toLocaleTimeString('uk-UA',{hour:'2-digit',minute:'2-digit'}))}</div><div class="n">${esc(m.name)}</div><div class="t">Б ${r0(num(m.p))} · Ж ${r0(num(m.f))} · В ${r0(num(m.c))} г</div></div><span class="k">${r0(num(m.kcal))}</span><button class="x" data-del="${esc(m.id)}" aria-label="Видалити">✕</button></div>`).join(''):'<div class="empty">Тут поки порожньо. Додай фото першої страви.</div>';
}

/* ---------- фото ---------- */
async function shrink(file,max){
 const bmp=await createImageBitmap(file);
 const k=Math.min(1,max/Math.max(bmp.width,bmp.height));
 const c=document.createElement('canvas');c.width=r0(bmp.width*k);c.height=r0(bmp.height*k);
 c.getContext('2d').drawImage(bmp,0,0,c.width,c.height);
 return c;
}
async function pick(file){
 if(!file||!file.type.startsWith('image/'))return say('Це не схоже на фото.',1);
 try{
  const c=await shrink(file,1024);
  blob=await new Promise(r=>c.toBlob(r,'image/jpeg',.85));
  thumb=(await shrink(file,128)).toDataURL('image/jpeg',.7);
  let img=$('drop').querySelector('img');if(!img){img=document.createElement('img');img.alt='Вибране фото';$('drop').prepend(img)}
  img.src=URL.createObjectURL(blob);
  $('analyze').disabled=false;$('res').hidden=true;say('');
 }catch{say('Не вдалося відкрити фото. Спробуй JPEG або PNG.',1)}
}
$('file').addEventListener('change',e=>pick(e.target.files[0]));
const drop=$('drop');
drop.addEventListener('dragover',e=>{e.preventDefault();drop.classList.add('over')});
drop.addEventListener('dragleave',()=>drop.classList.remove('over'));
drop.addEventListener('drop',e=>{e.preventDefault();drop.classList.remove('over');pick(e.dataTransfer.files[0])});

function say(t,err){$('msg').className='msg'+(err?' err':'');$('msg').textContent=t}
const b64=b=>new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(String(r.result).split(',')[1]);r.onerror=no;r.readAsDataURL(b)});

/* ---------- ШІ ---------- */
const ERR={rate_limited:'Забагато запитів. Спробуй за хвилину.',bad_image:'Фото завелике або пошкоджене.',refused:'ШІ не зміг обробити це фото.',offline:'Немає інтернету. Аналіз фото потребує з’єднання.'};
$('analyze').addEventListener('click',async()=>{
 if(!blob)return;
 const b=$('analyze');b.disabled=true;say('');b.innerHTML='<span class="spin"></span>Аналізую фото…';
 try{
  if(!navigator.onLine)throw{code:'offline'};
  const res=await fetch('/api/analyze',{method:'POST',headers:{'content-type':'application/json'},
   body:JSON.stringify({image:await b64(blob),type:'image/jpeg',hint:$('hint').value.trim().slice(0,300)})});
  const v=await res.json().catch(()=>({}));
  if(!res.ok)throw{code:v.error};
  if(!v.food||!Array.isArray(v.items)||!v.items.length){say('Їжі на фото не знайдено'+(v.note?': '+v.note:'.'),1);return}
  items=v.items.map(i=>{const g=num(i.grams)||100;return{name:String(i.name||'Страва'),grams:g,per:{k:num(i.kcal)/g,p:num(i.protein)/g,f:num(i.fat)/g,c:num(i.carbs)/g}}});
  $('rtitle').textContent=String(v.title||'Що на фото');
  $('rnote').textContent=v.note?String(v.note):'';
  const h=new Date().getHours();$('mtype').value=h<11?'Сніданок':h<16?'Обід':h<21?'Вечеря':'Перекус';
  drawItems();$('res').hidden=false;
  $('res').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth',block:'start'});
 }catch(e){say(ERR[e&&e.code]||'Не вдалося розпізнати. Спробуй ще раз або інше фото.',1)}
 finally{b.disabled=false;b.textContent='Порахувати калорії'}
});

function calc(i){return{k:i.per.k*i.grams,p:i.per.p*i.grams,f:i.per.f*i.grams,c:i.per.c*i.grams}}
function drawItems(){
 $('items').innerHTML=items.map((i,n)=>{const v=calc(i);return`<div class="it"><div><div class="n">${esc(i.name)}</div><div class="m">Б ${r0(v.p)} · Ж ${r0(v.f)} · В ${r0(v.c)} г</div></div><input type="number" inputmode="numeric" min="0" step="5" value="${r0(i.grams)}" data-g="${n}" aria-label="Вага, г"><span class="k">${r0(v.k)} ккал</span><button class="x" data-rm="${n}" aria-label="Прибрати">✕</button></div>`}).join('');
 total();
}
function total(){const t=items.reduce((s,i)=>s+calc(i).k,0);$('rtot').textContent=r0(t)+' ккал';$('add').disabled=!items.length}
$('items').addEventListener('input',e=>{const n=e.target.dataset.g;if(n==null)return;items[n].grams=num(e.target.value);const v=calc(items[n]),row=e.target.closest('.it');
 row.querySelector('.k').textContent=r0(v.k)+' ккал';row.querySelector('.m').textContent=`Б ${r0(v.p)} · Ж ${r0(v.f)} · В ${r0(v.c)} г`;total()});
$('items').addEventListener('click',e=>{const n=e.target.dataset.rm;if(n==null)return;items.splice(n,1);drawItems()});

$('add').addEventListener('click',()=>{
 if(!items.length)return;
 const s=items.reduce((a,i)=>{const v=calc(i);return{k:a.k+v.k,p:a.p+v.p,f:a.f+v.f,c:a.c+v.c}},{k:0,p:0,f:0,c:0});
 const now=new Date(),at=dkey(day)===dkey(now)?now:new Date(day.getFullYear(),day.getMonth(),day.getDate(),12);
 const m={id:(crypto.randomUUID?crypto.randomUUID():String(Date.now())),date:dkey(day),at:at.getTime(),type:$('mtype').value,
  name:items.map(i=>i.name+' '+r0(i.grams)+' г').join(', '),kcal:r0(s.k),p:r0(s.p),f:r0(s.f),c:r0(s.c),thumb};
 try{store.put(m)}catch{return say('Пам’ять пристрою заповнена — видали старі записи.',1)}
 $('res').hidden=true;blob=null;$('analyze').disabled=true;$('hint').value='';
 const img=$('drop').querySelector('img');if(img)img.remove();$('file').value='';say('Додано ✓');load();
});
$('list').addEventListener('click',e=>{const id=e.target.dataset.del;if(id){store.del(id);load()}});

$('goal').addEventListener('change',e=>{const g=Math.min(6000,Math.max(800,num(e.target.value)||2000));e.target.value=g;saveGoal(g)});
function saveGoal(g){goal=g;settings={...settings,goal:g};draw();store.setS(settings)}

/* ---------- калькулятор норми ---------- */
// Білки й жири від ваги тіла, вуглеводи — решта калорій. Без профілю: 25/30/45 %.
// k — зміна калорій від витрати, p і f — грами білка й жиру на кг ваги
const GOALS={
 cut:{k:-.15,p:2,f:.8,t:'Дефіцит 15%, багато білка, щоб зберегти м’язи'},
 keep:{k:0,p:1.6,f:1,t:'Калорії дорівнюють витраті'},
 muscle:{k:.07,p:2,f:.9,t:'Профіцит 7% і багато білка: повільний набір м’язів майже без жиру. Потрібні силові тренування'},
 mass:{k:.15,p:1.8,f:1,t:'Профіцит 15%: швидкий набір ваги, частина буде жиром'}
};
const goalOf=a=>GOALS[a]||(Number(a)<0?GOALS.cut:Number(a)>0?GOALS.mass:GOALS.keep); // старі збереження були числами
function macrosFor(kcal,prof){
 if(!prof||!num(prof.w))return{p:kcal*.25/4,f:kcal*.30/9,c:kcal*.45/4};
 const w=num(prof.w),g=goalOf(prof.aim),p=w*g.p,f=w*g.f;
 return{p,f,c:Math.max(0,(kcal-p*4-f*9)/4)};
}
function readForm(){return{sex:$('sex').querySelector('[aria-pressed=true]').dataset.v,a:num($('age').value),h:num($('hgt').value),w:num($('wgt').value),act:Number($('act').value),aim:$('aim').value}}
function fillForm(p){
 for(const b of $('sex').children)b.setAttribute('aria-pressed',b.dataset.v===p.sex);
 if(p.a)$('age').value=p.a;if(p.h)$('hgt').value=p.h;if(p.w)$('wgt').value=p.w;
 if(p.act)$('act').value=String(p.act);if(p.aim!=null)$('aim').value=GOALS[p.aim]?p.aim:Object.keys(GOALS).find(k=>GOALS[k]===goalOf(p.aim));
}
function compute(p){
 if(!p.a||!p.h||!p.w)return null;
 const bmr=10*p.w+6.25*p.h-5*p.a+(p.sex==='f'?-161:5);
 const tdee=bmr*p.act;
 const kcal=Math.max(p.sex==='f'?1200:1500,Math.round(tdee*(1+goalOf(p.aim).k)/10)*10);
 return{bmr,tdee,kcal,m:macrosFor(kcal,p)};
}
function showCalc(){
 const r=compute(readForm());
 $('applyCalc').disabled=!r;
 $('cres').innerHTML=r?`<div class="main"><b>${r.kcal}</b><span>ккал на день</span></div><div><b>${r0(r.m.p)} г</b><span>білки</span></div><div><b>${r0(r.m.f)} г</b><span>жири</span></div><div><b>${r0(r.m.c)} г</b><span>вуглеводи</span></div><div><b>${r0(r.bmr)}</b><span>базовий обмін, ккал</span></div><div><b>${r0(r.tdee)}</b><span>витрата за день, ккал</span></div><p style="grid-column:1/-1;margin:0">${goalOf(readForm().aim).t}.</p>`:'<div>Заповни вік, зріст і вагу.</div>';
}
$('cform').addEventListener('input',showCalc);
$('cform').addEventListener('submit',e=>e.preventDefault());
$('sex').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;for(const x of $('sex').children)x.setAttribute('aria-pressed',x===b);showCalc()});
function toggleCalc(open){$('calc').hidden=!open;$('openCalc').setAttribute('aria-expanded',open);if(open){showCalc();$('calc').scrollIntoView({block:'start'})}}
$('openCalc').addEventListener('click',()=>toggleCalc($('calc').hidden));
$('closeCalc').addEventListener('click',()=>toggleCalc(false));
$('applyCalc').addEventListener('click',()=>{const p=readForm(),r=compute(p);if(!r)return;settings={...settings,prof:p};$('goal').value=r.kcal;saveGoal(r.kcal);toggleCalc(false);window.scrollTo({top:0})});

$('prev').addEventListener('click',()=>{day=new Date(day.getFullYear(),day.getMonth(),day.getDate()-1);load()});
$('next').addEventListener('click',()=>{day=new Date(day.getFullYear(),day.getMonth(),day.getDate()+1);load()});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)load()});

/* ---------- календар ---------- */
const MONTHS=['Січень','Лютий','Березень','Квітень','Травень','Червень','Липень','Серпень','Вересень','Жовтень','Листопад','Грудень'];
let calM=new Date(day.getFullYear(),day.getMonth(),1),calSeq=0;
async function drawCal(){
 const y=calM.getFullYear(),m=calM.getMonth(),seq=++calSeq;
 $('cmonth').textContent=MONTHS[m]+' '+y;
 const now=new Date();$('cnext').disabled=y*12+m>=now.getFullYear()*12+now.getMonth();
 let list=[];try{list=await monthMeals(dkey(new Date(y,m,1)),dkey(new Date(y,m+1,0)))}catch{}
 if(seq!==calSeq)return;
 const by={};for(const x of list)(by[x.date]=by[x.date]||[]).push(x);
 const n=new Date(y,m+1,0).getDate(),off=(new Date(y,m,1).getDay()+6)%7,today=dkey(now),sel=dkey(day);
 const st={days:0,kcal:0,p:0,ok:0,over:0,best:0};
 let h='<span></span>'.repeat(off);
 for(let d=1;d<=n;d++){
  const k=y+'-'+pad(m+1)+'-'+pad(d),s=sum(by[k]||[]);let cls='',pct=0;
  if(s.kcal>0){const r=s.kcal/goal;pct=Math.min(100,r*100);cls=r>1.1?'over':r>=.9?'ok':'under';
   st.days++;st.kcal+=s.kcal;st.p+=s.p;if(cls==='ok')st.ok++;if(cls==='over')st.over++;st.best=Math.max(st.best,s.kcal)}
  const lbl=new Date(y,m,d).toLocaleDateString('uk-UA',{day:'numeric',month:'long'})+(s.kcal?': '+r0(s.kcal)+' ккал':'');
  h+=`<button class="cd ${cls}${k===today?' today':''}${k===sel?' sel':''}" data-d="${k}"${k>today?' disabled':''} aria-label="${lbl}"><b>${d}</b><small>${s.kcal?r0(s.kcal):''}</small><i style="width:${pct}%"></i></button>`;
 }
 $('cgrid').innerHTML=h;
 const avg=st.days?st.kcal/st.days:0;
 $('cstats').innerHTML=[[st.days,'з записами, днів'],[r0(avg),'ккал у середньому'],[st.ok,'у нормі, днів'],[st.over,'з перевищенням, днів'],[r0(st.days?st.p/st.days:0)+' г','білка в середньому'],[r0(st.best),'максимум за день, ккал']]
  .map(([v,t])=>`<div><b>${v}</b><span>${t}</span></div>`).join('');
}
function calFollow(){if(calM.getFullYear()!==day.getFullYear()||calM.getMonth()!==day.getMonth())calM=new Date(day.getFullYear(),day.getMonth(),1);drawCal()}
$('cgrid').addEventListener('click',e=>{const b=e.target.closest('[data-d]');if(!b||b.disabled)return;const[y,m,d]=b.dataset.d.split('-').map(Number);setDay(new Date(y,m-1,d));$('dtitle').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth',block:'start'})});
$('cprev').addEventListener('click',()=>{calM=new Date(calM.getFullYear(),calM.getMonth()-1,1);drawCal()});
$('cnext').addEventListener('click',()=>{calM=new Date(calM.getFullYear(),calM.getMonth()+1,1);drawCal()});
$('dlabel').style.cursor='pointer';$('dlabel').addEventListener('click',()=>$('calendar').scrollIntoView({block:'start'}));

/* ---------- деталі дня ---------- */
const TYPES=['Сніданок','Обід','Вечеря','Перекус'];
function groups(row){
 const ts=[...TYPES,...new Set(meals.map(m=>m.type).filter(t=>!TYPES.includes(t)))];
 return ts.map(t=>{const g=meals.filter(m=>m.type===t);if(!g.length)return'';const s=sum(g);
  return`<div class="grp"><span>${esc(t)}</span><span>${r0(s.kcal)} ккал · Б ${r0(s.p)} · Ж ${r0(s.f)} · В ${r0(s.c)}</span></div>`+g.map(row).join('')});
}
function drawDay(){
 const s=sum(meals),dk=dkey(day),today=dkey(new Date());
 $('dtitle').textContent='Щоденник · '+(dk===today?'сьогодні':day.toLocaleDateString('uk-UA',{weekday:'long',day:'numeric',month:'long'}));
 const pk=s.p*4+s.f*9+s.c*4||1;
 $('dsum').innerHTML=meals.length?[[r0(s.kcal),'ккал'],[r0(s.p*4/pk*100)+'%','з білків'],[r0(s.f*9/pk*100)+'%','з жирів'],[r0(s.c*4/pk*100)+'%','з вуглеводів']].map(([v,t])=>`<div><b>${v}</b><span>${t}</span></div>`).join(''):'';
}
const monthMeals=async(a,b)=>store.month(a,b);
function setDay(d){day=d;load()}

settings=store.getS();if(!settings||typeof settings!=='object')settings={goal:2000};goal=num(settings.goal)||2000;$('goal').value=goal;
if(settings.prof)fillForm(settings.prof);load();
if(navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(()=>{});
if('serviceWorker' in navigator&&isSecureContext)navigator.serviceWorker.register('sw.js').catch(()=>{});
}
