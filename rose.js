import * as THREE from 'three';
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
// Each rim is a segment of one continuous 3D spiral. Sweep it inward
// toward a shared calyx, bending the upper lip back as it opens.
function sculpt(flower,params){
 const mesh=[],target=[],count=flower.shapes.length;
 const open=params.open/100;
 for(const [j,shape] of flower.shapes.entries()){
  const rows=[];
  for(let i=0;i<=64;i++){
   const t=i/64,f=(j+t)/count,lip=sin(Math.PI*t),[x,y]=shape.path[i];
   const z=126-(56+104*open)*f**1.55+(13+36*f)*lip*(1+.25*cos(6*t+j)) + 5*lip*sin(14*t+j);
   if(i<64||j===count-1)target.push([x,y,z]);
   const row=[];
   for(let l=0;l<=22;l++){
    const u=l/22,fold=sin(Math.PI*u),k=.025+.975*u**(1.18+.5*f)-.13*fold*lip;
    const turn=(1-u)*(.48+.48*(t-.5))+.065*fold*sin(5*t+j);
    const X=k*(x*cos(turn)-y*sin(turn)),Y=k*(x*sin(turn)+y*cos(turn));
    const Z=-162+(z+162)*(1-(1-u)**1.18)+fold*(12*f+10*lip)-12*lip*sin(tau*u)*u;
    row.push([X,Y,Z,u,t]);
   }
   rows.push(row);
  }
  mesh.push(rows);
 }
 return {mesh,target,hue:params.hue};
}
// Perspective triangle rasterizer, with per-pixel depth and interpolated
// petal lighting. Works in the downloadable HTML even without WebGL.
function renderRose(canvas,model,cam,quality=1){
 const N=Math.round(1050*quality),g=canvas.getContext('2d');
 if(canvas.width!==N){canvas.width=N;canvas.height=N}
 const im=g.createImageData(N,N),pix=new Uint32Array(im.data.buffer);
 const depth=new Float32Array(N*N);
 const pack=(r,g,b)=>0xff000000|(Math.min(b,255)<<16)|(Math.min(g,255)<<8)|Math.min(r,255);
 const grad=Array.from({length:501},(_,i)=>{const t=(1-i/500)**2;return pack(9+44*t,9+9*t,18+22*t)});
 for(let y=0,i=0;y<N;y++)for(let x=0;x<N;x++,i++)pix[i]=grad[Math.min(500,Math.floor(1000*((x/N-.5)**2+(y/N-.5)**2)))];
 const C=cos(cam.az),S=sin(cam.az),A=cos(cam.tilt),B=sin(cam.tilt);
 const project=([x,y,z])=>{
  x-=cam.focus[0];y-=cam.focus[1];z-=cam.focus[2];
  const a=x*C-y*S,b=x*S+y*C;
  const Z=B*b+A*z,scale=N*1.44/(1100/cam.zoom-Z);
  return [N*.5+a*scale,N*.5+(A*b-B*z)*scale,1/(1100/cam.zoom-Z)];
 };
 const ramp=Array.from({length:512},(_,i)=>{
  const u=i/511,l=.055+.9*u,s=.84,amp=s*Math.min(l,1-l);
  function channel(n){const k=(n+(model.hue+20*u-8+360)/30)%12;return Math.round(255*(l-amp*Math.max(-1,Math.min(k-3,9-k,1))))}
  return pack(channel(0),channel(8),channel(4));
 });
 function tri(a,b,c){
  const x=a[0],y=a[1],bx=b[0]-x,by=b[1]-y,cx=c[0]-x,cy=c[1]-y;
  const det=bx*cy-cx*by;if(Math.abs(det)<.00001)return;
  const l=Math.max(0,Math.ceil(Math.min(x,b[0],c[0]))),r=Math.min(N-1,Math.floor(Math.max(x,b[0],c[0])));
  const top=Math.max(0,Math.ceil(Math.min(y,b[1],c[1]))),bottom=Math.min(N-1,Math.floor(Math.max(y,b[1],c[1])));
  if(l>r)return;
  for(let Y=top;Y<=bottom;Y++)for(let X=l;X<=r;X++){
   const u=((X-x)*cy-(Y-y)*cx)/det,v=((Y-y)*bx-(X-x)*by)/det;
   if(u<0||v<0||u+v>1)continue;
   const Z=a[2]+u*(b[2]-a[2])+v*(c[2]-a[2]),index=N*Y+X;
   if(Z>depth[index]){
    depth[index]=Z;
    pix[index]=ramp[Math.min(511,Math.max(0,Math.floor(a[3]+u*(b[3]-a[3])+v*(c[3]-a[3]))))];
   }
  }
 }
 for(const rows of model.mesh){
  let prev;
  for(let i=0;i<rows.length;i++){
   const line=rows[i].map((pt,j)=>{
    const p=project(pt),u=pt[3],t=pt[4];
    const a=rows[Math.max(i-1,0)][j],b=rows[Math.min(i+1,64)][j],c=rows[i][Math.max(j-1,0)],d=rows[i][Math.min(j+1,22)];
    const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],ex=d[0]-c[0],ey=d[1]-c[1],ez=d[2]-c[2];
    const nx=dy*ez-dz*ey,ny=dz*ex-dx*ez,nz=dx*ey-dy*ex;
    const light=Math.abs(-.39*(nx*C-ny*S)-.52*(A*(nx*S+ny*C)-B*nz)+.76*(B*(nx*S+ny*C)+A*nz))/(Math.sqrt(nx*nx+ny*ny+nz*nz)||1);
    p.push(511*(.018+.065*u+.265*u**3+.20*light*u+.24*u**22+.045*sin(6*t+u)));
    return p;
   });
   if(prev)for(let j=1;j<line.length;j++){tri(prev[j-1],prev[j],line[j]);tri(prev[j-1],line[j],line[j-1])}
   prev=line;
  }
 }
 g.putImageData(im,0,0);
 return project;
}
// WebGL path for real-time orbiting. The same vertices also feed the CPU renderer.
function makeStage(){
 const canvas=document.createElement('canvas');
 if(typeof WebGLRenderingContext==='undefined')return null;
 try{
 const engine=new THREE.WebGLRenderer({canvas,antialias:true,alpha:true,preserveDrawingBuffer:true});
 engine.setSize(1100,1100,false);
 const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(2*Math.atan(.5/1.44)*180/Math.PI,1,.5,5000);
 const material=new THREE.ShaderMaterial({
   side:THREE.DoubleSide,uniforms:{tint:{value:345}},
   vertexShader:`varying vec2 st;varying vec3 norm;
   void main(){st=uv;norm=normalMatrix*normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
   fragmentShader:`uniform float tint;varying vec2 st;varying vec3 norm;
   void main(){
    float u=st.x,t=st.y;
    float light=abs(dot(normalize(norm),vec3(-.39,.52,.76)));
    float v=clamp(.018+.065*u+.265*pow(u,3.)+.20*light*u+.24*pow(u,22.)+.045*sin(6.*t+u),0.,1.);
    float l=.055+.90*v;
    vec3 k=mod(vec3(0.,8.,4.)+(tint+20.*v-8.+360.)/30.,12.);
    gl_FragColor=vec4(l-.84*min(l,1.-l)*clamp(min(k-3.,9.-k),-1.,1.),1.);
   }`
 });
 const flower=new THREE.Mesh(new THREE.BufferGeometry(),material);
 scene.add(flower);let current;
 return (dst,model,cam)=>{
  if(model!==current){
   const pts=[],st=[],idx=[];
   for(const rows of model.mesh)for(let i=0;i<rows.length;i++)for(let j=0;j<rows[i].length;j++){
     const [x,y,z,u,t]=rows[i][j],k=pts.length/3;
     pts.push(x,-y,z);st.push(u,t);if(i&&j)idx.push(k-24,k-23,k,k-24,k,k-1);
   }
   const geo=new THREE.BufferGeometry();
   geo.setAttribute('position',new THREE.Float32BufferAttribute(pts,3));geo.setAttribute('uv',new THREE.Float32BufferAttribute(st,2));geo.setIndex(idx);geo.computeVertexNormals();
   flower.geometry.dispose();flower.geometry=geo;material.uniforms.tint.value=model.hue;current=model;
  }
  const [x,y,z]=cam.focus;
  flower.rotation.set(-cam.tilt,0,-cam.az,'XYZ');
  flower.position.set(-x,y,-z).applyQuaternion(flower.quaternion);
  camera.position.z=1100/cam.zoom;
  engine.render(scene,camera);
  const g=dst.getContext('2d'),n=dst.width;
  const bg=g.createRadialGradient(n/2,n/2,0,n/2,n/2,n*.5);bg.addColorStop(0,'#351432');bg.addColorStop(1,'#090912');
  g.setTransform(1,0,0,1,0,0);g.fillStyle=bg;g.fillRect(0,0,n,n);g.drawImage(canvas,0,0,n,n);
  const matrix=new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(flower.matrixWorld);
  return ([x,y,z])=>{const p=new THREE.Vector3(x,-y,z).applyMatrix4(matrix);return [(1+p.x)*n/2,(1-p.y)*n/2,p.z]};
 };
 }catch(err){console.warn('Using software rendering',err);return null}
}
// Three-dimensional Clohessy–Wiltshire transfers between sampled points.
// 1 drawing unit = 0.1 m. Start and end stationary in the rotating frame.
function fly(points,steps){
 const n=Math.sqrt(3.986004418e14/7000000**3), dt=21600/steps;
 function position(x,y,v,w,t){
   const a=n*t,s=sin(a),c=cos(a);
   return [(4-3*c)*x+(s*v+2*(1-c)*w)/n,y+6*(s-a)*x+(-2*(1-c)*v+(4*s-3*a)*w)/n];
 }
 let V=0,W=0,U=0,cost=0,track=[points[0]],burns=[];
 const a=n*dt,s=sin(a),c=cos(a),b=2*(1-c),d=4*s-3*a,det=s*d+b*b;
 for(let i=0;i<steps;i++){
   const at=j=>points[Math.round(j*(points.length-1)/steps)];
   const [x,y,z=0]=at(i), [X,Y,Z=0]=at(i+1);
   const dx=n*(X-(4-3*c)*x),dy=n*(Y-y-6*(s-a)*x);
   const v=(d*dx-b*dy)/det,w=(b*dx+s*dy)/det;
   const vz=n*(Z-c*z)/s;
   cost+=Math.hypot(v-V,w-W,vz-U);burns.push([x,y]);
   for(let k=1;k<=12;k++)track.push([...position(x,y,v,w,dt*k/12),z*cos(a*k/12)+vz*sin(a*k/12)/n]);
   U=-n*z*s+vz*c;
   V=3*n*s*x+c*v+2*s*w;W=6*n*(c-1)*x-2*s*v+(4*c-3)*w;
 }
 return {track,burns,cost:(cost+Math.hypot(V,W,U))*.1};
}
export function createRose(){
 const defaults={petals:5,layers:6,open:66,twist:73,hue:345,steps:330};
 const fields=[['petals','Petals per turn',3,9],['layers','Layers',2,9],['open','Bloom opening',0,100],['twist','Twist',-120,120],['hue','Color',0,359],['steps','Flight segments',24,360]];
 const root=document.createElement('section');root.id='rose';root.hidden=true;
 root.innerHTML=`<style>
 #rose{position:fixed;inset:0;background:#090912;color:#fff1eb;overflow:auto;font:15px/1.4 var(--sans,system-ui)}
 #rose main{display:grid;grid-template-columns:minmax(0,1fr) minmax(325px,33%);gap:3vw;align-items:center;min-height:100%;padding:30px 5vw 30px 2vw}
 #rose canvas{display:block;width:min(100%,78vh);margin:auto;height:auto;touch-action:none;cursor:grab}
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
 #rose .viewbar{display:flex;flex-wrap:wrap;justify-content:center;gap:5px;padding:5px 0}
 #rose .viewbar button{padding:8px 12px}
 #rose button[aria-pressed=true]{background:#673347;border-color:#ffa3b2}
 #rose .stage{min-width:0}
 #rose .stage canvas{max-height:78vh;aspect-ratio:1}
 #rose .stage button:disabled{opacity:.5}
 </style>
 <a href="#corridor">‹ Corridor</a>
 <main><div class="stage"><canvas width="1100" height="1100" aria-label="Layered rose. Drag to rotate and pinch or scroll to zoom."></canvas><div class="viewbar"><button class="reset">Reset view</button><button class="side">Side</button><button class="topview">Top</button><button class="minus" aria-label="Zoom out">−</button><button class="plus" aria-label="Zoom in">+</button><button class="follow" aria-pressed="false">Follow craft</button></div></div>
 <div><div class="tag">THE ART OF POSSIBILITY</div><h1>The Cost of a Rose</h1>
 <div class="actions"><button class="sketch">Draw your own curve</button></div><p class="guide">Shape the bloom, then fly its spiral from the heart to the outer petals. Drag to orbit the rose. Pinch or scroll to zoom.</p>
 <div class="actions"><button data-preset="0">Tea rose</button><button data-preset="1">Bud</button><button data-preset="2">Full bloom</button></div>
 ${fields.map(([id,name,min,max])=>'<label>'+name+'<output></output><input aria-label="'+name+'" type="range" name="'+id+'" min="'+min+'" max="'+max+'" value="'+defaults[id]+'"></label>').join('')}
 <div class="metric"></div>
 <label><input type="checkbox"> Overlay simulated path in mint</label>
 <div class="actions"><button class="primary">Fly the rose</button><button class="save">Save print</button></div>
 <details><summary>Where does the cost come from?</summary>
 <p>A freehand line or the illustrated petals provide the target. The petal rims form one continuous target curve. A spacecraft follows sampled points along it in the rotating frame of a reference satellite. The center is a virtual reference point. The drawing spans 72 m and each flight takes six hours.</p>
 <p>Each segment coasts between instantaneous velocity changes. More segments can capture finer folds. Δv includes the cross-track impulse at each waypoint and sums the magnitudes of the velocity changes, including departure and stopping relative to the frame. This is one feasible model trajectory, not a minimum or a propellant mass.</p>
 <p>Three-dimensional Clohessy–Wiltshire dynamics around a circular Earth orbit of radius 7,000 km. In the top view, right is radial, down is along track and height is cross-track. Freehand curves remain planar. The mint line is drawn over the petals for visibility. Color affects only the print.</p></details>
 </div></main>`;
 document.body.append(root);
 const q=s=>root.querySelector(s),canvas=q('canvas'),check=q('[type=checkbox]'),play=q('.primary');
 const bg=document.createElement('canvas');bg.width=bg.height=1100;
 const controls=[...root.querySelectorAll('input[type=range]')];
 let sketch=false,ink=[],pen=false;
 let flight,frame=0,fraction=1;
 const camera={az:.38,tilt:.68,zoom:1,focus:[0,0,0]};
 const gpu=makeStage(),surface=document.createElement('canvas');surface.width=surface.height=1100;
 let model,project,following=false,dirty=true;
 const redraw=()=>{dirty=true;draw()};
 function view(tilt,az=.38){
  following=false;q('.follow').setAttribute('aria-pressed','false');
  Object.assign(camera,{tilt,az,focus:[0,0,0],zoom:1});redraw()
 }
 q('.reset').onclick=()=>view(.68);q('.side').onclick=()=>view(1.49);q('.topview').onclick=()=>view(0,0);
 function zoom(factor){camera.zoom=Math.max(.65,Math.min(2.65,camera.zoom*factor));redraw()}
 q('.plus').onclick=()=>zoom(1.2);q('.minus').onclick=()=>zoom(1/1.2);
 canvas.addEventListener('wheel',e=>{if(sketch)return;e.preventDefault();zoom(Math.exp(-.001*e.deltaY))},{passive:false});
 q('.follow').onclick=()=>{
  if(following){view(.68);return}
  following=true;camera.zoom=1.65;check.checked=true;q('.follow').setAttribute('aria-pressed','true');
  if(!frame)play.click();redraw()
 };
 function draw(){
  const g=canvas.getContext('2d'),k=canvas.width/720;
  g.setTransform(1,0,0,1,0,0);
  if(!sketch){
   const path=flight.track,end=Math.floor(fraction*(path.length-1));
   if(following){camera.focus=path[end];dirty=true}
   if(dirty){
    project=gpu?gpu(surface,model,camera):renderRose(surface,model,camera,following?.43:1);
    dirty=false;
   }
   g.drawImage(surface,0,0,1100,1100);
   if(check.checked||fraction<1){
    g.scale(1100/surface.width,1100/surface.width);g.beginPath();
    for(let j=0;j<=end;j++){const [x,y]=project(path[j]);g.lineTo(x,y)}
    const scale=surface.width/1100;
    g.strokeStyle='#0e0921bb';g.lineWidth=5*scale;g.stroke();g.strokeStyle='#91ffe0';g.lineWidth=2.5*scale;g.stroke();
    const [x,y]=project(path[end]),[x1,y1]=project(path[Math.min(end+1,path.length-1)]),[x0,y0]=project(path[Math.max(end-1,0)]);
    g.save();g.translate(x,y);g.rotate(Math.atan2(y1-y0,x1-x0));g.scale(scale,scale);
    g.shadowColor='#ffd894';g.shadowBlur=10;g.fillStyle='#ffc969';g.fillRect(-8,-7,16,14);g.fillStyle='#fff5d4';g.fillRect(3,-7,5,14);
    g.shadowBlur=0;g.strokeStyle='#b4eaff';g.lineWidth=1;
    for(const d of [-1,1]){g.fillStyle='#2c6088';g.fillRect(-6,d*8,12,d*22);g.strokeRect(-6,d*8,12,d*22);for(let j=1;j<=3;j++){g.beginPath();g.moveTo(-6,d*(8+5*j));g.lineTo(6,d*(8+5*j));g.stroke()}}
    g.restore()
   }
   return
  }
  g.drawImage(bg,0,0);
  if((sketch&&(pen||ink.length<2))||(!check.checked&&fraction===1))return;
  g.translate(canvas.width/2,canvas.height/2);g.scale(k,k);
  const path=flight.track,last=Math.floor(fraction*(path.length-1));
  g.beginPath();for(let i=0;i<=last;i++)g.lineTo(...path[i]);
  g.lineWidth=3;g.strokeStyle='#10051a99';g.stroke();g.lineWidth=1.45;g.strokeStyle='#91ffe0';g.stroke();
  g.fillStyle='#fffadb';g.beginPath();g.arc(path[last][0],path[last][1],4,0,tau);g.fill();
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
  }else{model=sculpt(bloom(params),params);flight=fly(model.target,params.steps);dirty=true}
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
  canvas.style.cursor=sketch?'crosshair':'grab';q('.viewbar').hidden=sketch;following=false;camera.focus=[0,0,0];camera.zoom=1;q('.follow').setAttribute('aria-pressed','false');update()
 };
 function addPoint(e){
  const b=canvas.getBoundingClientRect(),pt=[e.clientX-b.left,e.clientY-b.top].map(x=>Math.max(-360,Math.min(360,720*x/b.width-360)));
  if(!ink.length||Math.hypot(pt[0]-ink.at(-1)[0],pt[1]-ink.at(-1)[1])>1)ink.push(pt);
  paintInk();draw()
 }
 const fingers=new Map();
 const distance=()=>{const [a,b]=[...fingers.values()];return Math.hypot(a[0]-b[0],a[1]-b[1])||1};
 canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>{fingers.delete(e.pointerId);if(pen){pen=false;update()}};
 canvas.onpointerdown=e=>{
   canvas.setPointerCapture(e.pointerId);
   if(sketch){stop();pen=true;fraction=1;check.checked=false;ink=[];addPoint(e);return}
   fingers.set(e.pointerId,[e.clientX,e.clientY])
 };
 canvas.onpointermove=e=>{
   if(sketch){if(pen)addPoint(e);return}
   const old=fingers.get(e.pointerId);if(!old)return;
   const d=fingers.size===2?distance():0;
   fingers.set(e.pointerId,[e.clientX,e.clientY]);
   if(d){zoom(distance()/d);return}
   camera.az+=(e.clientX-old[0])*.009;
   camera.tilt=Math.max(-Math.PI,Math.min(Math.PI,camera.tilt-(e.clientY-old[1])*.008));redraw()
 };
 check.onchange=()=>{stop();fraction=1;if(following&&!check.checked)view(.68);else draw()};
 play.onclick=()=>{
  if(frame){stop();play.textContent='Resume';return}
  check.checked=true;if(fraction===1)fraction=0;
  const start=performance.now()-fraction*15000;
  function tick(now){fraction=Math.max(0,Math.min(1,(now-start)/15000));draw();if(fraction<1)frame=requestAnimationFrame(tick);else stop()}
  play.textContent='Pause';frame=requestAnimationFrame(tick);
 };
 q('.save').onclick=()=>{const a=document.createElement('a');a.download='Orbital-art.png';a.href=canvas.toDataURL();a.click()};
 update();
 return {root,image:canvas.toDataURL(),show(){root.scrollTop=0;draw()},hide:stop};
}
