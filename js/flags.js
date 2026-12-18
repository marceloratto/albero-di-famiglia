/* Albero di Famiglia — bandeiras (desenhos simplificados, 30×20) */
(() => {
  'use strict';
  const AF = window.AF, A = window.AFA;
  const v3 = (a, b, c) => `<rect width="10" height="20" fill="${a}"/><rect x="10" width="10" height="20" fill="${b}"/><rect x="20" width="10" height="20" fill="${c}"/>`;
  const h3 = (a, b, c) => `<rect width="30" height="7" fill="${a}"/><rect y="6.67" width="30" height="6.67" fill="${b}"/><rect y="13.33" width="30" height="6.67" fill="${c}"/>`;
  const FL = {
    'Brasil': '<rect width="30" height="20" fill="#009c3b"/><path d="M15 2.5L27.5 10 15 17.5 2.5 10z" fill="#ffdf00"/><circle cx="15" cy="10" r="4.6" fill="#002776"/><path d="M10.6 9.2c3-1 6.3-.8 8.9.7" stroke="#fff" stroke-width=".9" fill="none"/>',
    'Itália': v3('#009246', '#fff', '#ce2b37'), 'França': v3('#0055a4', '#fff', '#ef4135'), 'Bélgica': v3('#000', '#fae042', '#ed2939'),
    'Irlanda': v3('#169b62', '#fff', '#ff883e'), 'Alemanha': h3('#000', '#dd0000', '#ffce00'), 'Áustria': h3('#ed2939', '#fff', '#ed2939'),
    'Países Baixos': h3('#ae1c28', '#fff', '#21468b'), 'Rússia': h3('#fff', '#0039a6', '#d52b1e'), 'Hungria': h3('#ce2939', '#fff', '#477050'),
    'Argentina': h3('#74acdf', '#fff', '#74acdf') + '<circle cx="15" cy="10" r="2" fill="#f6b40e"/>',
    'Espanha': '<rect width="30" height="20" fill="#aa151b"/><rect y="5" width="30" height="10" fill="#f1bf00"/>',
    'Portugal': '<rect width="30" height="20" fill="#da291c"/><rect width="12" height="20" fill="#046a38"/><circle cx="12" cy="10" r="3.6" fill="#ffe900"/><circle cx="12" cy="10" r="2" fill="#da291c" stroke="#fff" stroke-width=".7"/>',
    'Polônia': '<rect width="30" height="10" fill="#fff"/><rect y="10" width="30" height="10" fill="#dc143c"/>',
    'Ucrânia': '<rect width="30" height="10" fill="#0057b7"/><rect y="10" width="30" height="10" fill="#ffd700"/>',
    'Japão': '<rect width="30" height="20" fill="#fff"/><circle cx="15" cy="10" r="5.5" fill="#bc002d"/>',
    'Líbano': '<rect width="30" height="20" fill="#fff"/><rect width="30" height="5" fill="#ed1c24"/><rect y="15" width="30" height="5" fill="#ed1c24"/><path d="M15 6l3.5 6h-7z" fill="#00a651"/>',
    'Síria': h3('#ce1126', '#fff', '#000') + '<circle cx="11" cy="10" r="1.3" fill="#007a3d"/><circle cx="19" cy="10" r="1.3" fill="#007a3d"/>',
    'Suíça': '<rect width="30" height="20" fill="#d52b1e"/><rect x="13" y="4.5" width="4" height="11" fill="#fff"/><rect x="9.5" y="8" width="11" height="4" fill="#fff"/>',
    'Dinamarca': '<rect width="30" height="20" fill="#c60c30"/><rect x="9" width="3" height="20" fill="#fff"/><rect y="8.5" width="30" height="3" fill="#fff"/>',
    'Suécia': '<rect width="30" height="20" fill="#006aa7"/><rect x="9" width="3" height="20" fill="#fecc00"/><rect y="8.5" width="30" height="3" fill="#fecc00"/>',
    'Noruega': '<rect width="30" height="20" fill="#ba0c2f"/><rect x="8" width="5" height="20" fill="#fff"/><rect y="7.5" width="30" height="5" fill="#fff"/><rect x="9" width="3" height="20" fill="#00205b"/><rect y="8.5" width="30" height="3" fill="#00205b"/>',
    'Inglaterra': '<rect width="30" height="20" fill="#fff"/><rect x="13" width="4" height="20" fill="#ce1124"/><rect y="8" width="30" height="4" fill="#ce1124"/>',
    'Reino Unido': '<rect width="30" height="20" fill="#012169"/><path d="M0 0L30 20M30 0L0 20" stroke="#fff" stroke-width="4"/><path d="M0 0L30 20M30 0L0 20" stroke="#c8102e" stroke-width="1.6"/><path d="M15 0v20M0 10h30" stroke="#fff" stroke-width="6"/><path d="M15 0v20M0 10h30" stroke="#c8102e" stroke-width="3.4"/>',
    'Estados Unidos': '<rect width="30" height="20" fill="#fff"/>' + [0, 2, 4, 6, 8, 10, 12].map(i => `<rect y="${i * 1.54}" width="30" height="1.54" fill="#b22234"/>`).join('') + '<rect width="12" height="10.8" fill="#3c3b6e"/>',
    'Uruguai': '<rect width="30" height="20" fill="#fff"/>' + [1, 3, 5, 7].map(i => `<rect y="${i * 2.22}" width="30" height="2.22" fill="#0038a8"/>`).join('') + '<rect width="11" height="11" fill="#fff"/><circle cx="5.5" cy="5.5" r="2.4" fill="#fcd116"/>',
    'Paraguai': h3('#d52b1e', '#fff', '#0038a8'), 'Chile': '<rect width="30" height="10" fill="#fff"/><rect y="10" width="30" height="10" fill="#d52b1e"/><rect width="10" height="10" fill="#0039a6"/>',
    'Cabo Verde': '<rect width="30" height="20" fill="#003893"/><rect y="11" width="30" height="3" fill="#fff"/><rect y="12" width="30" height="1" fill="#cf2027"/>',
    'Angola': '<rect width="30" height="10" fill="#cc092f"/><rect y="10" width="30" height="10" fill="#000"/>',
    'Moçambique': h3('#009a44', '#000', '#fce100') + '<path d="M0 0L10 10 0 20z" fill="#d21034"/>'
  };
  A.COUNTRIES = Object.keys(FL).sort((a, b) => a.localeCompare(b, 'pt'));
  A.birthCountry = (p) => {
    const b = AF.birthEv(p); if (!b || !b.place) return null;
    const c = AF.placeParts(b.place)[0];
    return c && FL[c] ? c : null;
  };
  A.countriesOf = (p) => {
    const out = []; const c1 = A.birthCountry(p); if (c1) out.push(c1);
    if (p && p.cid2 && FL[p.cid2] && !out.includes(p.cid2)) out.push(p.cid2);
    return out;
  };
  A.flagSvg = (c, x, y, h) => FL[c] ? `<svg x="${x}" y="${y}" width="${h * 1.5}" height="${h}" viewBox="0 0 30 20"><title>${c}</title>${FL[c]}<rect width="30" height="20" fill="none" stroke="#0003" stroke-width=".8"/></svg>` : '';
  A.flagsHtml = (p, h) => A.countriesOf(p).map(c => `<svg class="flag" width="${(h || 12) * 1.5}" height="${h || 12}" viewBox="0 0 30 20" role="img" aria-label="${c}"><title>${c}</title>${FL[c]}<rect width="30" height="20" fill="none" stroke="#0003" stroke-width=".8"/></svg>`).join('');
})();
