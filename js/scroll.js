// Option B: the essay as a web page that scrolls normally, beside one exhibition room.
// The left page is ordinary scrolling text set in the magazine's type. Behind everything is
// one 3D room holding every piece; the camera pans around it and stops at each piece while
// its text is read. Pieces leave under the left page (a soft paper edge) and each piece only
// becomes visible once the camera heads for the section that introduces it.
//   ?move=a (default): the pieces stand clockwise in essay order; every new piece enters
//                      from the right, returns to the central dress come back from the left.
//   ?move=c          : the original compact room with free, orbiting moves (for comparison).
//   ?move=t          : a white gallery tunnel bending gently right; the reader walks down it
//                      (js/tunnel.js). ?walls=soft|clear picks how visible the tunnel is,
//                      ?bob=0 turns off the walking motion. No paper grain by default.
import * as THREE from 'three';
import { createStage, loadObjects } from './stage.js';
import { buildPath } from './camera-path.js';
import { createFraming } from './framing.js';
import { INDEX, RH_RIGHT, PULL_QUOTE } from './spreads.js';
import { applyPaper } from './paper.js';
import { buildTunnel, placeOnWall, solidBox, frameAt, worldAt, tunnelCoords, HW } from './tunnel.js';
applyPaper();

const Q = new URLSearchParams(location.search);
const MODE = ['c', 't'].includes(Q.get('move')) ? Q.get('move') : 'a';
document.body.classList.add(`move-${MODE}`);
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

const [sectionsData, objectsData] = await Promise.all([
  fetch('data/sections.json').then((r) => r.json()),
  fetch('data/objects.json').then((r) => r.json()),
]);
const sections = sectionsData.sections;
const N = sections.length;
const ALL_IDS = objectsData.objects.map((o) => o.id);

// ---------- Framing ----------
// Plates are in the spread's vw/vh (LAYOUT_SPEC): the right page. The canvas is the whole
// viewport, so the room continues under the left page, which covers it like paper.
const FULL = ['contain', 0.9];
const OVERRIDE = {
  title: { plate: [56, 94, 12, 90] },
  s1: { plate: [57, 93, 12, 88] },
  s2: { plate: [56, 94, 11, 89] },   // the sharper MAM print is taller and narrower: give it the page's full height
  s3: { plate: [54, 96, 10, 92] },
  s4: MODE !== 'c'
    ? { cam: sections.find((s) => s.id === 's4').extra.cam, box: { obj: 'rabanne' }, plate: [58, 92, 12, 88], fit: ['contain', 0.92] }
    : { cam: { pos: [-0.81, 1.0, 6.6], target: [-0.81, 0.98, 0.2], fov: 14 }, plate: [55, 95, 14, 86], fit: ['contain', 0.95], box: { objs: ['rabanne', 'pacheco'] } },
  s5: { fit: ['contain', 0.72] },
  s6: { plate: [56, 94, 12, 86] },
  s8: { plate: [57, 93, 18, 80] },
  s9: { box: { objs: ALL_IDS }, plate: [53, 97, 10, 90], fit: FULL },
  references: { box: { objs: ALL_IDS }, plate: [53, 97, 10, 90], fit: FULL },
};
const secs = sections.map((s) => ({ ...s, ...(OVERRIDE[s.id] || {}), cam: { ...(OVERRIDE[s.id]?.cam || s.cam) } }));
const focusOf = (sec) => (sec.focusIds ? sec.focusIds : sec.box?.objs ? sec.box.objs : sec.box?.obj ? [sec.box.obj] : sec.focus && sec.focus !== 'gallery' ? [sec.focus] : []);

