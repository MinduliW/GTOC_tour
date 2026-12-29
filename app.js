import { createCorridor } from './corridor.js';
import { createGallery } from './gallery.js';
import { createRose } from './rose.js';
import { createNature } from './nature.js';

const $ = id => document.getElementById(id);
const nature=createNature(),rose=createRose();
const exhibits=[
 {id:'gtoc11',label:'The Art of Engineering',title:'GTOC 11 · Building a Dyson ring',detail:'10 motherships · 293 asteroids · 12 stations',image:'img/gtoc11.jpg'},
 {id:'nature',label:'The Art of Nature',title:'A dance of three bodies',detail:'Sun · Earth · Moon  /  The flower of Venus',image:nature.image},
 {id:'rose',label:'The Art of Possibility',title:'The Cost of a Rose',detail:'Draw a curve · Fly a trajectory',image:rose.image}
];
const views={nature,rose,gtoc11:{root:$('gallery')},corridor:{root:$('corridor')}};
let current,revision=0, corridor,ready;
function route(){
 const id=location.hash.slice(1);
 return Object.hasOwn(views,id)?id:'corridor';
}
async function show(name,instant=false){
 const ticket=++revision;
 if(!instant){
   $('veil').classList.add('on');
   await new Promise(resolve=>setTimeout(resolve,300));
 }
 if(ticket!==revision)return;
 views[current]?.hide?.();
 for(const [key,v] of Object.entries(views))v.root.hidden=key!==name;
 current=name;
 if(name==='gtoc11'){
   try{
     ready??=createGallery();
     const gallery=await ready;
     Object.assign(views.gtoc11,gallery);
   }catch(err){console.error(err);$('loading').textContent='The 3D gallery needs WebGL. Please enable hardware acceleration.'}
 }
 if(ticket!==revision)return;
 views[name].show?.();
 $('veil').classList.remove('on');
}
function go(name){location.hash=name}
$('back').onclick=()=>go('corridor');
for(const button of document.querySelectorAll('[data-room]'))button.onclick=()=>go(button.dataset.room);
addEventListener('hashchange',()=>show(route()));
addEventListener('keydown',e=>{if(e.key==='Escape'&&current!=='corridor')go('corridor')});
window.__museum={get corridor(){return corridor},go,exhibits,get view(){return current}};
await show(route(),true);
try{
 corridor=await createCorridor({canvas:$('hall'),exhibits,prompt:$('enter'),walkButtons:[[$('walk-f'),1],[$('walk-b'),-1]],onEnter:ex=>go(ex.id)});
 Object.assign(views.corridor,corridor);
 $('c-loading').remove();
 const start=exhibits.find(e=>e.id===current);
 if(start)corridor.standAt(start);
 if(current==='corridor')corridor.show();
}catch(e){
 console.error(e);
 $('c-loading').textContent='The 3D corridor needs WebGL. Choose a gallery above.';
}
