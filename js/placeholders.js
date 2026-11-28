// Procedural stand-ins, built at real-world size (metres) so camera keyframes stay
// valid when the GLB models replace them. Each builder returns a THREE.Group whose
// origin sits on the floor directly under the object.
import * as THREE from 'three';

const rand = mulberry32(19970612);
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const jitter = (amp) => (rand() * 2 - 1) * amp;

// ---------- Materials ----------
export const MAT = {
  blade: () => new THREE.MeshStandardMaterial({ color: 0xe2e5e8, metalness: 1, roughness: 0.08 }),
  ring: () => new THREE.MeshStandardMaterial({ color: 0xc9ccd0, metalness: 1, roughness: 0.22 }),
  bead: () => new THREE.MeshStandardMaterial({ color: 0x9da4ab, metalness: 0.0, roughness: 0.05, envMapIntensity: 2.2 }),
  disc: () => new THREE.MeshStandardMaterial({ color: 0xd3d6d9, metalness: 1, roughness: 0.3 }),
  acrylic: () => new THREE.MeshStandardMaterial({ color: 0xbfc8ce, metalness: 0, roughness: 0.04, transparent: true, opacity: 0.5, envMapIntensity: 2.4, depthWrite: false }),
  pearl: () => new THREE.MeshPhysicalMaterial({ color: 0xe4ddd2, roughness: 0.16, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.08, iridescence: 0.35, iridescenceIOR: 1.4, iridescenceThicknessRange: [250, 420], envMapIntensity: 1.7 }),
  white: () => new THREE.MeshLambertMaterial({ color: 0xffffff }),
  thread: () => new THREE.LineBasicMaterial({ color: 0xc4c7ca, transparent: true, opacity: 0.55 }),
};

// ---------- Geometry ----------
// Double-edge razor blade, 22 x 43 mm, long axis vertical as it hangs in the dress.
export function bladeGeometry() {
  const w = 0.022, h = 0.043, c = 0.0012, nw = 0.0022, nd = 0.0022;
  const s = new THREE.Shape();
  s.moveTo(-w / 2 + c, -h / 2);
  s.lineTo(-nw, -h / 2); s.lineTo(0, -h / 2 + nd); s.lineTo(nw, -h / 2);
  s.lineTo(w / 2 - c, -h / 2); s.lineTo(w / 2, -h / 2 + c);
  s.lineTo(w / 2, h / 2 - c); s.lineTo(w / 2 - c, h / 2);
  s.lineTo(nw, h / 2); s.lineTo(0, h / 2 - nd); s.lineTo(-nw, h / 2);
  s.lineTo(-w / 2 + c, h / 2); s.lineTo(-w / 2, h / 2 - c);
  s.lineTo(-w / 2, -h / 2 + c); s.closePath();

  // Central slot with round ends (one path, so holes never overlap).
  const sw = 0.0013, sy = 0.0122, cy = 0.0153, r = Math.hypot(sw, cy - sy);
  const slot = new THREE.Path();
  const a0 = Math.atan2(sy - cy, sw);
  slot.moveTo(sw, -sy);
  slot.lineTo(sw, sy);
  slot.absarc(0, cy, r, a0, Math.PI - a0, false);
  slot.lineTo(-sw, -sy);
  slot.absarc(0, -cy, r, Math.PI + a0, Math.PI * 2 - a0, false);
  s.holes.push(slot);
  // The cross-bar of the slot: two small windows either side of centre.
  for (const sgn of [-1, 1]) {
    const p = new THREE.Path();
    const x0 = sgn * 0.0038, x1 = sgn * 0.0074, hy = 0.0007;
    p.moveTo(Math.min(x0, x1), -hy); p.lineTo(Math.max(x0, x1), -hy);
    p.lineTo(Math.max(x0, x1), hy); p.lineTo(Math.min(x0, x1), hy); p.closePath();
    s.holes.push(p);
  }
  const g = new THREE.ExtrudeGeometry(s, {
    depth: 0.00008, bevelEnabled: true, bevelThickness: 0.00005, bevelSize: 0.00035,
    bevelSegments: 1, curveSegments: 10,
  });
  g.translate(0, 0, -0.00004);
  g.computeVertexNormals();
  return g;
}