// ---------- Text ----------
const P = (html) => `<p>${html}</p>`;
const kicker = (sec) => {
  const row = INDEX.find((r) => r[0] === sec.id);
  return row ? `<p class="kicker">${row[1]}&ensp;${row[2] === 'Sem título' || row[2] === 'Saia' ? `<em>${row[2]}</em>` : row[2]}</p>` : '';
};
const CAPTION = {
  s1: 'Opposite: 3D reconstruction after Nazareth Pacheco, <em>Sem título</em>, 1997.',
  s2: 'Opposite: Nazareth Pacheco, <em>Sem título</em>, 1997. Crystals, beads, razor blades, nylon and acrylic cylinder, 129 × 39.5 × 8 cm. MAM São Paulo, 1997.061-000. © MAM São Paulo. Photograph: Romulo Fialdini, reproduced from Pereira (2012), fig. 37.',
  s3: 'Opposite: 3D reconstruction after Nazareth Pacheco, <em>Sem título</em>, 1997, bodice and neckline.',
  s4: MODE !== 'c' ? 'Opposite: 3D reconstruction after Paco Rabanne, dress, 1967. Aluminium plates and rings. Rijksmuseum, Amsterdam, BK-2019-13.' : 'Opposite, left: Paco Rabanne, mini dress, 1967. Right: Nazareth Pacheco, <em>Sem título</em>, 1997. Both reconstructions.',
  s9: MODE === 't' ? '' : 'Opposite: every piece in the essay, in one room.',
  s5: 'Opposite: 3D model of a double-edge razor blade, 43 × 22 mm.',
  s6: 'Opposite, front: 3D model of seven knotted pearls, a stand-in for Katinka Kaskeline’s 1999 work, of which no photograph is published. Behind: Peter Skubic, <em>Schmuck unter der Haut</em> (Jewellery under the Skin), 1975, reproduced from den Besten (2011), fig. 97.',
  s7: MODE === 't'
    ? 'Opposite: reconstruction after Nazareth Pacheco, <em>Sem título</em>, 1997, a section of the skirt showing the blade edges.'
    : 'Opposite: 3D reconstruction after Nazareth Pacheco, <em>Sem título</em>, 1997, detail of the blade edges.',
  s8: 'Opposite: Nazareth Pacheco, <em>Saia</em>, 2010. Crystal and scalpel blades, 60 × 60 × 8 cm. Courtesy Galeria Murilo Castro. Image: Artsy.',
};
function blockHTML(sec) {
  const t = sec.html, cap = CAPTION[sec.id] ? `<p class="cap">${CAPTION[sec.id]}</p>` : '';
  switch (sec.id) {
    case 'title':
      return `<h1 class="display">The cost of appearance<span class="dek">Nazareth Pacheco’s razor blade dress.</span></h1>
        <p class="credits">Essay by Kai Levan<br>Culture and Identities, IFM Paris, 2026<br>Reconstruction after Nazareth Pacheco, <em>Sem título</em> (1997)</p>
        <p class="hint">Scroll to read</p>`;
    case 's1': return `${kicker(sec)}<div class="body">${P(t)}</div>${cap}`;   // the v5 intro is too long for the large lead type
    case 's5': return `${kicker(sec)}<p class="pq">‘${PULL_QUOTE}’</p><div class="body">${P(t)}</div>${cap}`;
    case 's6': {
      const i = t.indexOf('p. 125).') + 'p. 125).'.length;
      return `${kicker(sec)}<div class="body">${P(t)}</div>${cap}`;
    }
    case 's9': return `${kicker(sec)}<div class="body">${P(t)}</div>${cap}`;
    case 'references': return `${kicker(sec)}<div class="refs">${sec.items.map(P).join('')}</div>`;
    default: return `${kicker(sec)}<div class="body">${P(t)}</div>${cap}`;
  }
}
const flow = document.getElementById('flow');
const blocks = secs.map((sec) => {
  const el = document.createElement('section');
  el.className = `block block--${sec.id}`;
  el.id = sec.id;
  el.setAttribute('aria-label', sec.label);
  el.innerHTML = blockHTML(sec);
  flow.appendChild(el);
  return el;
});

const indexEl = document.getElementById('index');
indexEl.innerHTML = INDEX.map(([id, n, label]) => `<a href="#${id}">${n}&thinsp;${label}</a>`).join('');
const indexLinks = [...indexEl.querySelectorAll('a')];
if (MODE === 't') {
  indexEl.insertAdjacentHTML('beforeend', '<span class="walls-switch">Walls&ensp;<button type="button" data-w="soft">soft</button>&thinsp;/&thinsp;<button type="button" data-w="clear">clear</button></span>');
}
const rhL = document.getElementById('rh-l'), rhR = document.getElementById('rh-r');
const folioL = document.getElementById('folio-l'), folioR = document.getElementById('folio-r');

// ---------- Stage ----------
const canvas = document.getElementById('stage');
const { renderer, scene, camera } = createStage(canvas);
camera.far = 200;
const gallery = await loadObjects(scene, renderer, objectsData.objects, 'hand');
const { boxFor, frameFor } = createFraming(gallery);
const V = (a) => new THREE.Vector3(...a);

