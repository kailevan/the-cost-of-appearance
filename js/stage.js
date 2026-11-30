// The room: a pure white space that renders as a flat page, plus an invisible
// studio environment that only metal and glass can see.
import * as THREE from 'three';
import { BUILDERS, plinth } from './placeholders.js';
import { loading } from './loader.js';

// The studio reflection map. Loaded models get it as their own envMap: since r163, three
// ignores material.envMapIntensity for materials that only inherit scene.environment.
let ENV = null;

export function createStage(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;   // keep the room at exactly #ffffff
  renderer.setClearColor(0xffffff, 1);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xffffff);

  // Visible light only shades the white plinths and frames, gently.
  scene.add(new THREE.HemisphereLight(0xffffff, 0xe4e5e6, 3.0));
  const key = new THREE.DirectionalLight(0xffffff, 0.9);
  key.position.set(-3, 6, 4);
  scene.add(key);

  ENV = studioEnvironment(renderer);
  scene.environment = ENV;   // never used as background

  const camera = new THREE.PerspectiveCamera(30, 1, 0.01, 120);
  return { renderer, scene, camera };
}

// Softboxes and strips in a dark box, prefiltered once. The bands of light
// and dark are fixed in the world, so they slide across the blades as the camera moves.
function studioEnvironment(renderer) {
  const env = new THREE.Scene();
  const basic = (c, k = 1) => { const m = new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide }); m.color.multiplyScalar(k); return m; };

  const room = new THREE.Mesh(new THREE.BoxGeometry(40, 16, 40), basic(0x34363a));
  room.material.side = THREE.BackSide; room.position.y = 7;
  env.add(room);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), basic(0x2e3033));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -0.5;
  env.add(floor);

  const panel = (w, h, x, y, z, k, lookY = 1.2) => {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), basic(0xffffff, k));
    p.position.set(x, y, z); p.lookAt(0, lookY, 0); env.add(p); return p;
  };

  panel(9, 5, 0, 9, 0.5, 2.0);                  // overhead softbox
  // A ring of narrow vertical strips on black all the way round, uneven in width
  // and brightness, so any blade angle catches a crisp light-to-dark edge and the
  // pattern slides across the metal as the camera moves.
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2 + 0.11;
    const w = i % 3 === 0 ? 1.7 : 0.7;
    const k = i % 3 === 0 ? 2.6 : 1.5 + (i % 2) * 0.6;
    panel(w, 7, Math.sin(a) * 10, 2.6, Math.cos(a) * 10, k);
  }
  for (let i = 0; i < 14; i++) {                // a second, higher ring for anything tilted upward
    const a = (i / 14) * Math.PI * 2 + 0.35;
    panel(i % 2 ? 0.5 : 1.3, 3.6, Math.sin(a) * 8, 8.2, Math.cos(a) * 8, i % 2 ? 1.6 : 2.4);
  }
  // The viewer's side (+z) is where a face-on blade looks, so it gets the most care:
  // a row of tall strips of uneven width and brightness on black. Blades are slightly
  // bent across their width, so each one sees two or three strips and the gaps between
  // them: crisp vertical bands that slide as the camera moves, never one flat white.
  {
    // A 'barcode' of strips: even a flat blade seen face-on at close range spans a few
    // degrees of this wall, so it always shows several light and dark bands.
    let x = -6.2, i = 0;
    while (x < 6.2) {
      const w = [0.55, 0.16, 0.9, 0.24, 0.4, 0.12, 1.2, 0.3][i % 8];
      const gap = [0.35, 0.6, 0.22, 0.8, 0.45, 0.28, 0.5, 0.7][(i * 3) % 8];
      const k = [2.4, 3.2, 1.7, 2.9, 2.0, 3.4, 1.5, 2.6][(i * 5) % 8];
      const p = new THREE.Mesh(new THREE.PlaneGeometry(w, 17), basic(0xffffff, k));
      p.position.set(x + w / 2, 3.6, 10.2 - Math.abs(x) * 0.15); p.lookAt((x + w / 2) * 0.2, 1.2, 0); env.add(p);
      x += w + gap; i++;
    }
  }
  panel(18, 0.3, 0, 4.8, 9.6, 1.4);             // two horizontal bars for the cross-band
  panel(18, 0.3, 0, 4.8, -9.6, 1.4);
  panel(1.4, 1.4, -6.5, 3.2, 7.5, 3.0);         // small key, a hot spot
  // Bounce from the gallery floor, kept as bars so downward-facing blades stay graphic.
  for (const [x, z] of [[0, 6], [-5, -3], [5, -2]]) {
    const f = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 9), basic(0xffffff, 0.9));
    f.rotation.x = -Math.PI / 2; f.rotation.z = Math.atan2(x, z); f.position.set(x, -0.45, z); env.add(f);
  }

  const pmrem = new THREE.PMREMGenerator(renderer);
  const rt = pmrem.fromScene(env, 0.004, 0.1, 60);
  pmrem.dispose();
  env.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
  return rt.texture;
}