// Equal arc-length samples on an ellipse (x = a sin t, z = b cos t; t = 0 faces +z).
function ellipseSamples(a, b, spacing, offset = 0) {
  const N = 720, pts = [], len = [0];
  for (let i = 0; i <= N; i++) {
    const t = -Math.PI + (i / N) * Math.PI * 2;
    pts.push([a * Math.sin(t), b * Math.cos(t), t]);
    if (i) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  }
  const total = len[N], count = Math.max(4, Math.round(total / spacing)), out = [];
  for (let k = 0; k < count; k++) {
    const target = ((k + offset) / count) * total;
    let i = 1; while (i < N && len[i] < target) i++;
    const f = (target - len[i - 1]) / (len[i] - len[i - 1] || 1);
    const t = pts[i - 1][2] + (pts[i][2] - pts[i - 1][2]) * f;
    const x = a * Math.sin(t), z = b * Math.cos(t);
    const n = new THREE.Vector3(Math.sin(t) / a, 0, Math.cos(t) / b).normalize();
    out.push({ x, z, t, n });
  }
  return out;
}

class Instancer {
  constructor(geo, mat, max) {
    this.mesh = new THREE.InstancedMesh(geo, mat, max);
    this.mesh.instanceMatrix.setUsage(THREE.StaticDrawUsage);
    this.i = 0; this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion();
    this.e = new THREE.Euler(); this.p = new THREE.Vector3(); this.s = new THREE.Vector3(1, 1, 1);
    this.col = new THREE.Color();
  }
  add(x, y, z, rx, ry, rz, scale = 1, tint = 1) {
    if (this.i >= this.mesh.count) return;
    this.e.set(rx, ry, rz, 'YXZ'); this.q.setFromEuler(this.e);
    this.p.set(x, y, z); this.s.setScalar(scale);
    this.m.compose(this.p, this.q, this.s);
    this.mesh.setMatrixAt(this.i, this.m);
    this.mesh.setColorAt(this.i, this.col.setScalar(tint));
    this.i++;
  }
  done() {
    this.mesh.count = this.i;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    this.mesh.computeBoundingSphere();
    return this.mesh;
  }
}

function threads(group, xs, yTop, z = 0) {
  const pts = [];
  for (const x of xs) pts.push(new THREE.Vector3(x, yTop, z), new THREE.Vector3(x, 6, z));
  group.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), MAT.thread()));
}

