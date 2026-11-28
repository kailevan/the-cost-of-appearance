// Option T: a white gallery tunnel that runs on and on, bending gently to the right.
// The reader walks down it as they scroll: pieces hang or stand on both walls, the walker
// turns their head to each one and steps in for the close-ups.
//
// Tunnel coordinates: u = distance walked along the centre line (metres), lat = sideways
// offset (+ = right, towards the inner wall), y = height. The centre line starts at the
// origin heading -z and bends right around a circle of radius R.
import * as THREE from 'three';

export const R = 45;          // radius of the bend: a slight, steady curve
export const HW = 2.2;        // half the tunnel's width
export const HT = 3.3;        // ceiling height
const U0 = -20, U1 = 140;     // built far past both ends, so it never ends in view

const center = new THREE.Vector3(R, 0, 0);
export function frameAt(u) {
  const th = u / R;
  return {
    p: new THREE.Vector3(R - R * Math.cos(th), 0, -R * Math.sin(th)),
    t: new THREE.Vector3(Math.sin(th), 0, -Math.cos(th)),   // walking direction
    n: new THREE.Vector3(Math.cos(th), 0, Math.sin(th)),    // to the right
    yaw: th,                                                 // yaw of t, as atan2(x, -z)
  };
}
export function worldAt(u, lat, y) {
  const f = frameAt(u);
  return f.p.addScaledVector(f.n, lat).setY(y);
}
export function tunnelCoords(pos) {
  const vx = pos.x - center.x, vz = pos.z - center.z;
  const th = Math.atan2(-vz, -vx);
  return { u: th * R, lat: R - Math.hypot(vx, vz), y: pos.y, yaw0: th };
}

// ---------- The tunnel itself ----------
// Unlit white with a little shading baked into the vertices, so it reads as a flat page
// at first glance. Two looks to compare: 'soft' (barely there) and 'clear' (visible edges).
const LOOKS = {
  soft: { floor: 0.992, wallR: 0.962, wallL: 0.952, ceil: 0.975, ao: 0.045, aoR: 0.22, lines: null, fog: [7, 34] },
  clear: { floor: 0.975, wallR: 0.93, wallL: 0.91, ceil: 0.95, ao: 0.07, aoR: 0.35, crease: 0.07, lines: null, fog: [10, 52] },
};
const lin = (v) => new THREE.Color().setRGB(v, v, v, THREE.SRGBColorSpace).r;

function buildLook(look) {
  // the cross-section, walked round once: left wall down, floor, right wall up, ceiling
  const sides = [
    { a: [-HW, HT], b: [-HW, 0], base: look.wallL },
    { a: [-HW, 0], b: [HW, 0], base: look.floor },
    { a: [HW, 0], b: [HW, HT], base: look.wallR },
    { a: [HW, HT], b: [-HW, HT], base: look.ceil },
  ];
  const prof = [];   // [lat, y, shade, sideIndex]
  sides.forEach((s, k) => {
    const L = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]);
    // dense near both corners (for the soft corner shading), sparse in the middle
    const ts = [0, 0.002, 0.006, 0.02, 0.05, 0.1, 0.18, 0.3, 0.5, 0.7, 0.82, 0.9, 0.95, 0.98, 0.994, 0.998, 1].map((x) => x);
    ts.forEach((t) => {
      const d = Math.min(t, 1 - t) * L;
      // a broad soft shadow into each corner, plus (clear look) a crisp crease right at it
      const shade = s.base * (1 - look.ao * Math.exp(-d / look.aoR) - (look.crease || 0) * Math.exp(-d / 0.012));
      prof.push([s.a[0] + (s.b[0] - s.a[0]) * t, s.a[1] + (s.b[1] - s.a[1]) * t, shade, k]);
    });
  });
  const step = 0.5, nu = Math.ceil((U1 - U0) / step) + 1, np = prof.length;
  const pos = new Float32Array(nu * np * 3), col = new Float32Array(nu * np * 3), idx = [];
  for (let i = 0; i < nu; i++) {
    const f = frameAt(U0 + i * step);
    for (let j = 0; j < np; j++) {
      const [lat, y, shade] = prof[j], o = (i * np + j) * 3;
      pos[o] = f.p.x + f.n.x * lat; pos[o + 1] = y; pos[o + 2] = f.p.z + f.n.z * lat;
      col[o] = col[o + 1] = col[o + 2] = lin(shade);
    }
  }
  for (let i = 0; i < nu - 1; i++) for (let j = 0; j < np - 1; j++) {
    if (prof[j][3] !== prof[j + 1][3]) continue;   // corners are split, so each face keeps its own tone
    const a = i * np + j, b = a + 1, c = a + np, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setIndex(idx);
  const m = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 });
  const group = new THREE.Group();
  const mesh = new THREE.Mesh(g, m);
  mesh.name = 'tunnel';
  group.add(mesh);

  if (look.lines) {
    // the four long edges, drawn as hairlines
    const lm = new THREE.LineBasicMaterial({ color: new THREE.Color().setRGB(look.lines, look.lines, look.lines, THREE.SRGBColorSpace) });
    for (const [lat, y] of [[-HW, 0], [HW, 0], [-HW, HT], [HW, HT]]) {
      const pts = [];
      for (let u = U0; u <= U1; u += 1) pts.push(worldAt(u, lat * 0.999, y === 0 ? 0.002 : y - 0.002));
      group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), lm));
    }
  }
  group.userData.fog = look.fog;
  return group;
}