// ---------- The room (option A) ----------
// Standing at the middle of the room facing the dress (north), the pieces follow clockwise
// in the order the essay introduces them. Each piece is turned and placed so that its own
// framed view (the stop's camera) looks out from about two metres from the middle along
// its bearing; the views themselves are unchanged.
const BEARING = { pacheco: 0, photo_mam: 30, rabanne: 58, blade: 88, pearls: 112, photo_saia: 140 };
const PRIMARY = { pacheco: 's3', photo_mam: 's2', rabanne: 's4', blade: 's5', pearls: 's6', photo_saia: 's8' };
const STANDOFF = 3.0;
function arrangeRoom() {
  const D = {};
  for (const id of Object.keys(BEARING)) {
    if (!gallery.byId[id] || !secs.some((s) => s.id === PRIMARY[id])) continue;   // e.g. the Saia photo, cut on 27 Nov
    const stop = secs.find((s) => s.id === PRIMARY[id]);
    const C = V(stop.cam.pos), T = V(stop.cam.target);
    const alpha = Math.atan2(T.x - C.x, -(T.z - C.z));
    const beta = THREE.MathUtils.degToRad(BEARING[id]);
    const R = new THREE.Matrix4().makeRotationY(alpha - beta);
    const c = C.clone().applyMatrix4(R);
    D[id] = new THREE.Matrix4().makeTranslation(STANDOFF * Math.sin(beta) - c.x, 0, -STANDOFF * Math.cos(beta) - c.z).multiply(R);
    const root = gallery.byId[id];
    root.updateMatrix();
    root.matrix.premultiply(D[id]);
    root.matrix.decompose(root.position, root.quaternion, root.scale);
    root.updateMatrixWorld(true);
  }
  // every view of a single piece moves with it
  secs.forEach((s) => {
    const set = focusOf(s);
    if (set.length !== 1 || !D[set[0]]) return;
    const M = D[set[0]];
    s.cam = { ...s.cam, pos: V(s.cam.pos).applyMatrix4(M).toArray(), target: V(s.cam.target).applyMatrix4(M).toArray() };
    if (s.box?.world) {
      const b = new THREE.Box3(V(s.box.world.slice(0, 3)), V(s.box.world.slice(3))).applyMatrix4(M);
      s.box = { world: [...b.min.toArray(), ...b.max.toArray()] };
    }
  });
}
if (MODE === 'a') arrangeRoom();

let SUB6 = null, subTarget = 0, subNow = 0;
// Stop 6: Peter Skubic's real implant photographs (den Besten 2011, fig. 97) hang just behind
// and above the pearl stand-in, facing the stop's camera, so one view frames both.
if (gallery.byId.photo_skubic) {
  const sk = gallery.byId.photo_skubic, s6 = secs.find((s) => s.id === 's6');
  if (MODE === 't' || !s6) sk.visible = false;
  else {
    const pb = boxFor({ obj: 'pearls' }), pc = pb.getCenter(new THREE.Vector3());
    const d = V(s6.cam.target).sub(V(s6.cam.pos)).setY(0).normalize();
    sk.position.set(pc.x + d.x * 0.32, pb.max.y + 0.36, pc.z + d.z * 0.32);
    sk.rotation.set(0, Math.atan2(-d.x, -d.z), 0);
    sk.updateMatrixWorld(true);
    s6.focusIds = ['pearls', 'photo_skubic'];
    // Stop 6 reads in two beats, in the order the paragraph names them: the camera arrives
    // close on the pearls (the original stop-6 view), then, while the text is read, rises to
    // Skubic's photographs. The blend runs on the first part of the hold (see SUB6 in render).
    const pcB = boxFor({ obj: 'photo_skubic' }).getCenter(new THREE.Vector3());
    SUB6 = {
      i: secs.indexOf(s6),
      A: { cam: { ...s6.cam }, box: s6.box, fit: s6.fit },
      B: { cam: { pos: [pcB.x - d.x * 1.6, pcB.y, pcB.z - d.z * 1.6], target: pcB.toArray(), fov: 30 }, box: { obj: 'photo_skubic' }, fit: ['contain', 0.9] },
    };
  }
}

