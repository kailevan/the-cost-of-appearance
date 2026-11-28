// A printed-paper finish over the whole page (text and 3D alike), so the screen reads as one
// printed sheet rather than crisp pixels. Static, like real paper: it never animates.
//   ?paper=0  off        ?paper=1  grain only        ?paper=2  grain + ink (default)
// The tunnel (?move=t) is shown without the paper finish unless ?paper is given.
const q = new URLSearchParams(location.search);
const level = Number(q.get('paper') ?? (q.get('move') === 't' ? 0 : 2));

export function applyPaper() {
  if (!level) return;
  document.body.classList.add('paper', `paper-${level}`);

  // Grain tile: fine fibre noise plus soft low-frequency mottling, drawn once.
  const S = 384, c = document.createElement('canvas');
  c.width = c.height = S;
  const x = c.getContext('2d');
  const img = x.createImageData(S, S), d = img.data;
  // a seeded generator so the grain is the same on every visit
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < S * S; i++) {
    const v = 255 - Math.pow(rnd(), 9) * 30 - rnd() * 3.5;   // near-white, rare faint fibres (subtle pass, 27 Nov)
    d[i * 4] = v; d[i * 4 + 1] = v * 0.995; d[i * 4 + 2] = v * 0.985; d[i * 4 + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  // mottling: a few large, very faint soft blots
  for (let k = 0; k < 26; k++) {
    const r = 40 + rnd() * 120, px = rnd() * S, py = rnd() * S;
    const g = x.createRadialGradient(px, py, 0, px, py, r);
    g.addColorStop(0, `rgba(120,110,95,${0.01 + rnd() * 0.014})`);
    g.addColorStop(1, 'rgba(120,110,95,0)');
    x.fillStyle = g;
    // draw wrapped so the tile repeats without seams
    for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { x.save(); x.translate(ox, oy); x.fillRect(px - r, py - r, 2 * r, 2 * r); x.restore(); }
  }
  const layer = document.createElement('div');
  layer.className = 'paper-grain';
  layer.setAttribute('aria-hidden', 'true');
  layer.style.backgroundImage = `url(${c.toDataURL('image/png')})`;
  // one grain speck per device pixel, so the grain is as fine as the screen allows
  const px = S / Math.max(1, window.devicePixelRatio || 1);
  layer.style.backgroundSize = `${px}px ${px}px`;
  document.body.appendChild(layer);

  // Ink: a hair of spread and a slightly uneven edge, as on uncoated stock.
  if (level >= 2) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('width', '0'); svg.setAttribute('height', '0');
    svg.style.position = 'absolute';
    svg.innerHTML = `<filter id="ink" x="-2%" y="-2%" width="104%" height="104%">
      <feTurbulence type="fractalNoise" baseFrequency="1.4" numOctaves="2" seed="3" result="n"/>
      <feDisplacementMap in="SourceGraphic" in2="n" scale="0.5" xChannelSelector="R" yChannelSelector="G"/>
    </filter>`;
    document.body.appendChild(svg);
  }
}