// ---------- Nazareth Pacheco, Sem título (1997) ----------
// 129 cm from rod to hem, 39.5 cm wide, 8 cm deep. Crystal bodice on an acrylic rod,
// rows of razor blades below, linked by rings with bead rows between them.
export function pachecoDress() {
  const g = new THREE.Group();
  g.name = 'pacheco-placeholder';
  const ROD_Y = 1.80, HEM_Y = 0.51, BODICE_Y = 1.39;
  const A = 0.19, B = 0.038;

  // Acrylic rod + nylon threads.
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.46, 40), MAT.acrylic());
  rod.rotation.z = Math.PI / 2; rod.position.y = ROD_Y; rod.renderOrder = 2;
  g.add(rod);
  threads(g, [-0.21, 0.21], ROD_Y + 0.021);

  // Bodice beads.
  const beadGeo = new THREE.IcosahedronGeometry(0.0029, 0);
  const beads = new Instancer(beadGeo, MAT.bead(), 9000);
  const neckTop = (x) => {
    const ax = Math.abs(x);
    if (ax < 0.105) return 1.585 + 0.035 * Math.pow(ax / 0.105, 2);
    if (ax < 0.16) return 1.64;
    return 1.56 - (ax - 0.16) * 1.4;
  };
  const windows = [-0.105, -0.035, 0.035, 0.105].map((cx) => ({ cx, cy: 1.468, hx: 0.017, hy: 0.019 }));
  const pitch = 0.0066;
  for (let y = BODICE_Y + 0.004, row = 0; y < 1.66; y += pitch, row++) {
    const bust = Math.exp(-Math.pow((y - 1.49) / 0.06, 2));
    const cols = ellipseSamples(A - 0.006 + bust * 0.006, B + bust * 0.012, pitch, (row % 2) * 0.5);
    for (const c of cols) {
      if (y > neckTop(c.x)) continue;
      if (c.z > 0 && windows.some((w) => Math.abs(c.x - w.cx) < w.hx && Math.abs(y - w.cy) < w.hy)) continue;
      beads.add(c.x + jitter(0.0006), y + jitter(0.0006), c.z, rand() * 3, rand() * 3, 0, 0.85 + rand() * 0.3, 0.9 + rand() * 0.1);
    }
  }
  // Straps: rise from the neckline to the rod, then over it.
  for (const side of [-1, 1]) {
    for (let x = 0.108; x < 0.158; x += pitch) {
      for (const front of [1, -1]) {
        for (let y = 1.64; y < ROD_Y; y += pitch) {
          const k = (y - 1.64) / (ROD_Y - 1.64);
          const z = front * (B + 0.004) * (1 - k) + front * 0.024 * k;
          beads.add(side * x, y, z, rand() * 3, rand() * 3, 0, 0.9, 0.95);
        }
      }
      for (let a = 0; a <= Math.PI; a += pitch / 0.025) {
        beads.add(side * x, ROD_Y + Math.sin(a) * 0.025, Math.cos(a) * 0.025, rand() * 3, rand() * 3, 0, 0.9, 0.95);
      }
    }
  }
  g.add(beads.done());

  // Blades, rings, bead rows.
  const blades = new Instancer(bladeGeometry(), MAT.blade(), 1200);
  const rings = new Instancer(new THREE.TorusGeometry(0.0052, 0.0007, 6, 20), MAT.ring(), 1400);
  const rowBeads = new Instancer(new THREE.IcosahedronGeometry(0.0026, 1), MAT.bead(), 3000);
  const cols = ellipseSamples(A, B, 0.0285);
  const ROW = 0.0625;
  const rows = Math.round((BODICE_Y - HEM_Y) / ROW);
  for (const c of cols) {
    const yaw = Math.atan2(c.n.x, c.n.z);
    const chevron = -0.011 * Math.abs(c.x) / A;
    const out = 0.003;
    for (let r = 0; r < rows; r++) {
      const yTop = BODICE_Y - r * ROW + chevron;
      // ring + beads at the join
      rings.add(c.x + c.n.x * out, yTop - 0.004, c.z + c.n.z * out, 0, yaw + Math.PI / 2, 0, 1, 1);
      for (const s of [-1, 1]) {
        const tx = Math.cos(yaw) * s * 0.0075, tz = -Math.sin(yaw) * s * 0.0075;
        rowBeads.add(c.x + tx + c.n.x * out, yTop - 0.004, c.z + tz + c.n.z * out, rand() * 3, rand() * 3, 0, 0.9, 0.95);
      }
      // blade
      const by = yTop - 0.0105 - 0.0215 + jitter(0.0012);
      blades.add(c.x + c.n.x * (out + 0.001), by, c.z + c.n.z * (out + 0.001),
        jitter(0.07), yaw + jitter(0.16), jitter(0.03), 1, 0.82 + rand() * 0.18);
    }
    // hem ring
    rings.add(c.x + c.n.x * out, BODICE_Y - rows * ROW + chevron - 0.004, c.z + c.n.z * out, 0, yaw + Math.PI / 2, 0, 1, 1);
  }
  g.add(blades.done(), rings.done(), rowBeads.done());
  g.userData.shadow = { radius: 0.34, opacity: 0.16, y: 0 };
  return g;
}

