// Rzut 3D apartamentu 17.1: przekrój bez sufitu, sterowany scrollem
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const section = document.getElementById('apartamenty');
const canvas = document.getElementById('plan3d');
const labelsEl = document.getElementById('planLabels');
const listEl = document.getElementById('planList');
const head = document.getElementById('planHead');
const deg = document.getElementById('planDeg');
const dial = document.getElementById('planDial');
const bar = document.getElementById('planBar');

/* ---------- scena ---------- */
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = .92;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color('#f4efe7');
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 200);

scene.add(new THREE.HemisphereLight('#fffaf2', '#cbbda8', 0.55));
const sun = new THREE.DirectionalLight('#ffeed6', 3.0);
sun.position.set(-10, 16, -9);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -14; sun.shadow.camera.right = 14;
sun.shadow.camera.top = 14; sun.shadow.camera.bottom = -14;
sun.shadow.bias = -0.0004;
sun.shadow.radius = 6;
scene.add(sun);

/* ---------- materiały ---------- */
const M = (color, rough = .8, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0, ...extra });
const mat = {
  wall: M('#f1ede6', .92),
  wallTop: M('#3a342e', .9),
  oak: M('#b98d5e', .55),
  oakDark: M('#5a4332', .55),
  stone: M('#cfc6b8', .4),
  deck: M('#9b7754', .8),
  cream: M('#ece6dc', .95),
  linen: M('#f4f0ea', .95),
  dark: M('#3b3632', .9),
  bronze: M('#9a7442', .35, { metalness: .6 }),
  travertine: M('#d9cbb4', .5),
  white: M('#fbfaf7', .25),
  green: M('#5f7a4f', .9),
  greenDark: M('#46603c', .9),
  pot: M('#b9a68b', .8),
  rug: M('#e3dccf', 1),
  glass: new THREE.MeshPhysicalMaterial({ color: '#dfe9ec', roughness: .05, transmission: .9, thickness: .05, transparent: true, opacity: .35 }),
  frame: M('#2f2a26', .5),
  ground: new THREE.ShadowMaterial({ opacity: .12 })
};

const root = new THREE.Group();
scene.add(root);
const WALL_H = 1.9;