export function buildTunnel(scene, initial = 'soft') {
  const looks = { soft: buildLook(LOOKS.soft), clear: buildLook(LOOKS.clear) };
  Object.values(looks).forEach((g) => scene.add(g));
  scene.fog = new THREE.Fog(0xffffff, 7, 34);
  function set(name) {
    if (!looks[name]) name = 'soft';
    for (const [k, g] of Object.entries(looks)) g.visible = k === name;
    scene.fog.near = looks[name].userData.fog[0];
    scene.fog.far = looks[name].userData.fog[1];
    return name;
  }
  return { set, current: set(initial) };
}

// ---------- Placing a piece against a wall ----------
// Bounding box of what a piece really occupies (no soft shadows, no ceiling wires).
export function solidBox(root, filter = () => true) {
  const box = new THREE.Box3(), b = new THREE.Box3();
  root.updateWorldMatrix(true, true);
  root.traverse((o) => {
    if (!o.isMesh || o.renderOrder < 0 || /wire/i.test(o.name) || !filter(o)) return;
    if (o.isInstancedMesh) { o.computeBoundingBox(); b.copy(o.boundingBox); }
    else { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); b.copy(o.geometry.boundingBox); }
    b.applyMatrix4(o.matrixWorld);
    box.union(b);
  });
  return box;
}

// Turns the piece so that `viewYaw` (the yaw its framed view looks along) faces straight
// into the wall, then moves it so its back stands `gap` metres off that wall at distance u.
// Returns the matrix applied (so the piece's stop cameras can move with it).
export function placeOnWall(root, { viewYaw, u, side, gap, box }) {
  const f = frameAt(u);
  const into = f.n.clone().multiplyScalar(side);
  const beta = Math.atan2(into.x, -into.z);
  const Rm = new THREE.Matrix4().makeRotationY(viewYaw - beta);
  const b0 = box || solidBox(root);
  let maxA = -Infinity, minB = Infinity, maxB = -Infinity;
  const v = new THREE.Vector3();
  for (let k = 0; k < 8; k++) {
    v.set(k & 1 ? b0.max.x : b0.min.x, k & 2 ? b0.max.y : b0.min.y, k & 4 ? b0.max.z : b0.min.z).applyMatrix4(Rm);
    maxA = Math.max(maxA, v.dot(into));
    const bt = v.dot(f.t); minB = Math.min(minB, bt); maxB = Math.max(maxB, bt);
  }
  const wallA = f.p.dot(into) + HW - gap;
  const T = f.t.clone().multiplyScalar(f.p.dot(f.t) - (minB + maxB) / 2).addScaledVector(into, wallA - maxA);
  const M = new THREE.Matrix4().makeTranslation(T.x, 0, T.z).multiply(Rm);
  root.updateMatrix();
  root.matrix.premultiply(M);
  root.matrix.decompose(root.position, root.quaternion, root.scale);
  root.updateMatrixWorld(true);
  return M;
}