// ---------- Soft shadow textures (drawn once) ----------
let blobTex, rectTex;
function blobTexture() {
  if (blobTex) return blobTex;
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const x = c.getContext('2d');
  x.fillStyle = '#000'; x.fillRect(0, 0, 256, 256);   // texture is used as an alphaMap (green channel)
  const g = x.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, 'rgb(255,255,255)'); g.addColorStop(0.35, 'rgb(140,140,140)');
  g.addColorStop(0.7, 'rgb(31,31,31)'); g.addColorStop(1, 'rgb(0,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, 256, 256);
  blobTex = new THREE.CanvasTexture(c);
  return blobTex;
}
function rectTexture() {
  if (rectTex) return rectTex;
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const x = c.getContext('2d');
  x.fillStyle = '#000'; x.fillRect(0, 0, 256, 256);
  x.fillStyle = '#fff';
  x.shadowColor = '#fff'; x.shadowBlur = 34; x.shadowOffsetX = 1000;
  x.fillRect(48 - 1000, 48, 160, 160);
  rectTex = new THREE.CanvasTexture(c);
  return rectTex;
}
function shadowPlane(tex, w, h, opacity) {
  const m = new THREE.MeshBasicMaterial({ alphaMap: tex, transparent: true, opacity, depthWrite: false, color: 0x000000, toneMapped: false });
  const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
  p.renderOrder = -1;
  return p;
}
function floorShadow(radius, opacity, sx = 1, sz = 1) {
  const p = shadowPlane(blobTexture(), radius * 2 * sx, radius * 2 * sz, opacity);
  p.rotation.x = -Math.PI / 2;
  p.position.y = 0.0005;
  return p;
}

