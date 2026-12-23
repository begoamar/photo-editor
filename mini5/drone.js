// Procedural model of the Mini 5 Pro. +z is the nose, +y is up.
import * as THREE from 'three';
import { RoundedBoxGeometry } from './vendor/RoundedBoxGeometry.js';

const grain = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d'), img = g.createImageData(256, 256);
  for (let i = 0; i < img.data.length; i += 4) {
    img.data[i] = img.data[i + 1] = img.data[i + 2] = 110 + Math.random() * 90;
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(6, 6);
  return t;
})();

const std = (color, roughness = .5, metalness = .1, extra = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
const plastic = color => std(color, .62, .12, { bumpMap: grain, bumpScale: .5 });

const M = {
  shell: plastic(0x767a80),
  shell2: plastic(0x5d6167),
  seam: std(0x2b2d31, .7),
  dark: plastic(0x222428),
  black: std(0x0d0e10, .42, .25),
  metal: std(0x9a9ea6, .3, .9),
  glass: new THREE.MeshPhysicalMaterial({ color: 0x07101a, roughness: .04, metalness: .7, clearcoat: 1 }),
  lens: new THREE.MeshPhysicalMaterial({ color: 0x0d6b4c, roughness: .03, metalness: .8, clearcoat: 1, iridescence: .7 }),
  orange: std(0xff7a1a, .45, .1),
  pcb: std(0x12463a, .55, .3),
  chip: std(0x15171a, .3, .6),
};
function mesh(geo, mat, parent, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}
const box = (w, h, d, r, mat, parent, x, y, z) =>
  mesh(new RoundedBoxGeometry(w, h, d, 4, Math.min(r, w / 2, h / 2, d / 2) * .99), mat, parent, x, y, z);
const cyl = (r1, r2, h, mat, parent, x, y, z) =>
  mesh(new THREE.CylinderGeometry(r1, r2, h, 32), mat, parent, x, y, z);

function decal(text, w, h, color = '#f2f4f7') {
  const c = document.createElement('canvas');
  c.width = 512; c.height = Math.round(512 * h / w);
  const g = c.getContext('2d');
  g.fillStyle = color;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  let size = c.height * .8;
  g.font = `700 ${size}px Archivo, Arial, sans-serif`;
  size *= Math.min(1, 490 / g.measureText(text).width);
  g.font = `700 ${size}px Archivo, Arial, sans-serif`;
  g.fillText(text, 256, c.height / 2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
}

// A smooth skin through superellipse cross-sections along z.
// Each section is [z, width, height above y, height below y, y, squareness].
function loft(sections, segments = 56) {
  const curve = new THREE.CatmullRomCurve3(sections.map(s => new THREE.Vector3(s[1], s[2], s[3])), false, 'centripetal');
  const steps = (sections.length - 1) * 8;
  const pos = [], uv = [], idx = [], rings = [];
  for (let i = 0; i <= steps; i++) {
    const f = i / 8, k = Math.min(sections.length - 2, Math.floor(f)), t = f - k;
    const a = sections[k], b = sections[k + 1];
    const size = curve.getPoint(i / steps);
    const z = THREE.MathUtils.lerp(a[0], b[0], t), y = THREE.MathUtils.lerp(a[4], b[4], t);
    const e = 2 / THREE.MathUtils.lerp(a[5], b[5], t);
    const ring = [];
    for (let j = 0; j < segments; j++) {
      const c = Math.cos(j / segments * Math.PI * 2), n = Math.sin(j / segments * Math.PI * 2);
      ring.push([
        Math.sign(c) * Math.abs(c) ** e * size.x / 2,
        y + Math.sign(n) * Math.abs(n) ** e * Math.max(0, n > 0 ? size.y : size.z),
        z,
      ]);
    }
    rings.push(ring);
  }
  const push = p => { pos.push(...p); uv.push(p[0] + p[1], p[2]); return pos.length / 3 - 1; };
  rings.forEach(r => r.forEach(push));
  for (let i = 0; i < steps; i++) for (let j = 0; j < segments; j++) {
    const a = i * segments + j, b = i * segments + (j + 1) % segments;
    idx.push(a, b, a + segments, b, b + segments, a + segments);
  }
  for (const [ring, front] of [[rings[0], false], [rings[steps], true]]) {
    const c = push([0, ring[0][1], ring[0][2]]);
    const ids = ring.map(push);
    ids.forEach((id, j) => {
      const next = ids[(j + 1) % segments];
      front ? idx.push(c, id, next) : idx.push(c, next, id);
    });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

const lathe = (points, mat, parent, x, y, z) =>
  mesh(new THREE.LatheGeometry(points.map(([r, h]) => new THREE.Vector2(r, h)), 40), mat, parent, x, y, z);

function roundRect(w, h, r, path = new THREE.Shape()) {
  const x = -w / 2, y = -h / 2;
  path.moveTo(x + r, y);
  path.lineTo(x + w - r, y); path.quadraticCurveTo(x + w, y, x + w, y + r);
  path.lineTo(x + w, y + h - r); path.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  path.lineTo(x + r, y + h); path.quadraticCurveTo(x, y + h, x, y + h - r);
  path.lineTo(x, y + r); path.quadraticCurveTo(x, y, x + r, y);
  return path;
}

const extrude = (shape, depth, bevel = .015) => new THREE.ExtrudeGeometry(shape, {
  depth, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 16,
});

// One blade, pointing along +x from the hub.
function bladeGeometry(from, to) {
  const half = x => {
    const t = x / 1.18;
    return .03 + .1 * Math.sin(Math.PI * Math.min(1, t * .9 + .07)) * (1 - t * .5);
  };
  const shape = new THREE.Shape();
  const n = 18;
  for (let i = 0; i <= n; i++) { const x = from + (to - from) * i / n; i ? shape.lineTo(x, half(x)) : shape.moveTo(x, half(x)); }
  for (let i = n; i >= 0; i--) { const x = from + (to - from) * i / n; shape.lineTo(x, -half(x) * .65); }
  const g = new THREE.ExtrudeGeometry(shape, { depth: .01, bevelEnabled: false });
  g.rotateX(-Math.PI / 2);
  // washout: steep at the root, flat at the tip
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const twist = .3 * (1 - p.getX(i) / 1.18) + .05;
    p.setY(i, p.getY(i) - p.getZ(i) * Math.sin(twist));
  }
  g.computeVertexNormals();
  return g;
}

function propeller() {
  const group = new THREE.Group();
  const bladeGeo = bladeGeometry(.08, 1.05), tipGeo = bladeGeometry(1.05, 1.18);
  const blades = [0, 1].map(i => {
    const b = new THREE.Group();
    mesh(bladeGeo, M.black, b);
    mesh(tipGeo, M.orange, b);
    box(.2, .045, .11, .02, M.dark, b, .13, 0, 0);
    cyl(.028, .028, .02, M.metal, b, .15, .03, 0);
    b.rotation.y = i * Math.PI;
    group.add(b);
    return b;
  });
  lathe([[0, -.05], [.1, -.05], [.11, 0], [.085, .045], [.03, .065], [0, .065]], M.dark, group, 0, 0, 0);
  const disc = mesh(new THREE.CircleGeometry(1.18, 48),
    new THREE.MeshBasicMaterial({ color: 0x30343b, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }), group);
  disc.rotation.x = -Math.PI / 2;
  return { group, blades, disc };
}

function arm(side, front) {
  const hinge = new THREE.Vector3(side * .64, front ? .1 : -.1, front ? .55 : -.8);
  const tip = new THREE.Vector3(side * (front ? 2.2 : 1.95), front ? .2 : .05, front ? 1.3 : -1.9);
  const dx = tip.x - hinge.x, dz = tip.z - hinge.z;
  const len = Math.hypot(dx, dz);
  const open = Math.atan2(-dz, dx);
  let folded = front ? Math.PI / 2 : -Math.PI / 2;
  while (folded - open > Math.PI) folded -= Math.PI * 2;
  while (open - folded > Math.PI) folded += Math.PI * 2;

  const group = new THREE.Group();
  group.position.copy(hinge);
  lathe([[0, -.15], [.12, -.15], [.14, -.12], [.14, .12], [.12, .15], [0, .15]], M.dark, group, 0, 0, 0);
  cyl(.05, .05, .32, M.metal, group, 0, 0, 0);
  const rise = tip.y - hinge.y;
  const beam = mesh(loft([
    [0, .25, .09, .09, 0, 3], [.25, .2, .08, .075, 0, 3.5], [len * .65, .15, .06, .06, rise * .45, 3.5],
    [len - .14, .17, .065, .07, rise * .85, 3], [len, .28, .08, .09, rise - .03, 2.5],
  ]), M.shell, group);
  beam.rotation.y = Math.PI / 2;

  const motor = new THREE.Group();
  motor.position.set(len, rise, 0);
  group.add(motor);
  lathe([[0, -.15], [.17, -.15], [.215, -.1], [.215, .04], [.19, .07], [0, .07]], M.shell2, motor, 0, 0, 0);
  lathe([[.17, .07], [.185, .09], [.185, .22], [.165, .25], [.06, .25], [0, .25]], M.black, motor, 0, 0, 0);
  cyl(.187, .187, .02, M.metal, motor, 0, .11, 0);
  if (front) {
    const fin = new THREE.Shape();
    fin.moveTo(-.16, 0); fin.lineTo(.13, 0); fin.lineTo(.07, -.62);
    fin.quadraticCurveTo(.06, -.69, -.01, -.68); fin.lineTo(-.05, -.64); fin.lineTo(-.07, -.3);
    fin.quadraticCurveTo(-.08, -.16, -.16, -.1);
    mesh(extrude(fin, .09, .025), M.shell, motor, 0, -.08, -.045);
    box(.09, .025, .1, .01, M.dark, motor, .02, -.77, 0);
  }
  const prop = propeller();
  prop.group.position.y = .31;
  motor.add(prop.group);

  if (front) {
    const out = Math.sign(Math.cos(open));
    const name = decal('MINI 5 PRO', .8, .095);
    name.position.set(len * .53, rise * .36 + .002, out * .094);
    name.rotation.set(0, out > 0 ? 0 : Math.PI, out * Math.atan2(rise * .7, len));
    group.add(name);
  }
  return { group, motor, prop, open, folded, side, front };
}

export function createDrone() {
  const root = new THREE.Group();

  // lower hull
  const hull = new THREE.Group(); root.add(hull);
  mesh(loft([
    [-1.28, .7, .01, .14, 0, 3], [-1.0, 1.08, .01, .3, 0, 3.6], [0, 1.22, .01, .34, 0, 3.6],
    [.7, 1.12, .01, .3, 0, 3.4], [1.08, .8, .01, .14, .02, 3],
  ]), M.shell2, hull);
  box(.82, .06, 1.35, .03, M.dark, hull, 0, -.33, -.2);
  for (let i = 0; i < 5; i++) box(.5, .012, .035, .005, M.black, hull, 0, -.365, -.55 + i * .09);
  [-.24, .24].forEach(x => [-.82, .32].forEach(z => {
    mesh(new THREE.TorusGeometry(.085, .022, 12, 32), M.black, hull, x, -.34, z).rotation.x = Math.PI / 2;
    mesh(new THREE.SphereGeometry(.07, 24, 12), M.glass, hull, x, -.33, z);
  }));

  // inner board, visible when the shell lifts
  const board = new THREE.Group(); root.add(board);
  box(.9, .04, 1.5, .02, M.pcb, board, 0, .02, 0);
  box(.34, .07, .34, .02, M.chip, board, 0, .065, .25);
  box(.24, .02, .24, .01, M.metal, board, 0, .105, .25);
  [[-.3, -.25], [.28, -.35], [-.2, .55], [.3, .52], [0, -.6]].forEach(([x, z]) =>
    box(.18, .05, .2, .01, M.chip, board, x, .06, z));
  [-.36, .36].forEach(x => box(.025, .03, 1.3, .01, M.orange, board, x, .05, 0));

  // upper shell and obstacle sensors
  const shell = new THREE.Group(); root.add(shell);
  mesh(loft([
    [-.85, .98, .3, .01, .015, 3.2], [-.3, 1.18, .36, .01, .015, 3.4], [.45, 1.16, .34, .01, .015, 3.2],
    [.92, 1.0, .27, .01, .015, 3], [1.13, .7, .13, .01, .015, 2.6],
  ]), M.shell, shell);
  // raised spine that runs back into the battery
  mesh(loft([
    [-.84, .76, .09, .02, .3, 4], [-.3, .72, .1, .02, .34, 4], [.2, .58, .07, .02, .34, 4], [.6, .34, .02, .02, .32, 3],
  ]), M.shell, shell);
  [-1, 1].forEach(s => {
    box(.015, .012, 1.0, .004, M.seam, shell, s * .3, .436, -.3);
    for (let i = 0; i < 6; i++) box(.018, .09, .05, .006, M.black, shell, s * .587, .14, -.55 + i * .1);
  });
  const logo = decal('dji', .3, .17, '#2b2d31');
  logo.rotation.x = -Math.PI / 2;
  logo.position.set(0, .447, -.25);
  shell.add(logo);

  const lidar = new THREE.Group(); shell.add(lidar);
  box(.4, .1, .14, .045, M.black, lidar, 0, .245, 1.02);
  box(.28, .045, .02, .01, M.glass, lidar, 0, .245, 1.095);

  // the two "eyes": a fisheye lens and a slim sensor window in one pod
  [-1, 1].forEach(s => {
    const pod = new THREE.Group();
    pod.position.set(s * .46, .29, .93);
    pod.rotation.y = s * .2;
    shell.add(pod);
    mesh(loft([
      [-.42, .2, .09, .09, 0, 2.2], [-.1, .36, .16, .15, 0, 2.6], [.3, .37, .17, .16, 0, 2.6], [.36, .33, .15, .14, 0, 2.4],
    ]), M.shell, pod);
    mesh(new THREE.TorusGeometry(.105, .028, 16, 40), M.black, pod, s * .035, 0, .362);
    cyl(.105, .105, .02, M.black, pod, s * .035, 0, .355).rotation.x = Math.PI / 2;
    const eye = mesh(new THREE.SphereGeometry(.082, 32, 16), M.glass, pod, s * .035, 0, .35);
    eye.scale.z = .65;
    box(.06, .15, .02, .009, M.glass, pod, -s * .125, 0, .362);
  });

  // battery: closes the tail of the body
  const battery = new THREE.Group(); root.add(battery);
  mesh(loft([
    [-1.55, .72, .2, .13, .09, 4], [-1.4, .9, .3, .2, .06, 4.5], [-.87, .94, .33, .22, .05, 4],
  ]), M.shell2, battery);
  box(.62, .24, .03, .015, M.dark, battery, 0, .06, -1.56);
  [-.48, .48].forEach(x => box(.03, .14, .26, .012, M.dark, battery, x, .1, -1.18));
  for (let i = 0; i < 4; i++) {
    mesh(new THREE.SphereGeometry(.02, 12, 8),
      new THREE.MeshBasicMaterial({ color: 0x7dffb0 }), battery, -.12 + i * .08, .08, -1.578);
  }

  // gimbal: yoke stays level, camera rolls around the lens axis
  const gimbal = new THREE.Group(); root.add(gimbal);
  gimbal.position.set(0, -.2, 1.5);
  lathe([[0, -.05], [.17, -.05], [.19, -.02], [.19, .05], [0, .05]], M.dark, gimbal, 0, .3, -.34);
  const yoke = new THREE.CatmullRomCurve3([
    [0, .28, -.34], [.22, .24, -.36], [.45, .12, -.3], [.5, 0, -.12], [.47, 0, .02],
  ].map(p => new THREE.Vector3(...p)));
  mesh(new THREE.TubeGeometry(yoke, 40, .055, 12), M.dark, gimbal);
  const roll = new THREE.Group(); gimbal.add(roll);
  [-1, 1].forEach(s => {
    const hub = lathe([[0, -.08], [.13, -.08], [.16, -.05], [.16, .05], [.13, .08], [0, .08]], M.dark, roll, s * .4, 0, .02);
    hub.rotation.z = Math.PI / 2;
    cyl(.095, .095, .02, M.black, roll, s * .488, 0, .02).rotation.z = Math.PI / 2;
  });
  mesh(extrude(roundRect(.56, .48, .11), .46, .04), M.black, roll, 0, 0, -.17);
  for (let i = 0; i < 6; i++) [-1, 1].forEach(s =>
    box(.025, .34, .024, .006, M.dark, roll, s * .322, 0, -.15 + i * .055));
  // recessed front: a hood around the glass
  const hood = roundRect(.64, .55, .13);
  hood.holes.push(roundRect(.43, .38, .09, new THREE.Path()));
  mesh(extrude(hood, .12, .018), M.dark, roll, 0, 0, .3);
  box(.44, .39, .03, .01, M.black, roll, 0, 0, .315);
  [[.165, .022, M.black], [.128, .014, M.metal], [.095, .012, M.black]].forEach(([r, t, m], i) =>
    mesh(new THREE.TorusGeometry(r, t, 16, 48), m, roll, .015, 0, .345 + i * .008));
  cyl(.16, .16, .02, M.glass, roll, .015, 0, .33).rotation.x = Math.PI / 2;
  const glass = mesh(new THREE.SphereGeometry(.09, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), M.lens, roll, .015, 0, .348);
  glass.rotation.x = Math.PI / 2;
  glass.scale.y = .5;
  const inch = decal('1-INCH', .24, .055);
  inch.position.set(0, -.232, .442);
  const spec = decal('24  F1.8', .22, .05);
  spec.position.set(-.266, 0, .442);
  spec.rotation.z = Math.PI / 2;
  roll.add(inch, spec);

  const arms = [arm(1, true), arm(-1, true), arm(1, false), arm(-1, false)];
  arms.forEach(a => root.add(a.group));

  const anchors = {
    prop: arms[1].prop.group,
    camera: roll,
    battery: battery.children[0],
    lidar: lidar.children[0],
  };

  let spin = 0;
  function update({ explode: e, fold: f, roll: r, speed }, dt) {
    spin += dt * speed * 38;
    shell.position.y = e * .95;
    board.position.y = e * .42;
    hull.position.y = -e * .15;
    battery.position.set(0, e * .1, -e * 1.0);
    gimbal.position.set(0, -.2 - e * .3, 1.5 + e * .9);
    roll.rotation.z = r;
    for (const a of arms) {
      // front arms fold first, rear arms tuck in after
      const k = THREE.MathUtils.smoothstep(f, a.front ? 0 : .25, a.front ? .75 : 1);
      a.group.rotation.y = THREE.MathUtils.lerp(a.open, a.folded, k);
      a.group.position.x = a.side * (.64 + e * .35 + k * (a.front ? .1 : .02));
      a.motor.children.forEach(c => { if (c === a.prop.group) c.position.y = .31 + e * .6; });
      // folded blades lie back along the arm
      const fk = THREE.MathUtils.smoothstep(f, 0, .5);
      const spinY = spin * (a.side * (a.front ? 1 : -1)) + (a.front ? .5 : -.4);
      a.prop.group.rotation.y = THREE.MathUtils.lerp(spinY, Math.PI, fk);
      a.prop.blades[0].rotation.y = THREE.MathUtils.lerp(0, .06, fk);
      a.prop.blades[1].rotation.y = THREE.MathUtils.lerp(Math.PI, -.06, fk);
      a.prop.disc.material.opacity = speed * .16;
    }
  }

  return { root, update, anchors };
}
