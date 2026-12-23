import * as THREE from 'three';
import { RoomEnvironment } from './vendor/RoomEnvironment.js';
import { createDrone } from './drone.js';

// One state per section, in page order.
// yaw/pitch/tilt turn the drone, dist/look place the camera, sx/sy shift the drone on screen
// (fraction of the viewport), m* replaces them on narrow screens.
const SCENES = {
  hero:    { yaw: -.35, pitch: .12, tilt: 0,    dist: 10.5, look: [0, 0, 0],    sx: 0,    sy: .04, msx: 0, msy: -.02, explode: 0, fold: 0, roll: 0,     speed: 1,  scan: 0, sky: ['#8fb4d8', '#e6edf4'], ink: '#14294a' },
  camera:  { yaw: -.55, pitch: .06, tilt: 0,    dist: 5.4,  look: [0, -.1, 1.4], sx: .27, sy: 0,    msx: 0, msy: -.12,  explode: 0, fold: 0, roll: 0,     speed: .5, scan: 0, sky: ['#a9c8e4', '#f4efe6'], ink: '#14294a' },
  gimbal:  { yaw: .12,  pitch: .02, tilt: 0,    dist: 7.2,  look: [0, -.1, 1],  sx: -.25, sy: 0,    msx: 0, msy: -.12,  explode: 0, fold: 0, roll: 3.93,  speed: .8, scan: 0, sky: ['#e9995f', '#ffdfb0'], ink: '#241a30' },
  night:   { yaw: .75,  pitch: .2,  tilt: -.06, dist: 9.5,  look: [0, 0, 0],    sx: .22,  sy: 0,    msx: 0, msy: -.1,  explode: 0, fold: 0, roll: 0,     speed: 1,  scan: 1, sky: ['#050c1c', '#1b2f55'], ink: '#e6edf4' },
  explode: { yaw: -.95, pitch: .34, tilt: 0,    dist: 13.5, look: [0, .1, 0],   sx: 0,    sy: .1,  msx: 0, msy: .02, explode: 1, fold: 0, roll: 0,     speed: 0,  scan: 0, sky: ['#0d1a33', '#2b4672'], ink: '#e6edf4' },
  fold:    { yaw: -.6,  pitch: .42, tilt: 0,    dist: 7.6,  look: [0, 0, 0],    sx: -.16, sy: 0,    msx: 0, msy: -.1,  explode: 0, fold: 1, roll: 0,     speed: 0,  scan: 0, sky: ['#b7c6d8', '#f1d9c4'], ink: '#14294a' },
  end:     { yaw: -.25, pitch: .1,  tilt: .08,  dist: 12,   look: [0, 0, 0],    sx: 0,    sy: -.18, msx: 0, msy: -.18, explode: 0, fold: 0, roll: 0,     speed: 1,  scan: 0, sky: ['#4f86bd', '#dce8f3'], ink: '#0e1d36' },
};

const canvas = document.getElementById('scene');
const sections = [...document.querySelectorAll('[data-scene]')];
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
} catch (err) {
  document.getElementById('nogl').hidden = false;
}

const lerp = THREE.MathUtils.lerp;
const colorA = new THREE.Color(), colorB = new THREE.Color();
const mixColor = (a, b, t) => '#' + colorA.set(a).lerp(colorB.set(b), t).getHexString();

// Each section holds its scene through the middle, then blends into the next.
function stateAt(scrollY) {
  const marks = [];
  for (const s of sections) {
    const spare = Math.max(0, s.offsetHeight - innerHeight);
    const top = s.offsetTop;
    const name = s.dataset.scene;
    const lead = name === 'hero' ? 0 : spare * .12;
    marks.push({ at: top + lead, name, end: top + (name === 'hero' ? 0 : spare * .95) });
  }
  let i = 0;
  while (i < marks.length - 1 && scrollY >= marks[i + 1].at) i++;
  const a = marks[i], b = marks[i + 1];
  const from = SCENES[a.name], to = b ? SCENES[b.name] : from;
  const t = b ? THREE.MathUtils.smoothstep(scrollY, a.end, b.at) : 0;
  // progress through the current section, used by the gimbal roll
  const hold = THREE.MathUtils.clamp((scrollY - a.at) / Math.max(1, a.end - a.at), 0, 1);

  const out = {};
  for (const k in from) {
    if (k === 'sky') out.sky = from.sky.map((c, n) => mixColor(c, to.sky[n], t));
    else if (k === 'ink') out.ink = t < .5 ? from.ink : to.ink;
    else if (k === 'look') out.look = from.look.map((v, n) => lerp(v, to.look[n], t));
    else out[k] = lerp(from[k], to[k], t);
  }
  if (a.name === 'gimbal') out.roll = lerp(Math.sin(hold * Math.PI) * from.roll, to.roll, t);
  else if (b && b.name === 'gimbal') out.roll = from.roll;
  return out;
}