// ---------- The tunnel (option T) ----------
// Pieces alternate between the walls in essay order. The MAM photograph hangs opposite the
// dress, so stops 1-3 turn between the two without walking back. Stop 7 does not return
// to the whole dress: a section of its skirt is mounted on the wall further on.
const EYE = 1.6, WALK_FOV = 60;
let TUN = null;
const MANUAL = {};   // stops with a set walking pose instead of a framed piece
if (MODE === 't') {
  renderer.localClippingEnabled = true;
  TUN = buildTunnel(scene, Q.get('walls') || 'soft');
  const yawOf = (cam) => Math.atan2(cam.target[0] - cam.pos[0], -(cam.target[2] - cam.pos[2]));
  const byStop = (id) => secs.find((s) => s.id === id);

  // the skirt section: a copy of the dress cut to a band by two planes, on a white board
  const src = gallery.byId.pacheco;
  const frag = src.clone(true);
  frag.name = 'fragment';
  const LIFT = 0.42, BAND = [0.74, 1.16];
  frag.traverse((o) => { if (o.isMesh && o.renderOrder < 0) o.visible = false; });   // no floor shadow
  const planes = [new THREE.Plane(new THREE.Vector3(0, 1, 0), -BAND[0]), new THREE.Plane(new THREE.Vector3(0, -1, 0), BAND[1])];
  frag.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    o.material = Array.isArray(o.material) ? o.material.map((m) => m.clone()) : o.material.clone();
    [].concat(o.material).forEach((m) => { m.clippingPlanes = planes; });
  });
  const board = new THREE.Mesh(new THREE.BoxGeometry(0.6, BAND[1] - BAND[0] + 0.16, 0.018), new THREE.MeshLambertMaterial({ color: 0xffffff }));
  board.name = 'frag_board';
  board.position.set(0, (BAND[0] + BAND[1]) / 2, -0.075);
  frag.add(board);
  frag.position.y += LIFT;
  scene.add(frag);
  gallery.byId.fragment = frag;

  const LAYOUT = [   // piece, the stop whose view faces the wall, distance walked, side (+1 right), gap to the wall
    ['pacheco', 's3', 8, +1, 0.32],
    ['photo_mam', 's2', 8, -1, 0.004],
    ['rabanne', 's4', 13.5, +1, 0.34],
    ['blade', 's5', 19, -1, 0.3],
    ['pearls', 's6', 24.5, +1, 0.3],
    ['fragment', 's3', 30, -1, 0.004],
    ['photo_saia', 's8', 36, +1, 0.004],
  ];
  const yaws = Object.fromEntries(LAYOUT.filter(([, stop]) => byStop(stop)).map(([id, stop]) => [id, yawOf(byStop(stop).cam)]));
  const M = {};
  for (const [id, , u, side, gap] of LAYOUT) {
    if (!gallery.byId[id] || !(id in yaws)) continue;
    const root = gallery.byId[id];
    root.updateMatrixWorld(true);
    const before = root.matrixWorld.clone();
    const box = id === 'fragment' ? solidBox(root, (o) => o.name === 'frag_board') : undefined;
    placeOnWall(root, { viewYaw: yaws[id], u, side, gap, box });
    M[id] = root.matrixWorld.clone().multiply(before.clone().invert());
  }
  // the cut planes were given in the dress's own space
  planes.forEach((p) => p.applyMatrix4(frag.matrixWorld));

  const PIECE_OF = { s1: 'pacheco', s2: 'photo_mam', s3: 'pacheco', s4: 'rabanne', s5: 'blade', s6: 'pearls', s7: 'fragment', s8: 'photo_saia' };
  secs.forEach((s) => {
    const id = PIECE_OF[s.id];
    if (!id) return;
    // s7 was framed on the dress at the origin, so its view simply rides on the section's own matrix
    const m = id === 'fragment' ? frag.matrixWorld : M[id];
    s.cam = { ...s.cam, pos: V(s.cam.pos).applyMatrix4(m).toArray(), target: V(s.cam.target).applyMatrix4(m).toArray() };
    if (s.box?.world) {
      const b = new THREE.Box3(V(s.box.world.slice(0, 3)), V(s.box.world.slice(3))).applyMatrix4(m);
      s.box = { world: [...b.min.toArray(), ...b.max.toArray()] };
    }
    // stand at eye height for the wall views, looking slightly down or up at the piece
    if (V(s.cam.pos).distanceTo(V(s.cam.target)) > 1.2) s.cam.pos[1] = 1.55;
  });
  // stop 1 approaches the dress at three-quarters, so the tunnel is still in view around it
  {
    const t = gallery.byId.pacheco, c = solidBox(t).getCenter(new THREE.Vector3());
    const tc = tunnelCoords(c), at = worldAt(6.2, -1.2, 1.55), d = c.clone().sub(at);
    const yaw = Math.atan2(d.x, -d.z), f = frameAt(6.2);
    MANUAL.s1 = { u: 6.2, lat: -1.2, y: 1.55, yawRel: Math.atan2(Math.sin(yaw - f.yaw), Math.cos(yaw - f.yaw)), pitch: Math.atan2(d.y, Math.hypot(d.x, d.z)), fov: 36 };
  }
  MANUAL.title = { u: 0.5, lat: -0.15, y: EYE, yawRel: 0.06, pitch: -0.04, fov: WALK_FOV };
  MANUAL.s9 = { u: 47, lat: 0, y: EYE, yawRel: 0.02, pitch: -0.02, fov: WALK_FOV };
  MANUAL.references = { u: 56, lat: 0, y: EYE, yawRel: 0, pitch: -0.02, fov: WALK_FOV };
}

// The ending: pull back and up until the whole room is in view.
if (MODE !== 't') {
  const all = new THREE.Box3();
  ALL_IDS.forEach((id) => all.union(boxFor({ obj: id })));
  const c = all.getCenter(new THREE.Vector3()), size = all.getSize(new THREE.Vector3());
  const r = Math.max(size.x, size.z);
  // A (27 Nov, Kai: the old overview made every piece tiny): step back only to just behind
  // the middle of the room, on its open side, a little above eye height, so the whole arc
  // of pieces is in view at a readable size. The fit may crop the outermost edges slightly.
  // Aimed by hand (no box fit: from inside the ring the box surrounds the camera).
  const nums = (k, d) => (Q.get(k) ? Q.get(k).split(',').map(Number) : d);
  const cam = MODE === 'a'
    ? { pos: nums('endPos', [2.0, 1.6, 3.5]), target: nums('endTgt', [3.15, 0.95, -3.0]), fov: Number(Q.get('endFov') ?? 62) }
    : { pos: [c.x, 0.75 * r + 1.5, c.z + 0.75 * r + 1.5], target: [c.x, 0.4, c.z], fov: 30 };
  secs.forEach((s) => { if (s.id === 's9' || s.id === 'references') { s.cam = cam; if (MODE === 'a') { s.box = null; s.endView = true; } } });
}

