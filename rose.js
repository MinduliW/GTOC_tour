const tau=2*Math.PI, {cos,sin}=Math;
function bloom({petals,layers,open,twist,hue}){
 const shapes=[], points=[];
 const count=layers*petals;
 for(let j=0;j<count;j++){
   const f=j/count, angle=j*tau/petals + f*twist*.05-1.3;
   const span=tau/petals+twist*.05/count;
   const radius=292*Math.pow(.04+.96*f,1.8-open*.012);
   const path=[];
   for(let i=0;i<=64;i++){
     const t=i/64, u=Math.PI*t, b=sin(u);
     const a=angle+span*(t+.19*b-.095*sin(2*u))+.15*b;
     const base=292*Math.pow(.04+.96*(j+t)/count,1.8-open*.012);
     const r=base*(.79+(.08+open*.0022)*b+.055*sin(2*u)*b+.016*b*sin(5*u+j*4)+.009*b*sin(9*u+j));
     const pt=[r*cos(a),r*sin(a)];
     path.push(pt);if(i<64||j===count-1)points.push(pt);
   }
   shapes.push({path,radius,angle:angle+span*.68,f});
 }
 return {shapes,points,hue};
}
function paint(c,flower){
 const g=c.getContext('2d'),w=c.width,h=c.height;
 g.setTransform(1,0,0,1,0,0);
 const bg=g.createRadialGradient(w/2,h/2,0,w/2,h/2,w*.51);
 bg.addColorStop(0,'#42112b');bg.addColorStop(1,'#090912');g.fillStyle=bg;g.fillRect(0,0,w,h);
 g.translate(w/2,h/2);g.scale(w/720,w/720);
 const {shapes,hue}=flower;
 const color=(l,shift=0)=>'hsl('+((hue+shift+360)%360)+',84%,'+l+'%)';
 g.beginPath();g.moveTo(0,0);
 for(let i=shapes.length-1;i>=0;i--){
   const {path,radius:r,angle:a,f}=shapes[i];
   const x=r*cos(a),y=r*sin(a);
   const grad=g.createLinearGradient(.14*x,.14*y,1.03*x,1.03*y);
   grad.addColorStop(0,'#200516');grad.addColorStop(.52,color(15,-9));grad.addColorStop(.85,color(37+8*f));grad.addColorStop(1,color(74,12));
   g.beginPath();g.moveTo(0,0);for(let p of path)g.lineTo(...p);g.closePath();g.fillStyle=grad;g.fill();
   g.beginPath();for(let p of path)g.lineTo(...p);
   g.strokeStyle=color(79,10);g.lineWidth=1.1;g.stroke();
 }
}
// Exact planar Clohessy–Wiltshire transfers between sampled points.
// 1 drawing unit = 0.1 m. Start and end stationary in the rotating frame.
function fly(points,steps){
 const n=Math.sqrt(3.986004418e14/7000000**3), dt=21600/steps;
 function position(x,y,v,w,t){
   const a=n*t,s=sin(a),c=cos(a);
   return [(4-3*c)*x+(s*v+2*(1-c)*w)/n,y+6*(s-a)*x+(-2*(1-c)*v+(4*s-3*a)*w)/n];
 }
 let V=0,W=0,cost=0,track=[points[0]],burns=[];
 const a=n*dt,s=sin(a),c=cos(a),b=2*(1-c),d=4*s-3*a,det=s*d+b*b;
 for(let i=0;i<steps;i++){
   const at=j=>points[Math.round(j*(points.length-1)/steps)];
   const [x,y]=at(i), [X,Y]=at(i+1);
   const dx=n*(X-(4-3*c)*x),dy=n*(Y-y-6*(s-a)*x);
   const v=(d*dx-b*dy)/det,w=(b*dx+s*dy)/det;
   cost+=Math.hypot(v-V,w-W);burns.push([x,y]);
   for(let k=1;k<=12;k++)track.push(position(x,y,v,w,dt*k/12));
   V=3*n*s*x+c*v+2*s*w;W=6*n*(c-1)*x-2*s*v+(4*c-3)*w;
 }
 return {track,burns,cost:(cost+Math.hypot(V,W))*.1};
}
export function createRose(){
 const defaults={petals:5,layers:6,open:66,twist:73,hue:345,steps:180};
 const fields=[['petals','Petals per turn',3,9],['layers','Layers',2,9],['open','Bloom opening',0,100],['twist','Twist',-120,120],['hue','Color',0,359],['steps','Flight segments',24,360]];
 const root=document.createElement('section');root.id='rose';root.hidden=true;
 root.innerHTML=`<style>
 #rose{position:fixed;inset:0;background:#090912;color:#fff1eb;overflow:auto;font:15px/1.4 var(--sans,system-ui)}
 #rose main{display:grid;grid-template-columns:minmax(0,1fr) minmax(325px,33%);gap:3vw;align-items:center;min-height:100%;padding:30px 5vw 30px 2vw}
 #rose canvas{display:block;width:min(100%,90vh);margin:auto;height:auto;touch-action:none;cursor:ew-resize}
 #rose h1{font:normal clamp(32px,3.6vw,60px)/1.08 Georgia,serif;letter-spacing:-.04em;margin:9px 0}
 #rose .tag,#rose output{color:#ffa3b2;font:13px monospace}
 #rose p,#rose details{color:#c7bfca;margin:12px 0}
 #rose label{display:block;margin-top:8px}#rose output{float:right}
 #rose input[type=range]{display:block;cursor:pointer;accent-color:#ff96a7;margin:0;width:100%;height:26px}
 #rose button,#rose a{display:inline-block;color:inherit;background:#211823;border:1px solid #563a4a;border-radius:28px;padding:9px 15px;text-decoration:none;cursor:pointer;font:14px system-ui}
 #rose button:hover,#rose a:hover{border-color:#ffa3b2}
 #rose .primary{background:#ffbac5;color:#210d14}
 #rose a{position:absolute;left:16px;top:14px}
 #rose .actions{display:flex;gap:6px;flex-wrap:wrap;margin:12px 0}
 #rose .metric{border-block:1px solid #ffffff22;padding:10px 0;font:16px monospace;margin-top:10px}
 #rose summary{cursor:pointer}#rose details{font-size:13px}
 @media(max-width:800px){#rose main{display:block;padding:52px 6vw 25px}#rose canvas{width:min(100%,40vh)}#rose .stage{position:sticky;top:0;background:#090912;z-index:1}#rose a{z-index:2}}
 </style>
 <a href="#corridor">‹ Corridor</a>
 <main><div class="stage"><canvas width="1100" height="1100" aria-label="Layered rose. Drag horizontally to twist the petals."></canvas></div>
 <div><div class="tag">THE ART OF POSSIBILITY</div><h1>The Cost of a Rose</h1>
 <div class="actions"><button class="sketch">Draw your own curve</button></div><p class="guide">Shape the bloom, then fly its spiral from the heart to the outer petals. Drag the rose to twist it.</p>
 <div class="actions"><button data-preset="0">Tea rose</button><button data-preset="1">Bud</button><button data-preset="2">Full bloom</button></div>
 ${fields.map(([id,name,min,max])=>'<label>'+name+'<output></output><input aria-label="'+name+'" type="range" name="'+id+'" min="'+min+'" max="'+max+'" value="'+defaults[id]+'"></label>').join('')}
 <div class="metric"></div>
 <label><input type="checkbox"> Overlay simulated path in mint</label>
 <div class="actions"><button class="primary">Fly the rose</button><button class="save">Save print</button></div>
 <details><summary>Where does the cost come from?</summary>
 <p>A freehand line or the illustrated petals provide the target. The petal rims form one continuous target curve. A spacecraft follows sampled points along it in the orbital plane of a reference satellite. The center is a virtual reference point. The drawing spans 72 m and each flight takes six hours.</p>
 <p>Each segment coasts between instantaneous velocity changes. More segments can capture finer folds. Δv sums the magnitudes of the velocity changes, including departure and stopping relative to the frame. This is one feasible model trajectory, not a minimum or a propellant mass.</p>
 <p>Planar Clohessy–Wiltshire dynamics around a circular Earth orbit of radius 7,000 km. Right is radial outward and down is along track. Color affects only the print.</p></details>
 </div></main>`;
 document.body.append(root);
 const q=s=>root.querySelector(s),canvas=q('canvas'),check=q('[type=checkbox]'),play=q('.primary');
 const bg=document.createElement('canvas');bg.width=bg.height=1100;
 const controls=[...root.querySelectorAll('input[type=range]')];
 let sketch=false,ink=[],pen=false;
 let flight,frame=0,fraction=1;
 function draw(){
  const g=canvas.getContext('2d'),k=canvas.width/720;
  g.setTransform(1,0,0,1,0,0);g.drawImage(bg,0,0);
  if((sketch&&(pen||ink.length<2))||(!check.checked&&fraction===1))return;
  g.translate(canvas.width/2,canvas.height/2);g.scale(k,k);
  const path=flight.track,last=Math.floor(fraction*(path.length-1));
  g.beginPath();for(let i=0;i<=last;i++)g.lineTo(...path[i]);
  g.lineWidth=3;g.strokeStyle='#10051a99';g.stroke();g.lineWidth=1.45;g.strokeStyle='#91ffe0';g.stroke();
  g.fillStyle='#fffadb';g.beginPath();g.arc(...path[last],4,0,tau);g.fill();
 }
 function stop(){cancelAnimationFrame(frame);frame=0;play.textContent=sketch?'Fly my curve':'Fly the rose'}
 function update(){
  stop();fraction=1;const params={};
  for(const el of controls){params[el.name]=+el.value;el.previousElementSibling.value=el.value}
  if(sketch){
    paintInk();
    if(ink.length<2){play.disabled=true;q('.metric').textContent='Draw one continuous line';draw();return}
    const lengths=[0];
    for(let i=1;i<ink.length;i++)lengths.push(lengths[i-1]+Math.hypot(ink[i][0]-ink[i-1][0],ink[i][1]-ink[i-1][1]));
    let j=1;
    const samples=Array.from({length:params.steps+1},(_,i)=>{
     const t=i*lengths.at(-1)/params.steps;
     while(j<ink.length-1&&lengths[j]<t)j++;
     return ink[j-1].map((x,k)=>x+(ink[j][k]-x)*(t-lengths[j-1])/(lengths[j]-lengths[j-1]));
    });
    flight=fly(samples,params.steps);
  }else{const flower=bloom(params);paint(bg,flower);flight=fly(flower.points,params.steps)}
  play.disabled=false;
  q('.metric').textContent='Δv '+flight.cost.toFixed(3)+' m/s · '+(params.steps+1)+' burns';
  draw();
 }
 controls.forEach(el=>el.oninput=()=>{if(el.name==='steps')check.checked=true;update()});
 const presets=[defaults,{...defaults,open:35,twist:48,petals:4,hue:356,layers:5},{...defaults,open:94,twist:102,petals:7,hue:12,layers:8}];
 root.querySelectorAll('[data-preset]').forEach((el,i)=>el.onclick=()=>{controls.forEach(c=>c.value=presets[i][c.name]);update()});
 function paintInk(){
  const g=bg.getContext('2d');g.setTransform(1,0,0,1,0,0);g.fillStyle='#130e1b';g.fillRect(0,0,1100,1100);g.translate(550,550);g.scale(1100/720,1100/720);
  g.strokeStyle='#392338';g.lineWidth=1;
  for(let i=-300;i<=300;i+=60){g.beginPath();g.moveTo(i,-360);g.lineTo(i,360);g.moveTo(-360,i);g.lineTo(360,i);g.stroke()}
  g.beginPath();for(const p of ink)g.lineTo(...p);g.lineWidth=4;g.strokeStyle='#ff9db3';g.stroke();
 }
 const intro=q('.guide').textContent;
 q('.sketch').onclick=()=>{
  sketch=!sketch;ink=[];check.checked=false;
  q('.sketch').textContent=sketch?'Return to the rose':'Draw your own curve';
  q('.guide').textContent=sketch?'Draw a single stroke on the grid. Change the number of flight segments to see how closely the spacecraft can follow it. Draw again to replace the line.':intro;
  controls.slice(0,5).forEach(c=>c.parentElement.hidden=sketch);q('[data-preset]').parentElement.hidden=sketch;
  canvas.style.cursor=sketch?'crosshair':'ew-resize';update()
 };
 function addPoint(e){
  const b=canvas.getBoundingClientRect(),pt=[e.clientX-b.left,e.clientY-b.top].map(x=>Math.max(-360,Math.min(360,720*x/b.width-360)));
  if(!ink.length||Math.hypot(pt[0]-ink.at(-1)[0],pt[1]-ink.at(-1)[1])>1)ink.push(pt);
  paintInk();draw()
 }
 canvas.onpointerup=canvas.onpointercancel=()=>{if(pen){pen=false;update()}};
 let anchor;
 canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);if(sketch){stop();pen=true;fraction=1;check.checked=false;ink=[];addPoint(e);return}anchor=[e.clientX,+controls[3].value]};
 canvas.onpointermove=e=>{if(sketch){if(pen)addPoint(e);return}if(anchor&&canvas.hasPointerCapture(e.pointerId)){controls[3].value=Math.round(anchor[1]+240*(e.clientX-anchor[0])/canvas.clientWidth);update()}};
 check.onchange=()=>{stop();fraction=1;draw()};
 play.onclick=()=>{
  if(frame){stop();play.textContent='Resume';return}
  check.checked=true;if(fraction===1)fraction=0;
  const start=performance.now()-fraction*15000;
  function tick(now){fraction=Math.max(0,Math.min(1,(now-start)/15000));draw();if(fraction<1)frame=requestAnimationFrame(tick);else stop()}
  play.textContent='Pause';frame=requestAnimationFrame(tick);
 };
 q('.save').onclick=()=>{const a=document.createElement('a');a.download='Orbital-art.png';a.href=canvas.toDataURL();a.click()};
 update();
 return {root,image:bg.toDataURL(),show(){root.scrollTop=0;draw()},hide:stop};
}