// ---------- Framed photograph ----------
function makeFrame(obj, texture) {
  const g = new THREE.Group();
  const [iw, ih] = obj.imageSize;
  const h = obj.height, w = h * (iw / ih);
  const m = 0.085, mb = 0.1, mould = 0.016, depth = 0.032;
  const W = w + 2 * m, H = h + m + mb;
  const white = new THREE.MeshLambertMaterial({ color: 0xffffff });

  // moulding
  const bar = (bw, bh, x, y) => { const b = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, depth), white); b.position.set(x, y, depth / 2); g.add(b); };
  bar(W + 2 * mould, mould, 0, H / 2 + mould / 2);
  bar(W + 2 * mould, mould, 0, -H / 2 - mould / 2);
  bar(mould, H, -W / 2 - mould / 2, 0);
  bar(mould, H, W / 2 + mould / 2, 0);

  // passe-partout with a window, image sits a few millimetres behind it
  const oy = (mb - m) / 2;   // optical centre: deeper bottom margin
  const s = new THREE.Shape();
  s.moveTo(-W / 2, -H / 2); s.lineTo(W / 2, -H / 2); s.lineTo(W / 2, H / 2); s.lineTo(-W / 2, H / 2); s.closePath();
  const hole = new THREE.Path();
  hole.moveTo(-w / 2, -h / 2 + oy); hole.lineTo(-w / 2, h / 2 + oy); hole.lineTo(w / 2, h / 2 + oy); hole.lineTo(w / 2, -h / 2 + oy); hole.closePath();
  s.holes.push(hole);
  const mat = new THREE.Mesh(new THREE.ShapeGeometry(s), new THREE.MeshLambertMaterial({ color: 0xfdfdfd }));
  mat.position.z = depth - 0.012;
  g.add(mat);
  const back = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshLambertMaterial({ color: 0xf4f4f4 }));
  back.position.z = 0.002;
  g.add(back);

  const imgMat = texture
    ? new THREE.MeshBasicMaterial({ map: texture, toneMapped: false })
    : new THREE.MeshBasicMaterial({ map: pendingTexture(w / h), toneMapped: false });
  const img = new THREE.Mesh(new THREE.PlaneGeometry(w, h), imgMat);
  img.position.set(0, oy, depth - 0.016);
  g.add(img);

  // the wall is implied only by the frame's soft shadow
  const sh = shadowPlane(rectTexture(), (W + 2 * mould) * 1.3, (H + 2 * mould) * 1.3, 0.16);
  sh.position.set(0.012, -0.03, -0.001);
  g.add(sh);
  return g;
}