// Each piece appears once the camera heads for the section that introduces it.
const sets = secs.map(focusOf);
const firstStop = {};
ALL_IDS.forEach((id) => { firstStop[id] = sets.findIndex((set) => set.includes(id)); });

let W = 1, H = 1, narrow = false;
let frames = [], anchors = [], holdEnd = [], path = null, views = [];
function measure() {
  narrow = innerWidth <= 900;
  const r = canvas.getBoundingClientRect();
  W = Math.max(1, r.width); H = Math.max(1, r.height);
  renderer.setSize(W, H, false);
  camera.aspect = W / H;
  frames = secs.map((sec) => {
    if (sec.endView) return { fov: sec.cam.fov, off: [narrow ? 0 : -W * 0.25, 0] };   // centred on the right page
    if (!sec.plate || !sec.box) return { fov: sec.cam.fov, off: [0, 0] };
    const p = narrow ? [6, 94, 6, 94] : sec.plate;
    const plate = [p[0] / 100 * W, p[1] / 100 * W, p[2] / 100 * H, p[3] / 100 * H];
    return frameFor(sec.cam, sec.box, plate, sec.fit, W, H);
  });
  if (MODE === 't') measureTunnel();
  path = buildPath(secs.map((s, i) => ({ ...s, via_before: MODE === 'c' ? s.via_before : undefined, cam: { ...s.cam, fov: frames[i].fov } })));
  views = secs.map((s, i) => {
    if (MANUAL[s.id]) return { ...MANUAL[s.id] };
    const p = V(s.cam.pos), d = V(s.cam.target).sub(p);
    const v = { pos: p, target: V(s.cam.target), yaw: Math.atan2(d.x, -d.z), pitch: Math.atan2(d.y, Math.hypot(d.x, d.z)) };
    if (MODE === 't') {
      const tc = tunnelCoords(p);
      Object.assign(v, { u: tc.u, lat: tc.lat, y: p.y, yawRel: Math.atan2(Math.sin(v.yaw - tc.yaw0), Math.cos(v.yaw - tc.yaw0)), fov: frames[i].fov });
    }
    return v;
  });
  if (SUB6) {
    const sec = secs[SUB6.i], p = narrow ? [6, 94, 6, 94] : sec.plate;
    const plate = [p[0] / 100 * W, p[1] / 100 * W, p[2] / 100 * H, p[3] / 100 * H];
    const mk = (o) => {
      const ps = V(o.cam.pos), tg = V(o.cam.target), dd = tg.clone().sub(ps);
      return { view: { pos: ps, target: tg, yaw: Math.atan2(dd.x, -dd.z), pitch: Math.atan2(dd.y, Math.hypot(dd.x, dd.z)) }, frame: frameFor(o.cam, o.box, plate, o.fit, W, H) };
    };
    SUB6.a = mk(SUB6.A); SUB6.b = mk(SUB6.B);
  }
  // Stop i is reached when its block sits in the middle of the reading area. The camera
  // then holds while the text is read and only leaves when the next section's heading
  // comes up at the bottom of the screen.
  const vh = innerHeight, mid = narrow ? vh * 0.71 : vh * 0.5;
  const top = (el) => el.getBoundingClientRect().top + scrollY;
  anchors = blocks.map((el) => Math.max(0, top(el) + el.offsetHeight / 2 - mid));
  anchors[0] = 0;
  anchors[N - 1] = Math.min(anchors[N - 1], document.documentElement.scrollHeight - vh);
  for (let i = 1; i < N; i++) anchors[i] = Math.max(anchors[i], anchors[i - 1] + 1);
  holdEnd = anchors.map((a, i) => {
    if (i === N - 1) return a;
    const head = blocks[i + 1].firstElementChild;
    let h = top(head) - vh * 0.92;
    h = Math.min(h, anchors[i + 1] - vh * 0.55);   // leave the camera at least half a screen to travel
    return Math.max(a, h);
  });
  sTarget = sNow = scrollToS(scrollY);
  subTarget = subNow = subFromScroll(scrollY);
  updateUi(true);
}

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));

