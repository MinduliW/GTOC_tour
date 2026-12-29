// The museum corridor: a hallway you walk along, with one framed picture per gallery.
// To add a gallery, add an entry to the "exhibits" list in app.js; the corridor grows to fit.
import * as THREE from 'three';

const W = 5.2, H = 3.8, EYE = 1.62;          // corridor width and height, eye height (metres)
const FIRST = 6.5, PITCH = 3.7;              // distance to the first picture, spacing between pictures
const SANS = '"Space Grotesk", system-ui, sans-serif', MONO = '"JetBrains Mono", ui-monospace, monospace';

function textTexture(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function spaced(ctx, text, x, y, gap) {        // letter-spaced text, left aligned
  for (const ch of text) { ctx.fillText(ch, x, y); x += ctx.measureText(ch).width + gap; }
  return x;
}

export async function createCorridor({ canvas, exhibits, onEnter, prompt, walkButtons }) {
  // the labels are drawn on canvases, so wait briefly for the page's fonts
  try {
    await Promise.race([
      Promise.all([document.fonts.load(`600 64px ${SANS}`), document.fonts.load(`500 32px ${MONO}`)]),
      new Promise(r => setTimeout(r, 1500))]);
  } catch (e) {}

  const L = Math.max(15, FIRST + PITCH * exhibits.length + 3);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x020308, 1);
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x020308, 9, L + 14);
  const camera = new THREE.PerspectiveCamera(68, 1, 0.05, 120);
  camera.rotation.order = 'YXZ';

  // ---------- room ----------
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x1a2436, roughness: 0.94 });
  const box = (w, h, d, mat, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); scene.add(m); return m; };
  box(0.2, H, L, wallMat, -W / 2 - 0.1, H / 2, -L / 2);                       // left wall
  box(0.2, H, L, wallMat, W / 2 + 0.1, H / 2, -L / 2);                        // right wall
  box(W + 0.4, H, 0.2, wallMat, 0, H / 2, 0.1);                               // wall behind the entrance
  box(W + 0.4, H, 0.2, wallMat, 0, H / 2, -L - 0.1);                          // end wall
  box(W + 0.4, 0.2, L, new THREE.MeshStandardMaterial({ color: 0x070a12, roughness: 1 }), 0, H + 0.1, -L / 2);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, L),
    new THREE.MeshStandardMaterial({ color: 0x0a0e18, roughness: 0.28, metalness: 0.35, transparent: true, opacity: 0.8 }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, -L / 2); scene.add(floor);

  // everything in "glow" is self-lit and is also drawn upside down under the floor, as a reflection
  const glow = new THREE.Group(); scene.add(glow);
  const strip = (w, h, d, color, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide })); m.position.set(x, y, z); glow.add(m); };
  strip(0.03, 0.035, L, 0x3ccfd8, -W / 2 + 0.02, 0.05, -L / 2);                // teal guide lines along the floor
  strip(0.03, 0.035, L, 0x3ccfd8, W / 2 - 0.02, 0.05, -L / 2);
  for (let z = -1.4; z > -L + 0.6; z -= 2.6) strip(0.1, 0.02, 1.5, 0xcfdcff, 0, H - 0.02, z);   // ceiling lights

  scene.add(new THREE.AmbientLight(0x8ea6d8, 0.85));
  for (let z = -2; z > -L; z -= 5.2) { const p = new THREE.PointLight(0xaec4ff, 16, 10, 1.7); p.position.set(0, H - 0.3, z); scene.add(p); }

  // ---------- exhibits ----------
  const loader = new THREE.TextureLoader(), pickables = [], mirrors = [];
  const loadTexture = url => new Promise(res => loader.load(url, t => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; res(t); }, undefined, () => res(null)));
  for (let i = 0; i < exhibits.length; i++) {
    const ex = exhibits[i], side = i % 2 ? 1 : -1;                              // alternate left and right walls
    const z = -(FIRST + PITCH * i), tex = await loadTexture(ex.image);
    const aspect = tex ? tex.image.width / tex.image.height : 1.44, pw = Math.min(2.7,2.08*aspect), ph = pw / aspect, cy = 1.78;
    const g = new THREE.Group(); g.position.set(side * (W / 2 - 0.01), 0, z); g.rotation.y = -side * Math.PI / 2;   // faces into the corridor
    const frame = new THREE.Mesh(new THREE.BoxGeometry(pw + 0.14, ph + 0.14, 0.07),
      new THREE.MeshStandardMaterial({ color: 0x1a2232, roughness: 0.4, metalness: 0.7, emissive: 0x3ccfd8, emissiveIntensity: 0 }));
    frame.position.set(0, cy, 0.035); g.add(frame);
    const pic = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), new THREE.MeshBasicMaterial(tex ? { map: tex } : { color: 0x101828 }));
    pic.position.set(0, cy, 0.075); pic.userData.exhibit = ex; g.add(pic); pickables.push(pic);
    const label = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 0.54), new THREE.MeshBasicMaterial({ transparent: true, map: textTexture(1600, 320, (c, w, h) => {
      c.textBaseline = 'alphabetic';
      c.fillStyle = 'rgba(6,9,17,0.9)'; c.beginPath(); c.roundRect(0, 0, w, h, 18); c.fill();   // dark plaque behind the text
      c.translate(44, 0);
      c.fillStyle = '#62e0e6'; c.font = `500 44px ${MONO}`; spaced(c, ex.label.toUpperCase(), 4, 70, 9);
      c.fillStyle = '#eef1f7'; c.font = `600 104px ${SANS}`; c.fillText(ex.title, 0, 190, 1510);
      c.fillStyle = '#8d97ab'; c.font = `500 34px ${MONO}`; spaced(c, ex.detail.toUpperCase(), 4, 268, 5);
    }) }));
    label.position.set(0, cy - ph / 2 - 0.12 - 0.27, 0.02); g.add(label);
    const heading=new THREE.Mesh(new THREE.PlaneGeometry(2.72,.265),new THREE.MeshBasicMaterial({map:textTexture(1600,156,(c,w,h)=>{
      c.fillStyle='#111928'; c.fillRect(0,0,w,h);
      c.textAlign='center';c.textBaseline='middle';c.fillStyle='#fff2dc';c.font='500 80px '+SANS;
      c.fillText(ex.label,w/2,h/2,1510);
    })}));
    heading.position.set(0,cy+ph/2+.29,.035);g.add(heading);
    for(const el of [heading,label]){el.userData.exhibit=ex;pickables.push(el)}
    scene.add(g);
    const spot = new THREE.SpotLight(0xffe9cc, 120, 10, 0.7, 0.85, 1.5);
    spot.position.set(side * (W / 2 - 1.9), H - 0.15, z); spot.target.position.set(side * W / 2, cy + 0.1, z); scene.add(spot, spot.target);
    // reflection of the picture in the floor
    const mirror = pic.clone(); mirror.material = pic.material.clone(); mirror.material.side = THREE.DoubleSide;
    const mg = new THREE.Group(); mg.position.copy(g.position); mg.rotation.copy(g.rotation); mg.add(mirror); mirrors.push(mg);
    Object.assign(ex, { frame, view: { x: side * (W / 2 - 3.05), z, yaw: -side * Math.PI / 2 } });
  }
  const reflection = glow.clone(true); mirrors.forEach(m => reflection.add(m)); reflection.scale.y = -1; scene.add(reflection);

  // a note on the end wall
  const note = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 0.55), new THREE.MeshBasicMaterial({ transparent: true, map: textTexture(1440, 180, (c, w) => {
    c.fillStyle = '#aab4c8'; c.font = `500 40px ${MONO}`; c.textBaseline = 'middle';
    const t = 'THE ART OF ASTRODYNAMICS'; let tw = 0; for (const ch of t) tw += c.measureText(ch).width + 8;
    spaced(c, t, (w - tw) / 2, 90, 8);
  }) }));
  note.position.set(0, 1.75, -L + 0.02); scene.add(note);

  // ---------- walking ----------
  const pos = { x: 0, z: -1.3 }; let yaw = exhibits.length ? 0.22 : 0, pitch = 0;
  const keys = new Set(); let hold = 0, tween = null, active = false, hovered = null;
  const clampPos = () => { pos.x = Math.max(-W / 2 + 0.55, Math.min(W / 2 - 0.55, pos.x)); pos.z = Math.max(-L + 0.9, Math.min(-0.6, pos.z)); };
  const step = (fwd, side) => { pos.x += -Math.sin(yaw) * fwd + Math.cos(yaw) * side; pos.z += -Math.cos(yaw) * fwd - Math.sin(yaw) * side; clampPos(); };

  function goTo(ex, thenEnter = true) {
    let dy = (ex.view.yaw - yaw) % (2 * Math.PI); if (dy > Math.PI) dy -= 2 * Math.PI; if (dy < -Math.PI) dy += 2 * Math.PI;
    const dist = Math.hypot(ex.view.x - pos.x, ex.view.z - pos.z);
    tween = { t: 0, dur: Math.min(2.4, 0.7 + dist * 0.22), from: { x: pos.x, z: pos.z, yaw, pitch }, to: { x: ex.view.x, z: ex.view.z, yaw: yaw + dy, pitch: 0.03 }, done: thenEnter ? () => onEnter(ex) : null };
  }
  const nearest = () => { let best = null, bd = 3.4; for (const ex of exhibits) { const d = Math.hypot(ex.view.x - pos.x, ex.view.z - pos.z); if (d < bd) { bd = d; best = ex; } } return best; };

  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  function pick(e) {
    const r = canvas.getBoundingClientRect();
    ndc.set((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(pickables, false)[0]; return hit ? hit.object.userData.exhibit : null;
  }
  let drag = null;
  canvas.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, moved: 0 }; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => {
    if (drag && !tween) {
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.moved += Math.abs(dx) + Math.abs(dy);
      yaw += dx * 0.0036; pitch = Math.max(-0.7, Math.min(0.7, pitch + dy * 0.0036)); drag.x = e.clientX; drag.y = e.clientY;
    } else if (!drag) { hovered = pick(e); canvas.style.cursor = hovered ? 'pointer' : 'grab'; }
  });
  const release = e => { if (drag && drag.moved < 7 && e.type === 'pointerup' && !tween) { const ex = pick(e); if (ex) goTo(ex); } drag = null; };
  canvas.addEventListener('pointerup', release); canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('wheel', e => { e.preventDefault(); if (!tween) step(-Math.sign(e.deltaY) * Math.min(1.2, Math.abs(e.deltaY) * 0.006), 0); }, { passive: false });
  addEventListener('keydown', e => {
    if (!active || e.target instanceof HTMLButtonElement && (e.code === 'Enter' || e.code === 'Space')) return;
    if (e.code === 'Enter') { const ex = nearest(); if (ex && !tween) goTo(ex); return; }
    if (/^(Arrow|Key[WASD])/.test(e.code)) { keys.add(e.code); if (e.code.startsWith('Arrow')) e.preventDefault(); }
  });
  addEventListener('keyup', e => keys.delete(e.code));
  addEventListener('blur', () => { keys.clear(); hold = 0; });
  for (const [btn, dir] of walkButtons) {
    btn.addEventListener('pointerdown', e => { hold = dir; btn.setPointerCapture(e.pointerId); });
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) btn.addEventListener(ev, () => { hold = 0; });
    btn.addEventListener('keydown', e => { if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); step(dir * 0.6, 0); } });
  }
  prompt.addEventListener('click', () => { const ex = nearest(); if (ex && !tween) goTo(ex); });

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = w < h ? 96 : 68; camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize);

  let last = performance.now(), promptFor = null;
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (tween) {
      tween.t = Math.min(1, tween.t + dt / tween.dur);
      const k = tween.t < 0.5 ? 2 * tween.t * tween.t : 1 - Math.pow(-2 * tween.t + 2, 2) / 2, a = tween.from, b = tween.to;
      pos.x = a.x + (b.x - a.x) * k; pos.z = a.z + (b.z - a.z) * k; yaw = a.yaw + (b.yaw - a.yaw) * k; pitch = a.pitch + (b.pitch - a.pitch) * k;
      if (tween.t >= 1) { const done = tween.done; tween = null; done && done(); }
    } else {
      const fwd = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) + hold;
      const side = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);
      yaw += ((keys.has('ArrowLeft') ? 1 : 0) - (keys.has('ArrowRight') ? 1 : 0)) * 1.7 * dt;
      if (fwd || side) step(fwd * 2.7 * dt, side * 2.2 * dt);
    }
    camera.position.set(pos.x, EYE, pos.z); camera.rotation.set(pitch, yaw, 0);
    const near = tween ? null : nearest();
    if (near !== promptFor) { promptFor = near; prompt.hidden = !near; if (near) prompt.textContent = `Enter ${near.label} \u203a`; }
    for (const ex of exhibits) { const want = ex === hovered ? 0.28 : ex === near ? 0.07 : 0; ex.frame.material.emissiveIntensity += (want - ex.frame.material.emissiveIntensity) * Math.min(1, dt * 8); }
    renderer.render(scene, camera);
  }
  return {
    show() { active = true; resize(); last = performance.now(); renderer.setAnimationLoop(frame); },
    hide() { active = false; tween=null;drag=null;keys.clear(); hold = 0; renderer.setAnimationLoop(null); },
    stepBack() { tween = null; step(-0.5, 0); },                               // used when coming back out of a gallery
    standAt(ex) { pos.x = ex.view.x; pos.z = ex.view.z; yaw = ex.view.yaw; pitch = 0.03; },
    goTo, state: () => ({ ...pos, yaw, pitch, busy: !!tween }),
  };
}