function pendingTexture(aspect) {
  const c = document.createElement('canvas'); c.width = 512; c.height = Math.round(512 / aspect);
  const x = c.getContext('2d');
  x.fillStyle = '#f3f3f3'; x.fillRect(0, 0, c.width, c.height);
  x.fillStyle = '#000'; x.font = 'italic 22px "Times New Roman", Times, serif'; x.textAlign = 'center';
  x.fillText('Photograph to be placed', c.width / 2, c.height / 2 + 6);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// ---------- Objects ----------
// ---------- Mounting a loaded model ----------
// Puts a GLB at real size where its placeholder stood: on the floor (dresses) or on a
// white plinth, with an optional slow turn. The model's own origin does not matter:
// it is re-centred from its bounding box.
function mountModel(d, model, fit) {
  const g = new THREE.Group();
  if (fit.rotation) model.rotation.set(...fit.rotation);
  if (fit.scale) model.scale.setScalar(fit.scale);
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  const c = box.getCenter(new THREE.Vector3());
  model.position.x -= c.x; model.position.z -= c.z;
  model.position.y -= fit.anchor === 'center' ? c.y : box.min.y;
  model.traverse((o) => { if (o.isMesh) tuneMaterial(d, o); });

  const holder = new THREE.Group();
  holder.add(model);
  if (d.plinth) {
    const [pw, ph, pd] = d.plinth;
    g.add(plinth(pw, ph, pd));
    holder.position.y = ph + (fit.y ?? 0);
    g.userData.topShadow = d.spin ? { y: ph, radius: 0.05, opacity: 0.06 } : { y: ph, radius: 0.03, opacity: 0.05, sx: 1.6, sz: 0.7 };
  } else {
    holder.position.y = fit.y ?? 0;
  }
  if (fit.stand) g.add(stand(holder.position.y + 0.02));
  if (d.spin) { holder.userData.spin = d.spin; g.userData.spinner = holder; }
  g.add(holder);
  const size = box.getSize(new THREE.Vector3());
  g.userData.shadow = { radius: Math.max(0.22, Math.max(size.x, size.z) * 0.9), opacity: d.plinth ? 0.1 : 0.13 };
  g.userData.sway = holder;
  return g;
}

// Small per-object corrections so every model reads under the site's studio light.
function tuneMaterial(d, mesh) {
  const m = mesh.material;
  if (!m) return;
  if (m.isMeshStandardMaterial) m.envMap = ENV;
  if (m.metalness > 0.5) m.envMapIntensity = 1.15;
  // Satin aluminium averages the whole strip wall into one bright tone; pull it down so
  // the plates stay grey metal with lighter and darker plates, as in the museum photo.
  if (d.id === 'rabanne' && m.metalness > 0.5) m.envMapIntensity = 0.45;
  // Pacheco's blades show no readable brand. The hand-built blade textures carry an
  // invented print ('STAINLESS', a star, a chevron) in their colour and roughness maps,
  // so both are dropped: plain polished steel, with its geometry and normals kept.
  if (/blade/i.test(m.name || '') && m.map) {
    m.map = null; m.roughnessMap = null; m.metalnessMap = null;
    m.color.setRGB(0.6, 0.61, 0.62); m.metalness = 1; m.roughness = 0.07; m.needsUpdate = true;
  }
  // Clear crystal and acrylic: the studio is a dark box, so full-strength reflections
  // turn clear beads into grey grit. Let them read as the photo does: a soft white mass.
  // The hand-built acrylic rod (round 2d) is a SOLID 8 cm volume: keep its own thickness so it refracts.
  if (m.transmission > 0) { m.envMapIntensity = 0.8; if (!/acrylic/i.test(m.name || '')) m.thickness = Math.min(m.thickness || 0, 0.002); }
  // Round-2 integration: on a pure-white page, clear glass shows only the white behind it,
  // so the crystal bodice vanished (white on white). A silvered bead reads like the photo:
  // bright facets with darker sides, no see-through. Web-only compromise; Cycles keeps real glass.
  if (d.id === 'pacheco' && /crystal/i.test(m.name || '')) {
    m.transmission = 0; m.color.setRGB(0.62, 0.63, 0.66); m.metalness = 0.7; m.roughness = 0.06;
    m.envMapIntensity = 1.4; m.needsUpdate = true;
  }
  // The rod came out as a white bar. The photo's acrylic is a pale grey-blue: tint its volume.
  if (d.id === 'pacheco' && /acrylic/i.test(m.name || '')) {
    m.attenuationColor.setRGB(0.66, 0.71, 0.73); m.attenuationDistance = 0.06; m.envMapIntensity = 1.4; m.needsUpdate = true;
  }
  // The Rabanne plates carry a Blender colour attribute (a per-plate random value for the
  // Cycles shader). GLTFLoader turns it on as vertex colour, which painted plates red,
  // yellow and cyan. It is data, not colour: switch it off for the plates.
  if (d.id === 'rabanne' && /plates/i.test(mesh.name || '') && m.vertexColors) { m.vertexColors = false; m.needsUpdate = true; }
  if (d.id === 'pearls' && m.iridescence > 0) {
    // The room light is strong enough to keep plinths paper-white, which burns a near-white
    // nacre to a flat disc. Darken the body so the window highlights and rosé orient show.
    m.iridescence = 0.7; m.color.multiplyScalar(0.36); m.envMapIntensity = 1.3;
  }
  // Tripo's blade came back with a soft, even roughness; tighten it so it carries bands.
  if (d.id === 'blade' && m.roughnessMap && !/blade/i.test(m.name || '')) m.roughness = 0.4;
  // Stands and forms belong to the room, not to the work: keep them white like the plinths.
  // Hand-built props that carry their own baked resin / powder-coat textures (round 2) keep them;
  // only untextured stands and forms are flattened to the plinth white.
  if (/stand|form/i.test(m.name || '')) {
    if (m.map) { m.metalness = 0; m.envMapIntensity = 0.3; }
    else { m.color?.set(0xf6f6f6); m.metalness = 0; m.roughness = 0.6; m.envMapIntensity = 0.3; }
  }
}

function stand(top) {
  const g = new THREE.Group();
  const steel = new THREE.MeshLambertMaterial({ color: 0xf6f6f6 });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, top, 24), steel);
  pole.position.y = top / 2;
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.012, 64), steel);
  base.position.y = 0.006;
  g.add(pole, base);
  return g;
}