// Option T framing: each piece is seen at a natural lens (~40°) from wherever that puts the
// walker, kept inside the tunnel; the plate then sets the exact fov and view offset.
function measureTunnel() {
  const rad = THREE.MathUtils.degToRad;
  frames = secs.map((sec) => {
    if (MANUAL[sec.id] || !sec.box) return { fov: WALK_FOV, off: [0, 0] };
    const p = narrow ? [6, 94, 6, 94] : sec.plate.map((x, k) => (k < 2 ? (x - 50) * 2 : x));
    const plate = [p[0] / 100 * W, p[1] / 100 * W, p[2] / 100 * H, p[3] / 100 * H];
    const T = V(sec.cam.target), dir = T.clone().sub(V(sec.cam.pos)).normalize();
    const want = 40;
    const camAt = (d) => ({ pos: T.clone().addScaledVector(dir, -d).toArray(), target: sec.cam.target, fov: want });
    let d = V(sec.cam.pos).distanceTo(T);
    for (let k = 0; k < 6; k++) d *= Math.tan(rad(frameFor(camAt(d), sec.box, plate, sec.fit, W, H).fov) / 2) / Math.tan(rad(want) / 2);
    // stay a step off the far wall; close-ups (under 0.6 m) may stand right at a piece by the wall
    const inside = (dd) => dd < 0.6 || Math.abs(tunnelCoords(T.clone().addScaledVector(dir, -dd)).lat) <= HW - 0.4;
    if (!inside(d)) {
      let lo = 0.05, hi = d;
      for (let k = 0; k < 30; k++) { const m = (lo + hi) / 2; if (inside(m)) lo = m; else hi = m; }
      d = lo;
    }
    sec.cam = camAt(d);
    return frameFor(sec.cam, sec.box, plate, sec.fit, W, H);
  });
}
const smoother = (x) => x * x * x * (x * (x * 6 - 15) + 10);
function scrollToS(y) {
  if (y <= anchors[0]) return 0;
  for (let i = 0; i < N - 1; i++) {
    if (y < anchors[i + 1]) return y <= holdEnd[i] ? i : i + (y - holdEnd[i]) / (anchors[i + 1] - holdEnd[i]);
  }
  return N - 1;
}

let active = -1;
function updateUi(force = false) {
  const i = clamp(Math.round(sTarget), 0, N - 1);
  if (i === active && !force) return;
  active = i;
  const sec = secs[i];
  rhL.textContent = i === 0 ? 'Culture and Identities' : 'The cost of appearance';
  rhR.innerHTML = RH_RIGHT[sec.id] || '';
  folioL.textContent = String(2 * i + 2);
  folioR.textContent = String(2 * i + 3);
  indexLinks.forEach((a) => a.setAttribute('aria-current', a.hash === `#${sec.id}` ? 'true' : 'false'));
}

indexLinks.forEach((a) => a.addEventListener('click', (e) => {
  e.preventDefault();
  const i = secs.findIndex((s) => `#${s.id}` === a.hash);
  scrollTo({ top: anchors[i], behavior: reduceMotion ? 'auto' : 'smooth' });
  history.replaceState(null, '', location.search + a.hash);
}));

// ---------- Loop ----------
let sTarget = 0, sNow = 0;
function subFromScroll(y) {   // 0 = on the pearls, 1 = on the photographs (over most of stop 6’s hold)
  if (!SUB6) return 0;
  const i = SUB6.i, len = Math.max(1, (holdEnd[i] - anchors[i]) * 0.9);
  return clamp((y - anchors[i]) / len);
}
addEventListener('scroll', () => { sTarget = scrollToS(scrollY); subTarget = subFromScroll(scrollY); updateUi(); }, { passive: true });
addEventListener('resize', measure);