function box(w, h, d, m, x, y, z, round = 0) {
  const g = round ? new RoundedBoxGeometry(w, h, d, 3, round) : new THREE.BoxGeometry(w, h, d);
  const mesh = new THREE.Mesh(g, m);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/* ---------- pomieszczenia (metry; x 0–14, z 0–10, taras z −2.5–0) ---------- */
const ROOMS = [
  { name: 'Salon z kuchnią', m2: 48, x: [0, 8], z: [0, 6], floor: 'oak' },
  { name: 'Hol', m2: 15, x: [8, 10.5], z: [0, 6], floor: 'stone' },
  { name: 'Sypialnia główna', m2: 21, x: [10.5, 14], z: [0, 6], floor: 'oak' },
  { name: 'Łazienka', m2: 14, x: [10.5, 14], z: [6, 10], floor: 'stone' },
  { name: 'Garderoba', m2: 10, x: [8, 10.5], z: [6, 10], floor: 'oak' },
  { name: 'Sypialnia', m2: 16, x: [4, 8], z: [6, 10], floor: 'oak' },
  { name: 'Gabinet', m2: 16, x: [0, 4], z: [6, 10], floor: 'oak' },
  { name: 'Taras', m2: 20, x: [0, 8], z: [-2.5, 0], floor: 'deck' }
];

// podłogi (osobny materiał na pokój, żeby dało się go podświetlić)
ROOMS.forEach(r => {
  const w = r.x[1] - r.x[0], d = r.z[1] - r.z[0];
  r.mat = mat[r.floor].clone();
  r.base = r.mat.color.clone();
  const f = box(w, .12, d, r.mat, r.x[0] + w / 2, .06, r.z[0] + d / 2);
  f.castShadow = false;
  root.add(f);
  r.center = new THREE.Vector3(r.x[0] + w / 2, .2, r.z[0] + d / 2);
});
// deski tarasu
for (let x = .2; x < 8; x += .32) root.add(box(.02, .005, 2.5, mat.oakDark, x, .125, -1.25));

/* ---------- ściany (z przerwami na drzwi) ---------- */
const walls = new THREE.Group();
root.add(walls);
function wall(x0, z0, x1, z1, t = .15, gaps = []) {
  const horiz = z0 === z1;
  const len = horiz ? x1 - x0 : z1 - z0;
  let pos = 0;
  const cuts = [...gaps, [len, len]].sort((a, b) => a[0] - b[0]);
  cuts.forEach(([g0, g1]) => {
    const segLen = g0 - pos;
    if (segLen > .01) {
      const c = pos + segLen / 2;
      const seg = new THREE.Group();
      const body = box(horiz ? segLen : t, WALL_H, horiz ? t : segLen, mat.wall, 0, WALL_H / 2, 0);
      const cap = box(horiz ? segLen : t, .01, horiz ? t : segLen, mat.wallTop, 0, WALL_H + .005, 0);
      cap.castShadow = false;
      seg.add(body, cap);
      seg.position.set(horiz ? x0 + c : x0, 0, horiz ? z0 : z0 + c);
      walls.add(seg);
    }
    pos = g1;
  });
}
function glazing(x0, x1, z) {
  const len = x1 - x0;
  const g = new THREE.Mesh(new THREE.BoxGeometry(len, WALL_H, .04), mat.glass);
  g.position.set(x0 + len / 2, WALL_H / 2, z);
  walls.add(g);
  for (let x = x0; x <= x1 + .001; x += len / Math.round(len / 1.6)) walls.add(box(.06, WALL_H, .08, mat.frame, x, WALL_H / 2, z));
  walls.add(box(len, .06, .08, mat.frame, x0 + len / 2, WALL_H, z));
}
// zewnętrzne
wall(0, 10, 14, 10, .3);
wall(0, 0, 0, 10, .3);
wall(14, 0, 14, 10, .3);
wall(8, 0, 10.5, 0, .3, [[.6, 1.9]]);   // wejście
glazing(0, 8, 0);
glazing(10.5, 14, 0);
// wewnętrzne
wall(8, 0, 8, 6, .15, [[1.6, 3.4]]);
wall(10.5, 0, 10.5, 10, .15, [[2.2, 3.1], [7.4, 8.3]]);
wall(0, 6, 14, 6, .15, [[1.5, 2.4], [5, 5.9], [8.8, 9.7], [12, 12.9]]);
wall(4, 6, 4, 10, .15);
wall(8, 6, 8, 10, .15);
// balustrada tarasu
const rail = new THREE.Mesh(new THREE.BoxGeometry(8, 1, .03), mat.glass);
rail.position.set(4, .62, -2.5); walls.add(rail);
walls.add(box(8, .04, .06, mat.bronze, 4, 1.12, -2.5));

/* ---------- meble ---------- */
const furn = new THREE.Group();
root.add(furn);
const add = (...m) => m.forEach(o => furn.add(o));
function plant(x, z, s = 1) {
  const g = new THREE.Group();
  g.add(box(.38 * s, .42 * s, .38 * s, mat.pot, 0, .33 * s, 0, .06));
  const leaves = new THREE.Mesh(new THREE.IcosahedronGeometry(.42 * s, 1), mat.green);
  leaves.position.y = .95 * s; leaves.scale.set(1, 1.3, 1); leaves.castShadow = true;
  const l2 = new THREE.Mesh(new THREE.IcosahedronGeometry(.3 * s, 1), mat.greenDark);
  l2.position.set(.15 * s, 1.35 * s, -.1 * s); l2.castShadow = true;
  g.add(leaves, l2); g.position.set(x, .12, z);
  furn.add(g);
}
function bed(x, z, w, d, rotY = 0) {
  const g = new THREE.Group();
  g.add(box(w, .32, d, mat.oak, 0, .28, 0, .04));
  g.add(box(w - .08, .2, d - .1, mat.linen, 0, .52, .02, .06));
  g.add(box(w - .1, .08, d * .45, mat.cream, 0, .64, .18 * d, .04));
  g.add(box(w * .38, .14, .4, mat.white, -w * .22, .66, -d / 2 + .35, .07));
  g.add(box(w * .38, .14, .4, mat.white, w * .22, .66, -d / 2 + .35, .07));
  g.add(box(w + .2, 1.05, .1, mat.oakDark, 0, .64, -d / 2 - .02, .03));
  g.position.set(x, .12, z); g.rotation.y = rotY;
  furn.add(g);
}
const Y = .12;
// salon
add(box(5.2, .02, 3.4, mat.rug, 2.6, Y + .01, 2.2));
add(box(3.2, .42, .95, mat.cream, 2.4, Y + .21, 1.0, .12), box(.95, .42, 2.2, mat.cream, .85, Y + .21, 2.1, .12));
add(box(3.2, .38, .2, mat.cream, 2.4, Y + .58, .6, .09), box(.2, .38, 2.2, mat.cream, .45, Y + .58, 2.1, .09));
add(box(.45, .18, .45, mat.dark, 1.6, Y + .5, 1.05, .08), box(.45, .18, .45, mat.linen, 2.3, Y + .5, 1.05, .08));
add(box(1.4, .3, .8, mat.travertine, 2.7, Y + .15, 2.5, .03), box(.9, .34, .9, mat.frame, 3.4, Y + .17, 2.2, .02));
add(box(.95, .7, .9, mat.dark, 4.5, Y + .35, 2.6, .3));
add(box(3.2, .5, .45, mat.oakDark, 2.6, Y + .25, 5.65, .03));   // szafka RTV
// jadalnia i kuchnia
add(box(2.2, .06, 1, mat.oak, 2.3, Y + .76, 4.3, .02));
[[1.6, 3.6], [2.3, 3.6], [3.0, 3.6], [1.6, 5.0], [2.3, 5.0], [3.0, 5.0]].forEach(([x, z]) => add(box(.46, .5, .46, mat.cream, x, Y + .25, z, .08)));
add(box(.08, .76, .08, mat.frame, 1.35, Y + .38, 4.3), box(.08, .76, .08, mat.frame, 3.25, Y + .38, 4.3));
add(box(3.4, .9, .65, mat.oak, 6.2, Y + .45, 5.6, .02), box(3.4, .04, .67, mat.travertine, 6.2, Y + .92, 5.6));
add(box(2.0, .92, .95, mat.oakDark, 6.3, Y + .46, 4.0, .02), box(2.1, .05, 1.0, mat.travertine, 6.3, Y + .95, 4.0));
add(box(.4, 1.7, .65, mat.oak, 7.6, Y + .85, 4.2, .02));
plant(.6, .6, 1.2); plant(7.4, .6, 1);
// hol
add(box(1.6, .8, .4, mat.oakDark, 9.25, Y + .4, 5.6, .02), box(.3, .4, .3, mat.bronze, 9.0, Y + 1.0, 5.6, .1));
add(box(1.2, .45, .45, mat.cream, 9.25, Y + .22, .7, .08));
// sypialnia główna
bed(12.25, 4.1, 2.0, 2.2);
add(box(.5, .5, .45, mat.oakDark, 10.95, Y + .25, 5.3, .03), box(.5, .5, .45, mat.oakDark, 13.55, Y + .25, 5.3, .03));
add(box(2.6, .02, 1.8, mat.rug, 12.25, Y + .01, 3.2));
add(box(.8, .75, .8, mat.cream, 13.2, Y + .37, 1.1, .25));
plant(11.0, .6, .9);
// łazienka
add(box(1.7, .55, .8, mat.white, 12.9, Y + .28, 9.3, .22));
add(box(.45, 1.7, 1.8, mat.travertine, 13.7, Y + .85, 7.5, .02));
add(box(.55, .85, 1.6, mat.oakDark, 10.9, Y + .42, 8.6, .02), box(.6, .05, 1.65, mat.travertine, 10.9, Y + .87, 8.6));
add(box(.02, 1.7, 1.3, mat.glass, 12.4, Y + .85, 6.85));
// garderoba
add(box(.6, 1.7, 3.2, mat.oakDark, 8.45, Y + .85, 8.0, .02), box(.6, 1.7, 2.2, mat.oakDark, 10.05, Y + .85, 8.6, .02));
add(box(.9, .45, .6, mat.cream, 9.25, Y + .22, 7.6, .1));
// sypialnia 2
bed(6.0, 8.8, 1.6, 2.0, Math.PI);
add(box(.45, .5, .4, mat.oakDark, 4.95, Y + .25, 9.6, .03));
add(box(1.6, 1.7, .55, mat.oak, 4.95, Y + .85, 6.55, .02));
// gabinet
add(box(1.8, .05, .75, mat.oak, 1.6, Y + .74, 9.4, .02), box(.06, .72, .7, mat.frame, .75, Y + .36, 9.4), box(.06, .72, .7, mat.frame, 2.45, Y + .36, 9.4));
add(box(.55, .5, .55, mat.dark, 1.6, Y + .3, 8.6, .1), box(.55, .5, .1, mat.dark, 1.6, Y + .7, 8.3, .05));
add(box(.35, 1.7, 2.6, mat.oakDark, 3.7, Y + .85, 8.3, .02));
add(box(1.6, .45, .8, mat.cream, 1.3, Y + .22, 7.0, .12));
plant(.55, 6.6, .9);
// taras
add(box(.7, .3, 1.8, mat.cream, 1.4, Y + .15, -1.3, .08), box(.7, .3, 1.8, mat.cream, 2.4, Y + .15, -1.3, .08));
add(box(1.2, .55, 1.2, mat.travertine, 5.4, Y + .37, -1.25, .3));
[[4.3, -1.25], [6.5, -1.25], [5.4, -.3], [5.4, -2.2]].forEach(([x, z]) => add(box(.45, .45, .45, mat.dark, x, Y + .22, z, .1)));
plant(.5, -2.1, 1.1); plant(7.5, -2.1, 1.1);

// cień pod budynkiem
const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), mat.ground);
ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true;
scene.add(ground);
// płyta stropu (krawędź przekroju)
root.add(box(14.6, .3, 13.1, M('#e7e0d4', .9), 7, -.15, 3.75));