function paint(s) {
  const css = document.documentElement.style;
  css.setProperty('--sky-top', s.sky[0]);
  css.setProperty('--sky-bottom', s.sky[1]);
  css.setProperty('--ink', s.ink);
}

if (!renderer) {
  addEventListener('scroll', () => paint(stateAt(scrollY)), { passive: true });
} else {
  await document.fonts.load('700 40px Archivo').catch(() => {});
  start();
}

function start() {
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), .04).texture;
  scene.environmentIntensity = .75;
  const sun = new THREE.DirectionalLight(0xffffff, 1.8);
  sun.position.set(4, 7, 5);
  const rim = new THREE.DirectionalLight(0x9cc4ff, 1.4);
  rim.position.set(-6, 2, -5);
  scene.add(sun, rim);

  const camera = new THREE.PerspectiveCamera(32, 1, .1, 100);
  const drone = createDrone();
  const holder = new THREE.Group();
  holder.add(drone.root);
  scene.add(holder);

  // LiDAR sweep rings in front of the nose
  const rings = [0, 1, 2].map(() => {
    const ring = new THREE.Mesh(new THREE.RingGeometry(.98, 1, 64, 1, Math.PI * .2, Math.PI * .6),
      new THREE.MeshBasicMaterial({ color: 0x6fe0ff, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0, .33, 1.1);
    drone.root.add(ring);
    return ring;
  });

  const labels = [...document.querySelectorAll('#labels span')];
  const size = new THREE.Vector2();
  const point = new THREE.Vector3();

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(w, h, false);
    size.set(w, h);
  }
  addEventListener('resize', resize);
  resize();

  let shown = scrollY, last = performance.now(), time = 0;

  renderer.setAnimationLoop(now => {
    const dt = Math.min(.05, (now - last) / 1000);
    last = now;
    const calm = reduced.matches;
    if (!calm) time += dt;
    shown = calm ? scrollY : lerp(shown, scrollY, 1 - Math.exp(-dt * 9));

    const s = stateAt(shown);
    paint(s);

    const narrow = size.x <= 800;
    const aspect = size.x / size.y;
    camera.aspect = aspect;
    // keep the whole drone in frame on tall screens
    const fit = Math.max(1, 1.25 / aspect);
    const dist = s.dist * fit;
    const [lx, ly, lz] = s.look;
    // the look target is in drone space, so it follows the drone's turn
    point.set(lx, ly, lz).applyEuler(holder.rotation);
    camera.position.set(point.x, point.y + Math.sin(s.pitch) * dist, point.z + Math.cos(s.pitch) * dist);
    camera.lookAt(point);
    camera.setViewOffset(size.x, size.y,
      -(narrow ? s.msx : s.sx) * size.x, -(narrow ? s.msy : s.sy) * size.y, size.x, size.y);

    holder.rotation.set(s.tilt, s.yaw, 0);
    holder.position.y = calm ? 0 : Math.sin(time * 1.6) * .06 * s.speed;
    drone.update(s, calm ? 0 : dt);

    rings.forEach((ring, i) => {
      const p = (time * .45 + i / 3) % 1;
      ring.visible = s.scan > .02;
      ring.scale.setScalar(.4 + p * 2.6);
      ring.material.opacity = (1 - p) * s.scan * .8;
    });

    renderer.render(scene, camera);

    const alpha = THREE.MathUtils.smoothstep(s.explode, .75, 1);
    for (const el of labels) {
      drone.anchors[el.dataset.part].getWorldPosition(point).project(camera);
      const half = el.offsetWidth / 2;
      const x = THREE.MathUtils.clamp((point.x + 1) / 2 * size.x, half + 8, size.x - half - 8);
      const y = (1 - point.y) / 2 * size.y;
      el.style.opacity = alpha;
      el.style.transform = `translate(${x - half}px, ${y - 44}px)`;
    }
  });
}
