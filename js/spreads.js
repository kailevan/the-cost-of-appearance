// The magazine grammar, one spread per section (research/layout/LAYOUT_SPEC.md §2).
// Text comes verbatim from data/sections.json (generated from the essay); only the
// layout lives here. Positions are in vw/vh so the spread scales with the window.

// Kai's own sentence from the razor paragraph, set as the S5 pull quote (verbatim).
export const PULL_QUOTE = 'The tool used to make the body “presentable” would usually stay out of sight, but here it becomes part of the look itself.';

export const INDEX = [
  ['s1', '1', 'Sem título'], ['s2', '2', 'The artist'], ['s3', '3', 'An empty dress'],
  ['s4', '4', 'Rabanne'], ['s5', '5', 'The razor'], ['s6', '6', 'The lived body'],
  ['s7', '7', 'Armour'], ['s9', '8', 'Conclusion'], ['references', 'R', 'References'],
];

// Running head on the right page (subject), per section id.
export const RH_RIGHT = {
  title: '', s1: '<em>Sem título</em>', s2: 'The artist', s3: 'An empty dress', s4: 'Rabanne',
  s5: 'The razor', s6: 'The lived body', s7: 'Armour', s8: '<em>Saia</em>', s9: 'Conclusion', references: 'References',
};

const P = (html) => `<p>${html}</p>`;

// Splits off the first sentence that ends with a parenthetical citation and a full stop.
function firstSentence(html, marker) {
  const i = html.indexOf(marker);
  if (i < 0) return [html, ''];
  const cut = i + marker.length;
  return [html.slice(0, cut).trim(), html.slice(cut).trim()];
}

export function spreadHTML(sec) {
  const t = sec.html;
  switch (sec.id) {
    case 'title': {
      const [head, dek] = ['Made to be looked at', 'The cost of appearance in Nazareth Pacheco’s razor blade dress.'];
      return `
        <h1 class="display m-top">${head}<span class="dek">${dek}</span></h1>
        <p class="credits m-hide">Essay by Kai Levan<br>Culture and Identities, IFM Paris, 2026<br>Reconstruction after Nazareth Pacheco, <em>Sem título</em> (1997)</p>`;
    }
    case 's1':
      return `
        <div class="stand ragged m-top">${P(t)}</div>
        <p class="cap-l" style="left:55.4vw">Reconstruction after Nazareth Pacheco, <em>Sem título</em>, 1997.</p>`;
    case 's2':
      return `
        <div class="body m-top" style="left:4.4vw;width:33.33vw;bottom:14vh">${P(t)}</div>
        <div class="cap-c" style="left:75.5vw;top:75.5vh">
          <p class="cap-name">Nazareth Pacheco</p>
          <p class="cap-obj"><em>Sem título</em>, 1997</p>
          <p class="cap-desc">Crystals, beads, razor blades, nylon and acrylic cylinder, 129 × 39.5 × 8 cm. MAM São Paulo, 1997.061-000. Photograph: Romulo Fialdini.</p>
        </div>`;
    case 's3':
      return `
        <div class="body m-top" data-fit-cols style="left:4.4vw;width:33.33vw;top:18vh">${P(t)}</div>
        <p class="cap-opp">Opposite: reconstruction after Nazareth Pacheco, <em>Sem título</em>, 1997, bodice and neckline.</p>`;
    case 's4':
      return `
        <p class="name-line" style="left:4.4vw;top:53vh">Paco Rabanne, mini dress, 1967 (reconstruction)</p>
        <div class="body cols m-top" style="left:4.4vw;top:57.5vh">${P(t)}</div>
        <p class="name-line" style="left:55.4vw;top:53vh">Nazareth Pacheco, <em>Sem título</em>, 1997 (reconstruction)</p>`;
    case 's5':
      return `
        <p class="pq m-hide">‘${PULL_QUOTE}’</p>
        <div class="body cols m-top" style="left:4.4vw;top:60vh">${P(t)}</div>
        <p class="cap-opp">Opposite: double-edge razor blade, 43 × 22 mm.</p>`;
    case 's6': {
      const [first, rest] = firstSentence(t, 'p. 125).');
      return `
        <p class="statement ragged m-top">${first}</p>
        <div class="cap-c" style="left:76vw;top:40.5vh"><p class="cap-desc">Pearl strand.</p></div>
        <div class="body cols" style="left:55.4vw;top:46vh">${P(rest)}</div>`;
    }
    case 's7':
      return `
        <div class="body m-top" style="left:7.83vw;width:33.33vw;top:50vh;transform:translateY(-50%)">${P(t)}</div>
        <p class="cap-opp is-centred">Opposite: reconstruction after Nazareth Pacheco, <em>Sem título</em>, 1997, detail of the blade edges.</p>`;
    case 's8':
      return `
        <div class="body m-top" style="left:4.4vw;top:8.3vh;width:33.33vw">${P(t)}</div>
        <p class="cap-l" style="left:55.4vw">Nazareth Pacheco, <em>Saia</em>, 2010.<br>Crystal and scalpel blades, 60 × 60 × 8 cm.<br>Courtesy Galeria Murilo Castro.</p>`;
    case 's9':
      return `<p class="statement is-concl ragged m-top">${t}</p>`;
    case 'references': {
      const items = sec.items.map((i) => P(i));
      const col = (a, b, left) => `<div class="refs" style="left:${left}vw">${items.slice(a, b).join('')}</div>`;
      return `<div class="refs-wrap" style="position:absolute;inset:0">
        ${col(0, 2, 4.4)}${col(2, 4, 25.0)}${col(4, 6, 55.4)}${col(6, 8, 76.0)}</div>`;
    }
  }
  return P(t);
}
