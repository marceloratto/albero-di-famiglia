/* Albero di Famiglia — Quadro: árvore para imprimir e pendurar (A4 e A3) */
(() => {
  'use strict';
  const AF = window.AF, A = window.AFA, S = A.S, esc = A.esc, $ = A.$, T = A.T;
  const PAPER = { A4: [210, 297], A3: [297, 420] };
  const STYLES = {
    classico: { nome: 'Clássico', bg: '#fbf8f1', ink: '#1f2a22', mute: '#6b6255', line: '#7a8f6e', card: '#ffffff', frame: '#1f4d36', m: '#e8f0f7', f: '#f8e8ee' },
    medalhoes: { nome: 'Árvore com medalhões', bg: '#f6f1e3', ink: '#2a2015', mute: '#6e604c', line: '#6d4c2f', card: '#fffdf6', frame: '#6d4c2f', m: '#fffdf6', f: '#fffdf6' },
    minimal: { nome: 'Minimalista', bg: '#ffffff', ink: '#111111', mute: '#666666', line: '#999999', card: '#ffffff', frame: '#111111', m: '#ffffff', f: '#ffffff' }
  };
  const FONT = "Georgia, 'Times New Roman', serif";
  const O = () => (S.opts.quadro = S.opts.quadro || { papel: 'A3', orient: 'paisagem', estilo: 'classico', netos: true, pais: true, avos: true, fotos: true, bandeiras: true, conj: 0, titulo: '', sub: '' });

  function lifespan(p) {
    const b = AF.birthYear(p), d = AF.deathYear(p);
    if (!b && !d) return AF.isDeceased(p) ? '' : '';
    if (AF.isDeceased(p)) return (b || '?') + ' – ' + (d || '?');
    return b ? '* ' + b : '';
  }
  function wrapName(nm, max) {
    const w = nm.split(' '); const lines = [''];
    for (const x of w) { const cur = lines[lines.length - 1]; if ((cur + ' ' + x).trim().length > max && cur) lines.push(x); else lines[lines.length - 1] = (cur + ' ' + x).trim(); }
    if (lines.length > 3) return [lines[0], lines[1], lines.slice(2).join(' ').slice(0, max - 1) + '…'];
    return lines;
  }

  // monta as linhas do quadro (ids por geração) e as ligações
  function model(t, o) {
    const me = S.focus; const p = t.people[me]; if (!p) return null;
    const sp = AF.spousesOf(t, me);
    const u = sp[Math.min(o.conj || 0, sp.length - 1)] || null;
    const spouse = u && u.spouse; const fam = u && u.fam;
    const kids = fam ? AF.sortByBirth(t, fam.children) : AF.sortByBirth(t, AF.childrenOf(t, me));
    const fm = (id) => id ? AF.fatherMother(t, id) : {};
    const P1 = fm(me), P2 = fm(spouse);
    const rows = { avos: [], pais: [], casal: [me, spouse].filter(Boolean), filhos: kids, netos: [] };
    if (o.pais) rows.pais = [P1.father, P1.mother, P2.father, P2.mother];
    if (o.avos) rows.avos = [P1.father, P1.mother, P2.father, P2.mother].flatMap(x => { const g = fm(x); return [g.father || null, g.mother || null]; });
    const netos = new Map();
    if (o.netos) for (const k of kids) netos.set(k, AF.sortByBirth(t, AF.childrenOf(t, k)));
    return { me, spouse, fam, kids, rows, netos, P1, P2 };
  }

  function draw(o) {
    const t = T(); const m = model(t, o); if (!m) return '';
    const st = STYLES[o.estilo] || STYLES.classico;
    let [W, H] = PAPER[o.papel]; if (o.orient === 'paisagem') [W, H] = [H, W];
    const k = W / 297; // escala relativa ao A4 deitado
    const margin = 14 * k;
    const titulo = o.titulo || ('Família ' + ((t.people[m.me].surname || '').split(' ').slice(-1)[0] || ''));
    const sub = o.sub || [AF.fullName(t.people[m.me]), m.spouse ? AF.fullName(t.people[m.spouse]) : ''].filter(Boolean).join(' & ');
    // gerações presentes, de cima para baixo
    const gens = [];
    if (o.avos && m.rows.avos.some(Boolean)) gens.push('avos');
    if (o.pais && m.rows.pais.some(Boolean)) gens.push('pais');
    gens.push('casal');
    if (m.kids.length) gens.push('filhos');
    const hasNetos = o.netos && Array.from(m.netos.values()).some(a => a.length);
    if (hasNetos) gens.push('netos');
    const top = margin + 34 * k, bottom = H - margin - 10 * k;
    const rowH = (bottom - top) / gens.length;
    const yOf = (g) => top + rowH * gens.indexOf(g) + rowH / 2;
    const L = [], C = []; // linhas e cartões
    const nodes = {};
    const usable = W - 2 * margin;
    const card = (id, cx, cy, w, h, big) => {
      const p = t.people[id]; if (!p) return;
      nodes[id] = { cx, cy, w, h };
      const sx = p.sex === 'F' ? st.f : p.sex === 'M' ? st.m : st.card;
      const src = o.fotos ? A.photoSrc(p) : null;
      const fs = Math.max(2.4, Math.min((big ? 5.4 : 4.4) * k, w / (o.estilo === 'medalhoes' ? 8 : 10.5)));
      if (o.estilo === 'medalhoes') {
        const r = Math.max(4 * k, Math.min(w / 2.6, (h - fs * 3.9) / 2));
        const pc = cy - h / 2 + r;
        C.push(`<circle cx="${cx}" cy="${pc}" r="${r}" fill="${st.card}" stroke="${st.frame}" stroke-width="${0.9 * k}"/>`);
        if (src) C.push(`<clipPath id="q${id}"><circle cx="${cx}" cy="${pc}" r="${r - 0.8 * k}"/></clipPath><image href="${esc(src)}" x="${cx - r}" y="${pc - r}" width="${2 * r}" height="${2 * r}" preserveAspectRatio="xMidYMid slice" clip-path="url(#q${id})"/>`);
        else C.push(`<text x="${cx}" y="${pc + fs * 0.6}" text-anchor="middle" font-size="${fs * 1.5}" fill="${st.line}" font-family="${FONT}">${esc(A.initials(p))}</text>`);
        const lines = wrapName(AF.fullName(p), Math.max(10, Math.floor(w / (fs * 0.5))));
        lines.forEach((ln, i) => C.push(`<text x="${cx}" y="${pc + r + fs * 1.25 + i * fs * 1.1}" text-anchor="middle" font-size="${fs}" font-weight="700" fill="${st.ink}" font-family="${FONT}">${esc(ln)}</text>`));
        C.push(`<text x="${cx}" y="${pc + r + fs * 1.25 + lines.length * fs * 1.1}" text-anchor="middle" font-size="${fs * 0.82}" fill="${st.mute}" font-family="${FONT}">${esc(lifespan(p))}</text>`);
        if (o.bandeiras) { const cs = A.countriesOf(p); const fh = Math.max(2.4, r * 0.32); cs.forEach((c, i) => C.push(A.flagSvg(c, cx + r * 0.55 - i * fh * 1.7, pc + r - fh * 0.9, fh))); }
        nodes[id].top = pc - r - 1 * k; nodes[id].bot = pc + r + fs * 1.6 + lines.length * fs * 1.1;
        return;
      }
      const x = cx - w / 2, y = cy - h / 2;
      const flagsAt = (fx, fy, fh) => o.bandeiras ? A.countriesOf(p).map((c, i) => A.flagSvg(c, fx - (i + 1) * (fh * 1.5 + fh * 0.3), fy, fh)).join('') : '';
      C.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${2.2 * k}" fill="${o.estilo === 'minimal' ? '#fff' : sx}" stroke="${big ? st.frame : st.line}" stroke-width="${(big ? 0.8 : 0.4) * k}"/>`);
      let tx = cx, anchor = 'middle', ph = 0;
      if (src && h > 14) {
        ph = Math.min(h - 4 * k, w * 0.32); const px = x + 2 * k, py = cy - ph / 2;
        C.push(`<clipPath id="q${id}"><rect x="${px}" y="${py}" width="${ph}" height="${ph}" rx="${ph / 2}"/></clipPath><image href="${esc(src)}" x="${px}" y="${py}" width="${ph}" height="${ph}" preserveAspectRatio="xMidYMid slice" clip-path="url(#q${id})"/>`);
        tx = x + ph + 3.5 * k + (w - ph - 5 * k) / 2;
      }
      const avail = w - ph - 5 * k;
      const lines = wrapName(AF.fullName(p), Math.max(8, Math.floor(avail / (fs * 0.5))));
      const blockH = lines.length * fs * 1.08 + fs * 0.95;
      let ty = cy - blockH / 2 + fs * 0.85;
      lines.forEach((ln, i) => C.push(`<text x="${tx}" y="${ty + i * fs * 1.08}" text-anchor="${anchor}" font-size="${fs}" font-weight="700" fill="${st.ink}" font-family="${FONT}">${esc(ln)}</text>`));
      C.push(`<text x="${tx}" y="${ty + lines.length * fs * 1.08 + 0.15 * fs}" text-anchor="${anchor}" font-size="${fs * 0.8}" fill="${st.mute}" font-family="${FONT}">${esc(lifespan(p))}</text>`);
      C.push(flagsAt(x + w - 1.2 * k, y + 1.2 * k, Math.max(2.2, h * 0.14)));
      nodes[id].top = y; nodes[id].bot = y + h;
    };
    const boxH = Math.min(rowH * (o.estilo === 'medalhoes' ? 0.9 : 0.68), 34 * k);
    const boxW = (n, cap) => Math.min(cap, usable / Math.max(1, n) - 4 * k);
    // casal
    const cy0 = yOf('casal');
    const coupleW = boxW(2, 70 * k);
    const cx1 = W / 2 - (m.spouse ? coupleW / 2 + 6 * k : 0), cx2 = W / 2 + coupleW / 2 + 6 * k;
    card(m.me, cx1, cy0, coupleW, boxH * 1.08, true);
    if (m.spouse) {
      card(m.spouse, cx2, cy0, coupleW, boxH * 1.08, true);
      const marr = m.fam && m.fam.events.find(e => e.type === 'MARR');
      L.push(`<line x1="${cx1 + coupleW / 2}" y1="${cy0}" x2="${cx2 - coupleW / 2}" y2="${cy0}" stroke="${st.line}" stroke-width="${0.6 * k}"/>`);
      if (marr && marr.date) C.push(`<text x="${W / 2}" y="${cy0 - 1.6 * k}" text-anchor="middle" font-size="${3 * k}" fill="${st.mute}" font-family="${FONT}">∞ ${esc(String(AF.dateYear(marr.date) || ''))}</text>`);
    }
    // ascendentes: lado do principal à esquerda, do cônjuge à direita
    const placeRow = (g, ids, cap) => {
      if (!gens.includes(g)) return;
      const n = ids.length; const slot = usable / n; const w = boxW(n, cap);
      ids.forEach((id, i) => { if (id) card(id, margin + slot * (i + 0.5), yOf(g), w, boxH); });
    };
    placeRow('pais', m.rows.pais, 58 * k);
    placeRow('avos', m.rows.avos, 46 * k);
    const join = (a, b, child) => { // pai+mãe -> filho
      const A1 = nodes[a], B1 = nodes[b], Cn = nodes[child]; if (!Cn || (!A1 && !B1)) return;
      const ys = [A1, B1].filter(Boolean); const yB = Math.max(...ys.map(n => n.bot));
      const midX = ys.length === 2 ? (A1.cx + B1.cx) / 2 : ys[0].cx; const yMid = (yB + Cn.top) / 2;
      if (ys.length === 2) L.push(`<path d="M${A1.cx} ${A1.bot}V${yMid}H${B1.cx}V${B1.bot}" fill="none" stroke="${st.line}" stroke-width="${0.5 * k}"/>`);
      L.push(`<path d="M${midX} ${ys.length === 2 ? yMid : yB}V${yMid}H${Cn.cx}V${Cn.top}" fill="none" stroke="${st.line}" stroke-width="${0.5 * k}"/>`);
    };
    if (gens.includes('pais')) { join(m.P1.father, m.P1.mother, m.me); if (m.spouse) join(m.P2.father, m.P2.mother, m.spouse); }
    if (gens.includes('avos')) [m.P1.father, m.P1.mother, m.P2.father, m.P2.mother].forEach((x, i) => { if (!x) return; const g = m.rows.avos; join(g[i * 2], g[i * 2 + 1], x); });
    // filhos e netos (cada filho centrado sobre os próprios filhos)
    if (m.kids.length) {
      const weights = m.kids.map(c => hasNetos ? Math.max(1, (m.netos.get(c) || []).length) : 1);
      const tot = weights.reduce((a, b) => a + b, 0);
      const unit = usable / tot;
      const wK = boxW(m.kids.length, 56 * k);
      const wN = boxW(tot, 44 * k);
      let acc = margin;
      const yK = yOf('filhos');
      m.kids.forEach((c, i) => {
        const span = weights[i] * unit; const cx = acc + span / 2;
        card(c, cx, yK, Math.min(wK, span - 3 * k), boxH);
        if (hasNetos) { const gs = m.netos.get(c) || []; gs.forEach((g, j) => card(g, acc + unit * (j + 0.5), yOf('netos'), Math.min(wN, unit - 3 * k), boxH * 0.92)); }
        acc += span;
      });
      // ligações casal -> filhos
      const a1 = nodes[m.me], b1 = m.spouse ? nodes[m.spouse] : null;
      const yTop = Math.max(a1.bot, b1 ? b1.bot : 0);
      const fromX = b1 ? (a1.cx + b1.cx) / 2 : a1.cx;
      const yMid = (yTop + Math.min(...m.kids.map(c => nodes[c].top))) / 2;
      L.push(`<path d="M${fromX} ${b1 ? cy0 : yTop}V${yMid}" fill="none" stroke="${st.line}" stroke-width="${0.6 * k}"/>`);
      const xs = m.kids.map(c => nodes[c].cx);
      L.push(`<path d="M${Math.min(...xs, fromX)} ${yMid}H${Math.max(...xs, fromX)}" fill="none" stroke="${st.line}" stroke-width="${0.6 * k}"/>`);
      for (const c of m.kids) L.push(`<path d="M${nodes[c].cx} ${yMid}V${nodes[c].top}" fill="none" stroke="${st.line}" stroke-width="${0.6 * k}"/>`);
      if (hasNetos) for (const c of m.kids) {
        const gs = (m.netos.get(c) || []).filter(g => nodes[g]); if (!gs.length) continue;
        const ym = (nodes[c].bot + nodes[gs[0]].top) / 2;
        L.push(`<path d="M${nodes[c].cx} ${nodes[c].bot}V${ym}" fill="none" stroke="${st.line}" stroke-width="${0.5 * k}"/>`);
        const gx = gs.map(g => nodes[g].cx);
        L.push(`<path d="M${Math.min(...gx, nodes[c].cx)} ${ym}H${Math.max(...gx, nodes[c].cx)}" fill="none" stroke="${st.line}" stroke-width="${0.5 * k}"/>`);
        for (const g of gs) L.push(`<path d="M${nodes[g].cx} ${ym}V${nodes[g].top}" fill="none" stroke="${st.line}" stroke-width="${0.5 * k}"/>`);
      }
    }
    // fundo, moldura e título
    let deco = '';
    if (o.estilo === 'medalhoes') {
      const tx = W / 2, ty = H - margin;
      deco += `<path d="M${tx - 16 * k} ${ty} C${tx - 6 * k} ${ty - 30 * k} ${tx - 8 * k} ${H * 0.55} ${tx} ${H * 0.42} C${tx + 8 * k} ${H * 0.55} ${tx + 6 * k} ${ty - 30 * k} ${tx + 16 * k} ${ty} Z" fill="#8a6542" opacity=".28"/>`;
      let seed = 7; const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
      for (let i = 0; i < 70; i++) { const ang = rnd() * Math.PI, rr = (0.28 + rnd() * 0.22) * W; deco += `<circle cx="${tx + Math.cos(ang) * rr * (rnd() > .5 ? 1 : -1)}" cy="${H * 0.46 - Math.sin(ang) * rr * 0.55}" r="${(6 + rnd() * 12) * k}" fill="${['#7fa46a', '#9cbc7c', '#6e9a5c'][i % 3]}" opacity=".16"/>`; }
    }
    const frame = o.estilo === 'minimal' ? '' : `<rect x="${margin / 2}" y="${margin / 2}" width="${W - margin}" height="${H - margin}" fill="none" stroke="${st.frame}" stroke-width="${0.9 * k}"/><rect x="${margin / 2 + 2 * k}" y="${margin / 2 + 2 * k}" width="${W - margin - 4 * k}" height="${H - margin - 4 * k}" fill="none" stroke="${st.frame}" stroke-width="${0.3 * k}"/>`;
    const head = `<text x="${W / 2}" y="${margin + 14 * k}" text-anchor="middle" font-size="${13 * k}" font-weight="700" fill="${st.ink}" font-family="${FONT}">${esc(titulo)}</text>
      <text x="${W / 2}" y="${margin + 22 * k}" text-anchor="middle" font-size="${4.4 * k}" font-style="italic" fill="${st.mute}" font-family="${FONT}">${esc(sub)}</text>`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}mm" height="${H}mm"><rect width="${W}" height="${H}" fill="${st.bg}"/>${deco}${frame}${head}${L.join('')}${C.join('')}</svg>`;
  }

  async function inlinePhotos(svgText) {
    const urls = Array.from(new Set(Array.from(svgText.matchAll(/href="((?:\/_blob\/|https:\/\/)[^"]+)"/g), x => x[1])));
    for (const u of urls) {
      try {
        const b = await (await fetch(u.replace(/&amp;/g, '&'))).blob();
        const d = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(b); });
        svgText = svgText.split('href="' + u + '"').join('href="' + d + '"');
      } catch (e) { /* sem a foto */ }
    }
    return svgText;
  }
  async function toPng(svgText, o) {
    let [W, H] = PAPER[o.papel]; if (o.orient === 'paisagem') [W, H] = [H, W];
    const px = (mm) => Math.round(mm / 25.4 * 200); // 200 dpi
    const svg = (await inlinePhotos(svgText)).replace(/width="[\d.]+mm" height="[\d.]+mm"/, `width="${px(W)}" height="${px(H)}"`);
    const img = new Image();
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = url; });
    const c = document.createElement('canvas'); c.width = px(W); c.height = px(H);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    URL.revokeObjectURL(url);
    return { canvas: c, W, H };
  }
  // PDF de uma página com a imagem ocupando o papel inteiro
  async function pdfFromJpeg(jpg, pw, ph, Wmm, Hmm) {
    const W = (Wmm / 25.4 * 72).toFixed(2), H = (Hmm / 25.4 * 72).toFixed(2);
    const enc = new TextEncoder(); const parts = []; const offs = []; let len = 0;
    const push = (x) => { const b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); len += b.length; };
    const obj = (n, body) => { offs[n] = len; push(n + ' 0 obj\n'); body(); push('\nendobj\n'); };
    push('%PDF-1.4\n%\xE2\xE3\n');
    obj(1, () => push('<< /Type /Catalog /Pages 2 0 R >>'));
    obj(2, () => push('<< /Type /Pages /Kids [3 0 R] /Count 1 >>'));
    obj(3, () => push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`));
    obj(4, () => { push(`<< /Type /XObject /Subtype /Image /Width ${pw} /Height ${ph} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>\nstream\n`); push(jpg); push('\nendstream'); });
    const cs = `q ${W} 0 0 ${H} 0 0 cm /Im0 Do Q`;
    obj(5, () => push(`<< /Length ${cs.length} >>\nstream\n${cs}\nendstream`));
    const xref = len;
    push('xref\n0 6\n0000000000 65535 f \n' + [1, 2, 3, 4, 5].map(n => String(offs[n]).padStart(10, '0') + ' 00000 n \n').join(''));
    push(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
    return new Blob(parts, { type: 'application/pdf' });
  }

  A.views.quadro = {
    mount(root) {
      const o = O();
      root.innerHTML = `<div class="qwrap"><aside class="panel qctl">
        <h2>Quadro para a parede</h2><p class="muted">Centralizado em quem está no centro da árvore; troque pela busca ou tocando numa pessoa.</p>
        <div class="qbtns" role="group" aria-label="Gerações">
          <button data-q="avos">Avós</button><button data-q="pais">Pais</button><button class="fixo" disabled>Casal e filhos</button><button data-q="netos">Netos</button><button data-q="fotos">Fotos</button><button data-q="bandeiras">Bandeiras</button></div>
        <label>Cônjuge<select id="qConj"></select></label>
        <label>Diagramação<select id="qEstilo">${Object.entries(STYLES).map(([k2, v]) => `<option value="${k2}">${v.nome}</option>`).join('')}</select></label>
        <div class="two"><label>Papel<select id="qPapel"><option>A4</option><option>A3</option></select></label>
        <label>Orientação<select id="qOrient"><option value="paisagem">Deitado</option><option value="retrato">Em pé</option></select></label></div>
        <label>Título<input id="qTit" placeholder="Família …"></label>
        <label>Subtítulo<input id="qSub" placeholder="Nomes do casal"></label>
        <div class="row wrap"><button class="btn pri" data-x="pdf">Baixar PDF para imprimir</button><button class="btn" data-x="png">Imagem (PNG)</button><button class="btn ghost" data-x="svg">SVG</button></div>
        <p class="muted small">O PDF sai no tamanho exato do papel. Numa gráfica, peça impressão sem margem e “tamanho real”.</p>
      </aside><div class="qprev"><div id="qSheet"></div></div></div>`;
      const set = () => {
        root.querySelectorAll('[data-q]').forEach(b => b.classList.toggle('on', !!o[b.dataset.q]));
        $('#qEstilo').value = o.estilo; $('#qPapel').value = o.papel; $('#qOrient').value = o.orient;
        $('#qTit').value = o.titulo; $('#qSub').value = o.sub;
      };
      set();
      root.addEventListener('click', async (e) => {
        const q = e.target.closest('[data-q]'); if (q) { o[q.dataset.q] = !o[q.dataset.q]; set(); this.refresh(); return; }
        const x = e.target.closest('[data-x]'); if (x) this.export(x.dataset.x);
      });
      root.addEventListener('change', (e) => {
        const id = e.target.id;
        if (id === 'qEstilo') o.estilo = e.target.value; else if (id === 'qPapel') o.papel = e.target.value;
        else if (id === 'qOrient') o.orient = e.target.value; else if (id === 'qConj') o.conj = +e.target.value; else return;
        this.refresh();
      });
      let tm; root.addEventListener('input', (e) => { if (e.target.id === 'qTit') o.titulo = e.target.value; else if (e.target.id === 'qSub') o.sub = e.target.value; else return; clearTimeout(tm); tm = setTimeout(() => this.refresh(), 250); });
    },
    refresh() {
      const o = O(); const t = T();
      const sp = AF.spousesOf(t, S.focus).map((x, i) => [i, x.spouse ? A.name(x.spouse) : 'sem cônjuge informado']);
      $('#qConj').innerHTML = sp.length ? sp.map(([i, n]) => `<option value="${i}"${i === o.conj ? ' selected' : ''}>${esc(n)}</option>`).join('') : '<option>—</option>';
      $('#qConj').disabled = sp.length < 2;
      $('#qTit').placeholder = 'Família ' + ((t.people[S.focus] && t.people[S.focus].surname || '').split(' ').slice(-1)[0] || '');
      $('#qSheet').innerHTML = draw(o);
    },
    async export(kind) {
      const o = O(); const svg = draw(o); if (!svg) return;
      const nm = ('Quadro ' + (o.titulo || 'Familia') + ' ' + o.papel).replace(/[^\p{L}\p{N} _-]+/gu, '').trim();
      try {
        if (kind === 'svg') return A.download(nm + '.svg', '<?xml version="1.0" encoding="UTF-8"?>\n' + await inlinePhotos(svg));
        A.toast('Preparando o arquivo…');
        const { canvas, W, H } = await toPng(svg, o);
        if (kind === 'png') { const b = await new Promise(r => canvas.toBlob(r, 'image/png')); return A.download(nm + '.png', b); }
        const jpg = await new Promise(r => canvas.toBlob(r, 'image/jpeg', 0.93));
        return A.download(nm + '.pdf', await pdfFromJpeg(new Uint8Array(await jpg.arrayBuffer()), canvas.width, canvas.height, W, H));
      } catch (e) { A.toast('Não foi possível gerar o arquivo.', 'err'); }
    }
  };
})();
