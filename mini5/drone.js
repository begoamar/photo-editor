// Procedural model of the Mini 5 Pro. +z is the nose, +y is up.
import * as THREE from 'three';
import { RoundedBoxGeometry } from './vendor/RoundedBoxGeometry.js';

const std = (color, roughness = .5, metalness = .15) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness });

const M = {
  shell: std(0x7d838b, .52, .25),
  shell2: std(0x666c75, .55, .25),
  dark: std(0x1b1d21, .45, .35),
  black: std(0x0c0d0f, .6, .2),
  glass: std(0x06090c, .06, .9),
  lens: new THREE.MeshPhysicalMaterial({ color: 0x0f7a55, roughness: .05, metalness: .6, clearcoat: 1 }),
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

// One blade, pointing along +x from the hub.
function bladeGeometry(from, to) {
  const half = x => {
    const t = x / 1.12;
    return .035 + .11 * Math.sin(Math.PI * Math.min(1, t * .92 + .08)) * (1 - t * .45);
  };
  const s = new THREE.Shape();
  const n = 14;
  for (let i = 0; i <= n; i++) { const x = from + (to - from) * i / n; i ? s.lineTo(x, half(x)) : s.moveTo(x, half(x)); }
  for (let i = n; i >= 0; i--) { const x = from + (to - from) * i / n; s.lineTo(x, -half(x) * .7); }
  const g = new THREE.ExtrudeGeometry(s, { depth: .012, bevelEnabled: false });
  g.rotateX(-Math.PI / 2);
  return g;
}

function propeller() {
  const group = new THREE.Group();
  const bladeGeo = bladeGeometry(.08, .98), tipGeo = bladeGeometry(.98, 1.12);
  const blades = [0, 1].map(i => {
    const b = new THREE.Group();
    mesh(bladeGeo, M.black, b).rotation.x = .1;
    mesh(tipGeo, M.orange, b).rotation.x = .1;
    b.rotation.y = i * Math.PI;
    group.add(b);
    return b;
  });
  cyl(.09, .09, .09, M.dark, group, 0, 0, 0);
  const disc = mesh(new THREE.CircleGeometry(1.12, 48),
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
  cyl(.13, .13, .26, M.dark, group, 0, 0, 0);
  box(len, .15, .2, .07, M.shell, group, len / 2, 0, 0);

  const motor = new THREE.Group();
  motor.position.set(len, tip.y - hinge.y, 0);
  group.add(motor);
  cyl(.21, .23, .2, M.shell2, motor, 0, -.02, 0);
  cyl(.19, .19, .18, M.dark, motor, 0, .16, 0);
  cyl(.195, .195, .025, M.orange, motor, 0, .075, 0);
  if (front) {
    const leg = box(.13, .62, .17, .05, M.shell, motor, .03, -.4, 0);
    leg.rotation.z = .08;
  }
  const prop = propeller();
  prop.group.position.y = .31;
  motor.add(prop.group);

  if (front) {
    const name = decal('MINI 5 PRO', .85, .13);
    name.position.set(len * .55, .005, side * Math.sign(Math.cos(open)) * .104);
    // face outward and read left to right
    name.rotation.y = side > 0 ? 0 : Math.PI;
    group.add(name);
  }
  return { group, motor, prop, open, folded, side, front };
}

export function createDrone() {
  const root = new THREE.Group();

  // lower hull
  const hull = new THREE.Group(); root.add(hull);
  box(1.3, .34, 2.35, .16, M.shell2, hull, 0, -.12, -.05);
  box(1.0, .12, 1.7, .05, M.dark, hull, 0, -.3, -.15);
  [-.28, .28].forEach(x => {
    cyl(.11, .11, .05, M.glass, hull, x, -.37, -.6);
    cyl(.07, .07, .05, M.glass, hull, x, -.37, .3);
  });

  // inner board, visible when the shell lifts
  const board = new THREE.Group(); root.add(board);
  box(.95, .05, 1.5, .02, M.pcb, board, 0, .06, 0);
  box(.34, .07, .34, .02, M.chip, board, 0, .11, .25);
  [[-.3, -.25], [.28, -.35], [-.2, .55], [.3, .52], [0, -.6]].forEach(([x, z]) =>
    box(.18, .05, .2, .01, M.chip, board, x, .1, z));
  [-.38, .38].forEach(x => box(.03, .04, 1.3, .01, M.orange, board, x, .09, 0));

  // upper shell and obstacle sensors
  const shell = new THREE.Group(); root.add(shell);
  box(1.24, .34, 2.15, .17, M.shell, shell, 0, .17, -.02);
  box(.86, .16, 1.25, .08, M.shell, shell, 0, .36, -.35);
  for (let i = 0; i < 6; i++) box(.07, .02, .3, .01, M.black, shell, -.25 + i * .1, .445, -.7);
  const logo = decal('dji', .3, .17);
  logo.rotation.x = -Math.PI / 2;
  logo.position.set(0, .446, -.15);
  shell.add(logo);

  const lidar = new THREE.Group(); shell.add(lidar);
  box(.52, .13, .2, .06, M.dark, lidar, 0, .33, .99);
  box(.36, .06, .03, .015, M.glass, lidar, 0, .33, 1.095);

  [-1, 1].forEach(s => {
    const pod = new THREE.Group();
    pod.position.set(s * .5, .24, 1.0);
    pod.rotation.y = s * .28;
    shell.add(pod);
    box(.34, .32, .62, .15, M.shell, pod, 0, 0, 0);
    mesh(new THREE.TorusGeometry(.105, .025, 16, 32), M.black, pod, 0, 0, .31);
    mesh(new THREE.SphereGeometry(.095, 32, 16), M.glass, pod, 0, 0, .29);
  });

  // battery
  const battery = new THREE.Group(); root.add(battery);
  box(.92, .4, .7, .09, M.shell2, battery, 0, .02, -1.2);
  box(.8, .3, .04, .02, M.dark, battery, 0, .02, -1.56);
  for (let i = 0; i < 4; i++) {
    const dot = mesh(new THREE.SphereGeometry(.022, 12, 8),
      new THREE.MeshBasicMaterial({ color: 0x7dffb0 }), battery, -.15 + i * .1, .08, -1.585);
    dot.userData.led = true;
  }

  // gimbal: yoke stays level, camera rolls around the lens axis
  const gimbal = new THREE.Group(); root.add(gimbal);
  gimbal.position.set(0, -.2, 1.5);
  box(.5, .1, .3, .04, M.dark, gimbal, 0, .34, -.28);
  box(.12, .34, .14, .05, M.dark, gimbal, 0, .2, -.34);
  const roll = new THREE.Group(); gimbal.add(roll);
  [-1, 1].forEach(s => {
    cyl(.17, .17, .13, M.dark, roll, s * .4, 0, .02).rotation.z = Math.PI / 2;
    cyl(.1, .1, .03, M.black, roll, s * .475, 0, .02).rotation.z = Math.PI / 2;
  });
  box(.64, .54, .52, .12, M.black, roll, 0, 0, .08);
  for (let i = 0; i < 5; i++) box(.66, .025, .25, .01, M.dark, roll, 0, -.14 + i * .07, -.05);
  box(.56, .48, .1, .1, M.dark, roll, 0, 0, .36);
  mesh(new THREE.TorusGeometry(.155, .035, 20, 48), M.black, roll, .02, .03, .415);
  cyl(.15, .15, .02, M.glass, roll, .02, .03, .41).rotation.x = Math.PI / 2;
  const glass = mesh(new THREE.SphereGeometry(.105, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), M.lens, roll, .02, .03, .415);
  glass.rotation.x = Math.PI / 2;
  glass.scale.y = .45;
  const inch = decal('1-INCH', .3, .075);
  inch.position.set(.02, -.185, .413);
  roll.add(inch);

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