const lerp = (a, b, f) => a + (b - a) * f;
const TAU = Math.PI * 2;
const BREATHE = 1.8;
// Option A turns: towards a piece the essay introduces now, always to the right (yaw grows);
// otherwise (back to the dress, the overview) the shorter way.
function turn(a, b) {
  let d = views[b].yaw - views[a].yaw;
  d = ((d % TAU) + TAU) % TAU;                    // 0..2π, i.e. measured to the right
  const introduces = sets[b].some((id) => firstStop[id] === b);
  if (!introduces && d > Math.PI) d -= TAU;        // shorter way, which may be to the left
  return d;
}
const tgt = new THREE.Vector3();
const S = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
const BOB = Q.get('bob') !== '0';
function placeTunnel(a, b, f) {
  const A = views[a], B = views[b], e = smoother(f);
  let lat, y, yr, pitch, lf, ox, oy;
  const u = lerp(A.u, B.u, e);
  const fa = frames[a], fb = frames[b];
  if (a === b || Math.abs(B.u - A.u) < 2.5) {
    // the same spot: just turn (and step) from one piece to the other
    lat = lerp(A.lat, B.lat, e); y = lerp(A.y, B.y, e); yr = lerp(A.yawRel, B.yawRel, e); pitch = lerp(A.pitch, B.pitch, e);
    lf = lerp(Math.log(A.fov), Math.log(B.fov), e);
    ox = lerp(fa.off[0], fb.off[0], e); oy = lerp(fa.off[1], fb.off[1], e);
  } else {
    // step back into the middle and face down the tunnel, walk, then turn to the next piece
    const wa = 1 - S(f / 0.42), wb = S((f - 0.58) / 0.42), wm = 1 - wa - wb;
    lat = wa * A.lat + wb * B.lat;
    y = wa * A.y + wb * B.y + wm * EYE;
    if (BOB && !reduceMotion) y += wm * 0.011 * Math.sin(u * Math.PI * 2 / 0.74);
    yr = wa * A.yawRel + wb * B.yawRel;
    pitch = wa * A.pitch + wb * B.pitch + wm * -0.03;
    lf = wa * Math.log(A.fov) + wb * Math.log(B.fov) + wm * Math.log(WALK_FOV);
    ox = wa * fa.off[0] + wb * fb.off[0]; oy = wa * fa.off[1] + wb * fb.off[1];
  }
  camera.position.copy(worldAt(u, lat, y));
  const yaw = frameAt(u).yaw + yr;
  tgt.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)).add(camera.position);
  camera.lookAt(tgt);
  camera.fov = Math.exp(lf);
  camera.setViewOffset(W, H, ox, oy, W, H);
}
function placeCamera(a, b, f) {
  if (MODE === 't') return placeTunnel(a, b, f);
  const e = smoother(f);
  // Same piece at both ends (the title into stop 1), or the same view (conclusion into the
  // references, which then holds still): one straight, continuous move,
  // with no swing through the middle of the room and no breathing lens.
  const sameView = views[a].pos.distanceTo(views[b].pos) < 1e-3 && views[a].target.distanceTo(views[b].target) < 1e-3;
  const samePiece = MODE === 'a' && a !== b && (sameView || (sets[a].length === 1 && sets[a][0] === sets[b][0] && sets[b].length === 1));
  if (samePiece) {
    camera.position.lerpVectors(views[a].pos, views[b].pos, e);
    tgt.lerpVectors(views[a].target, views[b].target, e);
    camera.lookAt(tgt);
  } else if (MODE === 'c') {
    const k = path.sample(a + e, (x) => x);
    camera.position.copy(k.pos);
    camera.lookAt(k.target);
  } else {
    // Around the middle of the room: the camera swings round inside the ring of pieces
    // (never out past one) and steps out towards the next piece at the end.
    const pa = views[a].pos, pb = views[b].pos;
    const ra = Math.hypot(pa.x, pa.z), rb = Math.hypot(pb.x, pb.z);
    const ta = Math.atan2(pa.x, -pa.z), tb = Math.atan2(pb.x, -pb.z);
    let dt = tb - ta; dt = Math.atan2(Math.sin(dt), Math.cos(dt));
    const rm = Math.min(1.6, ra, rb);
    const rr = e < 0.5 ? lerp(ra, rm, smoother(e * 2)) : lerp(rm, rb, smoother(e * 2 - 1));
    const th = ta + dt * e;
    camera.position.set(rr * Math.sin(th), lerp(pa.y, pb.y, e), -rr * Math.cos(th));
    const yaw = views[a].yaw + turn(a, b) * e;
    const pitch = lerp(views[a].pitch, views[b].pitch, e);
    tgt.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)).add(camera.position);
    camera.lookAt(tgt);
  }
  camera.fov = Math.exp(lerp(Math.log(frames[a].fov), Math.log(frames[b].fov), e));
  if (MODE === 'a' && a !== b && !samePiece) {
    // breathe out mid-move: the lens widens so the room and both pieces are in view
    const t = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * (1 + BREATHE * Math.sin(Math.PI * e));
    camera.fov = Math.min(70, THREE.MathUtils.radToDeg(2 * Math.atan(t)));
  }
  camera.setViewOffset(W, H, lerp(frames[a].off[0], frames[b].off[0], e), lerp(frames[a].off[1], frames[b].off[1], e), W, H);
}

