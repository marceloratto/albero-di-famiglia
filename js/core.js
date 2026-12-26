/* Albero di Famiglia — núcleo sem DOM (dados, GEDCOM, datas, busca, parentesco).
   Funciona no navegador (window.AF) e no Node (module.exports). */
(function (global) {
  'use strict';

  /* ------------------------------------------------------------ texto */
  const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  const MES = ['jan.', 'fev.', 'mar.', 'abr.', 'mai.', 'jun.', 'jul.', 'ago.', 'set.', 'out.', 'nov.', 'dez.'];
  const MES_LONGO = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro',
    'outubro', 'novembro', 'dezembro'];
  const MES_IN = {
    jan: 1, janeiro: 1, january: 1, fev: 2, fevereiro: 2, feb: 2, february: 2, mar: 3, marco: 3, março: 3, march: 3,
    abr: 4, abril: 4, apr: 4, april: 4, mai: 5, maio: 5, may: 5, jun: 6, junho: 6, june: 6, jul: 7, julho: 7, july: 7,
    ago: 8, agosto: 8, aug: 8, august: 8, set: 9, setembro: 9, sep: 9, sept: 9, september: 9, out: 10, outubro: 10,
    oct: 10, october: 10, nov: 11, novembro: 11, november: 11, dez: 12, dezembro: 12, dec: 12, december: 12
  };

  function deaccent(s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
  function norm(s) { return deaccent(s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); }
  function phonWord(w) {
    w = norm(w).replace(/ /g, '');
    if (!w) return '';
    return w.replace(/^h/, '').replace(/chr/g, 'cr').replace(/ph/g, 'f').replace(/th/g, 't')
      .replace(/sch/g, 'x').replace(/ch/g, 'x').replace(/sh/g, 'x').replace(/lh/g, 'li').replace(/nh/g, 'ni')
      .replace(/gn/g, 'n').replace(/w/g, 'v').replace(/y/g, 'i').replace(/k/g, 'c').replace(/qu?/g, 'c')
      .replace(/c(?=[ei])/g, 's').replace(/g(?=[ei])/g, 'j').replace(/z/g, 's').replace(/x(?=[aeiou])/g, 'x')
      .replace(/h/g, '').replace(/(.)\1+/g, '$1').replace(/(.)[aeiou]$/, '$1');
  }
  function phon(s) { return norm(s).split(' ').filter(Boolean).map(phonWord).join(' '); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function uid() {
    const a = new Uint8Array(8);
    (global.crypto || require('crypto').webcrypto).getRandomValues(a);
    return Array.from(a, b => b.toString(16).padStart(2, '0')).join('').toUpperCase();
  }

  /* ------------------------------------------------------------ datas */
  // GEDCOM -> estrutura
  function parseOneDate(s) {
    s = String(s || '').trim().replace(/@#D[A-Z ]+@\s*/g, '');
    let m = s.match(/^(?:(\d{1,2}) )?(?:([A-Za-z]{3,9})\.? )?(\d{3,4})(?:\/(\d{2,4}))?(?: B\.?C\.?)?$/);
    if (m) {
      const mo = m[2] ? (MONTHS.indexOf(m[2].toUpperCase().slice(0, 3)) + 1 || MES_IN[m[2].toLowerCase()] || 0) : 0;
      return { y: +m[3], m: mo, d: m[1] ? +m[1] : 0, dual: m[4] || '' };
    }
    m = s.match(/^(\d{1,2}) ([A-Za-z]{3})$/);
    if (m) return { y: 0, m: MONTHS.indexOf(m[2].toUpperCase()) + 1, d: +m[1] };
    return null;
  }
  function parseDate(str) {
    const raw = String(str || '').trim();
    const r = { raw, q: '', a: null, b: null, text: '' };
    if (!raw) return r;
    let s = raw.toUpperCase();
    let m;
    const phrase = raw.match(/\(([^)]*)\)\s*$/);
    if (phrase) r.text = phrase[1];
    if ((m = s.match(/^BET (.+) AND (.+)$/))) { r.q = 'BET'; r.a = parseOneDate(m[1]); r.b = parseOneDate(m[2]); }
    else if ((m = s.match(/^FROM (.+) TO (.+)$/))) { r.q = 'FROMTO'; r.a = parseOneDate(m[1]); r.b = parseOneDate(m[2]); }
    else if ((m = s.match(/^FROM (.+)$/))) { r.q = 'FROM'; r.a = parseOneDate(m[1]); }
    else if ((m = s.match(/^TO (.+)$/))) { r.q = 'TO'; r.a = parseOneDate(m[1]); }
    else if ((m = s.match(/^(ABT|CAL|EST|BEF|AFT|INT)\.? (.+?)(?: \(.*\))?$/))) { r.q = m[1]; r.a = parseOneDate(m[2]); }
    else if (s.startsWith('(')) { r.q = 'TEXT'; }
    else { r.a = parseOneDate(s); if (!r.a) { r.q = 'TEXT'; r.text = raw; } }
    return r;
  }
  function dateYear(str) { const d = parseDate(str); return d.a && d.a.y ? d.a.y : (d.b && d.b.y ? d.b.y : null); }
  function dateSort(str) {
    const d = parseDate(str);
    const p = d.a && d.a.y ? d.a : d.b;
    if (!p || !p.y) return null;
    let v = p.y * 10000 + (p.m || 6) * 100 + (p.d || 15);
    if (d.q === 'BEF') v -= 1; if (d.q === 'AFT') v += 1;
    return v;
  }
  function fmtOne(p, long) {
    if (!p) return '';
    const mm = p.m ? (long ? MES_LONGO[p.m - 1] : MES[p.m - 1]) : '';
    const y = p.y ? (p.dual ? p.y + '/' + p.dual : String(p.y)) : '';
    if (long) return [p.d ? p.d + ' de' : '', mm ? mm + (y ? ' de' : '') : '', y].filter(Boolean).join(' ');
    return [p.d || '', mm, y].filter(Boolean).join(' ');
  }
  function fmtDate(str, long) {
    const d = parseDate(str);
    if (!d.raw) return '';
    const a = fmtOne(d.a, long), b = fmtOne(d.b, long);
    switch (d.q) {
      case 'ABT': return 'c. ' + a;
      case 'EST': return 'est. ' + a;
      case 'CAL': return 'calc. ' + a;
      case 'BEF': return 'antes de ' + a;
      case 'AFT': return 'depois de ' + a;
      case 'INT': return a + (d.text ? ' (' + d.text + ')' : '');
      case 'BET': return 'entre ' + a + ' e ' + b;
      case 'FROMTO': return 'de ' + a + ' a ' + b;
      case 'FROM': return 'desde ' + a;
      case 'TO': return 'até ' + a;
      case 'TEXT': return d.text || d.raw.replace(/^\(|\)$/g, '');
      default: return a || d.raw;
    }
  }
  function yearLabel(str) {
    const d = parseDate(str);
    const y = dateYear(str);
    if (!y) return '';
    return (['ABT', 'EST', 'CAL'].includes(d.q) ? 'c.' : d.q === 'BEF' ? '<' : d.q === 'AFT' ? '>' : '') + y;
  }
  // texto digitado (português ou GEDCOM) -> GEDCOM
  function inputToGed(input) {
    let s = String(input || '').trim();
    if (!s) return '';
    const t = deaccent(s).toLowerCase().replace(/\s+/g, ' ');
    const one = x => {
      x = x.trim().replace(/^em /, '');
      let m = x.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{3,4})$/);
      if (m && +m[2] >= 1 && +m[2] <= 12) return +m[1] + ' ' + MONTHS[+m[2] - 1] + ' ' + m[3];
      m = x.match(/^(\d{1,2})[\/.\-](\d{3,4})$/);
      if (m && +m[1] >= 1 && +m[1] <= 12) return MONTHS[+m[1] - 1] + ' ' + m[2];
      m = x.match(/^(\d{3,4})(?:\/(\d{2}))?$/);
      if (m) return x.toUpperCase();
      m = x.match(/^(?:(\d{1,2})(?: de)? )?([a-z]{3,9})\.?(?: de)? (\d{3,4})$/);
      if (m && MES_IN[m[2]]) return (m[1] ? +m[1] + ' ' : '') + MONTHS[MES_IN[m[2]] - 1] + ' ' + m[3];
      m = x.match(/^(\d{4})-(\d{2})-(\d{2})$/);
      if (m) return +m[3] + ' ' + MONTHS[+m[2] - 1] + ' ' + m[1];
      return null;
    };
    let m;
    if ((m = t.match(/^entre (.+) e (.+)$/)) && one(m[1]) && one(m[2])) return 'BET ' + one(m[1]) + ' AND ' + one(m[2]);
    if ((m = t.match(/^de (.+) (?:a|ate) (.+)$/)) && one(m[1]) && one(m[2])) return 'FROM ' + one(m[1]) + ' TO ' + one(m[2]);
    if ((m = t.match(/^(?:c\.?|ca\.?|cerca de|aprox\.?|aproximadamente(?: em)?|por volta de|~)\s*(.+)$/)) && one(m[1])) return 'ABT ' + one(m[1]);
    if ((m = t.match(/^(?:est\.?|estimado(?: em)?)\s*(.+)$/)) && one(m[1])) return 'EST ' + one(m[1]);
    if ((m = t.match(/^(?:calc\.?|calculado(?: em)?)\s*(.+)$/)) && one(m[1])) return 'CAL ' + one(m[1]);
    if ((m = t.match(/^(?:antes de|antes|<)\s*(.+)$/)) && one(m[1])) return 'BEF ' + one(m[1]);
    if ((m = t.match(/^(?:depois de|apos|depois|>)\s*(.+)$/)) && one(m[1])) return 'AFT ' + one(m[1]);
    if (one(t)) return one(t);
    const up = s.toUpperCase();
    if (parseDate(up).q !== 'TEXT' && parseDate(up).a) return up;
    return '(' + s.replace(/[()]/g, '') + ')';
  }
  function todayParts() { const d = new Date(); return { y: d.getFullYear(), m: d.getMonth() + 1, d: d.getDate() }; }

  /* ------------------------------------------------------------ tipos de evento */
  const EVENT_TYPES = {
    BIRT: 'Nascimento', CHR: 'Batismo', BAPM: 'Batismo', CONF: 'Crisma', FCOM: 'Primeira comunhão',
    DEAT: 'Falecimento', BURI: 'Sepultamento', CREM: 'Cremação', ADOP: 'Adoção', NATU: 'Naturalização',
    EMIG: 'Emigração', IMMI: 'Imigração', CENS: 'Recenseamento', PROB: 'Inventário', WILL: 'Testamento',
    GRAD: 'Formatura', RETI: 'Aposentadoria', RESI: 'Residência', OCCU: 'Profissão', EDUC: 'Educação',
    RELI: 'Religião', NATI: 'Nacionalidade', TITL: 'Título', ORDN: 'Ordenação', BARM: 'Bar mitzvá',
    BASM: 'Bat mitzvá', BLES: 'Bênção', DSCR: 'Descrição física', IDNO: 'Identificação', PROP: 'Propriedade',
    _MILT: 'Serviço militar', MILI: 'Serviço militar', EVEN: 'Evento', FACT: 'Fato',
    MARR: 'Casamento', DIV: 'Divórcio', ENGA: 'Noivado', MARB: 'Proclamas', MARC: 'Contrato de casamento',
    MARL: 'Licença de casamento', MARS: 'Acordo de casamento', ANUL: 'Anulação', DIVF: 'Pedido de divórcio'
  };
  const PERSON_EVENT_TAGS = ['BIRT', 'CHR', 'BAPM', 'CONF', 'FCOM', 'DEAT', 'BURI', 'CREM', 'ADOP', 'NATU', 'EMIG', 'IMMI',
    'CENS', 'PROB', 'WILL', 'GRAD', 'RETI', 'RESI', 'OCCU', 'EDUC', 'RELI', 'NATI', 'TITL', 'ORDN', 'BARM', 'BASM', 'BLES',
    'DSCR', 'IDNO', 'PROP', '_MILT', 'MILI', 'EVEN', 'FACT', 'CAST', 'NCHI', 'NMR', '_DEG', '_ELEC', '_EMPLOY', '_EXCM',
    '_MDCL', '_MILTID', '_HEIG', '_WEIG'];
  const FAMILY_EVENT_TAGS = ['MARR', 'DIV', 'ENGA', 'MARB', 'MARC', 'MARL', 'MARS', 'ANUL', 'DIVF', 'CENS', 'EVEN', 'RESI'];
  const VALUE_EVENTS = ['OCCU', 'EDUC', 'RELI', 'NATI', 'TITL', 'DSCR', 'IDNO', 'PROP', 'CAST', 'NCHI', 'NMR', 'FACT'];
  const STATUS_PT = {
    'Separation': 'Separados', 'Separated': 'Separados', 'Widowed': 'Viuvez', 'Divorced': 'Divorciados',
    'Married': 'Casados', 'Engaged': 'Noivos', 'Partners': 'Parceiros', 'Friends': 'Amigos',
    'Unknown': 'Desconhecida', 'Other': 'Outra'
  };
  function statusPt(s) { return String(s || '').split(/;\s*/).filter(Boolean).map(x => STATUS_PT[x] || x).join('; '); }
  function evLabel(e) { return e.type === 'EVEN' || e.type === 'FACT' ? (e.kind || EVENT_TYPES[e.type]) : (EVENT_TYPES[e.type] || e.kind || e.type); }

  /* ------------------------------------------------------------ modelo */
  function emptyTree(name) {
    return { meta: { name: name || 'Minha árvore', root: null, created: Date.now(), version: 1 }, people: {}, families: {}, sources: {}, extras: [] };
  }
  function blankPerson(id) {
    return { id, given: '', surname: '', nick: '', married: '', sex: 'U', deceased: false, events: [], notes: '',
      emails: [], phones: [], cites: [], photo: null, fotos: [], famc: [], fams: [], rin: null, uid: uid(), x: [], aviso: null, cid2: '' };
  }
  function blankFamily(id) { return { id, husb: null, wife: null, children: [], events: [], notes: '', status: '', cites: [], x: [] }; }
  function normalizePerson(p) {
    const b = blankPerson(p.id);
    for (const k of Object.keys(b)) if (p[k] !== undefined && p[k] !== null) b[k] = p[k];
    if (p.photo) b.photo = p.photo;
    if (!p.uid) b.uid = uid();
    return b;
  }
  function normalizeFamily(f) {
    const b = blankFamily(f.id);
    for (const k of Object.keys(b)) if (f[k] !== undefined && f[k] !== null) b[k] = f[k];
    return b;
  }

  function nextId(tree, prefix) {
    const pool = prefix === 'I' ? tree.people : prefix === 'F' ? tree.families : tree.sources;
    let max = 0;
    for (const k in pool) { const m = k.match(/^[A-Z]+(\d+)$/); if (m) max = Math.max(max, +m[1]); }
    let n = max + 1;
    while (pool[prefix + n]) n++;
    return prefix + n;
  }

  /* ------------------------------------------------------------ consultas */
  function P(tree, id) { return id ? tree.people[id] || null : null; }
  function Fm(tree, id) { return id ? tree.families[id] || null : null; }
  function fullName(p, opts) {
    if (!p) return '';
    const n = [p.given, p.surname].filter(Boolean).join(' ').trim();
    if (n) return n;
    if (opts && opts.blank) return '';
    return p.sex === 'F' ? 'Desconhecida' : 'Desconhecido';
  }
  function getEvent(p, type) { return p && p.events ? p.events.find(e => e.type === type) || null : null; }
  function birthEv(p) { return getEvent(p, 'BIRT') || getEvent(p, 'CHR') || getEvent(p, 'BAPM'); }
  function deathEv(p) { return getEvent(p, 'DEAT') || getEvent(p, 'BURI') || getEvent(p, 'CREM'); }
  function birthYear(p) { const e = birthEv(p); return e && e.date ? dateYear(e.date) : null; }
  function deathYear(p) { const e = deathEv(p); return e && e.date ? dateYear(e.date) : null; }
  function isDeceased(p) { return !!(p && (p.deceased || getEvent(p, 'DEAT') || getEvent(p, 'BURI') || getEvent(p, 'CREM'))); }
  function lifespan(p) {
    const b = birthEv(p), d = deathEv(p);
    const by = b && b.date ? yearLabel(b.date) : '', dy = d && d.date ? yearLabel(d.date) : '';
    if (!by && !dy) return isDeceased(p) ? '†' : '';
    const old = b && b.date && dateYear(b.date) && dateYear(b.date) < todayParts().y - 110;
    if (isDeceased(p) || old) return (by || '?') + '–' + (dy || '?');
    return by ? by + '–' : '';
  }
  function parentsOf(tree, id) {
    const p = P(tree, id); if (!p) return [];
    const out = [];
    for (const fid of p.famc) { const f = Fm(tree, fid); if (!f) continue; if (f.husb) out.push(f.husb); if (f.wife) out.push(f.wife); }
    return out;
  }
  function fatherMother(tree, id) {
    const p = P(tree, id); const f = p && p.famc[0] ? Fm(tree, p.famc[0]) : null;
    return { fam: f, father: f && f.husb || null, mother: f && f.wife || null };
  }
  function spousesOf(tree, id) {
    const p = P(tree, id); if (!p) return [];
    const out = [];
    for (const fid of p.fams) { const f = Fm(tree, fid); if (!f) continue; const s = f.husb === id ? f.wife : f.husb; out.push({ fam: f, spouse: s }); }
    return out;
  }
  function childrenOf(tree, id) {
    const out = [];
    for (const { fam } of spousesOf(tree, id)) for (const c of fam.children) if (!out.includes(c)) out.push(c);
    return out;
  }
  function siblingsOf(tree, id) {
    const p = P(tree, id); if (!p) return [];
    const out = [];
    for (const fid of p.famc) { const f = Fm(tree, fid); if (!f) continue; for (const c of f.children) if (c !== id && !out.includes(c)) out.push(c); }
    // meio-irmãos por outros casamentos dos pais
    for (const par of parentsOf(tree, id)) for (const c of childrenOf(tree, par)) if (c !== id && !out.includes(c)) out.push(c);
    return out;
  }
  function sortByBirth(tree, ids) {
    return ids.slice().sort((a, b) => {
      const ea = birthEv(P(tree, a)), eb = birthEv(P(tree, b));
      const sa = ea && ea.date ? dateSort(ea.date) : 9e9, sb = eb && eb.date ? dateSort(eb.date) : 9e9;
      return sa - sb;
    });
  }
  function estBirthYear(tree, id, depth) {
    const p = P(tree, id); if (!p) return null;
    const y = birthYear(p); if (y) return y;
    if ((depth || 0) > 2) return null;
    for (const c of childrenOf(tree, id)) { const cy = birthYear(P(tree, c)); if (cy) return cy - 28; }
    for (const s of spousesOf(tree, id)) { const sy = s.spouse && birthYear(P(tree, s.spouse)); if (sy) return sy; }
    for (const par of parentsOf(tree, id)) { const py = birthYear(P(tree, par)); if (py) return py + 28; }
    for (const c of childrenOf(tree, id)) { const cy = estBirthYear(tree, c, (depth || 0) + 1); if (cy) return cy - 28; }
    return null;
  }
  function maybeLiving(tree, id) {
    const p = P(tree, id); if (!p || isDeceased(p)) return false;
    const y = estBirthYear(tree, id);
    return y == null ? true : y > todayParts().y - 105;
  }
  function ageAt(p, dateStr) {
    const b = birthEv(p); if (!b || !b.date || !dateStr) return null;
    const pb = parseDate(b.date), pe = parseDate(dateStr);
    if (!pb.a || !pe.a || !pb.a.y || !pe.a.y) return null;
    let age = pe.a.y - pb.a.y;
    if (pb.a.m && pe.a.m && (pe.a.m < pb.a.m || (pe.a.m === pb.a.m && pb.a.d && pe.a.d && pe.a.d < pb.a.d))) age--;
    const approx = !!(pb.q || pe.q || !pb.a.m || !pe.a.m);
    return { age, approx };
  }
  function currentAge(p) {
    if (isDeceased(p)) { const d = deathEv(p); return d && d.date ? ageAt(p, d.date) : null; }
    const t = todayParts();
    return ageAt(p, t.d + ' ' + MONTHS[t.m - 1] + ' ' + t.y);
  }

  /* ------------------------------------------------------------ GEDCOM: leitura */
  function gedLines(text) {
    text = String(text || '').replace(/^\uFEFF/, '');
    const lines = text.split(/\r\n|\r|\n/);
    const root = { lvl: -1, ch: [] };
    const stack = [root];
    for (let raw of lines) {
      if (!raw.trim()) continue;
      const m = raw.match(/^\s*(\d+)\s+(?:(@[^@]+@)\s+)?([A-Za-z0-9_]+)(?: (.*))?$/);
      if (!m) { // linha quebrada: anexa ao valor anterior
        const last = stack[stack.length - 1];
        if (last && last.tag) last.val = (last.val || '') + '\n' + raw;
        continue;
      }
      const lvl = +m[1];
      const node = { lvl, xref: m[2] || null, tag: m[3].toUpperCase(), val: m[4] != null ? m[4] : '', ch: [] };
      while (stack.length && stack[stack.length - 1].lvl >= lvl) stack.pop();
      const parent = stack[stack.length - 1] || root;
      if (node.tag === 'CONC' && parent.tag) { parent.val = (parent.val || '') + node.val; continue; }
      if (node.tag === 'CONT' && parent.tag) { parent.val = (parent.val || '') + '\n' + node.val; continue; }
      parent.ch.push(node);
      stack.push(node);
    }
    return root.ch;
  }
  function child(n, tag) { return n.ch.find(c => c.tag === tag) || null; }
  function childVal(n, tag) { const c = child(n, tag); return c ? c.val : ''; }
  function nodeToLines(n, baseLvl) {
    const out = [];
    (function walk(x, lvl) {
      out.push(lvl + (x.xref ? ' ' + x.xref : '') + ' ' + x.tag + (x.val !== '' && x.val != null ? ' ' + x.val : ''));
      for (const c of x.ch) walk(c, lvl + 1);
    })(n, baseLvl);
    return out;
  }
  const xr = v => String(v || '').replace(/^@|@$/g, '');

  function parseCitation(n, notesById) {
    const c = {};
    if (/^@.+@$/.test(n.val)) c.source = xr(n.val); else if (n.val) c.text = n.val;
    for (const k of n.ch) {
      if (k.tag === 'PAGE') c.page = k.val;
      else if (k.tag === 'QUAY') c.quality = k.val;
      else if (k.tag === 'DATA') {
        for (const d of k.ch) { if (d.tag === 'DATE') c.date = d.val; if (d.tag === 'TEXT') c.text = (c.text ? c.text + '\n' : '') + d.val; }
      } else if (k.tag === 'TEXT') c.text = (c.text ? c.text + '\n' : '') + k.val;
      else if (k.tag === 'NOTE') c.note = noteText(k, notesById);
      else if (k.tag === 'DATE') c.date = k.val;
    }
    return c;
  }
  function noteText(n, notesById) {
    if (/^@.+@$/.test(n.val)) { if (notesById._used) notesById._used.add(xr(n.val)); return notesById[xr(n.val)] || ''; }
    return n.val || '';
  }
  function parseEvent(n, notesById) {
    const e = { type: n.tag };
    if (n.val && n.val !== 'Y') {
      if (VALUE_EVENTS.includes(n.tag) || n.tag === 'EVEN' || n.tag.startsWith('_')) e.value = n.val;
      else e.value = n.val;
    }
    const extra = [];
    for (const k of n.ch) {
      switch (k.tag) {
        case 'DATE': e.date = k.val; break;
        case 'PLAC': e.place = k.val; break;
        case 'TYPE': e.kind = k.val; break;
        case 'AGE': e.age = k.val; break;
        case 'CAUS': e.cause = k.val; break;
        case 'NOTE': e.note = (e.note ? e.note + '\n' : '') + noteText(k, notesById); break;
        case 'SOUR': (e.cites = e.cites || []).push(parseCitation(k, notesById)); break;
        case 'ADDR': e.addr = [k.val].concat(k.ch.filter(z => /^(ADR1|ADR2|CITY|STAE|POST|CTRY)$/.test(z.tag)).map(z => z.val)).filter(Boolean).join(', '); break;
        default: extra.push(...nodeToLines(k, 2));
      }
    }
    if (n.tag.startsWith('_') && !EVENT_TYPES[n.tag]) { e.kind = e.kind || n.tag.slice(1); e.type = 'EVEN'; }
    if (extra.length) e.x = extra;
    return e;
  }
  function parseName(n, p) {
    let v = n.val || '';
    const m = v.match(/^(.*?)\/(.*?)\/(.*)$/);
    let given = v, surname = '';
    if (m) { given = (m[1] + ' ' + m[3]).trim(); surname = m[2].trim(); }
    const g = childVal(n, 'GIVN'), s = childVal(n, 'SURN');
    if (g) given = g;
    if (s) surname = s;
    const spfx = childVal(n, 'SPFX');
    if (spfx && surname && !surname.toLowerCase().startsWith(spfx.toLowerCase())) surname = spfx + ' ' + surname;
    p.given = given.replace(/\s+/g, ' ').trim();
    p.surname = surname.replace(/\s+/g, ' ').trim();
    const nick = childVal(n, 'NICK'); if (nick) p.nick = nick;
    const mar = childVal(n, '_MARNM') || childVal(n, '_MARRNM') || childVal(n, '_MARN'); if (mar) p.married = mar;
    const extra = n.ch.filter(c => !['GIVN', 'SURN', 'NICK', '_MARNM', '_MARRNM', '_MARN', 'SPFX'].includes(c.tag));
    for (const c of extra) p.x.push(...nodeToLines({ lvl: 1, tag: '_NAMEPART', val: c.tag + (c.val ? ' ' + c.val : ''), ch: [] }, 1));
  }

  function parseGedcom(text, opts) {
    const recs = gedLines(text);
    const tree = emptyTree((opts && opts.name) || 'Minha árvore');
    const notesById = {};
    Object.defineProperty(notesById, '_used', { value: new Set(), enumerable: false });
    for (const r of recs) if (r.tag === 'NOTE' && r.xref) notesById[xr(r.xref)] = [r.val || ''].concat(r.ch.filter(c => c.tag !== 'CHAN' && c.tag !== 'SOUR').map(c => c.val)).join('');
    let head = null;
    const pendingNotes = [];
    const stats = { people: 0, families: 0, sources: 0, ignored: 0 };
    for (const r of recs) {
      if (r.tag === 'HEAD') { head = r; continue; }
      if (r.tag === 'TRLR') continue;
      if (r.tag === 'INDI') {
        const p = blankPerson(xr(r.xref) || nextId(tree, 'I'));
        let nameDone = false;
        for (const n of r.ch) {
          switch (n.tag) {
            case 'NAME': if (!nameDone) { parseName(n, p); nameDone = true; } else p.x.push(...nodeToLines(n, 1)); break;
            case 'SEX': p.sex = /^[MF]$/i.test(n.val) ? n.val.toUpperCase() : 'U'; break;
            case 'FAMC': p.famc.push(xr(n.val)); if (n.ch.length) p.x.push(...nodeToLines(n, 1).map((l, i) => i === 0 ? '1 _FAMCX ' + xr(n.val) : l)); break;
            case 'FAMS': p.fams.push(xr(n.val)); break;
            case 'NOTE': p.notes = (p.notes ? p.notes + '\n\n' : '') + noteText(n, notesById); break;
            case 'SOUR': p.cites.push(parseCitation(n, notesById)); break;
            case 'EMAIL': case '_EMAIL': p.emails.push(n.val); break;
            case 'PHON': p.phones.push(n.val); break;
            case 'RIN': p.rin = n.val; break;
            case '_UID': p.uid = n.val; break;
            case 'CHAN': case '_UPD': break;
            case '_PHOTO': case 'OBJE': p.x.push(...nodeToLines(n, 1)); break;
            case 'DEAT':
              if ((n.val === 'Y' || !n.val) && !n.ch.length) { p.deceased = true; break; }
              p.events.push(parseEvent(n, notesById)); p.deceased = true; break;
            default:
              if (PERSON_EVENT_TAGS.includes(n.tag) || (n.tag.startsWith('_') && (child(n, 'DATE') || child(n, 'PLAC')))) {
                p.events.push(parseEvent(n, notesById));
                if (['BURI', 'CREM'].includes(n.tag)) p.deceased = true;
              } else p.x.push(...nodeToLines(n, 1));
          }
        }
        tree.people[p.id] = p; stats.people++;
      } else if (r.tag === 'FAM') {
        const f = blankFamily(xr(r.xref) || nextId(tree, 'F'));
        for (const n of r.ch) {
          switch (n.tag) {
            case 'HUSB': f.husb = xr(n.val); break;
            case 'WIFE': f.wife = xr(n.val); break;
            case 'CHIL': f.children.push(xr(n.val)); break;
            case 'NOTE': f.notes = (f.notes ? f.notes + '\n\n' : '') + noteText(n, notesById); break;
            case 'SOUR': f.cites.push(parseCitation(n, notesById)); break;
            case '_STAT': case '_STATUS': f.status = n.val; break;
            case 'RIN': case '_UID': case 'CHAN': case '_UPD': break;
            default:
              if (FAMILY_EVENT_TAGS.includes(n.tag)) f.events.push(parseEvent(n, notesById));
              else f.x.push(...nodeToLines(n, 1));
          }
        }
        tree.families[f.id] = f; stats.families++;
      } else if (r.tag === 'SOUR' && r.xref) {
        const s = { id: xr(r.xref), title: '', author: '', publ: '', text: '', x: [] };
        for (const n of r.ch) {
          if (n.tag === 'TITL') s.title = n.val; else if (n.tag === 'AUTH') s.author = n.val;
          else if (n.tag === 'PUBL') s.publ = n.val; else if (n.tag === 'TEXT') s.text = n.val;
          else if (n.tag === 'NOTE') s.text = (s.text ? s.text + '\n' : '') + noteText(n, notesById);
          else if (!['CHAN', '_UPD', 'RIN'].includes(n.tag)) s.x.push(...nodeToLines(n, 1));
        }
        if (!s.title) s.title = s.id;
        tree.sources[s.id] = s; stats.sources++;
      } else if (r.tag === 'NOTE') {
        // notas usadas por referência já foram copiadas para as pessoas; as soltas ficam como extras
        pendingNotes.push(r);
      } else {
        tree.extras.push(nodeToLines(r, 0).join('\n')); stats.ignored++;
      }
    }
    for (const r of pendingNotes) if (!notesById._used.has(xr(r.xref))) tree.extras.push(nodeToLines(r, 0).join('\n'));
    repairLinks(tree);
    if (head) {
      const src = childVal(head, 'SOUR');
      tree.meta.importedFrom = src || 'GEDCOM';
      const file = childVal(head, 'FILE');
      const m = file && file.match(/in (.+?) on /);
      if (m && !(opts && opts.name)) tree.meta.name = m[1];
    }
    // raiz: indicada no cabeçalho (_ROOT/_HME) ou a primeira pessoa
    const hroot = head ? xr(childVal(head, '_ROOT') || childVal(head, '_HME') || childVal(head, '_HOME')) : '';
    tree.meta.root = hroot && tree.people[hroot] ? hroot : (Object.keys(tree.people)[0] || null);
    if (hroot && tree.people[hroot]) tree.meta.rootFromFile = true;
    tree.meta.stats = stats;
    return tree;
  }

  // garante que famc/fams e as famílias concordam
  function repairLinks(tree) {
    for (const id in tree.people) { const p = tree.people[id]; p.famc = []; p.fams = []; }
    for (const fid in tree.families) {
      const f = tree.families[fid];
      for (const k of ['husb', 'wife']) if (f[k] && !tree.people[f[k]]) f[k] = null;
      f.children = f.children.filter((c, i, a) => tree.people[c] && a.indexOf(c) === i);
      if (!f.husb && !f.wife && !f.children.length) { delete tree.families[fid]; continue; }
      if (f.husb) tree.people[f.husb].fams.push(fid);
      if (f.wife && f.wife !== f.husb) tree.people[f.wife].fams.push(fid);
      for (const c of f.children) tree.people[c].famc.push(fid);
    }
  }

  /* ------------------------------------------------------------ GEDCOM: escrita */
  function gedValueLines(lvl, tag, value) {
    // quebra em CONT (nova linha) e CONC (linhas longas), sem cortar espaços
    const out = [];
    const parts = String(value == null ? '' : value).split('\n');
    parts.forEach((part, i) => {
      let first = true;
      let rest = part;
      const t = i === 0 ? tag : 'CONT';
      const l = i === 0 ? lvl : lvl + 1;
      do {
        let chunk = rest;
        if (chunk.length > 200) {
          let cut = 200;
          while (cut > 120 && (rest[cut] === ' ' || rest[cut - 1] === ' ')) cut--;
          chunk = rest.slice(0, cut);
        }
        rest = rest.slice(chunk.length);
        if (first) out.push(l + ' ' + t + (chunk !== '' ? ' ' + chunk : '')); else out.push((i === 0 ? lvl + 1 : lvl + 1) + ' CONC ' + chunk);
        first = false;
      } while (rest.length);
    });
    return out;
  }
  function gedDateToday() { const t = todayParts(); return t.d + ' ' + MONTHS[t.m - 1] + ' ' + t.y; }
  function citeLines(c, lvl) {
    const out = [];
    if (c.source) out.push(lvl + ' SOUR @' + c.source + '@'); else out.push(...gedValueLines(lvl, 'SOUR', c.text || ''));
    if (c.page) out.push(...gedValueLines(lvl + 1, 'PAGE', c.page));
    if (c.quality) out.push((lvl + 1) + ' QUAY ' + c.quality);
    if (c.source && (c.date || c.text)) {
      out.push((lvl + 1) + ' DATA');
      if (c.date) out.push((lvl + 2) + ' DATE ' + c.date);
      if (c.text) out.push(...gedValueLines(lvl + 2, 'TEXT', c.text));
    }
    if (c.note) out.push(...gedValueLines(lvl + 1, 'NOTE', c.note));
    return out;
  }
  function eventLines(e) {
    const out = [];
    const tag = /^[A-Z_][A-Z0-9_]*$/.test(e.type) ? e.type : 'EVEN';
    const hasDetail = e.date || e.place || e.kind || e.age || e.cause || e.note || (e.cites && e.cites.length) || e.addr;
    out.push(...gedValueLines(1, tag, e.value || (!hasDetail && tag === 'DEAT' ? 'Y' : '')));
    if (e.kind) out.push('2 TYPE ' + e.kind);
    if (e.date) out.push('2 DATE ' + e.date);
    if (e.place) out.push(...gedValueLines(2, 'PLAC', e.place));
    if (e.addr) out.push(...gedValueLines(2, 'ADDR', e.addr));
    if (e.age) out.push('2 AGE ' + e.age);
    if (e.cause) out.push(...gedValueLines(2, 'CAUS', e.cause));
    if (e.note) out.push(...gedValueLines(2, 'NOTE', e.note));
    for (const c of e.cites || []) out.push(...citeLines(c, 2));
    if (e.x) out.push(...e.x);
    return out;
  }
  function toGedcom(tree, opts) {
    opts = opts || {};
    const hide = opts.hideLiving ? id => maybeLiving(tree, id) : () => false;
    const L = ['0 HEAD', '1 SOUR ALBERO_DI_FAMIGLIA', '2 NAME Albero di Famiglia', '2 VERS 1.0', '1 DATE ' + gedDateToday(),
      '1 GEDC', '2 VERS 5.5.1', '2 FORM LINEAGE-LINKED', '1 CHAR UTF-8', '1 LANG Portuguese'];
    L.push(...gedValueLines(1, 'FILE', 'Exportado do Albero di Famiglia: ' + (tree.meta.name || '')));
    if (tree.meta.root && tree.people[tree.meta.root]) L.push('1 _ROOT @' + tree.meta.root + '@');
    const ids = Object.keys(tree.people).sort(idCompare);
    for (const id of ids) {
      const p = tree.people[id];
      L.push('0 @' + id + '@ INDI');
      if (hide(id)) {
        L.push('1 NAME Vivo /' + (p.surname || '') + '/', '1 SEX ' + (p.sex || 'U'));
      } else {
        L.push(...gedValueLines(1, 'NAME', (p.given || '') + ' /' + (p.surname || '') + '/'));
        if (p.given) L.push(...gedValueLines(2, 'GIVN', p.given));
        if (p.surname) L.push(...gedValueLines(2, 'SURN', p.surname));
        if (p.nick) L.push(...gedValueLines(2, 'NICK', p.nick));
        if (p.married) L.push(...gedValueLines(2, '_MARNM', p.married));
        L.push('1 SEX ' + (p.sex || 'U'));
        for (const e of p.events) L.push(...eventLines(e));
        if (p.deceased && !p.events.some(e => ['DEAT', 'BURI', 'CREM'].includes(e.type))) L.push('1 DEAT Y');
        for (const m of p.emails || []) L.push(...gedValueLines(1, 'EMAIL', m));
        for (const m of p.phones || []) L.push(...gedValueLines(1, 'PHON', m));
        if (p.notes) L.push(...gedValueLines(1, 'NOTE', p.notes));
        for (const c of p.cites || []) L.push(...citeLines(c, 1));
        for (const l of p.x || []) if (!/^1 _FAMCX/.test(l)) L.push(l);
      }
      for (const f of p.famc) L.push('1 FAMC @' + f + '@');
      for (const f of p.fams) L.push('1 FAMS @' + f + '@');
      if (p.rin != null && p.rin !== '') L.push('1 RIN ' + p.rin);
      if (p.uid) L.push('1 _UID ' + p.uid);
    }
    for (const id of Object.keys(tree.families).sort(idCompare)) {
      const f = tree.families[id];
      const priv = (f.husb && hide(f.husb)) || (f.wife && hide(f.wife));
      L.push('0 @' + id + '@ FAM');
      if (f.husb) L.push('1 HUSB @' + f.husb + '@');
      if (f.wife) L.push('1 WIFE @' + f.wife + '@');
      for (const c of f.children) L.push('1 CHIL @' + c + '@');
      if (!priv) {
        for (const e of f.events) L.push(...eventLines(e));
        if (f.status) L.push(...gedValueLines(1, '_STAT', f.status));
        if (f.notes) L.push(...gedValueLines(1, 'NOTE', f.notes));
        for (const c of f.cites || []) L.push(...citeLines(c, 1));
        for (const l of f.x || []) L.push(l);
      }
    }
    for (const id of Object.keys(tree.sources).sort(idCompare)) {
      const s = tree.sources[id];
      L.push('0 @' + id + '@ SOUR');
      if (s.title) L.push(...gedValueLines(1, 'TITL', s.title));
      if (s.author) L.push(...gedValueLines(1, 'AUTH', s.author));
      if (s.publ) L.push(...gedValueLines(1, 'PUBL', s.publ));
      if (s.text) L.push(...gedValueLines(1, 'TEXT', s.text));
      for (const l of s.x || []) L.push(l);
    }
    for (const ex of tree.extras || []) L.push(...String(ex).split('\n'));
    L.push('0 TRLR');
    return L.join('\r\n') + '\r\n';
  }
  function idCompare(a, b) {
    const na = +(String(a).match(/\d+/) || [0])[0], nb = +(String(b).match(/\d+/) || [0])[0];
    return na - nb || String(a).localeCompare(String(b));
  }

  /* ------------------------------------------------------------ alterações (com registro para desfazer) */
  // Cada alteração passa por um "lote": guarda o estado anterior dos registros tocados.
  function Batch(tree, label) { this.tree = tree; this.label = label; this.before = { people: {}, families: {}, sources: {}, meta: null }; }
  Batch.prototype.touchP = function (id) { if (!(id in this.before.people)) this.before.people[id] = this.tree.people[id] ? clone(this.tree.people[id]) : null; return this.tree.people[id]; };
  Batch.prototype.touchF = function (id) { if (!(id in this.before.families)) this.before.families[id] = this.tree.families[id] ? clone(this.tree.families[id]) : null; return this.tree.families[id]; };
  Batch.prototype.touchS = function (id) { if (!(id in this.before.sources)) this.before.sources[id] = this.tree.sources[id] ? clone(this.tree.sources[id]) : null; return this.tree.sources[id]; };
  Batch.prototype.touchMeta = function () { if (!this.before.meta) this.before.meta = clone(this.tree.meta); return this.tree.meta; };
  Batch.prototype.changed = function () {
    return { people: Object.keys(this.before.people), families: Object.keys(this.before.families), sources: Object.keys(this.before.sources), meta: !!this.before.meta };
  };
  function clone(o) { return o == null ? o : JSON.parse(JSON.stringify(o)); }

  function addPerson(b, data) {
    const id = data && data.id && !b.tree.people[data.id] ? data.id : nextId(b.tree, 'I');
    b.touchP(id);
    const p = normalizePerson(Object.assign(blankPerson(id), data || {}, { id, famc: [], fams: [] }));
    b.tree.people[id] = p;
    if (!b.tree.meta.root) { b.touchMeta(); b.tree.meta.root = id; }
    return id;
  }
  function addFamily(b, data) {
    const id = nextId(b.tree, 'F');
    b.touchF(id);
    b.tree.families[id] = normalizeFamily(Object.assign(blankFamily(id), data || {}, { id }));
    return id;
  }
  function linkSpouse(b, fid, role, pid) {
    const f = b.touchF(fid);
    const old = f[role];
    if (old === pid) return;
    if (old) { const op = b.touchP(old); op.fams = op.fams.filter(x => x !== fid); }
    f[role] = pid;
    if (pid) { const p = b.touchP(pid); if (!p.fams.includes(fid)) p.fams.push(fid); }
  }
  function linkChild(b, fid, cid) {
    const f = b.touchF(fid);
    if (!f.children.includes(cid)) f.children.push(cid);
    const c = b.touchP(cid);
    if (!c.famc.includes(fid)) c.famc.push(fid);
    sortChildren(b, fid);
  }
  function sortChildren(b, fid) {
    const f = b.tree.families[fid];
    const sorted = sortByBirth(b.tree, f.children);
    if (sorted.join() !== f.children.join()) { b.touchF(fid); f.children = sorted; }
  }
  function unlinkChild(b, fid, cid) {
    const f = b.touchF(fid); f.children = f.children.filter(x => x !== cid);
    const c = b.touchP(cid); c.famc = c.famc.filter(x => x !== fid);
    cleanupFamily(b, fid);
  }
  function cleanupFamily(b, fid) {
    const f = b.tree.families[fid]; if (!f) return;
    const members = [f.husb, f.wife].filter(Boolean).length + f.children.length;
    const empty = !f.events.length && !f.notes && !(f.cites || []).length;
    if (members === 0 || (members === 1 && f.children.length === 0 && empty)) {
      b.touchF(fid);
      for (const k of ['husb', 'wife']) if (f[k]) { const p = b.touchP(f[k]); p.fams = p.fams.filter(x => x !== fid); }
      delete b.tree.families[fid];
    }
  }
  function unlinkSpouse(b, fid, pid) {
    const f = b.touchF(fid);
    if (f.husb === pid) f.husb = null; if (f.wife === pid) f.wife = null;
    const p = b.touchP(pid); p.fams = p.fams.filter(x => x !== fid);
    cleanupFamily(b, fid);
  }
  function roleFor(sex, f) { if (sex === 'F') return f.wife ? (f.husb ? null : 'husb') : 'wife'; if (sex === 'M') return f.husb ? (f.wife ? null : 'wife') : 'husb'; return f.husb ? (f.wife ? null : 'wife') : 'husb'; }

  // adiciona pai ou mãe a uma pessoa (cria a família de origem se preciso)
  function addParent(b, childId, parentId) {
    const t = b.tree; const c = t.people[childId]; const par = t.people[parentId];
    let fid = c.famc[0];
    if (!fid) {
      // se o novo pai/mãe já tem família com só um cônjuge, sem o outro, reaproveita? cria nova
      fid = addFamily(b, {});
      linkChild(b, fid, childId);
    }
    const f = t.families[fid];
    const role = par.sex === 'F' ? 'wife' : par.sex === 'M' ? 'husb' : (f.husb ? 'wife' : 'husb');
    if (f[role] && f[role] !== parentId) throw new Error(role === 'husb' ? 'Esta pessoa já tem pai cadastrado.' : 'Esta pessoa já tem mãe cadastrada.');
    // se o pai/mãe já forma casal com o outro genitor em outra família, une
    linkSpouse(b, fid, role, parentId);
    return fid;
  }
  function addSpouse(b, personId, spouseId) {
    const t = b.tree; const p = t.people[personId]; const s = t.people[spouseId];
    for (const fid of p.fams) { const f = t.families[fid]; if (f.husb === spouseId || f.wife === spouseId) return fid; }
    // família só com a pessoa (filhos sem o outro cônjuge): completa
    for (const fid of p.fams) {
      const f = t.families[fid];
      const other = f.husb === personId ? 'wife' : 'husb';
      if (!f[other]) { linkSpouse(b, fid, other, spouseId); return fid; }
    }
    const fid = addFamily(b, {});
    const pr = p.sex === 'F' ? 'wife' : p.sex === 'M' ? 'husb' : (s.sex === 'M' ? 'wife' : 'husb');
    linkSpouse(b, fid, pr, personId);
    linkSpouse(b, fid, pr === 'husb' ? 'wife' : 'husb', spouseId);
    return fid;
  }
  function addChild(b, parentId, childId, familyId) {
    const t = b.tree; const p = t.people[parentId];
    let fid = familyId;
    if (!fid) fid = p.fams.length === 1 ? p.fams[0] : null;
    if (!fid) {
      fid = addFamily(b, {});
      linkSpouse(b, fid, p.sex === 'F' ? 'wife' : 'husb', parentId);
    }
    linkChild(b, fid, childId);
    return fid;
  }
  function addSibling(b, personId, sibId) {
    const t = b.tree; const p = t.people[personId];
    let fid = p.famc[0];
    if (!fid) { fid = addFamily(b, {}); linkChild(b, fid, personId); }
    linkChild(b, fid, sibId);
    return fid;
  }
  function updatePerson(b, id, fields) {
    const p = b.touchP(id);
    for (const k of Object.keys(fields)) if (!['id', 'famc', 'fams'].includes(k)) p[k] = clone(fields[k]);
    // reordena filhos nas famílias de origem se o nascimento mudou
    for (const fid of p.famc) sortChildren(b, fid);
  }
  function updateFamily(b, id, fields) {
    const f = b.touchF(id);
    for (const k of Object.keys(fields)) if (!['id', 'husb', 'wife', 'children'].includes(k)) f[k] = clone(fields[k]);
  }
  function deletePerson(b, id) {
    const t = b.tree; const p = t.people[id]; if (!p) return;
    for (const fid of p.famc.slice()) unlinkChild(b, fid, id);
    for (const fid of p.fams.slice()) {
      const f = b.touchF(fid);
      if (f.husb === id) f.husb = null; if (f.wife === id) f.wife = null;
      cleanupFamily(b, fid);
    }
    b.touchP(id);
    delete t.people[id];
    if (t.meta.root === id) { b.touchMeta(); t.meta.root = Object.keys(t.people)[0] || null; }
  }
  const fkey = (f) => (f && (f.path || f.id)) || '';
  // junta B em A (A fica)
  function mergePersons(b, aId, bId) {
    const t = b.tree; const A = b.touchP(aId); const B = t.people[bId];
    if (!A || !B || aId === bId) return;
    for (const k of ['given', 'surname', 'nick', 'married']) if (!A[k] && B[k]) A[k] = B[k];
    if (A.sex === 'U' && B.sex !== 'U') A.sex = B.sex;
    A.deceased = A.deceased || B.deceased;
    for (const e of B.events) {
      const same = A.events.find(x => x.type === e.type && (x.type !== 'EVEN' && x.type !== 'FACT' ? true : x.kind === e.kind));
      const single = ['BIRT', 'DEAT', 'BURI', 'CREM', 'CHR', 'BAPM'].includes(e.type);
      if (single && same) {
        for (const k of ['date', 'place', 'cause', 'age']) if (!same[k] && e[k]) same[k] = e[k];
      } else if (!A.events.some(x => JSON.stringify(x) === JSON.stringify(e))) A.events.push(clone(e));
    }
    if (B.notes && !A.notes.includes(B.notes)) A.notes = A.notes ? A.notes + '\n\n' + B.notes : B.notes;
    for (const k of ['emails', 'phones']) for (const v of B[k] || []) if (!A[k].includes(v)) A[k].push(v);
    for (const c of B.cites || []) if (!A.cites.some(x => JSON.stringify(x) === JSON.stringify(c))) A.cites.push(clone(c));
    if (!A.photo && B.photo) A.photo = B.photo;
    else if (B.photo && A.photo && fkey(B.photo) !== fkey(A.photo)) { A.fotos = A.fotos || []; if (!A.fotos.some(x => fkey(x) === fkey(B.photo))) A.fotos.push(B.photo); }
    for (const f of B.fotos || []) { A.fotos = A.fotos || []; if (!A.fotos.some(x => fkey(x) === fkey(f))) A.fotos.push(f); }
    if (!A.aviso && B.aviso) A.aviso = B.aviso;
    if (!A.cid2 && B.cid2) A.cid2 = B.cid2;
    A.x = (A.x || []).concat(B.x || []);
    // famílias de B passam para A
    for (const fid of B.famc.slice()) {
      const f = b.touchF(fid);
      f.children = f.children.map(c => c === bId ? aId : c).filter((c, i, arr) => arr.indexOf(c) === i);
      if (!A.famc.includes(fid)) A.famc.push(fid);
    }
    for (const fid of B.fams.slice()) {
      const f = b.touchF(fid);
      if (f.husb === bId) f.husb = (f.wife === aId) ? null : aId;
      if (f.wife === bId) f.wife = (f.husb === aId) ? null : aId;
      if (!A.fams.includes(fid)) A.fams.push(fid);
    }
    b.touchP(bId); delete t.people[bId];
    if (t.meta.root === bId) { b.touchMeta(); t.meta.root = aId; }
    // famílias duplicadas (mesmo casal) depois da junção: une
    const byPair = {};
    for (const fid of A.fams.slice()) {
      const f = t.families[fid]; if (!f) continue;
      const key = [f.husb, f.wife].sort().join('+');
      if (byPair[key] && f.husb && f.wife) {
        const keep = t.families[byPair[key]]; b.touchF(byPair[key]); b.touchF(fid);
        for (const c of f.children) { if (!keep.children.includes(c)) keep.children.push(c); const cp = b.touchP(c); cp.famc = cp.famc.map(x => x === fid ? byPair[key] : x).filter((x, i, arr) => arr.indexOf(x) === i); }
        keep.events = keep.events.concat(f.events.filter(e => !keep.events.some(k => k.type === e.type)));
        for (const k of ['husb', 'wife']) if (f[k]) { const pp = b.touchP(f[k]); pp.fams = pp.fams.filter(x => x !== fid); }
        delete t.families[fid];
      } else byPair[key] = fid;
    }
    for (const fid of A.famc) if (t.families[fid]) sortChildren(b, fid);
  }

  // aplica "antes" de um lote; devolve o lote inverso (para refazer)
  function revert(tree, before) {
    const inverse = { people: {}, families: {}, sources: {}, meta: null };
    for (const id in before.people) { inverse.people[id] = tree.people[id] ? clone(tree.people[id]) : null; if (before.people[id]) tree.people[id] = clone(before.people[id]); else delete tree.people[id]; }
    for (const id in before.families) { inverse.families[id] = tree.families[id] ? clone(tree.families[id]) : null; if (before.families[id]) tree.families[id] = clone(before.families[id]); else delete tree.families[id]; }
    for (const id in before.sources) { inverse.sources[id] = tree.sources[id] ? clone(tree.sources[id]) : null; if (before.sources[id]) tree.sources[id] = clone(before.sources[id]); else delete tree.sources[id]; }
    if (before.meta) { inverse.meta = clone(tree.meta); tree.meta = clone(before.meta); }
    return inverse;
  }

  /* ------------------------------------------------------------ busca */
  function buildIndex(tree) {
    const idx = [];
    for (const id in tree.people) {
      const p = tree.people[id];
      const names = [p.given, p.surname, p.nick, p.married].filter(Boolean).join(' ');
      const places = p.events.map(e => e.place || '').join(' | ');
      idx.push({ id, n: norm(names), ph: phon(names), pl: norm(places), by: birthYear(p), dy: deathYear(p) });
    }
    return idx;
  }
  function search(tree, idx, q, opts) {
    opts = opts || {};
    const qn = norm(q); if (!qn) return [];
    const toks = qn.split(' ');
    const yearTok = toks.filter(t => /^\d{4}$/.test(t)).map(Number);
    const words = toks.filter(t => !/^\d{4}$/.test(t));
    const pw = words.map(phonWord);
    const out = [];
    for (const r of idx) {
      let score = 0, ok = true;
      const nw = r.n.split(' ');
      const phw = r.ph.split(' ');
      for (let i = 0; i < words.length; i++) {
        const w = words[i];
        let s = 0;
        if (nw.includes(w)) s = 3;
        else if (nw.some(x => x.startsWith(w))) s = 2;
        else if (opts.fuzzy !== false && pw[i] && phw.some(x => x === pw[i] || (pw[i].length > 3 && x.startsWith(pw[i])))) s = 1;
        else if (opts.places && r.pl.includes(w)) s = 0.5;
        if (!s) { ok = false; break; }
        score += s;
      }
      if (!ok) continue;
      if (yearTok.length) {
        const y = yearTok[0];
        if (r.by && Math.abs(r.by - y) <= 2) score += 3 - Math.abs(r.by - y); else if (r.dy && Math.abs(r.dy - y) <= 2) score += 1; else continue;
      }
      out.push({ id: r.id, score });
    }
    out.sort((a, b) => b.score - a.score || fullName(tree.people[a.id]).localeCompare(fullName(tree.people[b.id]), 'pt'));
    return out;
  }

  /* ------------------------------------------------------------ ascendentes, descendentes, Sosa */
  function ancestorsWithDepth(tree, id, maxDepth) {
    const best = new Map();
    const q = [[id, 0]];
    while (q.length) {
      const [x, d] = q.shift();
      if (best.has(x) && best.get(x) <= d) continue;
      best.set(x, d);
      if (maxDepth != null && d >= maxDepth) continue;
      for (const par of parentsOf(tree, x)) q.push([par, d + 1]);
    }
    return best;
  }
  function descendantsOf(tree, id, maxDepth) {
    const seen = new Map(); const q = [[id, 0]];
    while (q.length) {
      const [x, d] = q.shift();
      if (seen.has(x)) continue; seen.set(x, d);
      if (maxDepth != null && d >= maxDepth) continue;
      for (const c of childrenOf(tree, x)) q.push([c, d + 1]);
    }
    return seen;
  }
  // numeração de Sosa-Stradonitz (pode haver mais de um número por pessoa, em caso de colapso de pedigree)
  function sosaNumbers(tree, rootId, maxGen) {
    const map = new Map();
    if (!rootId || !tree.people[rootId]) return map;
    const stack = [[rootId, 1, 0]];
    let guard = 0;
    while (stack.length && guard++ < 200000) {
      const [id, n, g] = stack.pop();
      if (!map.has(id)) map.set(id, []);
      map.get(id).push(n);
      if (g >= (maxGen || 30)) continue;
      const { father, mother } = fatherMother(tree, id);
      if (father) stack.push([father, n * 2, g + 1]);
      if (mother) stack.push([mother, n * 2 + 1, g + 1]);
    }
    for (const v of map.values()) v.sort((a, b) => a - b);
    return map;
  }

  /* ------------------------------------------------------------ parentesco (vocabulário do MyHeritage em português) */
  const ANC_M = ['', 'pai', 'avô', 'bisavô', 'trisavô', 'tataravô', 'pentavô', 'hexavô', 'heptavô', 'octavô', 'nonavô', 'decavô'];
  const ANC_F = ['', 'mãe', 'avó', 'bisavó', 'trisavó', 'tataravó', 'pentavó', 'hexavó', 'heptavó', 'octavó', 'nonavó', 'decavó'];
  const DESC_M = ['', 'filho', 'neto', 'bisneto', 'trineto', 'tetraneto', 'pentaneto', 'hexaneto', 'heptaneto', 'octaneto', 'eneaneto', 'decaneto'];
  const ORD_M = ['', 'primeiro', 'segundo', 'terceiro', 'quarto', 'quinto', 'sexto', 'sétimo', 'oitavo', 'nono', 'décimo',
    'décimo primeiro', 'décimo segundo', 'décimo terceiro', 'décimo quarto', 'décimo quinto', 'décimo sexto', 'décimo sétimo',
    'décimo oitavo', 'décimo nono', 'vigésimo'];
  const ORD_F = ORD_M.map(s => s.replace(/o\b/g, 'a'));
  const fem = (sex) => sex === 'F';
  function ord(n, sex) { const a = fem(sex) ? ORD_F : ORD_M; return a[n] || (n + (fem(sex) ? 'ª' : 'º')); }
  function ancestorWord(g, sex) {
    // g gerações acima (1 = pai)
    if (g <= 11) return (fem(sex) ? ANC_F : ANC_M)[g];
    return ord(g - 1, sex) + (fem(sex) ? ' avó' : ' avô');
  }
  function descendantWord(g, sex) {
    let w = DESC_M[g] || (ord(g - 1, 'M') + ' neto');
    if (fem(sex)) w = w.replace(/o$/, 'a').replace(/o /, 'a ');
    return w;
  }
  function ancestorSuffix(g, sex) { // para "tio-avô", "tia-bisavó"
    const w = ancestorWord(g, sex);
    return w;
  }
  function bloodLabel(a, b, sexB, half) {
    // a: gerações de A até o ancestral comum; b: de B até ele. Rótulo de B em relação a A.
    const F = fem(sexB);
    if (a === 0 && b === 0) return 'a própria pessoa';
    if (b === 0) return ancestorWord(a, sexB);
    if (a === 0) return descendantWord(b, sexB);
    if (a === 1 && b === 1) return half ? (F ? 'meia-irmã' : 'meio-irmão') : (F ? 'irmã' : 'irmão');
    const k = Math.min(a, b);
    if (b < a) { // linha dos tios
      const g = a - b;
      let w = F ? 'tia' : 'tio';
      if (g > 1) w += '-' + ancestorSuffix(g, sexB);
      if (k > 1) w += ' ' + ord(k, sexB);
      return w;
    }
    if (b > a) { // linha dos sobrinhos
      const g = b - a;
      let w = F ? 'sobrinha' : 'sobrinho';
      if (g > 1) w += ' ' + descendantWord(g, sexB);
      if (k > 1) w += ' ' + ord(k, sexB);
      return w;
    }
    // primos
    let w = F ? 'prima' : 'primo';
    if (k > 2) w += ' ' + ord(k - 1, sexB);
    return w;
  }
  function commonAncestry(tree, aId, bId) {
    const A = ancestorsWithDepth(tree, aId), B = ancestorsWithDepth(tree, bId);
    let best = null;
    for (const [id, da] of A) {
      if (!B.has(id)) continue;
      const db = B.get(id);
      if (!best || da + db < best.da + best.db || (da + db === best.da + best.db && Math.max(da, db) < Math.max(best.da, best.db))) best = { id, da, db };
    }
    if (!best) return null;
    // todos os ancestrais comuns mais próximos (normalmente o casal)
    const all = [];
    for (const [id, da] of A) if (B.has(id) && da === best.da && B.get(id) === best.db) all.push(id);
    return { ancestors: all, a: best.da, b: best.db };
  }
  function pathUp(tree, from, to, depth) {
    // caminho de 'from' subindo até 'to' (lista de ids)
    if (from === to) return [from];
    if (depth <= 0) return null;
    for (const par of parentsOf(tree, from)) { const r = pathUp(tree, par, to, depth - 1); if (r) return [from].concat(r); }
    return null;
  }
  function bloodRelation(tree, aId, bId) {
    const ca = commonAncestry(tree, aId, bId);
    if (!ca) return null;
    const { a, b, ancestors } = ca;
    const half = a === 1 && b === 1 && ancestors.length < 2 && parentsOf(tree, aId).length >= 2 && parentsOf(tree, bId).length >= 2;
    const label = bloodLabel(a, b, tree.people[bId].sex, half);
    const up = pathUp(tree, aId, ancestors[0], a) || [aId];
    const down = (pathUp(tree, bId, ancestors[0], b) || [bId]).reverse();
    const path = up.concat(down.slice(1));
    const civil = (a === 0 || b === 0) ? Math.max(a, b) : a + b;
    return { kind: 'sangue', label, a, b, ancestors, path, civil, line: (a === 0 || b === 0) ? 'reta' : 'colateral' };
  }
  function cap(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }
  function relationship(tree, aId, bId, depth) {
    depth = depth || 0;
    if (!aId || !bId || !tree.people[aId] || !tree.people[bId]) return null;
    if (aId === bId) return { kind: 'mesma', label: 'a própria pessoa', path: [aId] };
    const sexB = tree.people[bId].sex;
    const F = fem(sexB);
    const blood = bloodRelation(tree, aId, bId);
    if (blood) return blood;
    // cônjuge
    for (const { spouse, fam } of spousesOf(tree, aId)) if (spouse === bId) {
      return { kind: 'afinidade', label: F ? 'mulher' : (sexB === 'M' ? 'marido' : 'cônjuge'), path: [aId, bId], fam: fam.id };
    }
    // cônjuge de um parente de sangue de A
    let best = null;
    for (const { spouse: x } of spousesOf(tree, bId)) {
      if (!x || x === aId) continue;
      const r = bloodRelation(tree, aId, x);
      if (r && (!best || r.a + r.b < best.r.a + best.r.b)) best = { x, r };
    }
    if (best) {
      const { r, x } = best;
      let label;
      if (r.a === 1 && r.b === 1) label = F ? 'cunhada' : 'cunhado';
      else if (r.a === 0 && r.b === 1) label = F ? 'nora' : 'genro';
      else if (r.a === 1 && r.b === 0) label = F ? 'madrasta' : 'padrasto';
      else if (r.b === 1 && r.a >= 2) label = bloodLabel(r.a, 1, sexB) + ' pela união';
      else label = (F ? 'mulher de ' : sexB === 'M' ? 'marido de ' : 'cônjuge de ') + r.label;
      return { kind: 'afinidade', label, via: x, path: r.path.concat([bId]) };
    }
    // parente de sangue de um cônjuge de A
    let best2 = null;
    for (const { spouse: s } of spousesOf(tree, aId)) {
      if (!s) continue;
      const r = bloodRelation(tree, s, bId);
      if (r && (!best2 || r.a + r.b < best2.r.a + best2.r.b)) best2 = { s, r };
    }
    if (best2) {
      const { r, s } = best2;
      let label;
      if (r.a === 1 && r.b === 0) label = F ? 'sogra' : 'sogro';
      else if (r.a === 1 && r.b === 1) label = F ? 'cunhada' : 'cunhado';
      else if (r.a === 0 && r.b === 1) label = F ? 'enteada' : 'enteado';
      else {
        label = r.label + ' de ' + (fullName(tree.people[s]).split(' ')[0]);
        const ss = tree.people[s].sex;
        return { kind: 'afinidade', label, via: s, ofVia: true, viaLabel: ss === 'F' ? 'mulher' : ss === 'M' ? 'marido' : 'cônjuge', path: [aId].concat(r.path) };
      }
      return { kind: 'afinidade', label, via: s, path: [aId].concat(r.path) };
    }
    // caminho genérico; se passa por um casamento, descreve a partir do cônjuge de entrada (como o MyHeritage)
    const path = shortestPath(tree, aId, bId);
    if (path && depth < 2) {
      for (let i = path.length - 2; i >= 0; i--) {
        const x = path[i], y = path[i + 1];
        if (!spousesOf(tree, x).some(s => s.spouse === y)) continue;
        if (y === bId) break;
        const r2 = bloodRelation(tree, y, bId);
        if (r2) {
          const rs = relationship(tree, aId, y, depth + 1);
          return { kind: 'afinidade', label: r2.label + ' de ' + (fullName(tree.people[y]).split(' ')[0]), via: y, ofVia: true, viaLabel: rs && rs.kind !== 'caminho' ? rs.label : 'parente', path };
        }
        break;
      }
    }
    if (path) return { kind: 'caminho', label: 'parente distante', path };
    return { kind: 'nenhum', label: 'sem ligação na árvore', path: [] };
  }
  function neighbors(tree, id) {
    const out = [];
    for (const p of parentsOf(tree, id)) out.push([p, 'pai']);
    for (const c of childrenOf(tree, id)) out.push([c, 'filho']);
    for (const { spouse } of spousesOf(tree, id)) if (spouse) out.push([spouse, 'cônjuge']);
    return out;
  }
  function shortestPath(tree, a, b) {
    const prev = new Map([[a, null]]); const q = [a];
    while (q.length) {
      const x = q.shift();
      if (x === b) break;
      for (const [y] of neighbors(tree, x)) if (!prev.has(y)) { prev.set(y, x); q.push(y); }
    }
    if (!prev.has(b)) return null;
    const path = []; let cur = b;
    while (cur) { path.unshift(cur); cur = prev.get(cur); }
    return path;
  }
  // descreve um passo de um caminho: quem é 'next' em relação a 'cur'
  function stepLabel(tree, cur, next) {
    const s = tree.people[next].sex;
    if (parentsOf(tree, cur).includes(next)) return s === 'F' ? 'mãe' : 'pai';
    if (childrenOf(tree, cur).includes(next)) return s === 'F' ? 'filha' : 'filho';
    if (spousesOf(tree, cur).some(x => x.spouse === next)) return s === 'F' ? 'mulher' : 'marido';
    if (siblingsOf(tree, cur).includes(next)) return s === 'F' ? 'irmã' : 'irmão';
    return 'parente';
  }

  /* ------------------------------------------------------------ lugares */
  const COUNTRY_ALIASES = {
    'brasil': 'Brasil', 'brazil': 'Brasil', 'br': 'Brasil', 'italia': 'Itália', 'italy': 'Itália', 'portugal': 'Portugal',
    'portugual': 'Portugal', 'espanha': 'Espanha', 'spain': 'Espanha', 'espana': 'Espanha', 'alemanha': 'Alemanha',
    'germany': 'Alemanha', 'deutschland': 'Alemanha', 'preussen': 'Alemanha', 'prussia': 'Alemanha',
    'franca': 'França', 'france': 'França', 'inglaterra': 'Inglaterra', 'england': 'Inglaterra',
    'reino unido': 'Reino Unido', 'united kingdom': 'Reino Unido', 'uk': 'Reino Unido', 'irlanda': 'Irlanda', 'ireland': 'Irlanda',
    'estados unidos': 'Estados Unidos', 'united states': 'Estados Unidos', 'usa': 'Estados Unidos', 'eua': 'Estados Unidos',
    'belgica': 'Bélgica', 'belgium': 'Bélgica', 'suica': 'Suíça', 'switzerland': 'Suíça', 'austria': 'Áustria',
    'holanda': 'Países Baixos', 'netherlands': 'Países Baixos', 'nederland': 'Países Baixos', 'paises baixos': 'Países Baixos',
    'suecia': 'Suécia', 'sweden': 'Suécia', 'dinamarca': 'Dinamarca', 'denmark': 'Dinamarca', 'noruega': 'Noruega',
    'polonia': 'Polônia', 'poland': 'Polônia', 'libano': 'Líbano', 'lebanon': 'Líbano', 'siria': 'Síria', 'syria': 'Síria',
    'japao': 'Japão', 'japan': 'Japão', 'argentina': 'Argentina', 'uruguai': 'Uruguai', 'uruguay': 'Uruguai',
    'paraguai': 'Paraguai', 'chile': 'Chile', 'cabo verde': 'Cabo Verde', 'cape verde': 'Cabo Verde', 'angola': 'Angola',
    'mocambique': 'Moçambique', 'russia': 'Rússia', 'ucrania': 'Ucrânia', 'hungria': 'Hungria', 'hungary': 'Hungria'
  };
  const BR_UF = { AC: 'Acre', AL: 'Alagoas', AP: 'Amapá', AM: 'Amazonas', BA: 'Bahia', CE: 'Ceará', DF: 'Distrito Federal',
    ES: 'Espírito Santo', GO: 'Goiás', MA: 'Maranhão', MT: 'Mato Grosso', MS: 'Mato Grosso do Sul', MG: 'Minas Gerais',
    PA: 'Pará', PB: 'Paraíba', PR: 'Paraná', PE: 'Pernambuco', PI: 'Piauí', RJ: 'Rio de Janeiro', RN: 'Rio Grande do Norte',
    RS: 'Rio Grande do Sul', RO: 'Rondônia', RR: 'Roraima', SC: 'Santa Catarina', SP: 'São Paulo', SE: 'Sergipe', TO: 'Tocantins' };
  const BR_STATES = Object.fromEntries(Object.values(BR_UF).map(v => [norm(v), v]));
  for (const v of Object.values(BR_UF)) { BR_STATES['estado de ' + norm(v)] = v; BR_STATES['estado do ' + norm(v)] = v; BR_STATES['estado da ' + norm(v)] = v; BR_STATES['estado ' + norm(v)] = v; }
  const KNOWN_COUNTRIES = new Set(Object.values(COUNTRY_ALIASES));
  function placeParts(place) {
    // 'Petrópolis - RJ' / 'Petrópolis, Rio de Janeiro, Brasil' -> ['Brasil','Rio de Janeiro','Petrópolis']
    let s = String(place || '').trim(); if (!s) return [];
    let parts = s.split(/\s*,\s*|\s+-\s+/).map(x => x.trim()).filter(Boolean);
    let country = null, state = null;
    const out = [];
    for (let i = parts.length - 1; i >= 0; i--) {
      const n = norm(parts[i]);
      if (!country && COUNTRY_ALIASES[n]) { country = COUNTRY_ALIASES[n]; continue; }
      if (!state && (BR_UF[parts[i].toUpperCase()] || BR_STATES[n]) && parts.length > 1 && (!country || country === 'Brasil')) {
        state = BR_UF[parts[i].toUpperCase()] || BR_STATES[n]; country = country || 'Brasil'; continue;
      }
      out.unshift(parts[i]);
    }
    const res = [];
    if (country) res.push(country);
    if (state) res.push(state);
    if (!country && !state && out.length === 1) return [out[0]];
    // o restante: do mais geral para o mais específico
    for (let i = out.length - 1; i >= 0; i--) res.push(out[i]);
    return res;
  }
  function placeIndex(tree) {
    const root = { name: '', count: 0, people: new Set(), children: new Map() };
    for (const id in tree.people) {
      const p = tree.people[id];
      for (const e of p.events) {
        if (!e.place) continue;
        let node = root; root.count++;
        for (const part of placeParts(e.place)) {
          const k = norm(part);
          if (!node.children.has(k)) node.children.set(k, { name: part, count: 0, people: new Set(), children: new Map() });
          node = node.children.get(k); node.count++; node.people.add(id);
        }
      }
    }
    return root;
  }

  /* ------------------------------------------------------------ estatísticas */
  function stats(tree) {
    const ids = Object.keys(tree.people);
    const s = { people: ids.length, families: Object.keys(tree.families).length, sources: Object.keys(tree.sources).length,
      men: 0, women: 0, unknownSex: 0, living: 0, deceased: 0, withBirth: 0, withPhoto: 0, surnames: new Map(),
      givenM: new Map(), givenF: new Map(), decades: new Map(), birthMonths: new Array(12).fill(0), lifespans: [],
      longest: [], earliest: null, birthPlaces: new Map(), countries: new Map(), childrenPerFamily: [], occupations: new Map() };
    for (const id of ids) {
      const p = tree.people[id];
      if (p.sex === 'M') s.men++; else if (p.sex === 'F') s.women++; else s.unknownSex++;
      if (isDeceased(p)) s.deceased++; else if (maybeLiving(tree, id)) s.living++;
      if (p.photo) s.withPhoto++;
      if (p.surname) for (const part of [p.surname]) s.surnames.set(part, (s.surnames.get(part) || 0) + 1);
      const first = (p.given || '').split(' ')[0];
      if (first) { const m = p.sex === 'F' ? s.givenF : s.givenM; m.set(first, (m.get(first) || 0) + 1); }
      const b = birthEv(p);
      if (b && b.date) {
        const pd = parseDate(b.date); const y = dateYear(b.date);
        if (y) { s.withBirth++; const dec = Math.floor(y / 10) * 10; s.decades.set(dec, (s.decades.get(dec) || 0) + 1); if (!s.earliest || y < s.earliest.y) s.earliest = { id, y }; }
        if (pd.a && pd.a.m && !pd.q) s.birthMonths[pd.a.m - 1]++;
      }
      if (b && b.place) {
        const parts = placeParts(b.place);
        if (parts[0] && KNOWN_COUNTRIES.has(parts[0])) s.countries.set(parts[0], (s.countries.get(parts[0]) || 0) + 1);
        const city = parts[parts.length - 1];
        if (city) s.birthPlaces.set(city, (s.birthPlaces.get(city) || 0) + 1);
      }
      const d = deathEv(p);
      if (b && d && b.date && d.date) {
        const age = ageAt(p, d.date);
        if (age && age.age >= 0 && age.age < 120) s.lifespans.push({ id, age: age.age, by: dateYear(b.date) });
      }
      for (const e of p.events) if (e.type === 'OCCU' && e.value) s.occupations.set(e.value, (s.occupations.get(e.value) || 0) + 1);
    }
    for (const fid in tree.families) s.childrenPerFamily.push(tree.families[fid].children.length);
    s.lifespans.sort((a, b) => b.age - a.age);
    s.longest = s.lifespans.slice(0, 8);
    s.avgLife = s.lifespans.length ? s.lifespans.reduce((t, x) => t + x.age, 0) / s.lifespans.length : null;
    const fam = s.childrenPerFamily.filter(n => n > 0);
    s.avgChildren = fam.length ? fam.reduce((a, b) => a + b, 0) / fam.length : null;
    s.maxGenerations = tree.meta.root ? Math.max(0, ...ancestorsWithDepth(tree, tree.meta.root).values()) + 1 : null;
    return s;
  }

  /* ------------------------------------------------------------ qualidade e duplicatas */
  function qualityIssues(tree) {
    const out = [];
    const nowY = todayParts().y;
    const add = (id, level, text, kind) => out.push({ id, level, text, kind });
    for (const id in tree.people) {
      const p = tree.people[id];
      const by = birthYear(p), dy = deathYear(p);
      const bs = birthEv(p) && birthEv(p).date ? dateSort(birthEv(p).date) : null;
      const ds = deathEv(p) && deathEv(p).date ? dateSort(deathEv(p).date) : null;
      if (bs && ds && ds < bs) add(id, 'erro', 'Falecimento antes do nascimento.', 'datas');
      if (by && dy && dy - by > 110) add(id, 'aviso', 'Viveu mais de 110 anos (' + (dy - by) + ').', 'datas');
      if (by && !isDeceased(p) && nowY - by > 105) add(id, 'aviso', 'Nasceu há mais de 105 anos e não está marcado como falecido.', 'datas');
      if (!p.given && !p.surname) add(id, 'info', 'Pessoa sem nome.', 'dados');
      if (p.sex === 'U') add(id, 'info', 'Sexo não informado.', 'dados');
      if (!p.famc.length && !p.fams.length) add(id, 'aviso', 'Pessoa sem nenhum vínculo familiar.', 'vínculos');
      for (const e of p.events) if (e.date && parseDate(e.date).q === 'TEXT') { add(id, 'info', 'Data não reconhecida em ' + evLabel(e).toLowerCase() + ': "' + e.date + '".', 'datas'); }
      for (const fid of p.famc) {
        const f = tree.families[fid]; if (!f) continue;
        for (const [par, role] of [[f.husb, 'pai'], [f.wife, 'mãe']]) {
          if (!par) continue;
          const py = birthYear(tree.people[par]);
          if (py && by) {
            const gap = by - py;
            if (gap < 13) add(id, 'erro', 'Nasceu quando ' + (role === 'pai' ? 'o pai' : 'a mãe') + ' tinha ' + gap + ' anos.', 'datas');
            else if (role === 'mãe' && gap > 55) add(id, 'aviso', 'Nasceu quando a mãe tinha ' + gap + ' anos.', 'datas');
            else if (role === 'pai' && gap > 80) add(id, 'aviso', 'Nasceu quando o pai tinha ' + gap + ' anos.', 'datas');
          }
          const pdS = deathEv(tree.people[par]) && deathEv(tree.people[par]).date ? dateSort(deathEv(tree.people[par]).date) : null;
          if (pdS && bs && bs > pdS + (role === 'pai' ? 10000 : 0)) add(id, 'erro', 'Nasceu depois da morte ' + (role === 'pai' ? 'do pai.' : 'da mãe.'), 'datas');
        }
      }
    }
    for (const fid in tree.families) {
      const f = tree.families[fid];
      const m = f.events.find(e => e.type === 'MARR');
      if (m && m.date) {
        for (const pid of [f.husb, f.wife]) {
          if (!pid) continue;
          const a = ageAt(tree.people[pid], m.date);
          if (a && a.age < 14) add(pid, 'aviso', 'Casou com ' + a.age + ' anos.', 'datas');
        }
      }
    }
    return out;
  }
  function similarity(a, b) {
    a = norm(a); b = norm(b);
    if (!a || !b) return 0;
    if (a === b) return 1;
    const ta = new Set(a.split(' ').map(phonWord)), tb = new Set(b.split(' ').map(phonWord));
    let inter = 0; for (const t of ta) if (tb.has(t)) inter++;
    return inter / Math.max(ta.size, tb.size);
  }
  function findDuplicates(tree, ignored) {
    ignored = ignored || {};
    const ids = Object.keys(tree.people);
    const bySur = new Map();
    for (const id of ids) {
      const p = tree.people[id];
      const k = phonWord((p.given || '').split(' ')[0]);
      if (!k) continue;
      if (!bySur.has(k)) bySur.set(k, []);
      bySur.get(k).push(id);
    }
    const out = [];
    for (const group of bySur.values()) {
      if (group.length < 2 || group.length > 400) continue;
      for (let i = 0; i < group.length; i++) for (let j = i + 1; j < group.length; j++) {
        const A = tree.people[group[i]], B = tree.people[group[j]];
        if (A.sex !== 'U' && B.sex !== 'U' && A.sex !== B.sex) continue;
        const key = [A.id, B.id].sort().join('|');
        if (ignored[key]) continue;
        const sim = similarity(fullName(A), fullName(B));
        if (sim < 0.75) continue;
        const ya = birthYear(A), yb = birthYear(B);
        if (ya && yb && Math.abs(ya - yb) > 2) continue;
        // já são parentes próximos (pai e filho homônimos)? ignora
        if (parentsOf(tree, A.id).includes(B.id) || parentsOf(tree, B.id).includes(A.id)) continue;
        if (siblingsOf(tree, A.id).includes(B.id) && !(ya && yb && ya === yb)) continue;
        let score = sim * 60;
        if (ya && yb) score += ya === yb ? 30 : 15; else score += 5;
        const pa = parentsOf(tree, A.id).map(x => norm(fullName(tree.people[x]))).join('|');
        const pb = parentsOf(tree, B.id).map(x => norm(fullName(tree.people[x]))).join('|');
        if (pa && pa === pb) score += 20;
        out.push({ a: A.id, b: B.id, score: Math.min(100, Math.round(score)), key });
      }
    }
    out.sort((x, y) => y.score - x.score);
    return out.slice(0, 200);
  }

  /* ------------------------------------------------------------ avisos (aniversários, casamentos, falecimentos) */
  const AVISO_PADRAO = { tipos: { nasc: true, casam: true, falec: true }, grau: 4, afinidade: true, conjuges: true, famConjuge: false,
    soVivos: true, falecAnos: 30, hora: 9, antes: 0 };
  const GRAU_TXT = {
    1: 'pais e filhos', 2: 'avós, netos e irmãos', 3: 'bisavós, tios e sobrinhos', 4: 'primos, tios-avôs e sobrinhos-netos',
    5: 'tios segundos e sobrinhos segundos', 6: 'primos segundos'
  };
  function avisoCfg(tree) {
    const c = Object.assign({}, AVISO_PADRAO, (tree.meta && tree.meta.avisos) || {});
    c.tipos = Object.assign({}, AVISO_PADRAO.tipos, ((tree.meta && tree.meta.avisos) || {}).tipos || {});
    return c;
  }
  // parentes de sangue até o grau civil maxDeg (pais 1, avós e irmãos 2, tios 3, primos 4...)
  function bloodWithin(tree, root, maxDeg) {
    const out = new Map();
    if (!root || !tree.people[root]) return out;
    const anc = ancestorsWithDepth(tree, root, maxDeg);
    for (const [a, da] of anc) {
      const set = (id, deg) => { if (!out.has(id) || out.get(id) > deg) out.set(id, deg); };
      set(a, da);
      // descendentes do ancestral, sem voltar pela linha de onde viemos
      const q = [[a, 0]]; const seen = new Set([a]);
      while (q.length) {
        const [x, db] = q.shift();
        for (const c of childrenOf(tree, x)) {
          if (seen.has(c)) continue; seen.add(c);
          const deg = da === 0 ? db + 1 : da + db + 1;
          if (deg > maxDeg) continue;
          set(c, deg); q.push([c, db + 1]);
        }
      }
    }
    return out;
  }
  // quem entra nos avisos: Map id -> { why, deg }
  function avisoPeople(tree) {
    const cfg = avisoCfg(tree); const root = tree.meta.root;
    const out = new Map();
    if (!root || !tree.people[root]) return out;
    const blood = bloodWithin(tree, root, cfg.grau);
    for (const [id, deg] of blood) out.set(id, { why: id === root ? 'eu' : 'sangue', deg });
    const add = (id, why) => { if (id && tree.people[id] && !out.has(id)) out.set(id, { why, deg: null }); };
    if (cfg.afinidade) {
      for (const { spouse } of spousesOf(tree, root)) {
        if (!spouse) continue;
        add(spouse, 'afinidade');
        for (const x of parentsOf(tree, spouse)) add(x, 'afinidade');
        for (const x of siblingsOf(tree, spouse)) add(x, 'afinidade');
        for (const x of childrenOf(tree, spouse)) add(x, 'afinidade');
      }
      for (const near of [...siblingsOf(tree, root), ...childrenOf(tree, root), ...parentsOf(tree, root)])
        for (const { spouse } of spousesOf(tree, near)) add(spouse, 'afinidade');
    }
    // parentes de sangue do cônjuge (sobrinhos, tios e primos da esposa ou do marido), até o mesmo grau
    if (cfg.famConjuge) for (const { spouse } of spousesOf(tree, root)) if (spouse) for (const [id, deg] of bloodWithin(tree, spouse, cfg.grau)) if (id !== spouse) add(id, 'famConjuge');
    if (cfg.conjuges) for (const [id, info] of Array.from(out)) if (info.why === 'sangue') for (const { spouse } of spousesOf(tree, id)) add(spouse, 'conjuge');
    for (const id in tree.people) {
      const a = tree.people[id].aviso;
      if (a === 'sempre') out.set(id, Object.assign({}, out.get(id) || { deg: null }, { why: 'sempre' }));
      else if (a === 'nunca') out.delete(id);
    }
    return out;
  }
  function exactDay(dateStr) {
    const d = parseDate(dateStr);
    if (d.q || !d.a || !d.a.m || !d.a.d) return null;
    return { y: d.a.y || null, m: d.a.m, d: d.a.d };
  }
  function avisoEvents(tree, people) {
    const cfg = avisoCfg(tree); const set = people || avisoPeople(tree);
    const nowY = todayParts().y; const evs = [];
    for (const [id, info] of set) {
      const p = tree.people[id]; if (!p) continue;
      const forced = info.why === 'sempre';
      if (cfg.tipos.nasc) {
        const b = getEvent(p, 'BIRT'); const x = b && b.date ? exactDay(b.date) : null;
        const alive = maybeLiving(tree, id);
        if (x && (alive || !cfg.soVivos || forced)) evs.push({ kind: 'nasc', ids: [id], m: x.m, d: x.d, y: x.y, alive });
      }
      if (cfg.tipos.falec && isDeceased(p) && cfg.falecAnos !== -1) {
        const e = getEvent(p, 'DEAT'); const x = e && e.date ? exactDay(e.date) : null;
        if (x && (forced || !cfg.falecAnos || !x.y || nowY - x.y <= cfg.falecAnos)) evs.push({ kind: 'falec', ids: [id], m: x.m, d: x.d, y: x.y });
      }
    }
    if (cfg.tipos.casam) {
      for (const fid in tree.families) {
        const f = tree.families[fid];
        const sel = [f.husb, f.wife].filter(x => x && set.has(x));
        if (!sel.length || !f.husb || !f.wife) continue;
        if (f.events.some(e => e.type === 'DIV')) continue;
        const e = f.events.find(z => z.type === 'MARR'); const x = e && e.date ? exactDay(e.date) : null;
        if (!x) continue;
        const forced = sel.some(z => set.get(z).why === 'sempre');
        const both = maybeLiving(tree, f.husb) && maybeLiving(tree, f.wife);
        if (both || forced) evs.push({ kind: 'casam', ids: [f.husb, f.wife], fam: fid, m: x.m, d: x.d, y: x.y, alive: both });
      }
    }
    return evs;
  }
  // próximas ocorrências a partir de hoje, dentro de 'days' dias
  function upcoming(evs, days) {
    const t = new Date(); const today = new Date(t.getFullYear(), t.getMonth(), t.getDate());
    const out = [];
    for (const e of evs) {
      let y = today.getFullYear();
      let dt = occurrence(y, e.m, e.d);
      if (dt < today) dt = occurrence(++y, e.m, e.d);
      const diff = Math.round((dt - today) / 86400000);
      if (diff <= days) out.push(Object.assign({}, e, { date: dt, inDays: diff, years: e.y ? y - e.y : null }));
    }
    return out.sort((a, b) => a.inDays - b.inDays || a.kind.localeCompare(b.kind));
  }
  function occurrence(y, m, d) {
    if (m === 2 && d === 29 && !(y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0))) return new Date(y, 1, 28);
    return new Date(y, m - 1, d);
  }
  // calendário (iCalendar) com eventos anuais e alertas
  function icsText(s) { return String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n'); }
  function icsFold(line) {
    const enc = (typeof TextEncoder !== 'undefined') ? new TextEncoder() : null;
    const bytes = (s) => enc ? enc.encode(s).length : Buffer.byteLength(s);
    if (bytes(line) <= 75) return line;
    const parts = []; let cur = '';
    for (const ch of Array.from(line)) {
      if (bytes(cur + ch) > (parts.length ? 74 : 75)) { parts.push(cur); cur = ch; } else cur += ch;
    }
    parts.push(cur);
    return parts.map((p, i) => (i ? ' ' : '') + p).join('\r\n');
  }
  // título e parentesco de um aviso (usado no calendário e nas notificações)
  function avisoTexto(tree, e) {
    const pad = (n) => String(n).padStart(2, '0');
    const p = tree.people[e.ids[0]]; if (!p) return null;
    const nm = fullName(p);
    const data = (e.d ? pad(e.d) + '/' : '') + pad(e.m) + (e.y ? '/' + e.y : '');
    let title, desc;
    if (e.kind === 'nasc') { title = (e.alive ? 'Aniversário de ' : 'Lembrança: nascimento de ') + nm; desc = 'Nasceu em ' + data; }
    else if (e.kind === 'falec') { title = 'Lembrança: falecimento de ' + nm; desc = 'Faleceu em ' + data; }
    else { const q = tree.people[e.ids[1]]; title = 'Aniversário de casamento: ' + (p.given || nm).split(' ')[0] + ' e ' + (q ? (q.given || fullName(q)).split(' ')[0] : ''); desc = fullName(p) + ' e ' + (q ? fullName(q) : '') + ' casaram em ' + data; }
    let rel = '';
    const root = tree.meta.root;
    if (root && tree.people[root] && root !== e.ids[0]) {
      const r = relationship(tree, root, e.ids[0]);
      if (r && r.kind !== 'nenhum' && r.kind !== 'caminho') rel = r.label + (r.ofVia ? ' (' + r.viaLabel + ')' : ' de ' + (fullName(tree.people[root]).split(' ')[0]));
    }
    return { title, desc, rel };
  }
  function toICS(tree, evs, opts) {
    opts = opts || {};
    const pad = (n) => String(n).padStart(2, '0');
    const now = new Date();
    const stamp = now.getUTCFullYear() + pad(now.getUTCMonth() + 1) + pad(now.getUTCDate()) + 'T' + pad(now.getUTCHours()) + pad(now.getUTCMinutes()) + '00Z';
    const yNow = now.getFullYear();
    const hora = opts.hora != null ? opts.hora : 9;
    const antes = opts.antes || 0;
    const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Albero di Famiglia//Avisos//PT', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
      'X-WR-CALNAME:' + icsText(opts.name || 'Albero di Famiglia'), 'X-WR-CALDESC:' + icsText('Aniversários, casamentos e lembranças da árvore')];
    for (const e of evs) {
      const tx = avisoTexto(tree, e); if (!tx) continue;
      const title = tx.title; let desc = tx.desc;
      if (tx.rel) desc += ' · ' + tx.rel;
      const leap = e.m === 2 && e.d === 29;
      const st = occurrence(yNow, e.m, e.d);
      const en = new Date(st.getFullYear(), st.getMonth(), st.getDate() + 1);
      const ds = (dt) => dt.getFullYear() + pad(dt.getMonth() + 1) + pad(dt.getDate());
      L.push('BEGIN:VEVENT', 'UID:' + e.kind + '-' + e.ids.join('-') + '@albero-di-famiglia', 'DTSTAMP:' + stamp,
        'DTSTART;VALUE=DATE:' + ds(st), 'DTEND;VALUE=DATE:' + ds(en),
        leap ? 'RRULE:FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=-1' : 'RRULE:FREQ=YEARLY',
        'SUMMARY:' + icsText(title), 'DESCRIPTION:' + icsText(desc + '\nAlbero di Famiglia'), 'TRANSP:TRANSPARENT', 'CATEGORIES:' + icsText(e.kind === 'nasc' ? 'Aniversários' : e.kind === 'casam' ? 'Casamentos' : 'Lembranças'));
      const alarm = (h) => L.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + icsText(title), 'TRIGGER:' + (h >= 0 ? 'PT' + h + 'H' : '-PT' + (-h) + 'H'), 'END:VALARM');
      alarm(hora);
      if (antes) alarm(hora - 24 * antes);
      L.push('END:VEVENT');
    }
    L.push('END:VCALENDAR');
    return L.map(icsFold).join('\r\n') + '\r\n';
  }

  /* ------------------------------------------------------------ armazenamento em blocos */
  function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function bucketOf(id, n) { return 'b' + String(hashStr(String(id)) % n).padStart(2, '0'); }
  function bucketCountFor(nPeople) { let n = 16; while (n < 256 && nPeople / n > 120) n *= 2; return n; }
  function toBuckets(tree, nb) {
    const people = {}, families = {};
    for (let i = 0; i < nb; i++) { const k = 'b' + String(i).padStart(2, '0'); people[k] = {}; families[k] = {}; }
    for (const id in tree.people) people[bucketOf(id, nb)][id] = tree.people[id];
    for (const id in tree.families) families[bucketOf(id, nb)][id] = tree.families[id];
    return { people, families };
  }

  /* ------------------------------------------------------------ CSV */
  function csvCell(v) { v = String(v == null ? '' : v); return /[",;\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }

  const AF = {
    MONTHS, MES, MES_LONGO, EVENT_TYPES, PERSON_EVENT_TAGS, FAMILY_EVENT_TAGS, VALUE_EVENTS, STATUS_PT,
    deaccent, norm, phon, phonWord, esc, uid, clone, cap,
    parseDate, dateYear, dateSort, fmtDate, yearLabel, inputToGed, todayParts, evLabel, statusPt,
    emptyTree, blankPerson, blankFamily, normalizePerson, normalizeFamily, nextId, repairLinks,
    P, Fm, fullName, getEvent, birthEv, deathEv, birthYear, deathYear, isDeceased, lifespan, parentsOf, fatherMother,
    spousesOf, childrenOf, siblingsOf, sortByBirth, estBirthYear, maybeLiving, ageAt, currentAge,
    parseGedcom, toGedcom, gedLines,
    Batch, addPerson, addFamily, linkSpouse, linkChild, unlinkChild, unlinkSpouse, addParent, addSpouse, addChild, addSibling,
    updatePerson, updateFamily, deletePerson, mergePersons, revert, roleFor,
    buildIndex, search, ancestorsWithDepth, descendantsOf, sosaNumbers,
    relationship, bloodRelation, bloodLabel, stepLabel, shortestPath, ancestorWord,
    placeParts, placeIndex, stats, qualityIssues, findDuplicates, similarity,
    AVISO_PADRAO, GRAU_TXT, avisoCfg, bloodWithin, avisoPeople, avisoEvents, upcoming, toICS, avisoTexto, exactDay,
    bucketOf, bucketCountFor, toBuckets, csvCell, idCompare
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = AF; else global.AF = AF;
})(typeof window !== 'undefined' ? window : globalThis);