root.position.set(-7, 0, -3.75);   // środek mieszkania w (0,0,0)

/* ---------- etykiety i lista ---------- */
ROOMS.forEach((r, i) => {
  const el = document.createElement('div');
  el.className = 'plabel';
  el.innerHTML = `<b>${r.name}</b><i>${r.m2} m²</i>`;
  labelsEl.appendChild(el);
  r.label = el;
  const row = document.createElement('div');
  row.innerHTML = `<i>${String(i + 1).padStart(2, '0')}</i><span>${r.name}</span><b>${r.m2} m²</b>`;
  listEl.appendChild(row);
  r.row = row;
});

/* ---------- scroll ---------- */
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const range = (p, a, b) => clamp((p - a) / (b - a));
const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const easeOut = t => 1 - Math.pow(1 - t, 3);

let target = 0, current = 0, visible = false;
function readScroll() {
  const r = section.getBoundingClientRect();
  visible = r.top < innerHeight && r.bottom > 0;
  target = clamp(-r.top / (r.height - innerHeight));
}
addEventListener('scroll', readScroll, { passive: true });

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
addEventListener('resize', () => { resize(); readScroll(); });

const v = new THREE.Vector3();
const HOT = new THREE.Color('#e2b36e');
function frame(p) {
  const narrow = camera.aspect < 1;
  // od razu widok 3D pod skosem; scroll obraca kamerę o pełne 360° dookoła mieszkania
  const polar = .9;
  const azim = Math.PI - .55 + p * Math.PI * 2;
  const fit = narrow ? Math.min(2.4, 1.05 / camera.aspect) : 1;   // na wąskim ekranie kamera dalej, żeby cały rzut się zmieścił
  const dist = (41 - 3 * Math.sin(p * Math.PI)) * fit;              // delikatne przybliżenie w połowie obrotu
  camera.position.set(
    Math.sin(polar) * Math.sin(azim) * dist,
    Math.cos(polar) * dist,
    Math.sin(polar) * Math.cos(azim) * dist
  );
  camera.lookAt(0, 0, 0);
  // model w lewo od panelu po prawej
  const W = innerWidth, H = innerHeight;
  if (narrow) camera.setViewOffset(W, H, 0, -H * .04, W, H);
  else camera.setViewOffset(W, H, W * .1, -H * .11, W, H);

  // podświetlanie kolejnych pomieszczeń
  const hotIdx = Math.min(ROOMS.length - 1, Math.floor(clamp(p * 1.02) * ROOMS.length));
  ROOMS.forEach((r, i) => {
    const hot = i === hotIdx;
    r.mat.color.copy(r.base);
    if (hot) r.mat.color.lerp(HOT, .45);
    v.copy(r.center).add(root.position).project(camera);
    const x = (v.x * .5 + .5) * W, y = (-v.y * .5 + .5) * H;
    r.label.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`;
    r.label.style.opacity = hot ? '1' : '.6';
    r.label.classList.toggle('is-hot', hot);
    r.row.classList.toggle('is-hot', hot);
  });
  deg.textContent = Math.round(p * 360) + '°';
  dial.style.transform = `rotate(${(p * 360).toFixed(1)}deg)`;
  bar.style.transform = `scaleX(${p.toFixed(4)})`;
}

let last = performance.now();
function loop(now) {
  const dt = Math.min(64, now - last); last = now;
  const k = 1 - Math.pow(1 - .085, dt / 16.67);
  current += Math.abs(target - current) < .00002 ? target - current : (target - current) * k;
  if (visible) {
    frame(current);
    renderer.render(scene, camera);
  }
  requestAnimationFrame(loop);
}
resize();
readScroll();
current = target;
requestAnimationFrame(loop);
window.__planSnap = () => { readScroll(); current = target; frame(current); renderer.render(scene, camera); };
