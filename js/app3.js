/* Albero di Famiglia — interface 3/3: linha do tempo, lista, lugares, sobrenomes, parentesco, aniversários,
   estatísticas, revisão, importação/exportação e inicialização */
(() => {
  'use strict';
  const AF = window.AF, A = window.AFA, S = A.S, esc = A.esc, $ = A.$, $$ = A.$$, T = A.T;
  const NOW_Y = new Date().getFullYear();
  const openRow = (root) => root.addEventListener('click', (e) => {
    const r = e.target.closest('[data-go]'); if (r) { A.setFocus(r.dataset.go, { drawer: true }); }
  });

  /* ================================================================ Linha do tempo */
  A.views['linha-do-tempo'] = {
    mount(root) {
      root.innerHTML = `<div class="vbar"><label class="inl">Mostrar <select id="tlSet">
          <option value="ancestrais">ascendentes</option><option value="descendentes">descendentes</option><option value="familia">família próxima</option></select></label>
        <label class="inl">Gerações <select id="tlGen">${[2, 3, 4, 5, 6].map(n => `<option${n === S.opts.tlGen ? ' selected' : ''}>${n}</option>`).join('')}</select></label></div>
        <section class="panel"><h2 id="tlTitle">Vidas lado a lado</h2><p class="muted" id="tlNote"></p><div id="lifes" class="lifes"></div></section>
        <section class="panel"><h2 id="evTitle">Acontecimentos</h2><ol id="tlEvents" class="tl"></ol></section>`;
      $('#tlSet', root).value = S.opts.tlSet;
      $('#tlSet', root).addEventListener('change', (e) => { S.opts.tlSet = e.target.value; this.refresh(); });
      $('#tlGen', root).addEventListener('change', (e) => { S.opts.tlGen = +e.target.value; this.refresh(); });
      openRow(root);
    },
    refresh() {
      const t = T(); const id = S.focus; const p = t.people[id]; if (!p) return;
      let ids;
      if (S.opts.tlSet === 'ancestrais') ids = Array.from(AF.ancestorsWithDepth(t, id, S.opts.tlGen - 1).keys());
      else if (S.opts.tlSet === 'descendentes') ids = Array.from(AF.descendantsOf(t, id, S.opts.tlGen - 1).keys());
      else {
        const s = new Set([id]);
        for (const x of AF.parentsOf(t, id)) { s.add(x); for (const y of AF.parentsOf(t, x)) s.add(y); }
        for (const x of AF.siblingsOf(t, id)) s.add(x);
        for (const x of AF.spousesOf(t, id)) if (x.spouse) s.add(x.spouse);
        for (const x of AF.childrenOf(t, id)) { s.add(x); for (const y of AF.childrenOf(t, x)) s.add(y); }
        ids = Array.from(s);
      }
      const rows = [];
      for (const x of ids) {
        const q = t.people[x]; const by = AF.birthYear(q); if (!by) continue;
        const dead = AF.isDeceased(q); const dy = AF.deathYear(q);
        rows.push({ id: x, by, dy: dy || (dead ? null : NOW_Y), open: dead && !dy, sex: q.sex });
      }
      rows.sort((a, b) => a.by - b.by);
      const skipped = ids.length - rows.length;
      $('#tlTitle').textContent = 'Vidas lado a lado — ' + ({ ancestrais: 'ascendentes', descendentes: 'descendentes', familia: 'família próxima' }[S.opts.tlSet]) + ' de ' + A.first(id);
      $('#tlNote').textContent = rows.length ? `${rows.length} pessoas com ano de nascimento conhecido${skipped ? ` · ${skipped} sem data ficaram de fora` : ''}. Barra até hoje para quem está vivo; tracejada quando a morte não tem data.` : '';
      const lifes = $('#lifes');
      if (!rows.length) { lifes.innerHTML = '<p class="muted">Ninguém deste grupo tem ano de nascimento registrado.</p>'; }
      else {
        const min = Math.floor(Math.min(...rows.map(r => r.by)) / 10) * 10;
        const max = Math.ceil(Math.max(...rows.map(r => r.dy || r.by + 70), NOW_Y > Math.max(...rows.map(r => r.by)) ? Math.max(...rows.map(r => r.by)) : 0) / 10) * 10;
        const span = Math.max(10, max - min);
        const pct = (y) => ((y - min) / span * 100).toFixed(2) + '%';
        const stepY = span > 300 ? 50 : span > 120 ? 20 : 10;
        const ticks = []; for (let y = Math.ceil(min / stepY) * stepY; y <= max; y += stepY) ticks.push(y);
        const axis = (cls) => `<div class="life axis${cls}"><span class="ln"></span><span class="track">${ticks.map(y => `<span class="tk" style="left:${pct(y)}">${y}</span>`).join('')}</span></div>`;
        lifes.innerHTML = axis('') +
          rows.map(r => {
            const end = r.dy || Math.min(r.by + 60, max);
            const age = r.dy ? r.dy - r.by : null;
            const lbl = A.name(r.id) + ' · ' + r.by + '–' + (r.dy && !(r.dy === NOW_Y && !AF.isDeceased(t.people[r.id])) ? r.dy : (AF.isDeceased(t.people[r.id]) ? '?' : '')) + (age != null ? ` (${age} anos)` : '');
            return `<button class="life${r.id === id ? ' me' : ''}" data-go="${esc(r.id)}" title="${esc(lbl)}">
              <span class="ln">${esc(A.name(r.id))}</span>
              <span class="track"><span class="bar ${r.sex === 'F' ? 'f' : r.sex === 'M' ? 'm' : 'u'}${r.open ? ' open' : ''}" style="left:${pct(r.by)};width:${(Math.max(0.6, (end - r.by) / span * 100)).toFixed(2)}%"></span>
              <span class="yr" style="left:${pct(r.by)}">${r.by}</span></span></button>`;
          }).join('') +
          axis(' bottom') + `<p class="legend"><span class="sw m"></span>homens <span class="sw f"></span>mulheres</p>`;
      }
      // acontecimentos na vida do foco
      const evs = [];
      const push = (date, text, who) => { if (!date) return; const s = AF.dateSort(date); if (s) evs.push({ s, date, text, who }); };
      for (const e of p.events) push(e.date, AF.evLabel(e) + (e.value && e.type !== 'BIRT' ? ': ' + e.value : '') + (e.place ? ' — ' + e.place : ''), id);
      for (const { fam, spouse } of AF.spousesOf(t, id)) {
        for (const e of fam.events) push(e.date, AF.evLabel(e) + (spouse ? ' com ' + A.name(spouse) : '') + (e.place ? ' — ' + e.place : ''), spouse || id);
        if (spouse) { const sd = AF.deathEv(t.people[spouse]); if (sd) push(sd.date, 'Morte ' + (t.people[spouse].sex === 'F' ? 'da esposa ' : 'do marido ') + A.name(spouse), spouse); }
        for (const c of fam.children) { const cb = AF.birthEv(t.people[c]); if (cb) push(cb.date, 'Nascimento ' + (t.people[c].sex === 'F' ? 'da filha ' : 'do filho ') + A.name(c), c); const cd = AF.deathEv(t.people[c]); if (cd) push(cd.date, 'Morte ' + (t.people[c].sex === 'F' ? 'da filha ' : 'do filho ') + A.name(c), c); }
      }
      for (const par of AF.parentsOf(t, id)) { const pd = AF.deathEv(t.people[par]); if (pd) push(pd.date, 'Morte ' + (t.people[par].sex === 'F' ? 'da mãe ' : 'do pai ') + A.name(par), par); }
      for (const s of AF.siblingsOf(t, id)) { const sb = AF.birthEv(t.people[s]); if (sb) push(sb.date, 'Nascimento ' + (t.people[s].sex === 'F' ? 'da irmã ' : 'do irmão ') + A.name(s), s); }
      for (const c of AF.childrenOf(t, id)) for (const gc of AF.childrenOf(t, c)) { const gb = AF.birthEv(t.people[gc]); if (gb) push(gb.date, 'Nascimento ' + (t.people[gc].sex === 'F' ? 'da neta ' : 'do neto ') + A.name(gc), gc); }
      evs.sort((a, b) => a.s - b.s);
      const pb = AF.birthEv(p);
      const pdS = AF.deathEv(p) && AF.deathEv(p).date ? AF.dateSort(AF.deathEv(p).date) : null;
      $('#evTitle').textContent = 'Acontecimentos na vida de ' + A.first(id);
      $('#tlEvents').innerHTML = evs.length ? evs.filter(e => !pdS || e.s <= pdS + 10000).map(e => {
        const age = pb && pb.date ? AF.ageAt(p, e.date) : null;
        return `<li class="${e.who === id ? 'own' : ''}"><span class="when">${esc(AF.fmtDate(e.date))}${age && age.age >= 0 ? `<small>${age.approx ? 'c. ' : ''}${age.age} anos</small>` : ''}</span><button class="what" data-go="${esc(e.who)}">${esc(e.text)}</button></li>`;
      }).join('') : '<li class="muted">Sem datas registradas para esta pessoa e a família próxima.</li>';
    }
  };

  /* ================================================================ Lista com filtros */
  const LIST_PAGE = 100;
  function listFilter(t, f) {
    const root = t.meta.root;
    let rel = null;
    if (f.rel === 'asc') rel = new Set(AF.ancestorsWithDepth(t, S.focus).keys());
    else if (f.rel === 'desc') rel = new Set(AF.descendantsOf(t, S.focus).keys());
    else if (f.rel === 'sangue') { const anc = AF.ancestorsWithDepth(t, S.focus); rel = new Set(); for (const a of anc.keys()) for (const d of AF.descendantsOf(t, a).keys()) rel.add(d); }
    const qn = AF.norm(f.q || ''), sn = AF.norm(f.sur || ''), pn = AF.norm(f.place || ''), on = AF.norm(f.occ || '');
    const qw = qn ? qn.split(' ') : [];
    const out = [];
    for (const id in t.people) {
      const p = t.people[id];
      if (rel && !rel.has(id)) continue;
      if (qw.length) {
        const nm = AF.norm([p.given, p.surname, p.nick, p.married].join(' ')).split(' ');
        const ph = nm.map(AF.phonWord);
        if (!qw.every(w => nm.some(x => x.startsWith(w)) || (f.fuzzy && ph.includes(AF.phonWord(w))))) continue;
      }
      if (sn && !AF.norm(p.surname).includes(sn) && !(f.fuzzy && AF.phon(p.surname).includes(AF.phon(f.sur)))) continue;
      if (pn && !p.events.some(e => AF.norm(e.place).includes(pn))) continue;
      if (on && !p.events.some(e => e.type === 'OCCU' && AF.norm(e.value).includes(on))) continue;
      if (f.sex && p.sex !== f.sex) continue;
      if (f.status === 'vivo' && !AF.maybeLiving(t, id)) continue;
      if (f.status === 'falecido' && !AF.isDeceased(p)) continue;
      const by = AF.birthYear(p), dy = AF.deathYear(p);
      if (f.b1 && !(by && by >= +f.b1)) continue;
      if (f.b2 && !(by && by <= +f.b2)) continue;
      if (f.d1 && !(dy && dy >= +f.d1)) continue;
      if (f.d2 && !(dy && dy <= +f.d2)) continue;
      if (f.noBirth && AF.birthEv(p) && AF.birthEv(p).date) continue;
      if (f.noParents && p.famc.length) continue;
      if (f.photo && !p.photo) continue;
      if (f.notes && !p.notes) continue;
      if (f.cites && !(p.cites && p.cites.length)) continue;
      out.push(id);
    }
    return out;
  }
  function sortIds(t, ids, [key, dir]) {
    const v = (id) => {
      const p = t.people[id];
      if (key === 'name') return (p.surname || p.given ? '0' : '1') + AF.norm((p.surname || 'zzz') + ' ' + p.given);
      if (key === 'given') return (p.given ? '0' : '1') + AF.norm(p.given + ' ' + p.surname);
      if (key === 'birth') { const e = AF.birthEv(p); return e && e.date ? AF.dateSort(e.date) || 9e9 : 9e9; }
      if (key === 'death') { const e = AF.deathEv(p); return e && e.date ? AF.dateSort(e.date) || 9e9 : 9e9; }
      if (key === 'place') { const e = AF.birthEv(p); return AF.norm(e && e.place || '~'); }
      if (key === 'age') { const a = AF.currentAge(p); return a ? a.age : -1; }
      return 0;
    };
    const vals = new Map(ids.map(id => [id, v(id)]));
    return ids.sort((a, b) => { const x = vals.get(a), y = vals.get(b); return (x < y ? -1 : x > y ? 1 : 0) * dir; });
  }
  A.views.lista = {
    mount(root) {
      const f = S.opts.list;
      root.innerHTML = `
        <div class="lsearch"><input id="lf_q" form="lf" name="q" type="search" value="${esc(f.q || '')}" placeholder="Procurar por nome, sobrenome ou apelido" aria-label="Nome"></div>
        <details class="filters"${window.innerWidth > 900 || Object.keys(f).some(k => k !== 'q' && k !== 'fuzzy' && f[k]) ? ' open' : ''}><summary>Mais filtros</summary>
        <form id="lf" class="fgrid2" autocomplete="off">
          <label>Sobrenome<input name="sur" value="${esc(f.sur || '')}"></label>
          <label>Local<input name="place" value="${esc(f.place || '')}" placeholder="Cidade, estado ou país"></label>
          <label>Profissão<input name="occ" value="${esc(f.occ || '')}"></label>
          <label>Sexo<select name="sex"><option value="">Todos</option><option value="M">Homens</option><option value="F">Mulheres</option><option value="U">Não informado</option></select></label>
          <label>Situação<select name="status"><option value="">Todos</option><option value="vivo">Vivos</option><option value="falecido">Falecidos</option></select></label>
          <label>Parentesco com o centro<select name="rel"><option value="">Toda a árvore</option><option value="asc">Ascendentes</option><option value="desc">Descendentes</option><option value="sangue">Parentes de sangue</option></select></label>
          <div class="pair"><label>Nascidos de<input name="b1" inputmode="numeric" value="${esc(f.b1 || '')}" placeholder="ano"></label><label>até<input name="b2" inputmode="numeric" value="${esc(f.b2 || '')}" placeholder="ano"></label></div>
          <div class="pair"><label>Falecidos de<input name="d1" inputmode="numeric" value="${esc(f.d1 || '')}" placeholder="ano"></label><label>até<input name="d2" inputmode="numeric" value="${esc(f.d2 || '')}" placeholder="ano"></label></div>
          <div class="checks">
            <label class="chk"><input type="checkbox" name="fuzzy"${f.fuzzy !== false ? ' checked' : ''}> Grafias parecidas (Souza/Sousa)</label>
            <label class="chk"><input type="checkbox" name="noBirth"${f.noBirth ? ' checked' : ''}> Sem data de nascimento</label>
            <label class="chk"><input type="checkbox" name="noParents"${f.noParents ? ' checked' : ''}> Sem pais cadastrados</label>
            <label class="chk"><input type="checkbox" name="photo"${f.photo ? ' checked' : ''}> Com foto</label>
            <label class="chk"><input type="checkbox" name="notes"${f.notes ? ' checked' : ''}> Com notas</label>
            <label class="chk"><input type="checkbox" name="cites"${f.cites ? ' checked' : ''}> Com fontes</label>
          </div>
          <div class="row"><button type="button" class="btn sm ghost" id="lfClear">Limpar filtros</button><button type="button" class="btn sm ghost" id="lfCsv">Baixar CSV</button></div>
        </form></details>
        <p class="count" id="lcount"></p>
        <div class="scroll"><table class="tbl stack" id="ltable"><thead><tr>
          <th><button data-s="name">Nome</button></th><th><button data-s="birth">Nascimento</button></th><th><button data-s="place">Local</button></th>
          <th><button data-s="death">Falecimento</button></th><th><button data-s="age">Idade</button></th><th>Parentesco</th></tr></thead><tbody></tbody></table></div>
        <div class="row center"><button class="btn sm" id="lmore" hidden>Mostrar mais</button></div>`;
      const form = $('#lf', root);
      for (const k of ['sex', 'status', 'rel']) form.elements[k].value = f[k] || '';
      $('#lf_q', root).addEventListener('input', () => form.dispatchEvent(new Event('input')));
      const read = () => {
        const o = {};
        for (const el of form.elements) { if (!el.name) continue; o[el.name] = el.type === 'checkbox' ? el.checked : el.value.trim(); }
        S.opts.list = o; this.limit = LIST_PAGE; this.refresh();
      };
      let tm; form.addEventListener('input', () => { clearTimeout(tm); tm = setTimeout(read, 160); });
      form.addEventListener('submit', (e) => e.preventDefault());
      $('#lfClear', root).addEventListener('click', () => { S.opts.list = {}; A.show('lista'); });
      $('#lfCsv', root).addEventListener('click', () => this.csv());
      $('#lmore', root).addEventListener('click', () => { this.limit += LIST_PAGE; this.refresh(); });
      root.querySelector('thead').addEventListener('click', (e) => {
        const b = e.target.closest('[data-s]'); if (!b) return;
        const [k, d] = S.opts.listSort; S.opts.listSort = [b.dataset.s, k === b.dataset.s ? -d : 1]; this.refresh();
      });
      root.querySelector('tbody').addEventListener('click', (e) => { const r = e.target.closest('[data-go]'); if (r) A.setFocus(r.dataset.go, { drawer: true }); });
      this.limit = LIST_PAGE;
      if (!this.exportBound) {
        this.exportBound = true;
        addEventListener('claude:export', (e) => {
          if (S.view !== 'lista' || !e.detail || !e.detail.setRows) return;
          e.detail.setRows('#ltable', this.rowsForExport());
        });
      }
    },
    rowsForExport() {
      const t = T();
      return (this.ids || []).map(id => {
        const p = t.people[id]; const b = AF.birthEv(p), d = AF.deathEv(p);
        return { Nome: AF.fullName(p), Nascimento: b && b.date ? AF.fmtDate(b.date) : '', 'Local de nascimento': b && b.place || '', Falecimento: d && d.date ? AF.fmtDate(d.date) : (AF.isDeceased(p) ? 'sim' : ''), 'Local de falecimento': d && d.place || '', Código: id };
      });
    },
    csv() {
      const rows = this.rowsForExport();
      if (!rows.length) { A.toast('A lista está vazia.'); return; }
      const cols = Object.keys(rows[0]);
      const txt = '\uFEFF' + [cols.join(';')].concat(rows.map(r => cols.map(c => AF.csvCell(r[c])).join(';'))).join('\r\n');
      A.download('Lista - ' + (T().meta.name || 'arvore').replace(/[^\p{L}\p{N} _-]+/gu, '') + '.csv', txt);
    },
    refresh() {
      const t = T();
      const ids = sortIds(t, listFilter(t, S.opts.list), S.opts.listSort);
      this.ids = ids;
      $('#lcount').textContent = ids.length === Object.keys(t.people).length ? `${ids.length} pessoas na árvore` : `${ids.length} de ${Object.keys(t.people).length} pessoas`;
      const [sk, sd] = S.opts.listSort;
      $$('#ltable thead [data-s]').forEach(b => { b.dataset.dir = b.dataset.s === sk ? (sd > 0 ? '↑' : '↓') : ''; });
      const root = t.meta.root;
      $('#ltable tbody').innerHTML = ids.slice(0, this.limit).map(id => {
        const p = t.people[id]; const b = AF.birthEv(p), d = AF.deathEv(p); const age = AF.currentAge(p);
        const rel = root && t.people[root] ? AF.relationship(t, root, id) : null;
        return `<tr data-go="${esc(id)}"><td><span class="nm">${A.avatar(p, 28)}<b>${esc(AF.fullName(p))}</b></span></td><td>${esc(b && b.date ? AF.fmtDate(b.date) : '')}</td>
          <td>${esc(b && b.place || '')}</td><td>${esc(d && d.date ? AF.fmtDate(d.date) : AF.isDeceased(p) ? '†' : '')}</td><td>${age && age.age >= 0 ? (age.approx ? 'c. ' : '') + age.age : ''}</td>
          <td>${esc(rel && rel.kind !== 'nenhum' ? (rel.kind === 'caminho' ? 'parente distante' : rel.label + (rel.ofVia ? ' (' + rel.viaLabel + ')' : '')) : '')}</td></tr>`;
      }).join('');
      $('#lmore').hidden = ids.length <= this.limit;
    }
  };

  /* ================================================================ Lugares */
  A.views.lugares = {
    mount(root) {
      root.innerHTML = `<div class="split"><section class="panel"><h2>Lugares</h2><input id="plq" type="search" placeholder="Filtrar lugares"><div id="ptree" class="ptree"></div></section>
        <section class="panel"><h2 id="plTitle">Escolha um lugar</h2><p class="muted" id="plNote">Toque num país, estado ou cidade para ver quem nasceu, viveu ou morreu lá.</p><div id="plPeople"></div></section></div>`;
      $('#plq', root).addEventListener('input', () => this.drawTree());
      root.addEventListener('click', (e) => {
        const n = e.target.closest('[data-pl]');
        if (n) { S.opts.placeSel = n.dataset.pl; this.drawPeople(); $$('.pnode', root).forEach(x => x.classList.toggle('on', x.dataset.pl === S.opts.placeSel)); if (window.innerWidth < 900) $('#plTitle').scrollIntoView({ behavior: 'smooth' }); return; }
        const r = e.target.closest('[data-go]'); if (r) A.setFocus(r.dataset.go, { drawer: true });
      });
    },
    refresh() { S._places = S._places || AF.placeIndex(T()); this.drawTree(); this.drawPeople(); },
    drawTree() {
      const idx = S._places || (S._places = AF.placeIndex(T()));
      const q = AF.norm(($('#plq') || {}).value || '');
      const walk = (node, path, depth) => {
        const kids = Array.from(node.children.values()).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'pt'));
        return kids.map(k => {
          const kp = path ? path + ' › ' + k.name : k.name;
          const inner = walk(k, kp, depth + 1);
          if (q && !AF.norm(kp).includes(q) && !inner) return '';
          const sel = S.opts.placeSel === kp;
          return k.children.size ? `<details${depth === 0 || q || (S.opts.placeSel || '').startsWith(kp) ? ' open' : ''}><summary><button class="pnode${sel ? ' on' : ''}" data-pl="${esc(kp)}">${esc(k.name)} <small>${k.people.size}</small></button></summary>${inner}</details>`
            : `<button class="pnode leaf${sel ? ' on' : ''}" data-pl="${esc(kp)}">${esc(k.name)} <small>${k.people.size}</small></button>`;
        }).join('');
      };
      $('#ptree').innerHTML = walk(idx, '', 0) || '<p class="muted">Nenhum lugar registrado.</p>';
    },
    drawPeople() {
      const sel = S.opts.placeSel; if (!sel) return;
      const t = T(); const parts = sel.split(' › ').map(AF.norm);
      const rows = [];
      for (const id in t.people) {
        const p = t.people[id];
        for (const e of p.events) {
          if (!e.place) continue;
          const pp = AF.placeParts(e.place).map(AF.norm);
          if (parts.every((x, i) => pp[i] === x)) rows.push({ id, e });
        }
      }
      rows.sort((a, b) => (a.e.date ? AF.dateSort(a.e.date) || 9e9 : 9e9) - (b.e.date ? AF.dateSort(b.e.date) || 9e9 : 9e9));
      $('#plTitle').textContent = sel.split(' › ').slice(-1)[0];
      $('#plNote').textContent = `${new Set(rows.map(r => r.id)).size} pessoas · ${rows.length} registros em ${sel}`;
      $('#plPeople').innerHTML = rows.slice(0, 400).map(r => A.personRow(r.id, AF.evLabel(r.e) + (r.e.date ? ' ' + AF.fmtDate(r.e.date) : '') + ' · ' + r.e.place)).join('');
    }
  };

  /* ================================================================ Sobrenomes */
  A.views.sobrenomes = {
    mount(root) {
      root.innerHTML = `<div class="split"><section class="panel"><h2>Sobrenomes</h2><p class="muted">Grafias parecidas aparecem juntas (Souza e Sousa, Ratto e Rato).</p><input id="snq" type="search" placeholder="Filtrar sobrenomes"><div id="snList" class="bars"></div></section>
        <section class="panel"><h2 id="snTitle">Escolha um sobrenome</h2><div id="snPeople"></div></section></div>`;
      $('#snq', root).addEventListener('input', () => this.drawList());
      root.addEventListener('click', (e) => {
        const s = e.target.closest('[data-sn]'); if (s) { S.opts.surnameSel = s.dataset.sn; this.drawList(); this.drawPeople(); if (window.innerWidth < 900) $('#snTitle').scrollIntoView({ behavior: 'smooth' }); return; }
        const r = e.target.closest('[data-go]'); if (r) A.setFocus(r.dataset.go, { drawer: true });
      });
    },
    groups() {
      const t = T(); const g = new Map();
      for (const id in t.people) {
        const p = t.people[id]; if (!p.surname) continue;
        // cada parte do sobrenome composto conta (Ribeiro Ratto → Ribeiro, Ratto)
        const parts = p.surname.replace(/[()\[\],.;]/g, ' ').split(/\s+/).filter(w => w.length > 2 && !/^(de|da|do|dos|das|van|von|der|den|del|della|gt|geb|wwe|sol)$/i.test(w));
        for (const w0 of new Set(parts)) {
          const w = w0 === w0.toUpperCase() || w0 === w0.toLowerCase() ? w0.charAt(0).toUpperCase() + w0.slice(1).toLowerCase() : w0;
          const k = AF.phonWord(w); if (!k) continue;
          if (!g.has(k)) g.set(k, { key: k, forms: new Map(), ids: new Set() });
          const it = g.get(k); it.forms.set(w, (it.forms.get(w) || 0) + 1); it.ids.add(id);
        }
      }
      return Array.from(g.values()).map(x => ({ key: x.key, ids: x.ids, label: Array.from(x.forms.entries()).sort((a, b) => b[1] - a[1]).map(f => f[0]).slice(0, 3).join(' / ') }))
        .sort((a, b) => b.ids.size - a.ids.size || a.label.localeCompare(b.label, 'pt'));
    },
    refresh() { this.g = this.groups(); this.drawList(); this.drawPeople(); },
    drawList() {
      const q = AF.norm(($('#snq') || {}).value || '');
      const list = (this.g || []).filter(x => !q || AF.norm(x.label).includes(q));
      const max = list.length ? list[0].ids.size : 1;
      $('#snList').innerHTML = list.slice(0, 300).map(x => `<button class="brow${S.opts.surnameSel === x.key ? ' on' : ''}" data-sn="${esc(x.key)}" title="${esc(x.label)}: ${x.ids.size} pessoas">
        <span class="bl">${esc(x.label)}</span><span class="bt"><span class="bf" style="width:${(x.ids.size / max * 100).toFixed(1)}%"></span></span><span class="bv">${x.ids.size}</span></button>`).join('') || '<p class="muted">Nenhum sobrenome.</p>';
    },
    drawPeople() {
      const it = (this.g || []).find(x => x.key === S.opts.surnameSel); if (!it) return;
      const t = T();
      const ids = AF.sortByBirth(t, Array.from(it.ids).filter(id => t.people[id]));
      const years = ids.map(id => AF.birthYear(t.people[id])).filter(Boolean);
      $('#snTitle').textContent = `${it.label} — ${ids.length} pessoas${years.length ? ` · ${Math.min(...years)} a ${Math.max(...years)}` : ''}`;
      $('#snPeople').innerHTML = ids.map(id => A.personRow(id, AF.birthEv(t.people[id]) && AF.birthEv(t.people[id]).place || '')).join('');
    }
  };

  /* ================================================================ Parentesco */
  A.views.parentesco = {
    mount(root) {
      root.innerHTML = `<section class="panel relpick">
        <div class="slotp" id="relA"></div><button class="btn ghost swap" id="relSwap" title="Inverter" aria-label="Inverter">⇄</button><div class="slotp" id="relB"></div></section>
        <section class="panel" id="relOut"></section>`;
      root.addEventListener('click', async (e) => {
        const w = e.target.closest('[data-which]');
        if (w) {
          const t = T();
          const sug = [t.meta.root, S.focus].concat(AF.parentsOf(t, S.focus), AF.childrenOf(t, S.focus)).filter(Boolean);
          const id = await A.pickPerson(w.dataset.which === 'A' ? 'Primeira pessoa' : 'Segunda pessoa', { suggest: sug });
          if (id) { if (w.dataset.which === 'A') S.opts.relA = id; else S.opts.relB = id; this.refresh(); }
          return;
        }
        if (e.target.closest('#relSwap')) { [S.opts.relA, S.opts.relB] = [S.opts.relB, S.opts.relA]; this.refresh(); return; }
        const r = e.target.closest('[data-go]'); if (r) A.setFocus(r.dataset.go, { drawer: true });
      });
    },
    refresh() {
      const t = T();
      if (!S.opts.relA || !t.people[S.opts.relA]) S.opts.relA = t.meta.root && t.people[t.meta.root] ? t.meta.root : S.focus;
      if (!S.opts.relB || !t.people[S.opts.relB]) S.opts.relB = S.focus !== S.opts.relA ? S.focus : (AF.parentsOf(t, S.focus)[0] || S.focus);
      const a = S.opts.relA, b = S.opts.relB;
      const slotHtml = (id, which) => `<button class="pslot" data-which="${which}">${A.avatar(t.people[id], 56)}<span><small>${which === 'A' ? 'De' : 'Para'}</small><b>${esc(A.name(id))}</b><small>${esc(AF.lifespan(t.people[id]))}</small></span><span class="chg">trocar</span></button>`;
      $('#relA').innerHTML = slotHtml(a, 'A'); $('#relB').innerHTML = slotHtml(b, 'B');
      const r = AF.relationship(t, a, b);
      const out = $('#relOut');
      if (!r) { out.innerHTML = ''; return; }
      const nmB = A.name(b), nmA = A.name(a);
      let head;
      if (r.kind === 'mesma') head = `<h2 class="big">É a mesma pessoa.</h2>`;
      else if (r.kind === 'nenhum') head = `<h2 class="big">${esc(nmB)} e ${esc(nmA)} não estão ligados na árvore.</h2>`;
      else if (r.kind === 'caminho') head = `<h2 class="big">${esc(nmB)} é parente distante de ${esc(nmA)}</h2><p class="muted">Não há ancestral comum nem casamento direto; o caminho abaixo mostra como eles se ligam.</p>`;
      else if (r.ofVia) head = `<h2 class="big">${esc(nmB)} é <em>${esc(r.label)}</em></h2><p class="facts"><span>${esc(A.name(r.via))} é ${esc(r.viaLabel)} de ${esc(nmA)}.</span></p>`;
      else head = `<h2 class="big">${esc(nmB)} é <em>${esc(r.label)}</em> de ${esc(nmA)}</h2>`;
      let details = '';
      if (r.kind === 'sangue') {
        const anc = r.ancestors.map(x => esc(A.name(x))).join(' e ');
        details = `<p class="facts"><span>${r.line === 'reta' ? 'Parentesco em linha reta' : 'Parentesco colateral'}, <b>${r.civil}º grau</b> pela contagem do Código Civil.</span>
          ${r.a && r.b ? `<span>Ancestral comum mais próximo: <b>${anc}</b> — ${r.a} ${r.a === 1 ? 'geração' : 'gerações'} acima de ${esc(A.first(a))} e ${r.b} acima de ${esc(A.first(b))}.</span>` : ''}</p>`;
        const back = AF.relationship(t, b, a);
        if (back && back.label) details += `<p class="muted">No sentido inverso: ${esc(nmA)} é ${esc(back.label)} de ${esc(nmB)}.</p>`;
      } else if (r.kind === 'afinidade') {
        details = `<p class="facts"><span>Parentesco por afinidade (casamento)${r.via ? ', por meio de <b>' + esc(A.name(r.via)) + '</b>' : ''}.</span></p>`;
      }
      let diagram = '';
      if (r.kind === 'sangue' && r.a && r.b) {
        const up = r.path.slice(0, r.a + 1); const down = r.path.slice(r.a);
        const col = (ids) => ids.map((id, i) => `${i ? '<span class="arr">↑</span>' : ''}${A.personRow(id, i === 0 ? '' : AF.stepLabel(t, ids[i - 1], id) + ' de ' + A.first(ids[i - 1]))}`).join('');
        diagram = `<div class="vee"><div class="apex">${r.ancestors.map(x => A.personRow(x, 'ancestral comum')).join('')}</div>
          <div class="legs"><div class="leg">${col(up.slice(0, -1).reverse().reverse())}</div><div class="leg">${col(down.slice(1).reverse())}</div></div></div>`;
        diagram = `<div class="vee"><div class="apex">${r.ancestors.map(x => A.personRow(x, 'ancestral comum')).join('')}</div>
          <div class="legs"><div class="leg">${up.slice(0, -1).reverse().map((id, i, arr) => `${A.personRow(id, i === arr.length - 1 ? '' : '')}${i < arr.length - 1 ? '<span class="arr">↓</span>' : ''}`).join('')}</div>
          <div class="leg">${down.slice(1).map((id, i, arr) => `${A.personRow(id, '')}${i < arr.length - 1 ? '<span class="arr">↓</span>' : ''}`).join('')}</div></div></div>`;
      } else if (r.path && r.path.length > 1) {
        diagram = `<div class="chain">${r.path.map((id, i) => `${i ? `<span class="arr">→ <small>${esc(AF.stepLabel(t, r.path[i - 1], id))}</small></span>` : ''}${A.personRow(id, '')}`).join('')}</div>`;
      }
      out.innerHTML = head + details + diagram;
    }
  };

  /* ================================================================ Avisos (aniversários, casamentos e falecimentos) */
  const KIND_TXT = { nasc: 'Aniversário', casam: 'Casamento', falec: 'Lembrança' };
  function avisoLine(t, e) {
    const p = t.people[e.ids[0]], q = e.ids[1] ? t.people[e.ids[1]] : null;
    const first = (x) => x ? ((x.given || '').split(' ')[0] || AF.fullName(x)) : '';
    if (e.kind === 'nasc') return e.alive === false ? `faria ${e.years} anos` : (e.years != null ? `faz ${e.years} anos` : 'aniversário');
    if (e.kind === 'falec') return e.years != null ? `${e.years} ${e.years === 1 ? 'ano' : 'anos'} do falecimento` : 'data do falecimento';
    return (e.years != null ? `${e.years} anos de casados` : 'aniversário de casamento') + ` · ${first(p)} e ${first(q)}`;
  }
  function whenLabel(e) {
    if (e.inDays === 0) return 'Hoje';
    if (e.inDays === 1) return 'Amanhã';
    const wd = ['dom.', 'seg.', 'ter.', 'qua.', 'qui.', 'sex.', 'sáb.'][e.date.getDay()];
    return `${wd} ${e.date.getDate()} ${AF.MES[e.date.getMonth()]}`;
  }
  // os avisos são de cada pessoa que usa o programa (ficam neste aparelho)
  function saveAvisos(patch) {
    A.nuvem.salvarAvisosCfg(Object.assign({}, AF.avisoCfg(T()), patch));
    A.invalidate(); A.dataChanged(); return true;
  }
  A.setAviso = (id, val) => { A.nuvem.salvarAvisoPessoa(id, val); A.invalidate(); A.dataChanged(); };
  A.avisoState = (id) => {
    const t = T(); const p = t.people[id]; if (!p) return { on: false, txt: '' };
    const set = S._avisoSet || (S._avisoSet = AF.avisoPeople(t));
    const cfg = AF.avisoCfg(t);
    const info = set.get(id);
    if (p.aviso === 'nunca') return { on: false, txt: 'Você escolheu não receber avisos desta pessoa.' };
    if (p.aviso === 'sempre') return { on: true, txt: 'Sempre recebe avisos desta pessoa, mesmo fora do grau escolhido.' };
    if (!info) return { on: false, txt: `Fora dos avisos: parentesco além do ${cfg.grau}º grau escolhido.` };
    const why = A.avisoPorque(info);
    return { on: true, txt: `Entra nos avisos automaticamente (${why}).` };
  };
  A.avisoPorque = (info) => !info ? '' : info.why === 'eu' ? 'é a pessoa central' : info.why === 'sangue' ? `parente de ${info.deg}º grau` : info.why === 'afinidade' ? 'família por casamento'
    : info.why === 'famConjuge' ? 'família do cônjuge' : info.why === 'sempre' ? 'escolhida por você' : 'cônjuge de um parente escolhido';
  A.views.avisos = {
    mount(root) {
      root.innerHTML = `
        <section class="panel avup"><h2>Próximos avisos</h2><p class="muted" id="avSum"></p><div id="avUp" class="cal"></div>
          <div class="row"><button class="btn sm ghost" id="avMore">Ver mais adiante</button></div></section>
        <div class="grid2">
          <section class="panel"><h2>De quem receber</h2>
            <p class="muted">Escolha até que grau de parentesco quer ser lembrado. Para incluir ou tirar alguém em particular, use <b>Escolher pessoas</b>, logo abaixo, ou a seção Avisos no cadastro de cada pessoa.</p>
            <label class="rng">Até que grau de parentesco <span class="row"><input type="range" id="avGrau" min="1" max="6" step="1"><output id="avGrauOut"></output></span></label>
            <p class="muted" id="avGrauTxt"></p>
            <fieldset class="seg vlist"><legend>Tipos de aviso</legend>
              <label><input type="checkbox" id="avNasc"> Aniversários de nascimento</label>
              <label><input type="checkbox" id="avCasam"> Aniversários de casamento</label>
              <label><input type="checkbox" id="avFalec"> Lembranças de falecimento</label></fieldset>
            <fieldset class="seg vlist"><legend>Ajustes</legend>
              <label><input type="checkbox" id="avAfin"> Família por casamento: cônjuge, sogros, cunhados, genros e noras</label>
              <label><input type="checkbox" id="avFamC"> Parentes do cônjuge até o mesmo grau: sobrinhos, tios e primos da esposa ou do marido</label>
              <label><input type="checkbox" id="avConj"> Cônjuges dos parentes escolhidos (ex.: tio pela união)</label>
              <label><input type="checkbox" id="avVivos"> Aniversário só de quem está vivo</label></fieldset>
            <label>Lembrar falecimentos<select id="avFalAnos"><option value="10">de quem faleceu há até 10 anos</option><option value="20">de quem faleceu há até 20 anos</option><option value="30">de quem faleceu há até 30 anos</option><option value="50">de quem faleceu há até 50 anos</option><option value="0">de todos</option></select></label>
            <p class="count" id="avCount"></p>
            <div class="row wrap"><button class="btn sm pri" id="avToggleList">Ver de quem recebo aviso</button><button class="btn sm ghost" id="avAddAlways">+ Incluir alguém de fora</button></div>
            <div id="avExc"></div>
          </section>
          <section class="panel" id="avCel"><h2>Avisos no celular</h2>
            <p>No dia de cada aniversário, casamento ou lembrança, o celular mostra uma notificação no horário escolhido (horário de Brasília). Suas escolhas ficam na sua conta e valem em todos os seus aparelhos.</p>
            <div class="two"><label>Horário do aviso<select id="avHora">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 14, 16, 18, 20].map(h => `<option value="${h}">${String(h).padStart(2, '0')}:00${h < 6 ? ' (madrugada)' : ''}</option>`).join('')}</select></label>
            <label>Também avisar antes<select id="avAntes"><option value="0">não</option><option value="1">1 dia antes</option><option value="2">2 dias antes</option><option value="7">1 semana antes</option></select></label></div>
            <div id="avPush" class="pushbox" aria-live="polite"><p class="muted">Verificando este aparelho…</p></div>
            <details class="alt"><summary>Prefere usar a agenda do celular?</summary>
              <p>Outra opção é colocar os avisos no app de agenda. Eles se repetem todo ano, mas não acompanham as mudanças da árvore: quando a lista mudar, é preciso baixar de novo.</p>
              <div class="row wrap"><button class="btn" id="avIcs">Baixar calendário (.ics)</button></div>
              <ol class="steps"><li><b>iPhone:</b> abra este site no iPhone, toque no botão, abra o arquivo baixado e toque em <b>Adicionar todos</b>.</li>
                <li><b>Android:</b> no computador, abra o Google Agenda › Configurações › <b>Importar</b> e escolha o arquivo.</li>
                <li>Ao baixar de novo no iPhone, apague a agenda antiga antes, para não duplicar.</li></ol>
            </details>
          </section>
        </div>
        <section class="panel" id="avListBox" hidden><h2>De quem você recebe aviso de aniversário</h2>
          <p class="muted">Confira quem entra e quem fica de fora. Para incluir alguém, toque em <b>Incluir</b>; “Automático” segue o grau escolhido acima, e “Sempre” e “Nunca” valem só para a pessoa.</p>
          <div class="row wrap chipsel" id="avFiltro"></div>
          <input id="avListQ" type="search" placeholder="Filtrar por nome"><div id="avList"></div></section>
        <section class="panel"><div class="vbar"><button class="btn sm ghost" data-m="-1" aria-label="Mês anterior">‹</button><h2 id="anMonth"></h2><button class="btn sm ghost" data-m="1" aria-label="Próximo mês">›</button>
          <span class="sp"></span><label class="chk"><input type="checkbox" id="anOnly" checked> Só quem está nos avisos</label></div>
          <div id="anList" class="cal"></div></section>`;
      const cfg = AF.avisoCfg(T());
      const set = (id, v) => { const el = $('#' + id, root); if (el.type === 'checkbox') el.checked = !!v; else el.value = String(v); };
      set('avGrau', cfg.grau); set('avNasc', cfg.tipos.nasc); set('avCasam', cfg.tipos.casam); set('avFalec', cfg.tipos.falec);
      set('avAfin', cfg.afinidade); set('avFamC', cfg.famConjuge); set('avConj', cfg.conjuges); set('avVivos', cfg.soVivos); set('avFalAnos', cfg.falecAnos === -1 ? 30 : cfg.falecAnos);
      set('avHora', cfg.hora); set('avAntes', cfg.antes);
      $('#avGrau', root).addEventListener('input', (e) => this.grauText(+e.target.value));
      root.addEventListener('change', (e) => {
        const id = e.target.id;
        if (['avGrau', 'avNasc', 'avCasam', 'avFalec', 'avAfin', 'avFamC', 'avConj', 'avVivos', 'avFalAnos', 'avHora', 'avAntes'].includes(id)) {
          const c = AF.avisoCfg(T());
          const ok = saveAvisos({ grau: +$('#avGrau').value, tipos: { nasc: $('#avNasc').checked, casam: $('#avCasam').checked, falec: $('#avFalec').checked },
            afinidade: $('#avAfin').checked, famConjuge: $('#avFamC').checked, conjuges: $('#avConj').checked, soVivos: $('#avVivos').checked, falecAnos: +$('#avFalAnos').value,
            hora: +$('#avHora').value, antes: +$('#avAntes').value }, ['avHora', 'avAntes'].includes(id) ? 'Horário dos avisos' : 'Configurar avisos');
          if (!ok) { set('avGrau', c.grau); }
        }
        if (id === 'anOnly') this.month();
      });
      root.addEventListener('click', async (e) => {
        const m = e.target.closest('[data-m]'); if (m) { S.opts.month = ((S.opts.month - 1 + +m.dataset.m + 12) % 12) + 1; this.month(); return; }
        const av = e.target.closest('[data-av]'); if (av) { A.setAviso(av.dataset.id, av.dataset.av === 'auto' ? null : av.dataset.av); return; }
        const fl = e.target.closest('[data-avf]'); if (fl) { this.filtro = fl.dataset.avf; this.list(); return; }
        const ed = e.target.closest('[data-editar]'); if (ed) { if (A.guard()) { S.drawer = ed.dataset.editar; S.editing = ed.dataset.editar; A.drawer(); } return; }
        if (e.target.closest('#avToggleList')) { const bx = $('#avListBox'); bx.hidden = !bx.hidden; if (!bx.hidden) { this.list(); bx.scrollIntoView({ behavior: 'smooth' }); } return; }
        if (e.target.closest('#avMore')) { this.days = (this.days || 60) + 90; this.upcoming(); return; }
        if (e.target.closest('#avAddAlways')) { const id = await A.pickPerson('Receber avisos de quem?', {}); if (id) A.setAviso(id, 'sempre'); return; }
        if (e.target.closest('#avIcs')) { this.ics(); return; }
        const pb = e.target.closest('[data-push]');
        if (pb) {
          const a = pb.dataset.push; const N = A.nuvem;
          if (a === 'ativar') { const p = N.push.ativar(); pb.disabled = true; this.pushBox(await p); return; }
          if (a === 'desligar') { this.pushBox(await N.push.desligar()); return; }
          if (a === 'testar') { await N.push.testar(); return; }
          if (a === 'rever') { this.pushBox(); return; }
        }
        const r = e.target.closest('[data-go]'); if (r) A.setFocus(r.dataset.go, { drawer: true });
      });
      $('#avListQ', root).addEventListener('input', () => this.list());
      this.days = 60;
      this.pushBox();
    },
    // o quadro que liga as notificações neste aparelho
    async pushBox(est) {
      const box = $('#avPush'); if (!box || !A.nuvem.push) return;
      est = est || await A.nuvem.push.estado();
      const dono = A.isDono();
      const H = {
        desligado: `<p><b>Receber os avisos neste aparelho</b></p>
          <p class="muted">Ao tocar no botão, o aparelho pergunta se pode mostrar notificações. Toque em <b>Permitir</b>.</p>
          <div class="row wrap"><button class="btn pri" data-push="ativar">Receber avisos neste aparelho</button></div>`,
        ativo: `<p class="ok">✓ <b>Avisos ligados neste aparelho.</b></p>
          <p class="muted">Ligue também nos seus outros aparelhos, se quiser: entre com a mesma conta e toque no botão desta aba.</p>
          <div class="row wrap"><button class="btn" data-push="testar">Testar agora</button><button class="btn ghost" data-push="desligar">Desligar neste aparelho</button></div>
          ${dono ? '<p class="muted">Os avisos saem pelo envio automático do repositório de backup no GitHub, que às vezes atrasa algumas horas. Se nada chegar no dia, veja se o envio está ligado lá (README do backup).</p>' : ''}`,
        negado: `<p><b>As notificações estão bloqueadas para este site.</b></p>
          <ol class="steps"><li><b>iPhone:</b> Ajustes › Notificações › Albero › ligue <b>Permitir Notificações</b>.</li>
            <li><b>Android (Chrome):</b> toque no ícone à esquerda do endereço › Permissões › <b>Notificações</b> › Permitir.</li>
            <li><b>Computador:</b> clique no ícone à esquerda do endereço e libere as notificações.</li></ol>
          <div class="row"><button class="btn" data-push="rever">Já liberei</button></div>`,
        'ios-instalar': `<p><b>No iPhone, os avisos só chegam com o programa na Tela de Início.</b></p>
          <ol class="steps"><li>No Safari, toque em <b>Compartilhar</b> (o quadrado com a seta para cima).</li>
            <li>Escolha <b>Adicionar à Tela de Início</b> e toque em Adicionar.</li>
            <li>Abra o programa pelo novo ícone, entre com seu e-mail e senha e volte a esta aba <b>Avisos</b>.</li>
            <li>Toque em <b>Receber avisos neste aparelho</b> e depois em <b>Permitir</b>.</li></ol>`,
        'ios-antigo': `<p><b>Este iPhone precisa do iOS 16.4 ou mais novo para receber avisos.</b> Atualize o sistema ou use a agenda do celular, logo abaixo.</p>`,
        'sem-suporte': `<p><b>Este navegador não recebe notificações.</b> No Android, use o Chrome; no computador, Chrome, Edge ou Firefox. Ou use a agenda do celular, logo abaixo.</p>`
      };
      box.innerHTML = H[est] || H['sem-suporte'];
      box.dataset.estado = est;
    },
    grauText(g) {
      const parts = []; for (let i = 1; i <= g; i++) parts.push(AF.GRAU_TXT[i]);
      $('#avGrauOut').textContent = g + 'º grau';
      $('#avGrauTxt').textContent = 'Inclui ' + parts.join('; ') + '.';
    },
    refresh() {
      const t = T();
      S._avisoSet = AF.avisoPeople(t);
      this.evs = AF.avisoEvents(t, S._avisoSet);
      const cfg = AF.avisoCfg(t);
      if (document.activeElement !== $('#avGrau')) $('#avGrau').value = cfg.grau;
      this.grauText(cfg.grau);
      const k = { nasc: 0, casam: 0, falec: 0 }; for (const e of this.evs) k[e.kind]++;
      $('#avCount').textContent = `${S._avisoSet.size} pessoas entram nos avisos · ${k.nasc} aniversários, ${k.casam} casamentos e ${k.falec} lembranças com data completa.`;
      const always = Object.values(t.people).filter(p => p.aviso === 'sempre'), never = Object.values(t.people).filter(p => p.aviso === 'nunca');
      $('#avExc').innerHTML = (always.length ? `<h4>Sempre avisar</h4><div class="chips">${always.map(p => `<span class="xchip">${esc(AF.fullName(p))}<button data-av="auto" data-id="${esc(p.id)}" aria-label="Voltar ao automático">×</button></span>`).join('')}</div>` : '') +
        (never.length ? `<h4>Nunca avisar</h4><div class="chips">${never.map(p => `<span class="xchip">${esc(AF.fullName(p))}<button data-av="auto" data-id="${esc(p.id)}" aria-label="Voltar ao automático">×</button></span>`).join('')}</div>` : '');
      this.upcoming();
      if (!$('#avListBox').hidden) this.list();
      this.month();
    },
    upcoming() {
      const t = T(); const up = AF.upcoming(this.evs || [], this.days || 60);
      $('#avSum').textContent = up.length ? `${up.length} ${up.length === 1 ? 'aviso' : 'avisos'} nos próximos ${this.days} dias` : `Nenhum aviso nos próximos ${this.days} dias.`;
      const groups = new Map(); for (const e of up) { const k = e.inDays; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(e); }
      $('#avUp').innerHTML = Array.from(groups.values()).map(list => `<section class="day${list[0].inDays === 0 ? ' today' : ''}"><h3><b>${list[0].date.getDate()}</b><small>${esc(whenLabel(list[0]))}</small></h3>
        <div>${list.map(e => {
          const row = `<button class="prow" data-go="${esc(e.ids[0])}">${A.avatar(t.people[e.ids[0]], 36)}<span><b>${esc(e.kind === 'casam' ? A.name(e.ids[0]) + ' e ' + A.name(e.ids[1]) : A.name(e.ids[0]))}</b><small><span class="tag ${e.kind === 'nasc' ? 'b' : e.kind === 'casam' ? 'm' : 'd'}">${KIND_TXT[e.kind]}</span> ${esc(avisoLine(t, e))}</small></span></button>`;
          // no dia: o robô de parabéns
          const pb = e.inDays === 0 && (e.kind === 'casam' || (e.kind === 'nasc' && e.alive)) ? `<button class="btn sm zap" data-parabens="${esc(e.ids.join(','))}">Mandar parabéns</button>` : '';
          return pb ? `<div class="prowx">${row}${pb}</div>` : row;
        }).join('')}</div></section>`).join('');
      $('#avMore').hidden = (this.days || 60) >= 366;
    },
    list() {
      const t = T(); const set = S._avisoSet || AF.avisoPeople(t);
      const q = AF.norm(($('#avListQ') || {}).value || '');
      const root = t.meta.root; const hj = AF.todayParts(); const hoje = new Date(hj.y, hj.m - 1, hj.d);
      // próximo aniversário de cada pessoa viva (em dias a partir de hoje)
      const info = new Map();
      for (const p of Object.values(t.people)) {
        if (!AF.maybeLiving(t, p.id)) continue;
        const b = AF.getEvent(p, 'BIRT'); const x = b && b.date ? AF.exactDay(b.date) : null;
        let dias = null;
        if (x) { let d = new Date(hj.y, x.m - 1, x.d); if (d < hoje) d = new Date(hj.y + 1, x.m - 1, x.d); dias = Math.round((d - hoje) / 864e5); }
        info.set(p.id, { x, dias });
      }
      const grupos = { entram: [], fora: [], semdata: [], mao: [] };
      for (const [id, v] of info) {
        if (set.has(id)) (v.x ? grupos.entram : grupos.semdata).push(id);
        else if (v.x) grupos.fora.push(id);
      }
      for (const p of Object.values(t.people)) if (p.aviso) grupos.mao.push(p.id);
      const f = this.filtro || 'entram';
      const ROT = { entram: 'Recebo aviso', fora: 'Ficam de fora', semdata: 'Falta a data', mao: 'Escolhidos à mão' };
      $('#avFiltro').innerHTML = Object.keys(ROT).filter(k => k !== 'mao' || grupos.mao.length).map(k => `<button class="btn sm${f === k ? ' on' : ''}" data-avf="${k}">${ROT[k]} ${grupos[k].length}</button>`).join('');
      const quando = (v) => !v || !v.x ? 'sem dia e mês de nascimento' : v.dias === 0 ? 'faz aniversário hoje' : v.dias === 1 ? 'faz aniversário amanhã' : `aniversário em ${v.x.d} de ${AF.MES_LONGO[v.x.m - 1]}`;
      let arr = grupos[f].filter(id => !q || AF.norm(A.name(id)).includes(q));
      arr.sort((a, b) => ((info.get(a) || {}).dias ?? 999) - ((info.get(b) || {}).dias ?? 999) || A.name(a).localeCompare(A.name(b), 'pt'));
      const DICA = {
        entram: 'Vivos com dia e mês de nascimento: no dia, chega a notificação no celular.',
        fora: 'Vivos com data de nascimento que não entram pelo grau escolhido. Inclua quem você quer lembrar.',
        semdata: 'Entram nos avisos, mas falta o dia e o mês de nascimento no cadastro: sem a data, não há como avisar.',
        mao: 'Pessoas em que você escolheu “Sempre” ou “Nunca”.'
      };
      $('#avList').innerHTML = `<p class="muted"><small>${DICA[f]}</small></p>` + (arr.slice(0, 400).map(id => {
        const p = t.people[id]; const r = root && root !== id ? AF.relationship(t, root, id) : null;
        const cur = p.aviso || 'auto';
        const rel = r && r.kind !== 'nenhum' ? (r.kind === 'caminho' ? 'parente distante' : r.label + (r.ofVia ? ' (' + r.viaLabel + ')' : '')) : (id === root ? 'pessoa central' : '');
        const v = info.get(id);
        const note = [rel, info.has(id) ? quando(v) : 'falecido(a)'].filter(Boolean).join(' · ');
        const hojeCls = v && v.dias === 0 ? ' hoje' : '';
        const botoes = f === 'fora' && cur === 'auto'
          ? `<button class="btn sm pri" data-av="sempre" data-id="${esc(id)}">Incluir</button>`
          : f === 'semdata' ? `<button class="btn sm" data-editar="${esc(id)}">Pôr a data</button>`
          : `<span class="seg3" role="group" aria-label="Avisos de ${esc(A.name(id))}">${[['auto', 'Automático'], ['sempre', 'Sempre'], ['nunca', 'Nunca']].map(([v2, l]) => `<button class="${cur === v2 ? 'on' : ''}" data-av="${v2}" data-id="${esc(id)}">${l}</button>`).join('')}</span>`;
        return `<div class="avrow${hojeCls}">${A.personRow(id, note)}${botoes}</div>`;
      }).join('') || '<p class="muted">Ninguém aqui.</p>') + (arr.length > 400 ? `<p class="muted"><small>Mostrando 400 de ${arr.length}. Use o filtro por nome.</small></p>` : '');
    },
    month() {
      const t = T(); const m = S.opts.month; const today = AF.todayParts(); const yearNow = today.y;
      $('#anMonth').textContent = AF.cap(AF.MES_LONGO[m - 1]);
      const only = $('#anOnly').checked; const set = S._avisoSet || AF.avisoPeople(t);
      const items = [];
      for (const id in t.people) {
        if (only && !set.has(id)) continue;
        const p = t.people[id]; const living = AF.maybeLiving(t, id);
        const b = AF.getEvent(p, 'BIRT'); const x = b && b.date ? AF.exactDay(b.date) : null;
        if (x && x.m === m) items.push({ day: x.d, id, kind: 'b', y: x.y, text: living ? (x.y ? `faz ${yearNow - x.y} anos` : 'aniversário') : (x.y ? `nasceu há ${yearNow - x.y} anos` : 'nascimento') });
        const dd = AF.getEvent(p, 'DEAT'); const z = dd && dd.date ? AF.exactDay(dd.date) : null;
        if (z && z.m === m) items.push({ day: z.d, id, kind: 'd', y: z.y, text: z.y ? `faleceu há ${yearNow - z.y} anos` : 'falecimento' });
      }
      for (const fid in t.families) {
        const f = t.families[fid]; const e = f.events.find(x => x.type === 'MARR'); if (!e || !e.date) continue;
        const x = AF.exactDay(e.date); if (!x || x.m !== m) continue;
        const who = [f.husb, f.wife].filter(Boolean);
        if (only && !who.some(w => set.has(w))) continue;
        const divorced = f.events.some(z => z.type === 'DIV');
        const bothAlive = who.length === 2 && who.every(w => AF.maybeLiving(t, w)) && !divorced;
        items.push({ day: x.d, id: who[0], kind: 'm', y: x.y, text: (x.y ? (bothAlive ? `${yearNow - x.y} anos de casados` : `casaram há ${yearNow - x.y} anos`) : 'casamento') + (who[1] ? ' com ' + A.name(who[1]) : '') + (divorced ? ' (divorciados depois)' : '') });
      }
      items.sort((a, b) => a.day - b.day || a.kind.localeCompare(b.kind));
      const byDay = new Map(); for (const it of items) { if (!byDay.has(it.day)) byDay.set(it.day, []); byDay.get(it.day).push(it); }
      const ico = { b: 'Nascimento', m: 'Casamento', d: 'Falecimento' };
      $('#anList').innerHTML = byDay.size ? Array.from(byDay.entries()).map(([day, list]) => `<section class="day${today.m === m && today.d === day ? ' today' : ''}"><h3><b>${day}</b><small>${today.m === m && today.d === day ? 'hoje' : AF.MES[m - 1]}</small></h3>
        <div>${list.map(it => `<button class="prow" data-go="${esc(it.id)}">${A.avatar(t.people[it.id], 34)}<span><b>${esc(A.name(it.id))}</b><small><span class="tag ${it.kind}">${ico[it.kind]}</span> ${esc(it.text)}${it.y ? ' · ' + it.y : ''}</small></span></button>`).join('')}</div></section>`).join('')
        : `<p class="muted">Nenhuma data completa (dia e mês) neste mês${only ? ' entre as pessoas dos avisos' : ''}.</p>`;
    },
    ics() {
      const t = T(); const cfg = AF.avisoCfg(t);
      const evs = AF.avisoEvents(t, AF.avisoPeople(t));
      if (!evs.length) { A.toast('Nenhum aviso com data completa para colocar no calendário.'); return; }
      const txt = AF.toICS(t, evs, { hora: cfg.hora, antes: cfg.antes, name: 'Albero di Famiglia' + (t.meta.name ? ' — ' + t.meta.name : '') });
      const base = ('Avisos ' + (t.meta.name || 'da familia')).replace(/[^\p{L}\p{N} _-]+/gu, '').trim();
      A.download(base + '.ics', txt);
    }
  };
  A.views.aniversarios = A.views.avisos;

  /* ================================================================ Estatísticas */
  function hbars(entries, max, unit) {
    return `<div class="bars">${entries.map(([k, v]) => `<div class="brow" title="${esc(k)}: ${v}${unit || ''}"><span class="bl">${esc(k)}</span><span class="bt"><span class="bf" style="width:${(v / max * 100).toFixed(1)}%"></span></span><span class="bv">${v}</span></div>`).join('')}</div>`;
  }
  A.views.estatisticas = {
    mount(root) { root.innerHTML = '<div id="stBody"></div>'; openRow(root); },
    refresh() {
      const t = T(); const s = S._stats || (S._stats = AF.stats(t));
      const places = S._places || (S._places = AF.placeIndex(t));
      let placeCount = 0; (function c(n) { for (const k of n.children.values()) { if (!k.children.size) placeCount++; c(k); } })(places);
      const dec = Array.from(s.decades.entries()).sort((a, b) => a[0] - b[0]);
      const decMax = Math.max(1, ...dec.map(d => d[1]));
      const peak = dec.slice().sort((a, b) => b[1] - a[1])[0];
      const sur = Array.from(s.surnames.entries()).sort((a, b) => b[1] - a[1]).slice(0, 12);
      const ctry = Array.from(s.countries.entries()).sort((a, b) => b[1] - a[1]).slice(0, 10);
      const cities = Array.from(s.birthPlaces.entries()).sort((a, b) => b[1] - a[1]).slice(0, 10);
      const occ = Array.from(s.occupations.entries()).sort((a, b) => b[1] - a[1]).slice(0, 10);
      const mMax = Math.max(1, ...s.birthMonths);
      const earliest = s.earliest ? t.people[s.earliest.id] : null;
      const tiles = [
        ['Pessoas', s.people.toLocaleString('pt-BR'), `${s.men} homens · ${s.women} mulheres`],
        ['Gerações', s.maxGenerations || '—', 'a partir da pessoa central'],
        ['Famílias', s.families.toLocaleString('pt-BR'), s.avgChildren ? `média de ${s.avgChildren.toFixed(1).replace('.', ',')} filhos por casal com filhos` : ''],
        ['Nascimento mais antigo', s.earliest ? s.earliest.y : '—', earliest ? AF.fullName(earliest) : ''],
        ['Vida média', s.avgLife ? Math.round(s.avgLife) + ' anos' : '—', `${s.lifespans.length} pessoas com as duas datas`],
        ['Sobrenomes', s.surnames.size.toLocaleString('pt-BR'), `${placeCount} lugares · ${s.sources} fontes`]
      ];
      $('#stBody').innerHTML = `
        <div class="tiles">${tiles.map(([k, v, n]) => `<div class="tile"><small>${esc(k)}</small><b>${esc(String(v))}</b><span>${esc(n)}</span></div>`).join('')}</div>
        <section class="panel"><h2>${peak ? `Mais nascimentos na década de ${peak[0]}` : 'Nascimentos por década'}</h2><p class="muted">Nascimentos por década · ${s.withBirth} pessoas com ano de nascimento</p>
          <div class="cols">${dec.map(([d, n]) => `<div class="col" title="${d}–${d + 9}: ${n} nascimentos"><span class="cv">${n}</span><span class="cb" style="height:${(n / decMax * 100).toFixed(1)}%"></span>${dec.length <= 14 || d % 50 === 0 ? `<span class="cl">${d}</span>` : ''}</div>`).join('')}</div></section>
        <div class="grid2">
          <section class="panel"><h2>Sobrenomes mais frequentes</h2>${hbars(sur, sur.length ? sur[0][1] : 1, ' pessoas')}</section>
          <section class="panel"><h2>Onde nasceram</h2><p class="muted">Países</p>${hbars(ctry, ctry.length ? ctry[0][1] : 1, ' nascimentos')}<p class="muted">Cidades</p>${hbars(cities, cities.length ? cities[0][1] : 1, ' nascimentos')}</section>
          <section class="panel"><h2>Mês de nascimento</h2><div class="cols months">${s.birthMonths.map((n, i) => `<div class="col" title="${AF.MES_LONGO[i]}: ${n}"><span class="cv">${n}</span><span class="cb" style="height:${(n / mMax * 100).toFixed(1)}%"></span><span class="cl">${AF.MES[i].replace('.', '')}</span></div>`).join('')}</div></section>
          <section class="panel"><h2>Quem viveu mais</h2>${s.longest.map(x => A.personRow(x.id, x.age + ' anos')).join('') || '<p class="muted">Sem datas suficientes.</p>'}</section>
          ${occ.length ? `<section class="panel"><h2>Profissões registradas</h2>${hbars(occ, occ[0][1], ' pessoas')}</section>` : ''}
          <section class="panel"><h2>Primeiros nomes mais comuns</h2><p class="muted">Homens</p>${hbars(Array.from(s.givenM.entries()).sort((a, b) => b[1] - a[1]).slice(0, 8), Math.max(1, ...s.givenM.values()))}<p class="muted">Mulheres</p>${hbars(Array.from(s.givenF.entries()).sort((a, b) => b[1] - a[1]).slice(0, 8), Math.max(1, ...s.givenF.values()))}</section>
        </div>`;
    }
  };

  /* ================================================================ Revisão: problemas e duplicatas */
  A.views.revisao = {
    mount(root) {
      root.innerHTML = `<div class="vbar seg tabs2" id="revTabs"><button data-t="problemas">Problemas</button><button data-t="duplicatas">Possíveis duplicatas</button></div><div id="revBody"></div>`;
      root.addEventListener('click', async (e) => {
        const tb = e.target.closest('[data-t]'); if (tb) { S.opts.revTab = tb.dataset.t; this.refresh(); return; }
        const mg = e.target.closest('[data-merge]'); if (mg) { if (A.guard()) { const [a, b] = mg.dataset.merge.split('|'); A.mergeDialog(a, b); } return; }
        const nd = e.target.closest('[data-notdup]');
        if (nd) { if (!A.guard()) return; const b = A.batch('Não é duplicata'); b.touchMeta(); const m = T().meta; m.notDup = Object.assign({}, m.notDup || {}, { [nd.dataset.notdup]: 1 }); A.commit(b); return; }
        const lv = e.target.closest('[data-lv]'); if (lv) { S.opts.revLevel = lv.dataset.lv || null; this.refresh(); return; }
        const r = e.target.closest('[data-go]'); if (r) A.setFocus(r.dataset.go, { drawer: true });
      });
    },
    refresh() {
      const t = T();
      $$('#revTabs [data-t]').forEach(b => b.classList.toggle('on', b.dataset.t === S.opts.revTab));
      const body = $('#revBody');
      if (S.opts.revTab === 'duplicatas') {
        const d = S._dups || (S._dups = AF.findDuplicates(t, t.meta.notDup || {}));
        body.innerHTML = `<p class="muted">${d.length ? `${d.length} pares com nome muito parecido e datas compatíveis. Confira antes de juntar — homônimos existem.` : 'Nenhuma duplicata provável encontrada.'}</p>` +
          d.map(x => `<div class="dup"><div class="pair2">${A.personRow(x.a, A.short(x.a))}${A.personRow(x.b, A.short(x.b))}</div><div class="row"><span class="score">${x.score}% parecidos</span>${A.isDono() ? `<button class="btn sm pri" data-merge="${esc(x.a)}|${esc(x.b)}">Comparar e juntar</button><button class="btn sm ghost" data-notdup="${esc(x.key)}">Não são a mesma pessoa</button>` : ''}</div></div>`).join('');
        return;
      }
      const all = S._quality || (S._quality = AF.qualityIssues(t));
      const lv = S.opts.revLevel;
      const counts = { erro: 0, aviso: 0, info: 0 }; for (const q of all) counts[q.level]++;
      const list = all.filter(q => !lv || q.level === lv).sort((a, b) => ['erro', 'aviso', 'info'].indexOf(a.level) - ['erro', 'aviso', 'info'].indexOf(b.level));
      body.innerHTML = `<div class="row wrap chipsel"><button class="btn sm${!lv ? ' on' : ''}" data-lv="">Todos ${all.length}</button><button class="btn sm${lv === 'erro' ? ' on' : ''}" data-lv="erro">Erros ${counts.erro}</button><button class="btn sm${lv === 'aviso' ? ' on' : ''}" data-lv="aviso">Avisos ${counts.aviso}</button><button class="btn sm${lv === 'info' ? ' on' : ''}" data-lv="info">Observações ${counts.info}</button></div>` +
        (list.length ? list.slice(0, 500).map(q => `<div class="issue ${q.level}"><span class="tag ${q.level}">${{ erro: 'Erro', aviso: 'Aviso', info: 'Obs.' }[q.level]}</span>${A.personRow(q.id, q.text)}</div>`).join('') : '<p class="muted">Nada a revisar aqui.</p>');
    }
  };

  /* ================================================================ boas-vindas, importação, exportação, configurações */
  A.welcome = () => {
    const root = $('#view'); root.className = 'view v-welcome';
    root.innerHTML = `<section class="hero">
      <img class="cover" src="img/capa.jpg" alt="Capa do Albero di Famiglia: ratinho de boné verde, branco e vermelho tocando violão sob uma árvore">
      <h1>Sua árvore começa aqui</h1>
      <p>Importe o arquivo GEDCOM exportado pelo MyHeritage (ou por outro programa de genealogia) ou comece cadastrando a primeira pessoa.</p>
      ${A.isDono() ? `<div class="row wrap center"><button class="btn pri lg" data-w="import">Importar pacote ou GEDCOM</button><button class="btn lg" data-w="new">Começar do zero</button></div>
      <p class="muted">Vindo da versão anterior do Albero di Famiglia? Lá, em ⋯ › Exportar, baixe o <b>pacote para a versão nova</b> (.zip com dados e fotos) e importe aqui.</p>` : '<p class="muted">Esta árvore ainda está vazia.</p>'}
      <details class="how"><summary>Como exportar do MyHeritage</summary><ol>
        <li><b>No site:</b> no seu site de família, passe o mouse na aba <b>Árvore</b> e clique em <b>Gerenciar árvores</b>; ao lado da árvore, clique em <b>Exportar para GEDCOM</b>.</li>
        <li><b>No Family Tree Builder:</b> abra a árvore e use <b>Arquivo › Exportar GEDCOM</b>.</li>
        <li>Importe aqui o arquivo .ged (um .zip com o .ged dentro também serve). As fotos do MyHeritage vêm só como links e não aparecem aqui; adicione as que quiser pelo painel da pessoa.</li></ol></details></section>`;
    root.onclick = (e) => {
      const w = e.target.closest('[data-w]'); if (!w) return;
      if (w.dataset.w === 'import') A.importDialog();
      else A.firstPerson();
    };
  };
  A.firstPerson = async () => {
    if (!A.guard()) return;
    const v = await A.modal(`<h2>Primeira pessoa</h2><p class="muted">Normalmente é você. Depois é só ir adicionando pais, filhos e cônjuges.</p>
      <div class="two"><label>Prenome(s)<input id="fp_g" autofocus></label><label>Sobrenome<input id="fp_s"></label></div>
      <fieldset class="seg"><legend>Sexo</legend><label><input type="radio" name="fp_x" value="M" checked> Masculino</label><label><input type="radio" name="fp_x" value="F"> Feminino</label><label><input type="radio" name="fp_x" value="U"> Não informado</label></fieldset>
      <div class="two"><label>Nascimento<input id="fp_d" placeholder="24/06/1971"></label><label>Local<input id="fp_p"></label></div>
      <label>Nome da árvore<input id="fp_t" value="${esc(T().meta.name || 'Minha árvore')}"></label>
      <div class="row end"><button class="btn" data-close="">Cancelar</button><button class="btn pri" data-act="ok">Criar</button></div>`, {
      onMount(box, close) { box.addEventListener('click', (e) => { if (e.target.closest('[data-act="ok"]')) close({ g: $('#fp_g', box).value.trim(), s: $('#fp_s', box).value.trim(), x: box.querySelector('input[name="fp_x"]:checked').value, d: $('#fp_d', box).value.trim(), p: $('#fp_p', box).value.trim(), t: $('#fp_t', box).value.trim() }); }); }
    });
    if (!v || (!v.g && !v.s)) return;
    const b = A.batch('Primeira pessoa');
    b.touchMeta(); T().meta.name = v.t || 'Minha árvore'; T().meta.buckets = T().meta.buckets || 16;
    const ev = (v.d || v.p) ? [Object.assign({ type: 'BIRT' }, v.d ? { date: AF.inputToGed(v.d) } : {}, v.p ? { place: v.p } : {})] : [];
    const id = AF.addPerson(b, { given: v.g, surname: v.s, sex: v.x, events: ev });
    T().meta.root = id;
    A.commit(b);
    S.focus = id; A.show('familia'); A.header();
  };

  async function readFileSmart(file) {
    const buf = new Uint8Array(await file.arrayBuffer());
    if (buf[0] === 0x50 && buf[1] === 0x4b) return unzipFirst(buf);
    return decodeText(buf);
  }
  function decodeText(buf) {
    let txt = new TextDecoder('utf-8').decode(buf);
    if (/\uFFFD/.test(txt.slice(0, 200000))) {
      const head = new TextDecoder('latin1').decode(buf.slice(0, 2000));
      if (/CHAR\s+(ANSI|ASCII|IBMPC|WINDOWS|LATIN)/i.test(head) || /\uFFFD/.test(txt)) txt = new TextDecoder('windows-1252').decode(buf);
    }
    return { name: '', text: txt };
  }
  async function unzipFirst(buf) {
    const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
    let off = 0; const files = [];
    while (off + 30 < buf.length && dv.getUint32(off, true) === 0x04034b50) {
      const flags = dv.getUint16(off + 6, true), method = dv.getUint16(off + 8, true);
      let csize = dv.getUint32(off + 18, true);
      const nlen = dv.getUint16(off + 26, true), xlen = dv.getUint16(off + 28, true);
      const name = new TextDecoder().decode(buf.slice(off + 30, off + 30 + nlen));
      const start = off + 30 + nlen + xlen;
      if (flags & 8 && csize === 0) { // tamanho no descritor: procura a próxima assinatura
        let j = start; while (j < buf.length - 4 && !(buf[j] === 0x50 && buf[j + 1] === 0x4b && (buf[j + 2] === 0x07 || buf[j + 2] === 0x03 || buf[j + 2] === 0x01))) j++;
        csize = j - start;
      }
      files.push({ name, method, data: buf.slice(start, start + csize) });
      off = start + csize; if (flags & 8) { while (off < buf.length - 4 && dv.getUint32(off, true) !== 0x04034b50 && dv.getUint32(off, true) !== 0x02014b50) off++; }
    }
    const f = files.find(x => /\.(ged|gedcom)$/i.test(x.name)) || files.find(x => /\.json$/i.test(x.name));
    if (!f) throw new Error('O .zip não contém um arquivo .ged.');
    let data = f.data;
    if (f.method === 8) {
      if (!('DecompressionStream' in window)) throw new Error('Este navegador não abre .zip compactado. Extraia o .ged e importe-o.');
      const ds = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      data = new Uint8Array(await new Response(ds).arrayBuffer());
    } else if (f.method !== 0) throw new Error('Formato de compactação não suportado.');
    const r = decodeText(data); r.name = f.name; return r;
  }
  function sanitizeIds(tree) {
    // ids só com letras, números, _ e - (o banco usa os ids como chaves)
    const map = {}; const ok = (id) => /^[A-Za-z0-9_-]{1,60}$/.test(id);
    const fix = (pool, prefix) => { for (const id of Object.keys(pool)) if (!ok(id)) { let n = prefix + id.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 50); while (pool[n] || map[n]) n += '_'; map[id] = n; } };
    fix(tree.people, ''); fix(tree.families, ''); fix(tree.sources, '');
    if (!Object.keys(map).length) return tree;
    const m = (id) => map[id] || id;
    const re = (pool) => { const out = {}; for (const id of Object.keys(pool)) { const r = pool[id]; r.id = m(id); out[r.id] = r; } return out; };
    tree.people = re(tree.people); tree.families = re(tree.families); tree.sources = re(tree.sources);
    for (const p of Object.values(tree.people)) { p.famc = p.famc.map(m); p.fams = p.fams.map(m); for (const c of p.cites || []) if (c.source) c.source = m(c.source); for (const e of p.events) for (const c of e.cites || []) if (c.source) c.source = m(c.source); }
    for (const f of Object.values(tree.families)) { f.husb = f.husb && m(f.husb); f.wife = f.wife && m(f.wife); f.children = f.children.map(m); for (const c of f.cites || []) if (c.source) c.source = m(c.source); }
    if (tree.meta.root) tree.meta.root = m(tree.meta.root);
    return tree;
  }
  A.importDialog = async () => {
    if (!A.guard()) return;
    if (!A.isDono()) { A.toast('Só o dono da árvore importa dados.'); return; }
    let parsed = null; let fotos = null;
    const v = await A.modal(`<h2>Importar árvore</h2>
      <p class="muted">Aceita o pacote (.zip com dados e fotos) da versão anterior, GEDCOM (.ged), .zip com o .ged dentro e o backup .json deste programa. A árvore importada <b>substitui</b> a atual; o que for trocado fica no histórico.</p>
      <label class="file"><input type="file" id="impFile" accept=".ged,.gedcom,.zip,.json,.txt,text/plain,application/zip,application/json"><span>Escolher arquivo</span></label>
      <div id="impInfo" class="muted"></div>
      <div class="row end"><button class="btn" data-close="">Cancelar</button><button class="btn pri" data-act="go" disabled>Substituir árvore</button></div>`, {
      onMount(box, close) {
        const info = $('#impInfo', box), go = box.querySelector('[data-act="go"]');
        $('#impFile', box).addEventListener('change', async (e) => {
          const file = e.target.files[0]; if (!file) return;
          info.textContent = 'Lendo ' + file.name + '…'; go.disabled = true;
          try {
            let text, name, tree;
            fotos = null;
            const head = new Uint8Array(await file.slice(0, 4).arrayBuffer());
            if (head[0] === 0x50 && head[1] === 0x4b) {
              const arq = await A.nuvem.lerZip(new Uint8Array(await file.arrayBuffer()));
              if (arq.has('albero.json')) {
                text = new TextDecoder().decode(arq.get('albero.json')); name = 'albero.json';
                fotos = new Map();
                for (const [k, v] of arq) { const m = k.match(/^fotos\/([^/]+)\.(jpg|jpeg|png|webp)$/i); if (m) fotos.set(m[1], v); }
              }
            }
            if (!text) ({ text, name } = await readFileSmart(file));
            if (/\.json$/i.test(name || file.name) || /^\s*\{/.test(text)) {
              const j = JSON.parse(text);
              if (!j.people || !j.families) throw new Error('Este JSON não é um backup do Albero di Famiglia.');
              tree = Object.assign(AF.emptyTree(), j);
              for (const id in tree.people) tree.people[id] = AF.normalizePerson(tree.people[id]);
              for (const id in tree.families) tree.families[id] = AF.normalizeFamily(tree.families[id]);
              AF.repairLinks(tree);
            } else {
              if (!/^\s*\uFEFF?\s*0\s+HEAD/.test(text)) throw new Error('O arquivo não parece ser um GEDCOM (deveria começar com “0 HEAD”).');
              tree = AF.parseGedcom(text);
            }
            tree = sanitizeIds(tree);
            const np = Object.keys(tree.people).length, nf = Object.keys(tree.families).length, ns = Object.keys(tree.sources).length;
            if (!np) throw new Error('Nenhuma pessoa encontrada no arquivo.');
            if (fotos) tree.meta.rootFromFile = !!tree.meta.root;
            parsed = tree;
            const cur = Object.keys(T().people).length;
            info.innerHTML = `<b>${np.toLocaleString('pt-BR')} pessoas</b>, ${nf.toLocaleString('pt-BR')} famílias e ${ns} fontes encontradas${fotos ? ', com ' + fotos.size + ' fotos' : ''}${tree.meta.importedFrom ? ' (origem: ' + esc(tree.meta.importedFrom) + ')' : ''}.` + (cur ? ` A árvore atual, com ${cur.toLocaleString('pt-BR')} pessoas, será substituída — baixe um backup antes, se quiser guardá-la.` : '');
            go.disabled = false;
          } catch (err) { info.textContent = 'Não foi possível ler: ' + (err.message || err); }
        });
        go.addEventListener('click', () => close('go'));
      }
    });
    if (v !== 'go' || !parsed) return;
    const prog = A.modal(`<h2>Gravando a árvore…</h2><div class="progress"><span id="impBar"></span></div><p class="muted" id="impTxt">Preparando</p>`);
    try {
      const old = T().meta;
      parsed.meta.name = parsed.meta.name && parsed.meta.name !== 'Minha árvore' ? parsed.meta.name : (old.name || 'Minha árvore');
      parsed.meta.created = Date.now();
      const res = await A.replaceTree(parsed, (d, n, fase) => { const b = $('#impBar'), tx = $('#impTxt'); if (b) b.style.width = Math.min(100, d / n * 100).toFixed(1) + '%'; if (tx) tx.textContent = fase === 'fotos' ? `Enviando fotos: ${d}` : `Gravando dados: ${d} de ${n}`; }, fotos);
      if (res && res.semArquivo) A.toast(res.semArquivo + ' fotos não vieram no pacote e ficaram de fora.', 'err');
      $('#modal').click();
      S.focus = parsed.meta.root; S.drawer = null; S.editing = null;
      A.toast('Árvore importada: ' + Object.keys(parsed.people).length + ' pessoas.');
      A.refreshAll(); A.show('familia');
      if (!parsed.meta.rootFromFile) {
        const me = await A.pickPerson('Quem é você nesta árvore?', { suggest: [parsed.meta.root] });
        if (me && T().people[me]) { const b = A.batch('Pessoa central'); b.touchMeta(); T().meta.root = me; A.commit(b); A.setFocus(me); }
      }
    } catch (err) {
      $('#modal').click();
      A.toast('A importação falhou: ' + (err && (err.message || err.code) || 'erro'), 'err');
    }
    void prog;
  };
  A.exportDialog = async () => {
    const t = T();
    const base = (t.meta.name || 'Arvore').replace(/[^\p{L}\p{N} _-]+/gu, '').trim() || 'Arvore';
    await A.modal(`<h2>Exportar</h2>
      <div class="exp"><h3>GEDCOM <small class="muted">para MyHeritage, FamilySearch, Gramps e outros</small></h3>
        <label class="chk"><input type="checkbox" id="xLiving"> Ocultar dados de pessoas vivas (para compartilhar)</label>
        <div class="row wrap"><button class="btn pri sm" data-x="gedzip">Baixar .zip com o .ged</button><button class="btn sm" data-x="gedtxt">Baixar como .txt</button><button class="btn sm ghost" data-x="gedcopy">Copiar texto</button></div></div>
      <div class="exp"><h3>Backup completo <small class="muted">(JSON, guarda tudo, inclusive as fotos vinculadas)</small></h3><div class="row wrap"><button class="btn sm" data-x="json">Baixar backup</button></div></div>
      <div class="exp"><h3>Planilha <small class="muted">(CSV com todas as pessoas)</small></h3><div class="row wrap"><button class="btn sm" data-x="csv">Baixar CSV</button></div></div>
      ${A.Store.downloads ? '' : '<p class="muted">Downloads indisponíveis nesta visualização; use “Copiar texto”.</p>'}
      <div class="row end"><button class="btn" data-close="">Fechar</button></div>`, {
      onMount(box) {
        box.addEventListener('click', async (e) => {
          const x = e.target.closest('[data-x]'); if (!x) return;
          const hide = $('#xLiving', box).checked;
          const ged = () => AF.toGedcom(T(), { hideLiving: hide });
          const k = x.dataset.x;
          if (k === 'gedzip') A.download(base + '.zip', A.zipOne(base + '.ged', ged()));
          else if (k === 'gedtxt') A.download(base + ' (GEDCOM).txt', ged());
          else if (k === 'gedcopy') A.copy(ged());
          else if (k === 'json') A.download(base + ' - backup.json', JSON.stringify(T()));
          else if (k === 'csv') {
            const rows = Object.values(T().people).map(p => { const b = AF.birthEv(p), d = AF.deathEv(p); const { father, mother } = AF.fatherMother(T(), p.id); return [p.id, p.given, p.surname, p.nick, p.sex, b && b.date ? AF.fmtDate(b.date) : '', b && b.place || '', d && d.date ? AF.fmtDate(d.date) : (AF.isDeceased(p) ? 'sim' : ''), d && d.place || '', father ? A.name(father) : '', mother ? A.name(mother) : '', (p.emails || []).join(' ')]; });
            const head = ['Código', 'Prenome', 'Sobrenome', 'Apelido', 'Sexo', 'Nascimento', 'Local de nascimento', 'Falecimento', 'Local de falecimento', 'Pai', 'Mãe', 'E-mail'];
            A.download(base + '.csv', '\uFEFF' + [head].concat(rows).map(r => r.map(AF.csvCell).join(';')).join('\r\n'));
          }
        });
      }
    });
  };
  A.settingsDialog = async () => {
    const t = T();
    const v = await A.modal(`<h2>Configurações da árvore</h2>
      <label>Nome da árvore<input id="sName" value="${esc(t.meta.name || '')}"${A.isDono() ? '' : ' disabled'}></label>
      <p>Pessoa central (“eu”): <b>${esc(A.name(t.meta.root) || '—')}</b> ${A.isDono() ? '<button class="btn sm ghost" data-act="root">Trocar</button>' : ''}</p>
      <p class="muted">A pessoa central é a referência do parentesco mostrado nos cartões, da numeração de Sosa e das estatísticas de gerações.</p>
      <p class="muted">${Object.keys(t.people).length.toLocaleString('pt-BR')} pessoas · ${Object.keys(t.families).length.toLocaleString('pt-BR')} famílias · ${Object.keys(t.sources).length} fontes${t.meta.importedFrom ? ' · importada de ' + esc(t.meta.importedFrom) : ''}</p>
      <p class="muted">Os dados ficam no banco da árvore (Supabase). Cada pessoa vê só o que o dono liberou para ela.</p>
      <div class="row end"><button class="btn" data-close="">Fechar</button>${A.isDono() ? '<button class="btn pri" data-act="ok">Salvar</button>' : ''}</div>`, {
      onMount(box, close) {
        box.addEventListener('click', async (e) => {
          if (e.target.closest('[data-act="ok"]')) close({ name: $('#sName', box).value.trim() });
          if (e.target.closest('[data-act="root"]')) close({ root: true, name: $('#sName', box).value.trim() });
        });
      }
    });
    if (!v || !A.guard() || !A.isDono()) return;
    if (v.name && v.name !== t.meta.name) { const b = A.batch('Nome da árvore'); b.touchMeta(); T().meta.name = v.name; A.commit(b); }
    if (v.root) {
      const id = await A.pickPerson('Escolha a pessoa central', { suggest: [S.focus] });
      if (id) { const b = A.batch('Pessoa central'); b.touchMeta(); T().meta.root = id; A.commit(b); A.toast(A.name(id) + ' agora é a pessoa central.'); }
    }
  };
  A.mainMenu = async () => {
    const v = await A.modal(`<h2>Albero di Famiglia</h2><div class="menu">
      ${S.canEdit && S.redo.length ? `<button class="btn" data-close="redo">Refazer: ${esc(S.redo[S.redo.length - 1].label)}</button>` : ''}
      ${A.isDono() ? '<button class="btn" data-close="admin">Administração (acessos, aprovações, lixeira, histórico)</button>' : ''}
      ${A.isDono() ? '<button class="btn" data-close="import">Importar pacote, GEDCOM ou backup…</button>' : ''}
      ${!A.isDono() ? '<button class="btn" data-close="sugestoes">Minhas sugestões</button>' : ''}
      <button class="btn" data-close="avisos">Avisos de aniversário (quem lembrar e notificações no celular)</button>
      <button class="btn" data-close="livro">Livro da família (imprimir ou salvar em PDF)</button>
      <button class="btn" data-close="cidadania">Linha da cidadania (certidões de cada geração)</button>
      ${A.isDono() ? '<button class="btn" data-close="convidar">Convidar parente pelo WhatsApp</button>' : ''}
      ${A.nuvem.ehAdmin() && S.canEdit ? '<button class="btn" data-close="telefones">Telefones dos contatos do celular</button>' : ''}
      <button class="btn" data-close="export">Exportar (GEDCOM, backup, CSV)…</button>
      <button class="btn" data-close="settings">Configurações da árvore…</button>
      <button class="btn" data-close="help">Dicas de uso</button>
      <button class="btn" data-close="conta">Minha conta / sair</button></div>
      <div class="row end"><button class="btn" data-close="">Fechar</button></div>`);
    if (v === 'redo') A.redo();
    else if (v === 'import') A.importDialog();
    else if (v === 'admin') A.show('admin');
    else if (v === 'avisos') A.show('avisos');
    else if (v === 'livro') A.ext.livro();
    else if (v === 'cidadania') A.show('cidadania');
    else if (v === 'convidar') A.ext.convidar();
    else if (v === 'telefones') A.ext.importarTelefones();
    else if (v === 'sugestoes') A.nuvem.minhasSugestoes();
    else if (v === 'conta') A.nuvem.menuConta();
    else if (v === 'export') A.exportDialog();
    else if (v === 'settings') A.settingsDialog();
    else if (v === 'help') A.modal(`<h2>Dicas</h2><ul class="tips">
      <li><b>Toque numa pessoa</b> para torná-la o centro; toque de novo para ver tudo sobre ela.</li>
      <li><b>Datas</b> podem ser digitadas como 24/06/1971, 06/1971, 1971, “c. 1900”, “antes de 1850” ou “entre 1873 e 1875”.</li>
      <li><b>Busca</b> no topo aceita nome e ano (ex.: “hees 1870”) e encontra grafias parecidas (Souza/Sousa, Luiz/Luis).</li>
      <li><b>Parentesco</b> usa os mesmos nomes do MyHeritage: tataravô, tio-avô segundo, primo terceiro…</li>
      <li><b>Desfazer</b> (↶) volta as alterações feitas nesta sessão. O dono vê tudo o que já foi gravado em Administração › Histórico.</li>
      <li><b>Revisão</b> aponta datas impossíveis e possíveis pessoas duplicadas para juntar.</li>
      <li><b>Exportar</b> gera um GEDCOM que pode voltar para o MyHeritage ou ir para outro programa.</li></ul>
      <div class="row end"><button class="btn" data-close="">Fechar</button></div>`);
  };

  /* ================================================================ inicialização */
  function start(boot) {
    window.__afBoot = boot || {};
    if (boot && boot.opts) Object.assign(S.opts, boot.opts);
    A.bindSearch(); A.bindDrawer();
    $('#bUndo').addEventListener('click', A.undo);
    $('#bRedo').addEventListener('click', A.redo);
    $('#bAdd').addEventListener('click', () => {
      if (!A.guard()) return;
      if (!Object.keys(T().people).length) return A.firstPerson();
      A.newPersonQuick();
    });
    $('#bMenu').addEventListener('click', A.mainMenu);
    $('#bCapa').addEventListener('click', () => A.modal(`<div><img src="img/capa.jpg" alt="Capa do Albero di Famiglia: ratinho de boné verde, branco e vermelho tocando violão sob uma árvore"></div>
      <div class="row center" style="margin-top:10px"><button class="btn" data-close="">Fechar</button></div>`, { cls: 'capa' }));
    $('#tabs').addEventListener('click', (e) => { const a = e.target.closest('a[href^="#"]'); if (!a) return; e.preventDefault(); A.show(a.getAttribute('href').slice(1)); });
    $('#focusBar').addEventListener('click', (e) => {
      const f = e.target.closest('[data-focus]'); if (f) { A.setFocus(f.dataset.focus); return; }
      const o = e.target.closest('[data-open]'); if (o) A.openPerson(o.dataset.open);
    });
    addEventListener('hashchange', () => { const h = location.hash.slice(1); if (A.views[h] && h !== S.view) A.show(h); });
    addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'z' && !/INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName)) { e.preventDefault(); e.shiftKey ? A.redo() : A.undo(); }
      if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName)) { e.preventDefault(); $('#q').focus(); }
    });
    if (window.matchMedia) window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => A.refreshView());
    new MutationObserver(() => A.refreshView()).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    $('#bConta').addEventListener('click', () => A.nuvem.menuConta());
    A.loadingScreen();
    A.initStore();
  }
  A.newPersonQuick = async () => {
    const v = await A.modal(`<h2>Nova pessoa</h2><p class="muted">Para ligar a alguém da árvore, prefira os botões “+ Pai”, “+ Filho” etc. no cartão da pessoa.</p>
      <div class="two"><label>Prenome(s)<input id="np_g" autofocus></label><label>Sobrenome<input id="np_s"></label></div>
      <fieldset class="seg"><legend>Sexo</legend><label><input type="radio" name="np_x" value="M"> Masculino</label><label><input type="radio" name="np_x" value="F"> Feminino</label><label><input type="radio" name="np_x" value="U" checked> Não informado</label></fieldset>
      <div class="two"><label>Nascimento<input id="np_d" placeholder="24/06/1971"></label><label>Local<input id="np_p"></label></div>
      <div class="row end"><button class="btn" data-close="">Cancelar</button><button class="btn pri" data-act="ok">Adicionar</button></div>`, {
      onMount(box, close) { box.addEventListener('click', (e) => { if (e.target.closest('[data-act="ok"]')) close({ g: $('#np_g', box).value.trim(), s: $('#np_s', box).value.trim(), x: box.querySelector('input[name="np_x"]:checked').value, d: $('#np_d', box).value.trim(), p: $('#np_p', box).value.trim() }); }); }
    });
    if (!v || (!v.g && !v.s)) return;
    const b = A.batch('Nova pessoa');
    const ev = (v.d || v.p) ? [Object.assign({ type: 'BIRT' }, v.d ? { date: AF.inputToGed(v.d) } : {}, v.p ? { place: v.p } : {})] : [];
    const id = AF.addPerson(b, { given: v.g, surname: v.s, sex: v.x, events: ev });
    A.commit(b);
    A.setFocus(id, { drawer: true });
  };
  start({});
})();
