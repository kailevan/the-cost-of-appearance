// One camera keyframe per section, joined by centripetal Catmull-Rom curves for
// position and target. `s` is a fractional section index (0 = title, 9 = conclusion).
// Each section holds its frame for a while, then eases to the next.
import * as THREE from 'three';

const HOLD = 0.14;   // fraction of each segment spent still at either end
const smoother = (x) => x * x * x * (x * (x * 6 - 15) + 10);
export function easeSegment(s) {
  const i = Math.floor(s), f = s - i;
  const k = Math.min(1, Math.max(0, (f - HOLD) / (1 - 2 * HOLD)));
  return i + smoother(k);
}

export function buildPath(sections) {
  const ctrl = [];   // { s, pos, target, fov }
  let k = 0;
  for (const sec of sections) {
    if (!sec.cam) continue;
    const prev = ctrl[ctrl.length - 1];
    const via = sec.via_before || [];
    via.forEach((p, j) => {
      const f = (j + 1) / (via.length + 1);
      ctrl.push({
        s: k - 1 + f,
        pos: new THREE.Vector3(...p),
        target: prev.target.clone().lerp(new THREE.Vector3(...sec.cam.target), f),
        fov: prev.fov + (sec.cam.fov - prev.fov) * f,
      });
    });
    ctrl.push({ s: k, pos: new THREE.Vector3(...sec.cam.pos), target: new THREE.Vector3(...sec.cam.target), fov: sec.cam.fov });
    k++;
  }
  const posCurve = new THREE.CatmullRomCurve3(ctrl.map((c) => c.pos), false, 'centripetal');
  const tgtCurve = new THREE.CatmullRomCurve3(ctrl.map((c) => c.target), false, 'centripetal');
  const last = k - 1;

  function locate(s) {
    s = Math.min(last, Math.max(0, s));
    let j = 0;
    while (j < ctrl.length - 2 && ctrl[j + 1].s <= s) j++;
    const a = ctrl[j], b = ctrl[j + 1];
    const f = (s - a.s) / (b.s - a.s || 1);
    return { j, f, t: (j + f) / (ctrl.length - 1), a, b };
  }

  const tmpP = new THREE.Vector3(), tmpT = new THREE.Vector3();
  return {
    count: k,
    // ease: a function of the fractional index (default holds at each stop; pass x => x for none)
    sample(sRaw, ease = easeSegment) {
      const s = ease(Math.min(last, Math.max(0, sRaw)));
      const { f, t, a, b } = locate(s);
      posCurve.getPoint(t, tmpP);
      tgtCurve.getPoint(t, tmpT);
      // fov follows log-space so dolly-zoom changes feel even
      const fov = Math.exp(Math.log(a.fov) + (Math.log(b.fov) - Math.log(a.fov)) * f);
      return { pos: tmpP, target: tmpT, fov };
    },
  };
}