export async function loadObjects(scene, renderer, defs, variant) {
  const texLoader = new THREE.TextureLoader();
  const animated = [];
  const byId = {};
  let gltfLoader = null;

  async function getGltfLoader() {
    if (gltfLoader) return gltfLoader;
    const [{ GLTFLoader }, { DRACOLoader }, { MeshoptDecoder }] = await Promise.all([
      import('three/addons/loaders/GLTFLoader.js'),
      import('three/addons/loaders/DRACOLoader.js'),
      import('three/addons/libs/meshopt_decoder.module.js'),
    ]);
    const draco = new DRACOLoader().setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/draco/gltf/');
    gltfLoader = new GLTFLoader().setDRACOLoader(draco).setMeshoptDecoder(MeshoptDecoder);
    return gltfLoader;
  }

  // The loading screen counts bytes: register every file first, so the line never runs back.
  for (const d of defs) {
    if (d.kind === 'photo') { if (d.image) loading.expect(d.image, 1e6); }
    else { const p = d.glb?.[variant] || d.glb?.hand; if (p) loading.expect(p, 4e6); }
  }

  await Promise.all(defs.map(async (d) => {
    let node;
    if (d.kind === 'photo') {
      let tex = null;
      if (d.image) {
        try { tex = await texLoader.loadAsync(d.image); } finally { loading.fileDone(d.image); }
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
      }
      node = makeFrame(d, tex);
    } else {
      // Variant fallback: tripo -> hand -> procedural placeholder.
      const tries = [[variant, d.glb?.[variant]], ['hand', d.glb?.hand]].filter(([, p]) => p);
      for (const [v, path] of tries) {
        try {
          const gltf = await (await getGltfLoader()).loadAsync(path, (e) => loading.file(path, e.loaded, e.total));
          node = mountModel(d, gltf.scene, d.fit?.[v] || {});
          node.userData.variant = v;
          break;
        } catch (e) {
          console.warn(`Model ${path} did not load; trying the next option.`, e);
        }
      }
      tries.forEach(([, p]) => loading.fileDone(p));
      if (!node) node = BUILDERS[d.placeholder](d);
    }
    const root = new THREE.Group();
    root.name = d.id;
    root.add(node);
    root.position.fromArray(d.position);
    root.rotation.set(...(d.rotation || [0, 0, 0]));
    root.scale.setScalar(d.scale ?? 1);
    const sh = node.userData.shadow;
    if (sh) root.add(floorShadow(sh.radius, sh.opacity));
    const ts = node.userData.topShadow;
    if (ts) { const p = floorShadow(ts.radius, ts.opacity, ts.sx, ts.sz); p.position.y = ts.y + 0.0005; root.add(p); }
    if (node.userData.spinner) animated.push({ kind: 'spin', obj: node.userData.spinner });
    if (d.kind === 'dress') animated.push({ kind: 'sway', obj: node.userData.sway || node, phase: d.position[0] });
    scene.add(root);
    byId[d.id] = root;
  }));

  return {
    byId,
    tick(t, dt) {
      for (const a of animated) {
        if (a.kind === 'spin') {
          // a slow sway either side of face-on, so the blade keeps sweeping across the
          // strip wall behind the viewer instead of turning its back into the dark
          a.obj.rotation.y = Math.sin(t * a.obj.userData.spin) * 0.62;
          a.obj.rotation.x = -0.14 + Math.sin(t * 0.31) * 0.12;   // leans back to catch the strips
          a.obj.position.y = a.obj.position.y; // fixed height
        } else {
          a.obj.rotation.y = Math.sin(t * 0.55 + a.phase) * 0.018;
        }
      }
    },
  };
}