const clock = new THREE.Clock();
function render() {
  const dt = Math.min(0.05, clock.getDelta());
  sNow = reduceMotion ? sTarget : sNow + (sTarget - sNow) * (1 - Math.exp(-dt * 9));
  if (Math.abs(sTarget - sNow) < 1e-4) sNow = sTarget;
  const sc = clamp(sNow, 0, N - 1);
  if (SUB6 && SUB6.a) {
    subNow = reduceMotion ? subTarget : subNow + (subTarget - subNow) * (1 - Math.exp(-dt * 9));
    const k = smoother(subNow), A = SUB6.a, B = SUB6.b;
    const pos = A.view.pos.clone().lerp(B.view.pos, k), target = A.view.target.clone().lerp(B.view.target, k), dd = target.clone().sub(pos);
    views[SUB6.i] = { pos, target, yaw: Math.atan2(dd.x, -dd.z), pitch: Math.atan2(dd.y, Math.hypot(dd.x, dd.z)) };
    frames[SUB6.i] = { fov: Math.exp(lerp(Math.log(A.frame.fov), Math.log(B.frame.fov), k)), off: [lerp(A.frame.off[0], B.frame.off[0], k), lerp(A.frame.off[1], B.frame.off[1], k)] };
  }
  const a = Math.floor(sc), b = Math.min(N - 1, a + 1), f = sc - a;
  if (window.__peek) {
    const k = window.__peek;
    camera.position.copy(k.pos); camera.lookAt(k.target); camera.fov = k.fov;
    camera.setViewOffset(W, H, 0, 0, W, H);
  } else placeCamera(a, b, f);
  camera.updateProjectionMatrix();
  if (MODE !== 't') for (const id of ALL_IDS) gallery.byId[id].visible = sc > firstStop[id] - 1 + 1e-4;
  if (!reduceMotion) gallery.tick(clock.elapsedTime, dt);
  renderer.render(scene, camera);
  requestAnimationFrame(render);
}

await document.fonts?.ready;
// Prepare every piece's materials and textures up front, so nothing stalls the first time
// a piece comes into view mid-scroll.
{
  const hidden = ALL_IDS.filter((id) => !gallery.byId[id].visible);
  hidden.forEach((id) => { gallery.byId[id].visible = true; });
  scene.traverse((o) => {
    if (!o.material) return;
    [].concat(o.material).forEach((m) => { for (const k in m) if (m[k]?.isTexture) renderer.initTexture(m[k]); });
  });
  try { await renderer.compileAsync(scene, camera); } catch { renderer.compile(scene, camera); }
  hidden.forEach((id) => { gallery.byId[id].visible = false; });
}
measure();
if (location.hash) {
  const i = secs.findIndex((s) => `#${s.id}` === location.hash);
  if (i > 0) { scrollTo(0, anchors[i]); sTarget = sNow = scrollToS(anchors[i]); updateUi(true); }
}
if (TUN) {
  const btns = [...document.querySelectorAll('.walls-switch button')];
  const mark = () => btns.forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.w === TUN.current)));
  btns.forEach((x) => x.addEventListener('click', () => {
    TUN.current = TUN.set(x.dataset.w);
    const q = new URLSearchParams(location.search); q.set('walls', TUN.current);
    history.replaceState(null, '', `?${q}${location.hash}`);
    mark();
  }));
  mark();
}
requestAnimationFrame(() => { document.body.classList.add('is-ready'); render(); });

// QA: which pieces are in view while resting on each stop (only that stop's own should be).
function popCheck() {
  const fr = new THREE.Frustum(), pm = new THREE.Matrix4(), out = [];
  for (let i = 0; i < N; i++) {
    placeCamera(i, i, 0);
    camera.updateProjectionMatrix(); camera.updateMatrixWorld(true);
    pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    fr.setFromProjectionMatrix(pm);
    const onPage = (id) => {   // any part of the piece on the right page (the left page is paper)
      const b = boxFor({ obj: id }), v = new THREE.Vector3();
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, front = false;
      for (let k = 0; k < 8; k++) {
        v.set(k & 1 ? b.max.x : b.min.x, k & 2 ? b.max.y : b.min.y, k & 4 ? b.max.z : b.min.z).applyMatrix4(camera.matrixWorldInverse);
        if (v.z > -0.01) continue;
        front = true; v.applyMatrix4(camera.projectionMatrix);
        x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y);
      }
      return front && fr.intersectsBox(b) && x1 > (narrow ? -1 : 0.05) && x0 < 1 && y1 > -1 && y0 < 1;
    };
    const seen = ALL_IDS.filter((id) => i > firstStop[id] - 1 && onPage(id));
    const early = ALL_IDS.filter((id) => firstStop[id] === i + 1 && onPage(id));
    out.push({ stop: secs[i].id, seen, popsInNext: early });
  }
  return out;
}
window.__gallery = {
  goto(i) { scrollTo(0, anchors[i]); sTarget = sNow = scrollToS(anchors[i]); subTarget = subNow = subFromScroll(anchors[i]); updateUi(true); },
  sub: () => ({ subTarget, subNow, SUB6: SUB6 && SUB6.i }),
  views: () => views, secs: () => secs.map((s) => ({ id: s.id, cam: s.cam })),
  anchors: () => anchors, holds: () => holdEnd, state: () => ({ sTarget, sNow }), popCheck, mode: MODE,
  scene, camera, renderer, objects: gallery.byId, frames: () => frames, boxFor,
  peek(pos, target, fov) { window.__peek = pos ? { pos: new THREE.Vector3(...pos), target: new THREE.Vector3(...target), fov } : null; },
};
