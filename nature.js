import {earth,venus} from './planets.js';
const tau=Math.PI*2, blue='#6ce4fa', pink='#ff9fae', gold='#ffd077', ivory='#f7f2e3';
function draw(canvas,moon,geo,magnify,day){
 const g=canvas.getContext('2d'),size=canvas.width;
 g.setTransform(size/1000,0,0,size/1000,0,0);
 const bg=g.createRadialGradient(500,500,0,500,500,500);
 bg.addColorStop(0,'#16233c');bg.addColorStop(1,'#070c18');g.fillStyle=bg;g.fillRect(0,0,1000,1000);
 g.translate(500,500);g.scale(1,-1);
 const factor=magnify?70:1;
 const k=moon?345:geo?250:402;
 function xy(body,t){
   const a=t*tau/365.256,b=t*tau/27.32166;
   const E=moon?[Math.cos(a),Math.sin(a)]:earth[t];
   let p=body===0?[0,0]:body===1?E:moon?[E[0]+.0025696*factor*Math.cos(b),E[1]+.0025696*factor*Math.sin(b)]:venus[t];
   return [(p[0]-(geo?E[0]:0))*k,(p[1]-(geo?E[1]:0))*k];
 }
 function dot(x,y,r,col){
   g.beginPath();g.arc(x,y,r,0,tau);g.fillStyle=col;g.shadowColor=col;g.shadowBlur=20;g.fill();g.shadowBlur=0;
 }
 function trail(body,end,col){
   const steps=moon?Math.ceil(end*8):end;
   g.beginPath();
   for(let j=0;j<=steps;j++)g.lineTo(...xy(body,moon?Math.min(j/8,end):j));
   for(const [width,alpha] of [[9,.09],[2.8,.94]]){g.strokeStyle=col;g.globalAlpha=alpha;g.lineWidth=width;g.stroke()}
   g.globalAlpha=1;
 }
 if(moon){
   trail(geo?0:1,day,geo?gold:blue);
   trail(2,day,ivory);
   const [ex,ey]=xy(1,day);
   g.beginPath();g.arc(ex,ey,k*factor*.0025696,0,tau);g.strokeStyle='#ffffff44';g.lineWidth=1.6;g.stroke();
 }else{
   if(!geo)trail(1,day,blue);
   trail(2,day,pink);
 }
 dot(...xy(0,day),17,gold);dot(...xy(1,day),13,blue);dot(...xy(2,day),moon?7:10,moon?ivory:pink);
}
export function createNature(){
 const root=document.createElement('section');root.id='nature';root.hidden=true;
 root.innerHTML=`<style>
 #nature{position:fixed;inset:0;background:#070c18;overflow:auto;color:#edf2fb}
 #nature main{min-height:100%;display:grid;align-items:center;grid-template-columns:minmax(0,1fr) minmax(330px,35%);padding:50px 5vw 24px 2vw;gap:3vw}
 #nature canvas{display:block;width:min(100%,80vh);height:auto;margin:auto}
 #nature .exit{position:absolute;top:14px;left:18px;color:white;text-decoration:none;z-index:3}
 #nature h1{font:normal clamp(34px,3.8vw,62px)/1.05 Georgia,serif;margin:18px 0}
 #nature p:not(.kicker){color:#bfcbdd;line-height:1.55}
 #nature .btn{padding:10px 13px;text-transform:none}
 #nature .group{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:16px 0}
 #nature .caption{font:13px var(--mono);text-align:center;margin-top:8px}
 #nature input{accent-color:#70e7ee;cursor:pointer}
 #nature input[type=range]{width:100%;margin:12px 0}
 #nature .readout{display:flex;justify-content:space-between;align-items:center;font:14px var(--mono)}
 #nature small{color:#93a6bf;display:block;line-height:1.45}
 #nature .timeline{margin-top:20px;padding:18px 0;border-top:1px solid #ffffff30}
 @media(max-width:800px){#nature main{display:block;padding:54px 6vw 20px}#nature canvas{width:min(100%,39vh)}#nature .caption{margin:0 0 18px}#nature h1{font-size:30px;margin:8px 0}#nature .group{margin:10px 0}#nature p{margin:8px 0}#nature .btn{padding:9px 11px}}
 </style>
 <a class="btn exit" href="#corridor">‹ Corridor</a>
 <main><div><canvas width="1100" height="1100" aria-label="Orbital paths seen from the selected origin"></canvas><div class="caption"><span style="color:${gold}">● Sun</span>　<span style="color:${blue}">● Earth</span>　<span class="body"></span></div></div>
 <div><p class="kicker">The Art of Nature</p>
 <div class="group"><button class="btn" id="lunar">Sun · Earth · Moon</button><button class="btn" id="venus">Earth · Venus</button></div>
 <h1></h1><p class="story"></p>
 <div class="group"><button class="btn" id="sunView">Sun-centered</button><button class="btn" id="earthView">Earth-centered</button></div>
 <label><input type="checkbox" checked> Enlarge the Moon’s orbit 70×</label>
 <div class="timeline"><div class="readout"><button class="btn" id="motion"></button><output></output><button class="btn" id="pace">1×</button></div>
 <input aria-label="Time in orbit" type="range" min="0" step="1"><small></small></div></div></main>`;
 document.body.append(root);
 const q=s=>root.querySelector(s),canvas=q('canvas'),slider=q('[type=range]'),mag=q('[type=checkbox]'),play=q('#motion');
 let moon=true,geo=false,day=0,request=0,last=0,speed=1,visible=false;
 const end=()=>moon?365.256:2922;
 const days=()=>moon?day:Math.round(day);
 function render(){
   const t=days();draw(canvas,moon,geo,mag.checked,t);
   slider.value=moon?Math.round(t*8):t;
   q('output').textContent=moon?'Day '+t.toFixed(1):new Date(Date.UTC(2027,0,1+t)).toLocaleDateString('en-GB',{timeZone:'UTC',dateStyle:'medium'});
   play.textContent=request?'Pause':day>=end()?'Replay':'Play';
 }
 function describe(){
   q('h1').textContent=moon?'A dance of three bodies':'The flower of Venus';
   q('.story').textContent=moon?'The Moon circles Earth just over thirteen times in a year. Switch to Earth’s view to separate its monthly rhythm from the Sun’s annual sweep.':'Eight Earth years, nearly thirteen Venus years. Keep the same dates and change the origin to see five loops emerge.';
   q('.body').style.color=moon?ivory:pink;q('.body').textContent=moon?'● Moon':'● Venus';
   q('label').hidden=!moon;slider.max=Math.ceil(end()*(moon?8:1));
   q('small').textContent=moon?'Illustrative circular orbits in one plane. '+(mag.checked?'Lunar distance enlarged 70× to reveal the loops.':'Actual distance ratio. At this scale the Moon nearly overlaps Earth.')+' Body sizes are symbolic.':'2027–2035 · Ecliptic projection using approximate JPL elements. Earth represents the Earth–Moon barycenter. Body sizes are symbolic.';
   for(const [id,on] of [['lunar',moon],['venus',!moon],['sunView',!geo],['earthView',geo]])q('#'+id).setAttribute('aria-pressed',on);
   render();
 }
 function stop(){cancelAnimationFrame(request);request=0;last=0}
 function tick(now){
   if(last)day=Math.min(end(),day+Math.min(100,now-last)*speed*end()/30000);
   last=now;
   if(day>=end())stop();else request=requestAnimationFrame(tick);
   render();
 }
 function run(){stop();if(day>=end())day=0;request=requestAnimationFrame(tick);render()}
 function select(lunar){stop();moon=lunar;geo=!moon;day=end();describe()}
 q('#lunar').onclick=()=>select(true);q('#venus').onclick=()=>select(false);
 q('#sunView').onclick=()=>{geo=false;describe()};q('#earthView').onclick=()=>{geo=true;describe()};
 mag.onchange=describe;
 slider.oninput=()=>{stop();day=Math.min(end(),+slider.value/(moon?8:1));render()};
 play.onclick=()=>{if(request){stop();render()}else run()};
 q('#pace').onclick=e=>{speed=speed===4?.5:speed*2;e.currentTarget.textContent=speed+'×'};
 draw(canvas,true,false,true,365.256);
 const image=canvas.toDataURL();
 return {root,image,show(){if(!visible){day=90;visible=true;describe();if(!matchMedia('(prefers-reduced-motion: reduce)').matches)run()}else describe()},hide:stop};
}
