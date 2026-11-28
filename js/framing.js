// Shared by both navigation modes: fits an object's bounding box into a rectangle
// ("plate") of the canvas, by choosing the camera's fov and view offset.
import * as THREE from 'three';

export function createFraming(gallery) {
  // World bounding box of what a section frames, without the soft shadow planes.
  function meshBox(root) {
    const box = new THREE.Box3(), b = new THREE.Box3();
    root.updateWorldMatrix(true, true);
    root.traverse((o) => {
      if (!o.isMesh || o.renderOrder < 0 || /wire/i.test(o.name)) return;   // shadows and ceiling wires are not framed
      if (o.isInstancedMesh) { o.computeBoundingBox(); b.copy(o.boundingBox); }
      else { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); b.copy(o.geometry.boundingBox); }
      b.applyMatrix4(o.matrixWorld);
      box.union(b);
    });
    return box;
  }

  const boxCache = {};
  function boxFor(spec) {
    const key = JSON.stringify(spec);
    if (boxCache[key]) return boxCache[key];
    let box;
    if (spec.world) box = new THREE.Box3(new THREE.Vector3(...spec.world.slice(0, 3)), new THREE.Vector3(...spec.world.slice(3)));
    else if (spec.objs) { box = new THREE.Box3(); spec.objs.forEach((id) => gallery.byId[id] && box.union(boxFor({ obj: id }))); }
    else {
      const root = gallery.byId[spec.obj];
      const node = spec.model ? root.children[0].userData.sway || root : root;
      box = meshBox(node);
      if (spec.frac) {
        const [x0, x1, y0, y1] = spec.frac, mn = box.min.clone(), sz = box.getSize(new THREE.Vector3());
        box = new THREE.Box3(
          new THREE.Vector3(mn.x + sz.x * x0, mn.y + sz.y * y0, box.min.z),
          new THREE.Vector3(mn.x + sz.x * x1, mn.y + sz.y * y1, box.max.z));
      }
    }
    return (boxCache[key] = box);
  }

  const probe = new THREE.PerspectiveCamera();
  const corner = new THREE.Vector3();
  // cam: {pos, target, fov}; box: box spec; plate: [x0,x1,y0,y1] in canvas px; fit: [mode, f].
  // Returns { fov, off:[x,y] } for camera.setViewOffset(W, H, off[0], off[1], W, H).
  function frameFor(cam, boxSpec, plate, fit, W, H) {
    if (!plate || !boxSpec) return { fov: cam.fov, off: [0, 0] };
    probe.position.set(...cam.pos);
    probe.lookAt(new THREE.Vector3(...cam.target));
    probe.updateMatrixWorld(true);
    const box = boxFor(boxSpec);
    let umin = Infinity, umax = -Infinity, vmin = Infinity, vmax = -Infinity;
    for (let i = 0; i < 8; i++) {
      corner.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z)
        .applyMatrix4(probe.matrixWorldInverse);
      const d = Math.max(1e-3, -corner.z);
      const u = corner.x / d, v = corner.y / d;
      umin = Math.min(umin, u); umax = Math.max(umax, u); vmin = Math.min(vmin, v); vmax = Math.max(vmax, v);
    }
    const [x0, x1, y0, y1] = plate;
    const pw = x1 - x0, ph = y1 - y0, pcx = (x0 + x1) / 2, pcy = (y0 + y1) / 2;
    const [mode, f] = fit;
    const kx = pw / (umax - umin), ky = ph / (vmax - vmin);
    const k = f * (mode === 'cover' ? Math.max(kx, ky) : Math.min(kx, ky));   // px per tan unit
    const T = H / (2 * k);
    const uc = (umin + umax) / 2, vc = (vmin + vmax) / 2;
    return { fov: THREE.MathUtils.radToDeg(2 * Math.atan(T)), off: [W / 2 + uc * k - pcx, H / 2 - vc * k - pcy] };
  }

  return { boxFor, frameFor };
}
