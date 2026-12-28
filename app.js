// Switches between the museum corridor and the galleries. Each view has a name in the address (#corridor, #gtoc11).
import { createCorridor } from './corridor.js';
import { createGallery } from './gallery.js';

const $ = id => document.getElementById(id);

// One entry per picture in the corridor. "id" is also the gallery's name in the address.
const exhibits = [
  { id: 'gtoc11', label: 'GTOC 11', title: 'Building a Dyson ring', detail: '10 motherships \u00b7 293 asteroids \u00b7 12 stations', image: 'img/gtoc11.jpg' },
];

const sections = { corridor: $('corridor'), gtoc11: $('gallery') };
const veil = $('veil'), wait = ms => new Promise(r => setTimeout(r, ms));
const route = () => (location.hash.slice(1) in sections ? location.hash.slice(1) : 'corridor');
let corridor = null, gallery = null, current = null, pending = null;

const galleryReady = createGallery();        // loads in the background while the visitor walks
galleryReady.catch(() => {});

async function show(name, instant = false) {
  if (name === current || name === pending) return;
  pending = name;
  if (!instant) { veil.classList.add('on'); await wait(380); }
  if (current === 'corridor') corridor?.hide();
  if (current === 'gtoc11') gallery?.hide();
  for (const [k, el] of Object.entries(sections)) el.hidden = k !== name;
  current = name; pending = null;
  if (name === 'corridor') corridor?.show();
  else { try { gallery = await galleryReady; gallery.show(); } catch (e) { /* the gallery shows its own message */ } }
  veil.classList.remove('on');
}
function go(name) {
  try { if (location.hash.slice(1) !== name) location.hash = name; } catch (e) {}
  show(name);
}
addEventListener('hashchange', () => show(route()));
$('back').onclick = () => go('corridor');

try {
  corridor = await createCorridor({
    canvas: $('hall'), exhibits, prompt: $('enter'),
    walkButtons: [[$('walk-f'), 1], [$('walk-b'), -1]],
    onEnter: ex => go(ex.id),
  });
  $('c-loading').remove();
  const start = exhibits.find(e => e.id === route());
  if (start) corridor.standAt(start);        // opened directly on a gallery: "back" lands in front of its picture
} catch (e) {
  $('c-loading').textContent = 'This browser could not start the 3D corridor. Use the button below to open the gallery.';
  $('enter').hidden = false; $('enter').textContent = 'Enter GTOC 11 \u203a'; $('enter').onclick = () => go('gtoc11');
}
await show(route(), true);
window.__museum = { corridor, go, exhibits, get view() { return current; } };
