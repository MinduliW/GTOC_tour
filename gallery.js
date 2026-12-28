// The GTOC 11 gallery: an interactive 3D view of one solution, drawn from data/gtoc11.json.
import * as THREE from 'three';
import { OrbitControls } from './vendor/OrbitControls.js';   // three.js r160, MIT licence, shipped with the page

export async function createGallery() {
  const $ = id => document.getElementById(id);
  const TAU = Math.PI * 2;
  const fail = msg => { $('loading').textContent = msg; $('loading').style.color = '#ffb066'; };
  let active = false, firstShow = true;   // the gallery only listens and draws while it is on screen

  // ---------- data ----------
  let D;
  try {
    const res = await fetch('data/gtoc11.json');
    if (!res.ok) throw new Error(res.status);
    D = await res.json();
  } catch (e) { fail('The trajectory data could not be loaded.'); throw e; }

  const Q = D.meta.q, K = D.meta.k, DAYS = D.meta.days, NS = D.meta.arc_samples;
  const MJD0 = D.meta.t0_mjd;

  // Heliocentric ecliptic position (AU) from elements [a, e, i, Om, w, M0] at t days after the start.
  function kepPos(el, t, out, o = 0) {
    const a = el[0], e = el[1];
    const M = (el[5] + K / Math.pow(a, 1.5) * t) % TAU;
    let E = M + e * Math.sin(M);
    for (let k = 0; k < 10; k++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
    const xp = a * (Math.cos(E) - e), yp = a * Math.sqrt(1 - e * e) * Math.sin(E);
    const cO = Math.cos(el[3]), sO = Math.sin(el[3]), ci = Math.cos(el[2]), si = Math.sin(el[2]), cw = Math.cos(el[4]), sw = Math.sin(el[4]);
    out[o]     = xp * (cO * cw - sO * sw * ci) + yp * (-cO * sw - sO * cw * ci);
    out[o + 1] = xp * (sO * cw + cO * sw * ci) + yp * (-sO * sw + cO * cw * ci);
    out[o + 2] = xp * (sw * si) + yp * (cw * si);
  }

  const ships = D.ships.map(s => ({ t: Float32Array.from(s.t), p: Float32Array.from(s.p, v => v / Q), n: s.t.length }));
  const asts = D.asteroids.map(a => ({ ...a, arc: Float32Array.from(a.arc, v => v / Q), tf: a.tf ?? a.t0 }));
  const flyTimes = Float32Array.from(D.ships.flatMap(s => s.fly.map(f => f[0]))).sort();
  const depTimes = Float32Array.from(asts.map(a => a.t0)).sort();
  const byArrival = [...asts].sort((a, b) => a.t1 - b.t1);
  const arrTimes = Float32Array.from(byArrival.map(a => a.t1));
  const arrMass = new Float64Array(byArrival.length + 1);
  byArrival.forEach((a, i) => arrMass[i + 1] = arrMass[i] + a.m1);
  const stationFinal = new Float64Array(13);
  asts.forEach(a => stationFinal[a.st] += a.m1);
  const stationMax = Math.max(...stationFinal);
  const countLE = (arr, t) => { let lo = 0, hi = arr.length; while (lo < hi) { const m = (lo + hi) >> 1; if (arr[m] <= t) lo = m + 1; else hi = m; } return lo; };

  function shipPos(s, t, out, o = 0) {
    const n = s.n;
    if (t <= s.t[0]) { out[o] = s.p[0]; out[o + 1] = s.p[1]; out[o + 2] = s.p[2]; return; }
    if (t >= s.t[n - 1]) { out[o] = s.p[3 * n - 3]; out[o + 1] = s.p[3 * n - 2]; out[o + 2] = s.p[3 * n - 1]; return; }
    let lo = 0, hi = n - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (s.t[m] <= t) lo = m; else hi = m; }
    const f = (t - s.t[lo]) / (s.t[hi] - s.t[lo]);
    for (let k = 0; k < 3; k++) out[o + k] = s.p[3 * lo + k] + f * (s.p[3 * hi + k] - s.p[3 * lo + k]);
  }
  const R = D.ring, rcO = Math.cos(R.Om), rsO = Math.sin(R.Om), rci = Math.cos(R.i), rsi = Math.sin(R.i);
  function ringPos(theta, out, o = 0) {
    const x = R.a * Math.cos(theta), y = R.a * Math.sin(theta);
    out[o] = rcO * x - rsO * rci * y; out[o + 1] = rsO * x + rcO * rci * y; out[o + 2] = rsi * y;
  }
  const stationPos = (k, t, out, o = 0) => ringPos(R.phi + TAU * (k - 1) / 12 + R.n * t, out, o);

  // ---------- renderer and scene ----------
  const canvas = $('scene');
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false }); }
  catch (e) { fail('This browser could not start WebGL, which the 3D view needs.'); throw e; }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x04060d, 1);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 1, 0.001, 5000);
  // "world" carries the solar system; "root" turns ecliptic north (+z) into the screen's up direction (+y).
  const world = new THREE.Group(); scene.add(world);
  const root = new THREE.Group(); root.rotation.x = -Math.PI / 2; world.add(root);

  const uScale = { value: 1000 };   // pixels per AU at one AU from the camera
  const uT = { value: 0 };
  const additive = { transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending };
  const noCull = o => { o.frustumCulled = false; return o; };

  // stars
  {
    const n = 1400, p = new Float32Array(n * 3);
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < n; i++) {
      const u = rnd() * 2 - 1, th = rnd() * TAU, r = Math.sqrt(1 - u * u);
      p[3 * i] = 900 * r * Math.cos(th); p[3 * i + 1] = 900 * u; p[3 * i + 2] = 900 * r * Math.sin(th);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    scene.add(noCull(new THREE.Points(g, new THREE.PointsMaterial({ size: 1.3, sizeAttenuation: false, color: 0x8f9cc0, transparent: true, opacity: 0.55, depthTest: false }))));
  }

  // Sun
  const sun = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const x = c.getContext('2d'), g = x.createRadialGradient(128, 128, 0, 128, 128, 128);
    g.addColorStop(0, 'rgba(255,250,235,1)'); g.addColorStop(0.08, 'rgba(255,225,160,1)'); g.addColorStop(0.2, 'rgba(255,160,70,.55)');
    g.addColorStop(0.5, 'rgba(255,120,40,.12)'); g.addColorStop(1, 'rgba(255,120,40,0)');
    x.fillStyle = g; x.fillRect(0, 0, 256, 256);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, ...additive }));
    s.scale.setScalar(0.62); root.add(s); return s;
  })();

  // closed orbit lines: Earth's orbit and the ring
  function loop(fn, color, opacity) {
    const n = 360, p = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) fn(i / n, p, 3 * i);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    root.add(noCull(new THREE.LineLoop(g, new THREE.LineBasicMaterial({ color, opacity, ...additive }))));
  }
  {
    const e = D.earth, period = TAU / (K / Math.pow(e[0], 1.5));
    loop((f, p, o) => kepPos(e, f * period, p, o), 0x5f8fe0, 0.55);
    loop((f, p, o) => ringPos(f * TAU, p, o), 0xffe2b0, 0.5);
  }

  // background belt: every point solves Kepler's equation in the vertex shader
  {
    const n = D.belt.length / 6, e1 = new Float32Array(n * 3), e2 = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { e1[3 * i + k] = D.belt[6 * i + k]; e2[3 * i + k] = D.belt[6 * i + 3 + k]; }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('el1', new THREE.BufferAttribute(e1, 3)); g.setAttribute('el2', new THREE.BufferAttribute(e2, 3));
    const m = new THREE.ShaderMaterial({ ...additive, uniforms: { uT, uScale, uK: { value: K } },
      vertexShader: `attribute vec3 el1; attribute vec3 el2; uniform float uT, uK, uScale;
        void main(){ float a=el1.x, e=el1.y; float M=mod(el2.z+uK/pow(a,1.5)*uT, 6.283185307);
          float E=M+e*sin(M); for(int k=0;k<6;k++){ E-=(E-e*sin(E)-M)/(1.0-e*cos(E)); }
          float xp=a*(cos(E)-e), yp=a*sqrt(1.0-e*e)*sin(E);
          float cO=cos(el2.x), sO=sin(el2.x), ci=cos(el1.z), si=sin(el1.z), cw=cos(el2.y), sw=sin(el2.y);
          vec3 p=xp*vec3(cO*cw-sO*sw*ci, sO*cw+cO*sw*ci, sw*si)+yp*vec3(-cO*sw-sO*cw*ci, -sO*sw+cO*cw*ci, cw*si);
          vec4 mv=modelViewMatrix*vec4(p,1.0); gl_Position=projectionMatrix*mv;
          gl_PointSize=clamp(0.011*uScale/max(-mv.z,0.01), 1.2, 5.0); }`,
      fragmentShader: `void main(){ float d=length(gl_PointCoord-0.5); if(d>0.5) discard;
          gl_FragColor=vec4(0.56,0.66,0.88, 0.34*smoothstep(0.5,0.1,d)); }` });
    root.add(noCull(new THREE.Points(g, m)));
  }

  // trajectories that draw themselves up to the current time and glow near their leading edge
  function trails(tracks, color, base, fade, opacity) {
    let segs = 0; for (const k of tracks) segs += k.n - 1;
    const pos = new Float32Array(segs * 6), tt = new Float32Array(segs * 2); let o = 0, q = 0;
    for (const k of tracks) for (let j = 0; j < k.n - 1; j++) {
      pos.set(k.p.subarray(3 * j, 3 * j + 6), o); o += 6; tt[q++] = k.time(j); tt[q++] = k.time(j + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aT', new THREE.BufferAttribute(tt, 1));
    const m = new THREE.ShaderMaterial({ ...additive, uniforms: { uT, uColor: { value: new THREE.Color(color) }, uBase: { value: base }, uFade: { value: fade }, uOpacity: { value: opacity } },
      vertexShader: `attribute float aT; varying float vT; void main(){ vT=aT; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: `uniform float uT, uBase, uFade, uOpacity; uniform vec3 uColor; varying float vT;
        void main(){ if(vT>uT) discard; float head=exp(-(uT-vT)/uFade);
          gl_FragColor=vec4(uColor*(1.0+0.7*head), uOpacity*(uBase+(1.0-uBase)*head)); }` });
    root.add(noCull(new THREE.LineSegments(g, m)));
  }
  trails(ships.map(s => ({ n: s.n, p: s.p, time: j => s.t[j] })), '#5adfe6', 0.34, 260, 0.95);
  trails(asts.map(a => ({ n: NS, p: a.arc, time: j => a.t0 + (a.t1 - a.t0) * j / (NS - 1) })), '#ff9d4d', 0.10, 320, 0.9);

  // moving bodies: asteroids, motherships, stations, Earth
  const NA = asts.length, NSH = ships.length, NB = NA + NSH + 12 + 1;
  const bPos = new Float32Array(NB * 3), bCol = new Float32Array(NB * 4), bSize = new Float32Array(NB);
  const bodies = new THREE.BufferGeometry();
  bodies.setAttribute('position', new THREE.BufferAttribute(bPos, 3));
  bodies.setAttribute('aColor', new THREE.BufferAttribute(bCol, 4));
  bodies.setAttribute('aSize', new THREE.BufferAttribute(bSize, 1));
  root.add(noCull(new THREE.Points(bodies, new THREE.ShaderMaterial({ ...additive, uniforms: { uScale },
    vertexShader: `attribute vec4 aColor; attribute float aSize; uniform float uScale; varying vec4 vC;
      void main(){ vC=aColor; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_Position=projectionMatrix*mv;
        gl_PointSize=clamp(aSize*uScale/max(-mv.z,0.01), 2.5, 90.0); }`,
    fragmentShader: `varying vec4 vC; void main(){ float d=length(gl_PointCoord-0.5); if(d>0.5) discard;
      float core=smoothstep(0.5,0.0,d); gl_FragColor=vec4(vC.rgb, vC.a*core*core); }` }))));
  const setBody = (i, r, g, b, a, size) => { bCol[4 * i] = r; bCol[4 * i + 1] = g; bCol[4 * i + 2] = b; bCol[4 * i + 3] = a; bSize[i] = size; };

  // labels drawn in the page, placed from projected positions
  const labelBox = $('labels'), labels = [];
  function addLabel(text, cls, index) {
    const el = document.createElement('span'); el.textContent = text; if (cls) el.className = cls;
    labelBox.appendChild(el); labels.push({ el, index, on: true }); return labels[labels.length - 1];
  }
  for (let k = 1; k <= 12; k++) addLabel(String(k).padStart(2, '0'), '', NA + NSH + k - 1);
  addLabel('Earth', 'earth', NB - 1);
  const shipLabel = addLabel('', 'ship', NA); shipLabel.on = false;

  // ---------- state for one instant ----------
  const stMass = new Float64Array(13), stPulse = new Float64Array(13);
  let T = 0, rideShip = 0, mode = 'over';
  function update(t) {
    uT.value = t; stMass.fill(0); stPulse.fill(0);
    for (let i = 0; i < NA; i++) {
      const a = asts[i];
      if (t < a.t0) {
        kepPos(a.el, t, bPos, 3 * i);
        if (t < a.tf) setBody(i, 0.80, 0.86, 1.0, 0.55, 0.024);
        else { const ping = Math.exp(-(t - a.tf) / 45); setBody(i, 0.35, 0.92, 0.95, 0.95, 0.03 + 0.07 * ping); }
      } else if (t < a.t1) {
        const f = (t - a.t0) / (a.t1 - a.t0) * (NS - 1), j = Math.min(NS - 2, Math.floor(f)), u = f - j;
        for (let k = 0; k < 3; k++) bPos[3 * i + k] = a.arc[3 * j + k] + u * (a.arc[3 * j + 3 + k] - a.arc[3 * j + k]);
        setBody(i, 1.0, 0.68, 0.34, 1.0, 0.04);
      } else {
        stationPos(a.st, t, bPos, 3 * i); setBody(i, 0, 0, 0, 0, 0);
        stMass[a.st] += a.m1; stPulse[a.st] += Math.exp(-(t - a.t1) / 30);
      }
    }
    for (let s = 0; s < NSH; s++) {
      const i = NA + s, sh = ships[s]; shipPos(sh, t, bPos, 3 * i);
      const done = t > sh.t[sh.n - 1];
      setBody(i, 0.72, 1.0, 1.0, done ? 0.3 : 1.0, s === rideShip && mode === 'ride' ? 0.085 : 0.06);
    }
    for (let k = 1; k <= 12; k++) {
      const i = NA + NSH + k - 1; stationPos(k, t, bPos, 3 * i);
      const f = stMass[k] / stationMax, p = Math.min(stPulse[k], 1.6);
      setBody(i, 1.0, 0.93 - 0.1 * f, 0.82 - 0.28 * f, 0.5 + 0.5 * Math.min(1, f + p), 0.035 + 0.085 * Math.sqrt(f) + 0.05 * p);
    }
    kepPos(D.earth, t, bPos, 3 * (NB - 1)); setBody(NB - 1, 0.45, 0.68, 1.0, 1.0, 0.055);
    bodies.attributes.position.needsUpdate = bodies.attributes.aColor.needsUpdate = bodies.attributes.aSize.needsUpdate = true;
  }

  // ---------- readouts ----------
  const fmtDate = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });
  const MJD_EPOCH = Date.UTC(1858, 10, 17);
  let lastHud = '';
  function hud(t) {
    const fly = countLE(flyTimes, t), dep = countLE(depTimes, t), arr = countLE(arrTimes, t);
    const key = Math.floor(t) + '|' + fly + '|' + dep + '|' + arr;
    if (key === lastHud) return; lastHud = key;
    $('date').textContent = fmtDate.format(new Date(MJD_EPOCH + (MJD0 + t) * 864e5));
    $('year').textContent = 'Year ' + (t / 365.25).toFixed(1) + ' of 20';
    $('s-fly').textContent = fly; $('s-tr').textContent = dep - arr; $('s-del').textContent = arr;
    $('s-mass').textContent = (arrMass[arr] / 1000).toFixed(2);
  }

  // ---------- viewpoints ----------
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true; controls.dampingFactor = 0.08; controls.enablePan = false;
  controls.minDistance = 0.05; controls.maxDistance = 60; controls.zoomSpeed = 0.8;
  controls.autoRotate = !matchMedia('(prefers-reduced-motion: reduce)').matches; controls.autoRotateSpeed = 0.35;
  controls.addEventListener('start', () => { controls.autoRotate = false; });
  const v3 = new THREE.Vector3(), prevTarget = new THREE.Vector3(), tmp3 = [0, 0, 0];
  const toWorld = (arr, o, out) => root.localToWorld(out.set(arr[o], arr[o + 1], arr[o + 2]));
  let yaw = 2.2, pitch = -0.1, dragging = null;

  function setMode(m) {
    mode = m;
    for (const [id, k] of [['v-over', 'over'], ['v-sun', 'sun'], ['v-ride', 'ride']]) $(id).setAttribute('aria-pressed', String(k === m));
    controls.enabled = m !== 'sun'; sun.visible = m !== 'sun'; shipLabel.on = m === 'ride';
    $('v-ride').textContent = m === 'ride' ? 'Mothership ' + String(rideShip + 1).padStart(2, '0') + ' \u203a' : 'Ride a mothership';
    $('hint').textContent = m === 'sun' ? 'Drag to look around \u00b7 scroll to zoom' : m === 'ride' ? 'Drag to circle the ship \u00b7 press again for the next one' : 'Drag to rotate \u00b7 scroll to zoom';
    if (m === 'over') {
      const far = Math.min(1.9, Math.max(1, 1.25 * canvas.clientHeight / Math.max(1, canvas.clientWidth)));   // step back on tall, narrow screens
      camera.fov = 45; controls.target.set(0, 0, 0); camera.position.set(-3.0 * far, 3.5 * far, 5.0 * far); controls.minDistance = 0.3;
    } else if (m === 'sun') {
      camera.fov = 72; camera.position.set(0, 0.16, 0);
    } else {
      camera.fov = 50; controls.autoRotate = false; controls.minDistance = 0.02;
      shipPos(ships[rideShip], T, tmp3); toWorld(tmp3, 0, v3);
      controls.target.copy(v3); prevTarget.copy(v3);
      const out = v3.clone(); out.y = 0; out.normalize();
      camera.position.copy(v3).addScaledVector(out, 0.75).add(new THREE.Vector3(0, 0.42, 0));
      shipLabel.el.textContent = 'Mothership ' + String(rideShip + 1).padStart(2, '0');
      shipLabel.index = NA + rideShip;
    }
    camera.updateProjectionMatrix(); resize();
  }
  $('v-over').onclick = () => setMode('over');
  $('v-sun').onclick = () => setMode('sun');
  $('v-ride').onclick = () => { if (mode === 'ride') rideShip = (rideShip + 1) % NSH; setMode('ride'); };

  canvas.addEventListener('pointerdown', e => { if (mode === 'sun') { dragging = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId); } });
  canvas.addEventListener('pointermove', e => {
    if (mode !== 'sun' || !dragging) return;
    const k = 0.0045 * camera.fov / 72;
    yaw += (e.clientX - dragging[0]) * k; pitch = Math.max(-1.45, Math.min(1.45, pitch + (e.clientY - dragging[1]) * k));
    dragging = [e.clientX, e.clientY];
  });
  const endDrag = () => { dragging = null; };
  canvas.addEventListener('pointerup', endDrag); canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener('wheel', e => {
    if (mode !== 'sun') return; e.preventDefault();
    camera.fov = Math.max(25, Math.min(100, camera.fov + Math.sign(e.deltaY) * 3)); camera.updateProjectionMatrix(); resize();
  }, { passive: false });

  // ---------- transport ----------
  const slider = $('time'), SPEEDS = [1, 2, 4, 0.5];
  let playing = !matchMedia('(prefers-reduced-motion: reduce)').matches, speedIx = 0, scrubbing = false;
  const FULL_RUN_SECONDS = 110;
  const showPlay = () => { $('play').textContent = playing ? 'Pause' : T >= DAYS ? 'Replay' : 'Play'; };
  $('play').onclick = () => { if (!playing && T >= DAYS) T = 0; playing = !playing; showPlay(); };
  $('speed').onclick = () => { speedIx = (speedIx + 1) % SPEEDS.length; $('speed').textContent = SPEEDS[speedIx] + '\u00d7'; };
  slider.addEventListener('input', () => { T = +slider.value; showPlay(); });
  slider.addEventListener('pointerdown', () => { scrubbing = true; });
  addEventListener('pointerup', () => { scrubbing = false; });
  addEventListener('keydown', e => {
    if (!active || e.target instanceof HTMLButtonElement && e.code === 'Space') return;
    if (e.code === 'Space') { e.preventDefault(); $('play').click(); }
    else if (e.code === 'ArrowRight' && e.target !== slider) { T = Math.min(DAYS, T + 30); }
    else if (e.code === 'ArrowLeft' && e.target !== slider) { T = Math.max(0, T - 30); }
  });
  if (!playing) T = DAYS;   // with reduced motion, open on the finished picture
  showPlay();

  $('full').onclick = () => {
    try { (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen())?.catch?.(() => {}); } catch (e) {}
  };

  // ---------- optional headset mode (shown only where the browser offers it) ----------
  let inXR = false;
  if (navigator.xr?.isSessionSupported) {
    navigator.xr.isSessionSupported('immersive-vr').then(ok => {
      if (!ok) return; const b = $('vr'); b.hidden = false;
      b.onclick = async () => {
        try {
          const session = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor'] });
          renderer.xr.enabled = true; await renderer.xr.setSession(session);
          inXR = true; world.scale.setScalar(1.5); world.position.set(0, 1.35, 0); sun.visible = false; uScale.value = 1100 * 1.5;
          session.addEventListener('end', () => { inXR = false; renderer.xr.enabled = false; world.scale.setScalar(1); world.position.set(0, 0, 0); setMode(mode); });
        } catch (e) { b.hidden = true; }
      };
    }).catch(() => {});
  }

  // ---------- frame loop ----------
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
    uScale.value = renderer.domElement.height / (2 * Math.tan(camera.fov * Math.PI / 360));
  }
  addEventListener('resize', resize);

  function placeLabels() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    for (const L of labels) {
      if (!L.on || inXR) { L.el.style.display = 'none'; continue; }
      toWorld(bPos, 3 * L.index, v3).project(camera);
      if (v3.z > 1 || v3.z < -1 || Math.abs(v3.x) > 1.05 || Math.abs(v3.y) > 1.05) { L.el.style.display = 'none'; continue; }
      L.el.style.display = '';
      L.el.style.transform = `translate(${((v3.x + 1) / 2 * w + 9).toFixed(1)}px, ${((1 - v3.y) / 2 * h - 14).toFixed(1)}px)`;
    }
  }

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (playing) {
      T += dt * SPEEDS[speedIx] * DAYS / FULL_RUN_SECONDS;
      if (T >= DAYS) { T = DAYS; playing = false; showPlay(); }
    }
    if (!scrubbing) slider.value = T;
    update(T); hud(T);
    if (!inXR) {
      if (mode === 'sun') { camera.rotation.set(pitch, yaw, 0, 'YXZ'); }
      else {
        if (mode === 'ride') {
          toWorld(bPos, 3 * (NA + rideShip), v3);
          camera.position.add(v3.clone().sub(prevTarget)); controls.target.copy(v3); prevTarget.copy(v3);
        }
        controls.update();
      }
    }
    renderer.render(scene, camera);
    placeLabels();
  }

  setMode('over');
  update(T);
  $('loading').remove();
  window.__gtoc = { setTime: t => { T = t; playing = false; showPlay(); }, setMode, get T() { return T; } };
  return {
    show() { active = true; if (firstShow) { firstShow = false; setMode('over'); } resize(); last = performance.now(); renderer.setAnimationLoop(frame); },
    hide() { active = false; renderer.setAnimationLoop(null); },
  };

}