// ---------- Paco Rabanne, metal disc dress (1966) ----------
export function rabanneDress() {
  const g = new THREE.Group();
  g.name = 'rabanne-placeholder';
  const prof = [ // y, half-width
    [0.80, 0.215], [0.98, 0.19], [1.16, 0.158], [1.31, 0.172], [1.44, 0.16],
  ];
  const halfW = (y) => {
    for (let i = 1; i < prof.length; i++) if (y <= prof[i][0]) {
      const f = (y - prof[i - 1][0]) / (prof[i][0] - prof[i - 1][0]);
      return prof[i - 1][1] + (prof[i][1] - prof[i - 1][1]) * (0.5 - 0.5 * Math.cos(Math.PI * f));
    }
    return prof[prof.length - 1][1];
  };
  const discGeo = new THREE.CylinderGeometry(0.0125, 0.0125, 0.0009, 28);
  discGeo.rotateX(Math.PI / 2);
  const discs = new Instancer(discGeo, MAT.disc(), 3000);
  const links = new Instancer(new THREE.TorusGeometry(0.0034, 0.0006, 6, 16), MAT.ring(), 6000);
  const P = 0.031;
  for (let y = 0.81, row = 0; y < 1.45; y += P, row++) {
    const a = halfW(y);
    const cols = ellipseSamples(a, a * 0.68, P, (row % 2) * 0.5);
    for (const c of cols) {
      const ax = Math.abs(c.x);
      if (y > 1.36 && ax < 0.085) continue;          // neckline
      if (y > 1.33 && ax > 0.13) continue;            // armholes
      const yaw = Math.atan2(c.n.x, c.n.z);
      const lean = -0.18 * Math.max(0, (1.1 - y)) ;   // A-line flare
      discs.add(c.x, y + jitter(0.001), c.z, lean + jitter(0.05), yaw + jitter(0.08), jitter(0.06), 1, 0.85 + rand() * 0.15);
      links.add(c.x + c.n.x * 0.0012, y + P / 2, c.z + c.n.z * 0.0012, 0, yaw + Math.PI / 2, 0, 1, 1);
      const tx = Math.cos(yaw) * P * 0.5, tz = -Math.sin(yaw) * P * 0.5;
      links.add(c.x + tx + c.n.x * 0.0012, y, c.z + tz + c.n.z * 0.0012, 0, yaw, Math.PI / 2, 1, 1);
    }
  }
  g.add(discs.done(), links.done());
  threads(g, [-0.11, 0.11], 1.45);
  g.userData.shadow = { radius: 0.36, opacity: 0.11, y: 0 };
  return g;
}

// ---------- Single razor blade on a plinth ----------
export function blade(obj) {
  const g = new THREE.Group();
  const [pw, ph, pd] = obj.plinth;
  g.add(plinth(pw, ph, pd));
  const holder = new THREE.Group();
  holder.position.y = ph + 0.18;
  const b = new THREE.Mesh(bladeGeometry(), MAT.blade());
  b.rotation.z = Math.PI / 2;     // edges horizontal: the way one holds a razor
  holder.add(b);
  holder.userData.spin = obj.spin ?? 0.2;
  g.add(holder);
  g.userData.spinner = holder;
  g.userData.shadow = { radius: 0.3, opacity: 0.1, y: 0 };
  g.userData.topShadow = { y: ph, radius: 0.05, opacity: 0.06 };
  return g;
}

// ---------- Pearl strand on a plinth ----------
export function pearls(obj) {
  const g = new THREE.Group();
  const [pw, ph, pd] = obj.plinth;
  g.add(plinth(pw, ph, pd));
  const pts = [];
  for (let i = 0; i < 24; i++) {
    const t = (i / 24) * Math.PI * 2;
    const r = 1 + 0.16 * Math.sin(3 * t + 0.6) + 0.07 * Math.sin(5 * t);
    pts.push(new THREE.Vector3(Math.cos(t) * 0.088 * r, 0, Math.sin(t) * 0.064 * r));
  }
  const curve = new THREE.CatmullRomCurve3(pts, true, 'centripetal');
  const R = 0.0046, len = curve.getLength(), n = Math.floor(len / (R * 2.08));
  const inst = new Instancer(new THREE.SphereGeometry(1, 28, 20), MAT.pearl(), n);
  for (let i = 0; i < n; i++) {
    const p = curve.getPointAt(i / n);
    const s = R * (0.94 + rand() * 0.1);
    inst.add(p.x, ph + s, p.z, 0, 0, 0, s, 0.96 + rand() * 0.04);
  }
  const strand = inst.done();
  strand.rotation.y = 0.5;
  g.add(strand);
  g.userData.shadow = { radius: 0.32, opacity: 0.1, y: 0 };
  g.userData.topShadow = { y: ph, radius: 0.13, opacity: 0.07, sx: 1.4, sz: 1.0 };
  return g;
}

export function plinth(w, h, d) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), MAT.white());
  m.position.y = h / 2;
  m.name = 'plinth';
  return m;
}

export const BUILDERS = { pachecoDress, rabanneDress, blade, pearls };
