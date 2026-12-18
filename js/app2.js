/* Albero di Famiglia — interface 2/3: visualizações em árvore (família, ascendentes, descendentes, leque) */
(() => {
  'use strict';
  const AF = window.AF, A = window.AFA, S = A.S, esc = A.esc, $ = A.$, $$ = A.$$, T = A.T;
  const SVGNS = 'http://www.w3.org/2000/svg';

  /* ================================================================ cartões */
  function card(id, opts = {}) {
    const t = T(); const p = t.people[id];
    if (!p) return '';
    const b = AF.birthEv(p);
    const cls = 'card ' + (p.sex === 'F' ? 'f' : p.sex === 'M' ? 'm' : 'u') + (opts.cls ? ' ' + opts.cls : '');
    return `<button class="${cls}" data-p="${esc(id)}" title="${esc(AF.fullName(p))}">${A.avatar(p, opts.size || 40)}
      <span class="ci"><b>${esc(AF.fullName(p))}</b><small>${A.flagsHtml ? A.flagsHtml(p, 11) : ''}${esc(AF.lifespan(p) || ' ')}</small>${opts.place !== false && b && b.place ? `<small class="pl">${esc(b.place)}</small>` : ''}${opts.note ? `<small class="nt">${esc(opts.note)}</small>` : ''}</span></button>`;
  }
  function slot(kind, baseId, label) {
    if (!S.canEdit || !baseId) return `<div class="card ghost"><span class="ci"><small>${esc(label)}</small></span></div>`;
    return `<button class="card add" data-add="${kind}" data-base="${esc(baseId)}"><span class="plus">+</span><span class="ci"><small>${esc(label)}</small></span></button>`;
  }
  A.card = card;

  /* ================================================================ Família */
  A.views.familia = {
    mount(root) {
      root.innerHTML = `<div class="famv" id="famBody"></div>`;
      root.addEventListener('click', (e) => {
        const add = e.target.closest('[data-add]');
        if (add) { if (A.guard()) A.addRelative(add.dataset.base, add.dataset.add, add.dataset.family); return; }
        const act = e.target.closest('[data-fact]');
        if (act) {
          const a = act.dataset.fact;
          if (a === 'details') A.openPerson(S.focus);
          else if (a === 'edit') { if (A.guard()) { S.drawer = S.focus; S.editing = S.focus; A.drawer(); } }
          else if (a === 'fam') { if (A.guard()) A.editFamily(act.dataset.id); }
          else A.show(a);
          return;
        }
        const c = e.target.closest('[data-p]');
        if (c) { if (c.dataset.p === S.focus) A.openPerson(c.dataset.p); else A.setFocus(c.dataset.p); }
      });
    },
    refresh() {
      const t = T(); const id = S.focus; const p = t.people[id];
      const body = $('#famBody'); if (!body || !p) return;
      const { father, mother } = AF.fatherMother(t, id);
      const gp = father ? AF.fatherMother(t, father) : {};
      const gm = mother ? AF.fatherMother(t, mother) : {};
      const sibs = AF.sortByBirth(t, AF.siblingsOf(t, id));
      const fams = AF.spousesOf(t, id);
      const b = AF.birthEv(p), d = AF.deathEv(p);
      const occ = p.events.filter(e => e.type === 'OCCU' && e.value).map(e => e.value);
      const rel = A.relToRoot(id); const sosa = A.sosa().get(id);
      const age = AF.currentAge(p);
      const gpCard = (pid, kind, base, label) => pid ? card(pid, { size: 34, place: false }) : (base ? slot(kind, base, label) : `<div class="card ghost"><span class="ci"><small>${esc(label)}</small></span></div>`);
      body.innerHTML = `
        <div class="fgrid">
          <div class="half">
            <div class="couple sm">${gpCard(gp.father, 'pai', father, 'Avô paterno')}${gpCard(gp.mother, 'mae', father, 'Avó paterna')}</div>
            <div class="stem"></div>
            <div class="one">${father ? card(father, { size: 42 }) : slot('pai', id, 'Adicionar pai')}</div>
          </div>
          <div class="half">
            <div class="couple sm">${gpCard(gm.father, 'pai', mother, 'Avô materno')}${gpCard(gm.mother, 'mae', mother, 'Avó materna')}</div>
            <div class="stem"></div>
            <div class="one">${mother ? card(mother, { size: 42 }) : slot('mae', id, 'Adicionar mãe')}</div>
          </div>
        </div>
        <div class="join"></div>
        <div class="focusrow">
          <article class="focus ${p.sex === 'F' ? 'f' : p.sex === 'M' ? 'm' : 'u'}">
            <div class="fp">${A.avatar(p, 112)}</div>
            <div class="fi">
              <h1>${esc(AF.fullName(p))} <span class="flags">${A.flagsHtml(p, 22)}</span></h1>
              ${p.nick ? `<p class="nick">“${esc(p.nick)}”</p>` : ''}
              <p class="life">${esc([AF.lifespan(p), age && age.age >= 0 ? (AF.isDeceased(p) ? 'viveu ' : '') + (age.approx ? 'c. ' : '') + age.age + ' anos' : ''].filter(Boolean).join(' · '))}</p>
              ${b ? `<p><span class="lbl">Nasceu</span> ${esc(A.evLine(b) || '—')}</p>` : ''}
              ${d ? `<p><span class="lbl">${d.type === 'BURI' ? 'Sepultado' : 'Faleceu'}</span> ${esc(A.evLine(d) || '—')}</p>` : (AF.isDeceased(p) ? '<p><span class="lbl">Faleceu</span> data desconhecida</p>' : '')}
              ${occ.length ? `<p><span class="lbl">Profissão</span> ${esc(occ.join(', '))}</p>` : ''}
              ${rel ? `<p class="rel">${esc(rel)}${sosa ? ` · Sosa ${sosa.join(', ')}` : ''}</p>` : ''}
              <div class="row wrap"><button class="btn sm pri" data-fact="details">Ver tudo</button>${S.canEdit ? '<button class="btn sm" data-fact="edit">Editar</button>' : ''}<button class="btn sm ghost" data-fact="arvore">Ascendentes</button><button class="btn sm ghost" data-fact="leque">Leque</button><button class="btn sm ghost" data-fact="linha-do-tempo">Linha do tempo</button></div>
            </div>
          </article>
        </div>
        ${sibs.length || S.canEdit ? `<div class="sibs"><h3>Irmãos <small>${sibs.length}</small></h3><div class="chips">${sibs.map(s => card(s, { size: 30, place: false, cls: 'mini' })).join('')}${S.canEdit ? `<button class="card add mini" data-add="irmao" data-base="${esc(id)}"><span class="plus">+</span><span class="ci"><small>Irmão ou irmã</small></span></button>` : ''}</div></div>` : ''}
        <div class="unions">
          ${fams.map(({ fam, spouse }) => {
            const marr = fam.events.find(e => e.type === 'MARR');
            const div = fam.events.find(e => e.type === 'DIV');
            const kids = AF.sortByBirth(t, fam.children);
            const info = [marr ? '∞ ' + ([marr.date && AF.fmtDate(marr.date), marr.place].filter(Boolean).join(' · ') || 'casados') : '', div ? 'divorciados' + (div.date ? ' em ' + AF.fmtDate(div.date) : '') : '', AF.statusPt(fam.status)].filter(Boolean).join(' · ');
            return `<section class="union">
              <div class="uhead">${spouse ? card(spouse, { size: 42, note: info }) : `<div class="card ghost"><span class="ci"><small>Outro genitor não informado</small></span></div>`}
                ${S.canEdit ? `<button class="lnk" data-fact="fam" data-id="${esc(fam.id)}">editar união</button>` : ''}</div>
              <div class="kids"><h4>${kids.length ? (kids.length === 1 ? '1 filho' : kids.length + ' filhos') + (spouse ? ' com ' + esc(A.first(spouse)) : '') : 'Sem filhos registrados'}</h4>
                <div class="chips">${kids.map(k => card(k, { size: 32, place: false, cls: 'mini' })).join('')}
                ${S.canEdit ? `<button class="card add mini" data-add="filho" data-base="${esc(id)}" data-family="${esc(fam.id)}"><span class="plus">+</span><span class="ci"><small>Filho ou filha</small></span></button>` : ''}</div></div>
            </section>`;
          }).join('')}
          ${S.canEdit ? `<div class="row center"><button class="btn sm ghost" data-add="conjuge" data-base="${esc(id)}">+ Cônjuge</button>${!fams.length ? `<button class="btn sm ghost" data-add="filho" data-base="${esc(id)}">+ Filho ou filha</button>` : ''}</div>` : ''}
        </div>`;
    }
  };

  /* ================================================================ zoom e arraste para SVG */
  function panZoom(svg, g) {
    let s = 1, x = 0, y = 0, moved = false;
    const apply = () => g.setAttribute('transform', `translate(${x.toFixed(1)},${y.toFixed(1)}) scale(${s.toFixed(4)})`);
    const fit = (maxScale, minScale, anchor) => {
      let bb; try { bb = g.getBBox(); } catch (e) { return; }
      const W = svg.clientWidth || 800, H = svg.clientHeight || 600;
      if (!bb.width || !bb.height) return;
      s = Math.min((W - 24) / bb.width, (H - 24) / bb.height, maxScale || 1);
      x = (W - bb.width * s) / 2 - bb.x * s; y = (H - bb.height * s) / 2 - bb.y * s;
      if (minScale && s < minScale && anchor) {
        s = minScale;
        x = (anchor.fx != null ? W * anchor.fx : W / 2) - anchor.x * s;
        y = (anchor.fy != null ? H * anchor.fy : H / 2) - anchor.y * s;
      }
      apply();
    };
    const zoomAt = (f, cx, cy) => {
      const ns = Math.max(0.08, Math.min(4, s * f));
      x = cx - (cx - x) * (ns / s); y = cy - (cy - y) * (ns / s); s = ns; apply();
    };
    const focusOn = (px, py, scale) => {
      const W = svg.clientWidth || 800, H = svg.clientHeight || 600;
      if (scale) s = scale; x = W / 2 - px * s; y = H / 2 - py * s; apply();
    };
    svg.addEventListener('wheel', (e) => {
      e.preventDefault();
      const r = svg.getBoundingClientRect();
      zoomAt(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0022)), e.clientX - r.left, e.clientY - r.top);
    }, { passive: false });
    const pts = new Map(); let last = null, pinch = null;
    svg.addEventListener('pointerdown', (e) => {
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      moved = false; last = { x: e.clientX, y: e.clientY };
      if (pts.size === 2) { const [a, b] = Array.from(pts.values()); pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), s }; }
    });
    svg.addEventListener('pointermove', (e) => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 2 && pinch) {
        const [a, b] = Array.from(pts.values()); const d = Math.hypot(a.x - b.x, a.y - b.y);
        const r = svg.getBoundingClientRect();
        zoomAt((pinch.s * d / pinch.d) / s, (a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top); moved = true; return;
      }
      const dx = e.clientX - last.x, dy = e.clientY - last.y;
      if (!moved && Math.hypot(dx, dy) < 5) return;
      if (!moved) { try { svg.setPointerCapture(e.pointerId); } catch (er) { /* ok */ } }
      moved = true; x += dx; y += dy; last = { x: e.clientX, y: e.clientY }; apply();
    });
    const up = (e) => { pts.delete(e.pointerId); if (pts.size < 2) pinch = null; };
    svg.addEventListener('pointerup', up); svg.addEventListener('pointercancel', up);
    svg.addEventListener('click', (e) => { if (moved) { e.stopPropagation(); e.preventDefault(); moved = false; } }, true);
    return { fit, zoomAt, focusOn, get scale() { return s; } };
  }
  A.panZoom = panZoom;

  /* ================================================================ desenho de caixas em SVG */
  const BOX = { w: 214, h: 62 };
  const COL = {
    m: ['#eaf2fb', '#257de0'], f: ['#fcecf3', '#d9578e'], u: ['#f0f2f1', '#8a968f'],
    mD: ['#13263a', '#338ced'], fD: ['#33182a', '#e24d8b'], uD: ['#1b2620', '#7f8c85']
  };
  function isDark() {
    const th = document.documentElement.dataset.theme;
    if (th === 'dark') return true; if (th === 'light') return false;
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  }
  const ink = () => isDark() ? '#e6efe9' : '#14231a';
  const muted = () => isDark() ? '#9fb3a6' : '#5a6a60';
  const lineC = () => isDark() ? '#3a5446' : '#b9c7bf';
  function trunc(s, n) { s = String(s || ''); return s.length > n ? s.slice(0, n - 1) + '…' : s; }
  function svgBox(id, x, y, w, h, opts = {}) {
    const t = T(); const p = t.people[id];
    const dk = isDark();
    const k = (p.sex === 'F' ? 'f' : p.sex === 'M' ? 'm' : 'u') + (dk ? 'D' : '');
    const [fill, stroke] = COL[k];
    const isFocus = id === S.focus;
    const src = A.photoSrc(p);
    const r = 19;
    const cx = x + 12 + r, cy = y + h / 2;
    const b = AF.birthEv(p);
    const nm = AF.fullName(p);
    const chars = Math.floor((w - 62) / 7.1);
    const lines = [];
    if (nm.length <= chars) lines.push(nm);
    else {
      // quebra em duas linhas: prenomes / sobrenome
      const words = nm.split(' '); let l1 = '';
      while (words.length && (l1 + ' ' + words[0]).trim().length <= chars) l1 = (l1 + ' ' + words.shift()).trim();
      lines.push(l1 || trunc(nm, chars)); if (words.length) lines.push(trunc(words.join(' '), chars));
    }
    const sub = [AF.lifespan(p), b && b.place ? b.place : ''].filter(Boolean).join(' · ');
    const subY = opts.subY != null ? y + opts.subY : y + h - 11;
    const tx = x + 12 + 2 * r + 10;
    const nameY = lines.length > 1 ? y + 21 : y + 26;
    return `<g class="nd" data-p="${esc(id)}" style="cursor:pointer">
      <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="9" fill="${fill}" stroke="${isFocus ? (dk ? '#ff6a5e' : '#c8302b') : stroke}" stroke-width="${isFocus ? 2.4 : 1.2}"/>
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="${dk ? '#0d1712' : '#fff'}" stroke="${stroke}" stroke-width="1.4"/>
      ${src ? `<clipPath id="c${esc(id)}${opts.k || ''}"><circle cx="${cx}" cy="${cy}" r="${r - 1.5}"/></clipPath><image href="${esc(src)}" x="${cx - r}" y="${cy - r}" width="${2 * r}" height="${2 * r}" preserveAspectRatio="xMidYMid slice" clip-path="url(#c${esc(id)}${opts.k || ''})"/>`
        : `<text x="${cx}" y="${cy + 4.5}" text-anchor="middle" font-size="13" font-weight="700" fill="${stroke}">${esc(A.initials(p))}</text>`}
      ${lines.map((l, i) => `<text x="${tx}" y="${nameY + i * 15}" font-size="13" font-weight="700" fill="${ink()}">${esc(l)}</text>`).join('')}
      <text x="${tx}" y="${subY}" font-size="11" fill="${muted()}">${esc(trunc(sub, Math.floor((w - 62) / 5.6)))}</text>
      ${A.countriesOf(p).map((c, i) => A.flagSvg(c, x + w - 8 - (i + 1) * 17, y + 6, 10.5)).join('')}
      ${opts.extra || ''}
    </g>`;
  }
  function svgAdd(kind, base, x, y, w, h, label) {
    if (!S.canEdit) return '';
    return `<g class="nd add" data-add="${kind}" data-base="${esc(base)}" style="cursor:pointer">
      <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="9" fill="none" stroke="${lineC()}" stroke-dasharray="5 4" stroke-width="1.3"/>
      <text x="${x + w / 2}" y="${y + h / 2 + 4}" text-anchor="middle" font-size="12.5" fill="${muted()}">+ ${esc(label)}</text></g>`;
  }
  function chartShell(root, id, controls) {
    root.innerHTML = `<div class="vbar">${controls}<span class="sp"></span>
        <button class="btn sm ghost" data-z="out" aria-label="Diminuir">−</button><button class="btn sm ghost" data-z="in" aria-label="Aumentar">+</button>
        <button class="btn sm ghost" data-z="fit">Ajustar</button><button class="btn sm ghost" data-z="me">Centro</button>
        <button class="btn sm ghost" data-z="svg">Baixar imagem</button></div>
      <div class="chart"><svg id="${id}" xmlns="${SVGNS}" font-family="Titillium Web, system-ui, sans-serif"><g></g></svg>
      <p class="hint">Arraste para mover · role ou use dois dedos para aproximar · toque numa pessoa para centralizar</p></div>`;
    const svg = $('#' + id, root); const g = svg.firstElementChild;
    const pz = panZoom(svg, g);
    root.querySelector('.vbar').addEventListener('click', async (e) => {
      const z = e.target.closest('[data-z]'); if (!z) return;
      const r = svg.getBoundingClientRect();
      if (z.dataset.z === 'in') pz.zoomAt(1.25, r.width / 2, r.height / 2);
      else if (z.dataset.z === 'out') pz.zoomAt(0.8, r.width / 2, r.height / 2);
      else if (z.dataset.z === 'fit') pz.fit(1.1, 0.02);
      else if (z.dataset.z === 'me') centerFocus(svg, pz);
      else if (z.dataset.z === 'svg') exportSvg(svg, id);
    });
    svg.addEventListener('click', (e) => {
      const add = e.target.closest('[data-add]');
      if (add) { if (A.guard()) A.addRelative(add.dataset.base, add.dataset.add); return; }
      const n = e.target.closest('[data-p]');
      if (n) { if (n.dataset.p === S.focus) A.openPerson(n.dataset.p); else A.setFocus(n.dataset.p); }
    });
    return { svg, g, pz };
  }
  function centerFocus(svg, pz) {
    const n = svg.querySelector(`[data-p="${CSS.escape(S.focus || '')}"]`);
    if (!n) return pz.fit(1);
    const bb = n.getBBox();
    pz.focusOn(bb.x + bb.width / 2, bb.y + bb.height / 2, Math.max(pz.scale, 0.8));
  }
  async function exportSvg(svg, name) {
    const g = svg.firstElementChild; let bb; try { bb = g.getBBox(); } catch (e) { return; }
    const pad = 24;
    const clone = svg.cloneNode(true);
    clone.setAttribute('viewBox', `${bb.x - pad} ${bb.y - pad} ${bb.width + 2 * pad} ${bb.height + 2 * pad}`);
    clone.setAttribute('width', Math.round(bb.width + 2 * pad)); clone.setAttribute('height', Math.round(bb.height + 2 * pad));
    clone.firstElementChild.removeAttribute('transform');
    const bg = document.createElementNS(SVGNS, 'rect');
    bg.setAttribute('x', bb.x - pad); bg.setAttribute('y', bb.y - pad); bg.setAttribute('width', bb.width + 2 * pad); bg.setAttribute('height', bb.height + 2 * pad);
    bg.setAttribute('fill', isDark() ? '#0d1712' : '#ffffff');
    clone.insertBefore(bg, clone.firstChild);
    const txt = '<?xml version="1.0" encoding="UTF-8"?>\n' + new XMLSerializer().serializeToString(clone);
    const nm = (A.name(S.focus) || 'arvore').replace(/[^\p{L}\p{N} _-]+/gu, '').trim().replace(/\s+/g, ' ');
    await A.download(({ 'svgPed': 'Ascendentes', 'svgDesc': 'Descendentes', 'svgFan': 'Leque' }[name] || 'Arvore') + ' - ' + nm + '.svg', txt);
  }

  /* ================================================================ Ascendentes (pedigree) */
  A.views.arvore = {
    mount(root) {
      const c = chartShell(root, 'svgPed', `<label class="inl">Gerações <select id="pedGen">${[2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => `<option${n === S.opts.pedGen ? ' selected' : ''}>${n}</option>`).join('')}</select></label>`);
      this.c = c;
      root.querySelector('#pedGen').addEventListener('change', (e) => { S.opts.pedGen = +e.target.value; this.refresh(true); });
    },
    refresh(refit) {
      const t = T(); const { svg, g, pz } = this.c; const N = S.opts.pedGen;
      const W = BOX.w, H = BOX.h, GX = 64, GY = 12;
      const leaves = Math.pow(2, N - 1); const total = leaves * (H + GY);
      let out = ''; let lines = '';
      const place = (id, gen, idx) => {
        const span = total / Math.pow(2, gen);
        const x = gen * (W + GX), y = idx * span + span / 2 - H / 2;
        return { x, y };
      };
      const walk = (id, gen, idx) => {
        const { x, y } = place(id, gen, idx);
        out += svgBox(id, x, y, W, H, { k: 'p' + gen + '_' + idx });
        if (gen >= N - 1) return;
        const { father, mother } = AF.fatherMother(t, id);
        [[father, 'pai', 2 * idx, 'Pai'], [mother, 'mae', 2 * idx + 1, 'Mãe']].forEach(([pid, kind, pidx, lab]) => {
          const pp = place(pid, gen + 1, pidx);
          const x1 = x + W, y1 = y + H / 2, x2 = pp.x, y2 = pp.y + H / 2, mx = x1 + GX / 2;
          if (pid) {
            lines += `<path d="M${x1} ${y1}H${mx}V${y2}H${x2}" fill="none" stroke="${lineC()}" stroke-width="1.5"/>`;
            walk(pid, gen + 1, pidx);
          } else if (S.canEdit) {
            lines += `<path d="M${x1} ${y1}H${mx}V${y2}H${x2}" fill="none" stroke="${lineC()}" stroke-width="1.2" stroke-dasharray="4 4"/>`;
            out += svgAdd(kind, id, x2, pp.y, W, H, lab + ' de ' + A.first(id));
          }
        });
      };
      if (t.people[S.focus]) walk(S.focus, 0, 0);
      g.innerHTML = lines + out;
      const fy = total / 2;
      requestAnimationFrame(() => pz.fit(1, 0.55, { x: 0, y: fy, fx: 0.06 }));
    }
  };

  /* ================================================================ Descendentes */
  A.views.descendentes = {
    mount(root) {
      const c = chartShell(root, 'svgDesc', `<label class="inl">Gerações <select id="descGen">${[1, 2, 3, 4, 5, 6, 7, 8].map(n => `<option${n === S.opts.descGen ? ' selected' : ''}>${n}</option>`).join('')}</select></label>`);
      this.c = c;
      root.querySelector('#descGen').addEventListener('change', (e) => { S.opts.descGen = +e.target.value; this.refresh(); });
    },
    refresh() {
      const t = T(); const { g, pz } = this.c; const N = S.opts.descGen;
      const W = 200, GX = 18, GY = 54;
      const seen = new Set();
      const build = (id, depth) => {
        seen.add(id);
        const sp = AF.spousesOf(t, id).filter(x => x.spouse).map(x => x.spouse);
        const h = 62 + Math.min(sp.length, 2) * 15;
        const node = { id, depth, sp, h, kids: [] };
        if (depth < N) for (const c of AF.sortByBirth(t, AF.childrenOf(t, id))) if (!seen.has(c)) node.kids.push(build(c, depth + 1));
        node.width = Math.max(W, node.kids.reduce((s, k) => s + k.width, 0) + GX * Math.max(0, node.kids.length - 1));
        return node;
      };
      if (!t.people[S.focus]) { g.innerHTML = ''; return; }
      const root = build(S.focus, 0);
      const rowH = []; (function hmax(n) { rowH[n.depth] = Math.max(rowH[n.depth] || 0, n.h); n.kids.forEach(hmax); })(root);
      const yOf = (d) => { let y = 0; for (let i = 0; i < d; i++) y += rowH[i] + GY; return y; };
      let out = '', lines = '', count = 0;
      const place = (n, left) => {
        const cx = left + n.width / 2; const x = cx - W / 2, y = yOf(n.depth);
        count++;
        const extra = n.sp.slice(0, 2).map((s, i) => `<text x="${x + 62}" y="${y + 68 + i * 15}" font-size="11" fill="${muted()}">∞ ${esc(trunc(A.name(s), 22))}${i === 1 && n.sp.length > 2 ? ' +' + (n.sp.length - 2) : ''}</text>`).join('');
        out += svgBox(n.id, x, y, W, n.h, { k: 'd' + count, extra, subY: n.sp.length ? 51 : null });
        let l = left + (n.width - (n.kids.reduce((s, k) => s + k.width, 0) + GX * Math.max(0, n.kids.length - 1))) / 2;
        const childYs = [];
        for (const k of n.kids) { const kc = place(k, l); childYs.push(kc); l += k.width + GX; }
        if (n.kids.length) {
          const y1 = y + n.h, ymid = y1 + GY / 2, ky = yOf(n.depth + 1);
          lines += `<path d="M${cx} ${y1}V${ymid}" stroke="${lineC()}" stroke-width="1.5" fill="none"/>`;
          const xs = childYs.map(c => c.cx);
          lines += `<path d="M${Math.min(...xs)} ${ymid}H${Math.max(...xs)}" stroke="${lineC()}" stroke-width="1.5" fill="none"/>`;
          for (const kx of xs) lines += `<path d="M${kx} ${ymid}V${ky}" stroke="${lineC()}" stroke-width="1.5" fill="none"/>`;
        }
        return { cx };
      };
      place(root, 0);
      g.innerHTML = lines + out + (count === 1 ? `<text x="${W / 2}" y="${root.h + 40}" text-anchor="middle" font-size="13" fill="${muted()}">Nenhum descendente registrado.</text>` : '');
      requestAnimationFrame(() => pz.fit(1, 0.55, { x: root.width / 2, y: 0, fy: 0.08 }));
    }
  };

  /* ================================================================ Leque */
  // nome em até duas linhas, quebrando entre palavras no ponto mais equilibrado
  function wrap2(nm, maxc) {
    if (nm.length <= maxc) return [nm];
    const w = nm.split(' '); if (w.length < 2) return [trunc(nm, maxc)];
    let best = null;
    for (let i = 1; i < w.length; i++) {
      const a = w.slice(0, i).join(' '), b = w.slice(i).join(' ');
      const sc = Math.max(a.length, b.length);
      if (!best || sc < best[0]) best = [sc, a, b];
    }
    return [trunc(best[1], maxc), trunc(best[2], maxc)];
  }
  const LINE_TINTS = [['#257de0', '#338ced'], ['#f47230', '#e76624'], ['#00b894', '#00a888'], ['#d9578e', '#e24d8b']];
  function mix(hex, to, a) {
    const p = (h) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
    const [r1, g1, b1] = p(hex), [r2, g2, b2] = p(to);
    const m = (u, v) => Math.round(u * (1 - a) + v * a).toString(16).padStart(2, '0');
    return '#' + m(r1, r2) + m(g1, g2) + m(b1, b2);
  }
  A.views.leque = {
    mount(root) {
      const c = chartShell(root, 'svgFan', `<label class="inl">Gerações <select id="fanGen">${[3, 4, 5, 6, 7, 8].map(n => `<option${n === S.opts.fanGen ? ' selected' : ''}>${n}</option>`).join('')}</select></label>
        <label class="inl">Abertura <select id="fanSpan">${[180, 270, 360].map(n => `<option value="${n}"${n === S.opts.fanSpan ? ' selected' : ''}>${n}°</option>`).join('')}</select></label>`);
      this.c = c;
      root.querySelector('#fanGen').addEventListener('change', (e) => { S.opts.fanGen = +e.target.value; this.refresh(); });
      root.querySelector('#fanSpan').addEventListener('change', (e) => { S.opts.fanSpan = +e.target.value; this.refresh(); });
    },
    refresh() {
      const t = T(); const { g, pz } = this.c; const N = S.opts.fanGen; const span = S.opts.fanSpan;
      const dk = isDark(); const base = dk ? '#0d1712' : '#ffffff';
      const R0 = 78; const ringW = (gen) => gen <= 2 ? 70 : gen <= 4 ? 84 : 108;
      const radius = [R0]; for (let gi = 1; gi <= N; gi++) radius[gi] = radius[gi - 1] + ringW(gi);
      const start = -span / 2;
      const rad = (deg) => (deg - 90) * Math.PI / 180;
      const pt = (r, deg) => [r * Math.cos(rad(deg)), r * Math.sin(rad(deg))];
      const sector = (r1, r2, a1, a2) => {
        const large = a2 - a1 > 180 ? 1 : 0;
        const [x1, y1] = pt(r2, a1), [x2, y2] = pt(r2, a2), [x3, y3] = pt(r1, a2), [x4, y4] = pt(r1, a1);
        return `M${x1.toFixed(2)} ${y1.toFixed(2)}A${r2} ${r2} 0 ${large} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}L${x3.toFixed(2)} ${y3.toFixed(2)}A${r1} ${r1} 0 ${large} 0 ${x4.toFixed(2)} ${y4.toFixed(2)}Z`;
      };
      let defs = '', out = '';
      // pessoas por posição (Sosa relativo ao centro)
      const slots = new Map(); slots.set(1, S.focus);
      for (let gi = 1; gi <= N; gi++) for (let n = Math.pow(2, gi); n < Math.pow(2, gi + 1); n++) {
        const child = slots.get(Math.floor(n / 2)); if (!child) continue;
        const { father, mother } = AF.fatherMother(t, child);
        const pid = n % 2 === 0 ? father : mother; if (pid) slots.set(n, pid);
      }
      for (let gi = 1; gi <= N; gi++) {
        const count = Math.pow(2, gi); const step = span / count;
        for (let i = 0; i < count; i++) {
          const n = count + i; const pid = slots.get(n);
          const a1 = start + i * step, a2 = a1 + step;
          const r1 = radius[gi - 1], r2 = radius[gi];
          const lineIdx = gi === 1 ? (i === 0 ? 0 : 2) : Math.floor(i / (count / 4));
          const baseC = LINE_TINTS[lineIdx][dk ? 1 : 0];
          const fill = pid ? mix(baseC, base, dk ? 0.55 + gi * 0.04 : 0.62 + gi * 0.05) : 'none';
          const d = sector(r1, r2, a1, a2);
          if (!pid) {
            const parentId = slots.get(Math.floor(n / 2));
            out += `<path d="${d}" fill="none" stroke="${lineC()}" stroke-dasharray="3 4" stroke-width="1"${parentId && S.canEdit && gi <= N ? ` class="nd add" data-add="${n % 2 === 0 ? 'pai' : 'mae'}" data-base="${esc(parentId)}" style="cursor:pointer"` : ''}/>`;
            continue;
          }
          const p = t.people[pid];
          out += `<g class="nd" data-p="${esc(pid)}" style="cursor:pointer"><path d="${d}" fill="${fill}" stroke="${base}" stroke-width="1.6"/>`;
          const mid = (a1 + a2) / 2, rm = (r1 + r2) / 2;
          const nm = AF.fullName(p); const ls = AF.lifespan(p);
          const arcLen = (Math.PI * 2 * rm) * (step / 360);
          if (gi <= 2 || arcLen > 150) {
            // texto ao longo do arco
            const mn = ((mid + 180) % 360 + 360) % 360 - 180;
            const flip = Math.abs(mn) > 90;
            const ra = rm + 4, rb = rm - 10;
            const pathFor = (rr) => { const [sx, sy] = pt(rr, flip ? a2 - 2 : a1 + 2); const [ex, ey] = pt(rr, flip ? a1 + 2 : a2 - 2); return `M${sx.toFixed(1)} ${sy.toFixed(1)}A${rr} ${rr} 0 ${step > 180 ? 1 : 0} ${flip ? 0 : 1} ${ex.toFixed(1)} ${ey.toFixed(1)}`; };
            const maxc = Math.max(4, Math.floor(arcLen / 7.4));
            const lines = wrap2(nm, maxc);
            const rows = lines.map(x => [x, 12.5, 700, ink()]); if (ls) rows.push([ls, 11, 400, muted()]);
            const gap = 14, top = rm + 4 + (rows.length - 2) * gap / 2;
            rows.forEach((row, k) => {
              // cada linha num arco; de fora para dentro (no lado invertido, de dentro para fora)
              const rr = flip ? rm - 2 - (rows.length - 2) * gap / 2 + k * gap : top - k * gap;
              defs += `<path id="f${k}_${n}" d="${pathFor(rr)}"/>`;
              out += `<text font-size="${row[1]}" font-weight="${row[2]}" fill="${row[3]}"><textPath href="#f${k}_${n}" startOffset="50%" text-anchor="middle">${esc(row[0])}</textPath></text>`;
            });
          } else {
            // texto radial
            let rot = mid - 90; let anchorR = r1 + 6; const anchor = 'start';
            const flipR = (mid % 360 + 360) % 360 > 180;
            if (flipR) { rot += 180; anchorR = r2 - 6; }
            const [tx, ty] = pt(anchorR, mid);
            const maxc = Math.floor((r2 - r1 - 10) / 6.4);
            const fs = Math.max(8.5, Math.min(11.5, arcLen / 2.6));
            const room = Math.floor(arcLen / (fs + 1));
            const lines = room >= 2 ? wrap2(nm, maxc) : [trunc(nm, maxc)];
            const rows = lines.map(x => [x, true]); if (ls && rows.length < room) rows.push([ls, false]);
            const dy0 = -((rows.length - 1) * (fs + 1)) / 2 + fs / 3;
            out += `<text transform="translate(${tx.toFixed(1)} ${ty.toFixed(1)}) rotate(${rot.toFixed(2)})" text-anchor="${anchor}" font-size="${fs.toFixed(1)}" fill="${ink()}">${rows.map((r, k) => `<tspan x="0" dy="${k ? fs + 1 : dy0}"${r[1] ? ' font-weight="700"' : ` fill="${muted()}" font-size="${(fs - 1).toFixed(1)}"`}>${esc(r[0])}</tspan>`).join('')}</text>`;
          }
          out += '</g>';
        }
      }
      const p0 = t.people[S.focus];
      if (p0) {
        const src = A.photoSrc(p0);
        out += `<g class="nd" data-p="${esc(p0.id)}" style="cursor:pointer"><circle r="${R0 - 3}" fill="${dk ? '#16271d' : '#f3f7f4'}" stroke="${dk ? '#ff6a5e' : '#c8302b'}" stroke-width="2"/>
          ${src ? `<clipPath id="fanc"><circle r="${R0 - 6}"/></clipPath><image href="${esc(src)}" x="${-(R0 - 6)}" y="${-(R0 - 6)}" width="${2 * (R0 - 6)}" height="${2 * (R0 - 6)}" preserveAspectRatio="xMidYMid slice" clip-path="url(#fanc)" opacity=".28"/>` : ''}
          <text text-anchor="middle" font-size="14" font-weight="700" fill="${ink()}"><tspan x="0" dy="-4">${esc(trunc(p0.given || AF.fullName(p0), 14))}</tspan><tspan x="0" dy="16">${esc(trunc(p0.surname || '', 16))}</tspan></text>
          <text y="34" text-anchor="middle" font-size="11" fill="${muted()}">${esc(AF.lifespan(p0))}</text></g>`;
      }
      g.innerHTML = `<defs>${defs}</defs>` + out;
      requestAnimationFrame(() => pz.fit(1.2, 0.42, { x: 0, y: 0 }));
    }
  };
})();
