/* Albero di Famiglia — interface 1/3: estado, armazenamento, utilidades, cabeçalho, busca, painel da pessoa, diálogos */
(() => {
  'use strict';
  const AF = window.AF;
  const A = window.AFA = {};
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const esc = AF.esc;
  A.$ = $; A.$$ = $$; A.esc = esc;
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  /* ================================================================ estado */
  const S = A.S = {
    tree: AF.emptyTree('Minha árvore'),
    mode: 'loading', ready: false, canEdit: true,
    focus: null, view: 'familia', drawer: null, editing: null,
    undo: [], redo: [], idx: null, saving: 0, saveError: false,
    opts: { pedGen: 5, descGen: 3, fanGen: 5, fanSpan: 270, tlSet: 'ancestrais', tlGen: 4, month: new Date().getMonth() + 1,
      relA: null, relB: null, list: {}, listSort: ['name', 1], placeSel: null, surnameSel: null, revTab: 'problemas' }
  };
  const T = () => S.tree;
  A.T = T;

  /* ================================================================ utilidades de exibição */
  A.name = (id) => AF.fullName(AF.P(T(), id));
  A.initials = (p) => {
    const g = (p && p.given || '').trim(), s = (p && p.surname || '').trim();
    const parts = (g + ' ' + s).trim().split(/\s+/).filter(w => w.length > 2 || /^[A-ZÀ-Þ]/.test(w));
    if (!parts.length) return '?';
    return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
  };
  A.photoSrc = (p) => p && p.photo ? (p.photo.id ? '/_blob/' + encodeURIComponent(p.photo.id) : (/^(https:\/\/|data:image\/(jpeg|png|webp);base64,)/.test(p.photo.url || '') ? p.photo.url : null)) : null;
  A.avatar = (p, size) => {
    const src = A.photoSrc(p);
    const cls = 'av ' + (p && p.sex === 'F' ? 'f' : p && p.sex === 'M' ? 'm' : 'u');
    const st = size ? ` style="--s:${size}px"` : '';
    if (src) return `<span class="${cls}"${st}><img src="${esc(src)}" alt="" loading="lazy" onerror="this.remove()"><b>${esc(A.initials(p))}</b></span>`;
    return `<span class="${cls}"${st}><b>${esc(A.initials(p))}</b></span>`;
  };
  A.evLine = (e) => {
    const parts = [];
    if (e.date) parts.push(AF.fmtDate(e.date));
    if (e.place) parts.push(e.place);
    return parts.join(' · ');
  };
  A.short = (id) => {
    const p = AF.P(T(), id); if (!p) return '';
    const b = AF.birthEv(p);
    return [AF.lifespan(p), b && b.place ? b.place : ''].filter(Boolean).join(' · ');
  };
  A.relToRoot = (id) => {
    const t = T(); const root = t.meta.root;
    if (!root || !t.people[root] || !id) return '';
    if (id === root) return 'Pessoa central da árvore';
    const r = AF.relationship(t, root, id);
    if (!r || r.kind === 'nenhum') return '';
    if (r.kind === 'caminho') return 'Parente distante de ' + A.first(root);
    if (r.ofVia) return AF.cap(r.label) + ' (' + r.viaLabel + ' de ' + A.first(root) + ')';
    return AF.cap(r.label) + ' de ' + A.first(root);
  };
  A.first = (id) => { const p = AF.P(T(), id); return p ? ((p.given || '').split(' ')[0] || AF.fullName(p)) : ''; };
  A.index = () => { if (!S.idx) S.idx = AF.buildIndex(T()); return S.idx; };
  A.sosa = () => { if (!S._sosa) S._sosa = AF.sosaNumbers(T(), T().meta.root, 40); return S._sosa; };
  A.invalidate = () => { S._avisoSet = null; S.idx = null; S._sosa = null; S._places = null; S._stats = null; S._quality = null; S._dups = null; };

  /* ================================================================ avisos e diálogos */
  let toastTimer;
  // acao: { rotulo, fn } — um botão no aviso (ex.: "Refazer" logo depois de desfazer)
  A.toast = (msg, kind, acao) => {
    const el = $('#toast');
    el.textContent = msg; el.className = 'toast show' + (kind ? ' ' + kind : '') + (acao ? ' acao' : '');
    if (acao) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'tbtn'; b.textContent = acao.rotulo;
      b.addEventListener('click', () => { el.className = 'toast'; clearTimeout(toastTimer); acao.fn(); });
      el.appendChild(b);
    }
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.className = 'toast'; }, acao ? 9000 : kind === 'err' ? 6000 : 3200);
  };
  // modal genérico: devolve uma promessa com o valor escolhido
  A.modal = (html, { wide, cls, onMount } = {}) => new Promise(resolve => {
    const m = $('#modal');
    m.innerHTML = `<div class="box${wide ? ' wide' : ''}${cls ? ' ' + cls : ''}" role="dialog" aria-modal="true">${html}</div>`;
    m.hidden = false;
    document.body.classList.add('modal-open');
    const close = (v) => { m.hidden = true; m.innerHTML = ''; document.body.classList.remove('modal-open'); document.removeEventListener('keydown', onKey); resolve(v); };
    const onKey = (e) => { if (e.key === 'Escape') close(null); };
    document.addEventListener('keydown', onKey);
    m.onclick = (e) => {
      if (e.target === m) return close(null);
      const b = e.target.closest('[data-close]');
      if (b) close(b.dataset.close === '' ? null : b.dataset.close);
    };
    const box = m.firstElementChild;
    if (onMount) onMount(box, close);
    const f = box.querySelector('[autofocus]') || box.querySelector('input,select,textarea,button');
    if (f) setTimeout(() => f.focus(), 30);
  });
  A.confirm = (title, text, okLabel, danger) => A.modal(`
    <h2>${esc(title)}</h2>${text ? `<p>${text}</p>` : ''}
    <div class="row end"><button class="btn" data-close="">Cancelar</button>
    <button class="btn ${danger ? 'danger' : 'pri'}" data-close="ok" autofocus>${esc(okLabel || 'Confirmar')}</button></div>`).then(v => v === 'ok');

  /* ================================================================ armazenamento (Supabase: ver nuvem.js) */
  const Store = A.Store = { assets: true, downloads: true };
  A.initStore = () => A.nuvem.iniciar();
  function markDirty(ch, label) { A.nuvem.marcar(ch, label); }
  A.saveState = () => {
    const el = $('#saveState'); if (!el) return;
    if (!S.ready) { el.textContent = ''; return; }
    if (!S.canEdit) { el.textContent = 'Somente leitura'; el.className = 'save'; return; }
    if (S.saveError) { el.textContent = 'Erro ao salvar'; el.className = 'save err'; return; }
    const busy = S.saving || (A.nuvem && A.nuvem.ocupado && A.nuvem.ocupado());
    el.textContent = busy ? 'Salvando…' : 'Salvo'; el.className = 'save' + (busy ? ' busy' : '');
  };
  // importação: grava a árvore inteira (só o dono)
  A.replaceTree = (newTree, onProgress, fotos) => A.nuvem.substituir(newTree, onProgress, fotos);

  /* ================================================================ alterações, desfazer, refazer */
  A.batch = (label) => new AF.Batch(T(), label);
  A.commit = (b, opts) => {
    const ch = b.changed();
    if (!ch.people.length && !ch.families.length && !ch.sources.length && !ch.meta) return;
    S.undo.push({ label: b.label, before: b.before }); if (S.undo.length > 60) S.undo.shift();
    S.redo = [];
    markDirty(ch, b.label);
    A.invalidate();
    A.dataChanged(false, opts);
  };
  A.guard = () => {
    if (!S.canEdit) { A.toast('Você tem acesso só para ver esta árvore.'); return false; }
    if (!S.ready) { A.toast('Aguarde: os dados ainda estão carregando.'); return false; }
    return true;
  };
  function changedOf(before) { return { people: Object.keys(before.people), families: Object.keys(before.families), sources: Object.keys(before.sources), meta: !!before.meta }; }
  A.undo = () => {
    if (!A.guard()) return;
    const e = S.undo.pop(); if (!e) return;
    const inv = AF.revert(T(), e.before);
    S.redo.push({ label: e.label, before: inv });
    markDirty(changedOf(e.before), 'Desfazer: ' + e.label); A.invalidate();
    if (S.focus && !T().people[S.focus]) S.focus = T().meta.root;
    if (S.drawer && !T().people[S.drawer]) S.drawer = null;
    A.toast('Desfeito: ' + e.label, null, { rotulo: 'Refazer', fn: A.redo });
    A.dataChanged();
  };
  A.redo = () => {
    if (!A.guard()) return;
    const e = S.redo.pop(); if (!e) return;
    const inv = AF.revert(T(), e.before);
    S.undo.push({ label: e.label, before: inv });
    markDirty(changedOf(e.before), 'Refazer: ' + e.label); A.invalidate();
    if (S.focus && !T().people[S.focus]) S.focus = T().meta.root;
    A.toast('Refeito: ' + e.label, null, { rotulo: 'Desfazer', fn: A.undo });
    A.dataChanged();
  };

  /* ================================================================ ciclo de exibição */
  A.views = {};
  let mounted = null;
  A.show = (view, opts) => {
    if (view === 'aniversarios') view = 'avisos';
    if (!A.views[view]) view = 'familia';
    S.view = view;
    if (location.hash !== '#' + view) { try { history.replaceState(null, '', '#' + view); } catch (e) { location.hash = view; } }
    $$('#tabs a').forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#' + view));
    const tab = $(`#tabs a[href="#${view}"]`); if (tab && tab.scrollIntoView) tab.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    const root = $('#view');
    root.innerHTML = ''; root.className = 'view v-' + view;
    mounted = view;
    if (!S.ready) return A.loadingScreen();
    if (!Object.keys(T().people).length) return A.welcome();
    A.views[view].mount(root);
    A.views[view].refresh();
    if (!(opts && opts.keepScroll)) window.scrollTo(0, 0);
  };
  A.refreshView = () => {
    if (!S.ready) return;
    if (!Object.keys(T().people).length) { if (mounted !== '__welcome') A.welcome(); return; }
    if (mounted !== S.view) return A.show(S.view);
    A.views[S.view].refresh();
  };
  A.refreshAll = () => { A.header(); A.refreshView(); A.drawer(); A.saveState(); };
  let dcTimer;
  A.dataChanged = (remote) => {
    clearTimeout(dcTimer);
    dcTimer = setTimeout(() => {
      if (S.focus && !T().people[S.focus]) S.focus = T().meta.root && T().people[T().meta.root] ? T().meta.root : Object.keys(T().people)[0] || null;
      if (S.drawer && !T().people[S.drawer]) { S.drawer = null; S.editing = null; }
      A.header();
      const ae = document.activeElement;
      const typing = ae && /INPUT|TEXTAREA|SELECT/.test(ae.tagName) && $('#view').contains(ae);
      if (!(remote && typing)) A.refreshView();
      if (!S.editing) A.drawer();
      A.saveState();
    }, remote ? 120 : 0);
  };
  A.setFocus = (id, opts) => {
    if (!id || !T().people[id]) return;
    S.focus = id;
    try { localStorage.setItem('af-focus', id); } catch (e) { /* ok */ }
    if (opts && opts.drawer) { S.drawer = id; S.editing = null; }
    else if (S.drawer && !S.editing) S.drawer = id;
    if (opts && opts.view && opts.view !== S.view) A.show(opts.view); else A.refreshView();
    A.drawer(); A.header();
  };
  A.openPerson = (id) => { if (!T().people[id]) return; S.drawer = id; S.editing = null; A.drawer(); };

  A.loadingScreen = () => {
    mounted = '__loading';
    $('#view').innerHTML = `<div class="empty"><div class="spin" aria-hidden="true"></div><p id="loadNote">Abrindo a árvore…</p></div>`;
  };
  A.loadNote = (t) => { const el = $('#loadNote'); if (el) el.textContent = t; };
  A.afterLoad = () => {
    const t = T();
    let f = null;
    try { f = localStorage.getItem('af-focus'); } catch (e) { /* ok */ }
    if (window.__afBoot && window.__afBoot.focus) f = window.__afBoot.focus;
    S.focus = f && t.people[f] ? f : (t.meta.root && t.people[t.meta.root] ? t.meta.root : Object.keys(t.people)[0] || null);
    if (window.__afBoot && window.__afBoot.drawer && t.people[window.__afBoot.drawer]) S.drawer = window.__afBoot.drawer;
    A.header(); A.saveState();
    const hv = (location.hash || '').slice(1);
    A.show(A.views[hv] ? hv : (window.__afBoot && window.__afBoot.view) || 'familia');
    A.drawer();
  };

  /* ================================================================ cabeçalho e busca */
  A.header = () => {
    const t = T();
    $('#treeName').textContent = t.meta && t.meta.name ? t.meta.name : '';
    $('#bUndo').disabled = !S.undo.length || !S.canEdit;
    $('#bRedo').disabled = !S.redo.length || !S.canEdit;
    $('#bUndo').title = S.undo.length ? 'Desfazer: ' + S.undo[S.undo.length - 1].label : 'Desfazer';
    $('#bRedo').title = S.redo.length ? 'Refazer: ' + S.redo[S.redo.length - 1].label : 'Refazer';
    $('#bAdd').hidden = !S.canEdit;
    const fb = $('#focusBar');
    if (S.ready && S.focus && t.people[S.focus]) {
      const p = t.people[S.focus];
      fb.hidden = false;
      fb.innerHTML = `<button class="fchip" data-open="${esc(p.id)}">${A.avatar(p, 26)}<span><b>${esc(AF.fullName(p))}</b><small>${esc(AF.lifespan(p))}</small></span></button>
        ${t.meta.root && t.meta.root !== p.id && t.people[t.meta.root] ? `<button class="btn ghost sm" data-focus="${esc(t.meta.root)}" title="Voltar para a pessoa central">↺ ${esc(A.first(t.meta.root))}</button>` : ''}`;
    } else fb.hidden = true;
  };

  function searchResults(q) {
    const t = T();
    const res = AF.search(t, A.index(), q, { fuzzy: true, places: true }).slice(0, 12);
    if (!res.length) return `<div class="none">Nenhuma pessoa encontrada para “${esc(q)}”.</div>`;
    return res.map(r => {
      const p = t.people[r.id];
      return `<button class="hit" data-pick="${esc(p.id)}">${A.avatar(p, 32)}<span><b>${esc(AF.fullName(p))}</b><small>${esc(A.short(p.id))}</small></span></button>`;
    }).join('');
  }
  A.bindSearch = () => {
    const q = $('#q'), box = $('#qres');
    let sel = -1;
    const close = () => { box.hidden = true; sel = -1; };
    q.addEventListener('input', () => {
      const v = q.value.trim();
      if (!v || !S.ready) return close();
      box.innerHTML = searchResults(v); box.hidden = false; sel = -1;
    });
    q.addEventListener('keydown', (e) => {
      const hits = $$('.hit', box);
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault(); if (!hits.length) return;
        sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + hits.length) % hits.length;
        hits.forEach((h, i) => h.classList.toggle('sel', i === sel));
      } else if (e.key === 'Enter') {
        e.preventDefault();
        const h = hits[sel >= 0 ? sel : 0]; if (h) { A.setFocus(h.dataset.pick, { drawer: true }); q.value = ''; close(); q.blur(); }
      } else if (e.key === 'Escape') { close(); q.blur(); }
    });
    box.addEventListener('click', (e) => {
      const h = e.target.closest('[data-pick]'); if (!h) return;
      A.setFocus(h.dataset.pick, { drawer: true }); q.value = ''; close();
    });
    document.addEventListener('click', (e) => { if (!e.target.closest('.search')) close(); });
  };

  /* ================================================================ seletor de pessoa (reutilizável) */
  // devolve id escolhido ou null
  A.pickPerson = (title, opts = {}) => A.modal(`
    <h2>${esc(title)}</h2>
    <input id="pq" type="search" placeholder="Digite um nome, sobrenome ou ano" autocomplete="off" autofocus>
    <div id="pres" class="plist"></div>
    <div class="row end"><button class="btn" data-close="">Cancelar</button></div>`, {
    onMount(box, close) {
      const inp = box.querySelector('#pq'), out = box.querySelector('#pres');
      const draw = () => {
        const v = inp.value.trim();
        const t = T();
        let ids;
        if (v) ids = AF.search(t, A.index(), v, { fuzzy: true }).map(r => r.id);
        else ids = (opts.suggest || []).filter(id => t.people[id]);
        ids = ids.filter(id => !(opts.exclude || []).includes(id)).slice(0, 30);
        out.innerHTML = ids.length ? ids.map(id => { const p = t.people[id]; return `<button class="hit" data-id="${esc(id)}">${A.avatar(p, 32)}<span><b>${esc(AF.fullName(p))}</b><small>${esc(A.short(id))}</small></span></button>`; }).join('')
          : `<div class="none">${v ? 'Ninguém encontrado.' : 'Comece a digitar para procurar.'}</div>`;
      };
      inp.addEventListener('input', draw);
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { const h = out.querySelector('[data-id]'); if (h) close(h.dataset.id); } });
      out.addEventListener('click', (e) => { const h = e.target.closest('[data-id]'); if (h) close(h.dataset.id); });
      draw();
    }
  });

  /* ================================================================ painel da pessoa */
  const QUAL = { '0': 'não confiável', '1': 'pouco confiável', '2': 'confiável', '3': 'altamente confiável', '4': 'registro original' };
  function linkify(s) {
    return esc(s).replace(/https:\/\/[^\s<]+[^\s<.,;:)]/g, (u) => `<a href="${u}" target="_blank" rel="noopener noreferrer">${u.length > 60 ? u.slice(0, 57) + '…' : u}</a>`);
  }
  A.linkify = linkify;
  function personRow(id, note) {
    const p = T().people[id]; if (!p) return '';
    return `<button class="prow" data-go="${esc(id)}">${A.avatar(p, 34)}<span><b>${esc(AF.fullName(p))}</b><small>${esc([note, AF.lifespan(p)].filter(Boolean).join(' · '))}</small></span></button>`;
  }
  A.personRow = personRow;
  function eventList(p) {
    const t = T();
    const evs = p.events.slice().sort((a, b) => (a.date ? AF.dateSort(a.date) || 9e9 : 9e9) - (b.date ? AF.dateSort(b.date) || 9e9 : 9e9));
    const rows = evs.map(e => {
      const age = e.date && e.type !== 'BIRT' ? AF.ageAt(p, e.date) : null;
      const val = e.value && e.type !== 'EVEN' ? e.value : (e.type === 'EVEN' && e.value ? e.value : '');
      return `<li><span class="et">${esc(AF.evLabel(e))}</span><span class="ed">${esc(e.date ? AF.fmtDate(e.date, true) : '')}${age && age.age >= 0 ? ` <small>(${age.approx ? 'c. ' : ''}${age.age} anos)</small>` : ''}</span>
        ${val ? `<span class="ev">${esc(val)}</span>` : ''}${e.place ? `<span class="ep">${esc(e.place)}</span>` : ''}${e.cause ? `<span class="ev">Causa: ${esc(e.cause)}</span>` : ''}${e.addr ? `<span class="ep">${esc(e.addr)}</span>` : ''}${e.note ? `<span class="ev">${esc(e.note)}</span>` : ''}</li>`;
    });
    if (p.deceased && !AF.deathEv(p)) rows.push(`<li><span class="et">Falecimento</span><span class="ed">data desconhecida</span></li>`);
    // eventos das famílias (casamentos)
    for (const { fam, spouse } of AF.spousesOf(t, p.id)) {
      for (const e of fam.events) {
        const age = e.date ? AF.ageAt(p, e.date) : null;
        rows.push(`<li><span class="et">${esc(AF.evLabel(e))}${spouse ? ' com ' + esc(A.name(spouse)) : ''}</span><span class="ed">${esc(e.date ? AF.fmtDate(e.date, true) : '')}${age && age.age >= 0 ? ` <small>(${age.approx ? 'c. ' : ''}${age.age} anos)</small>` : ''}</span>${e.place ? `<span class="ep">${esc(e.place)}</span>` : ''}</li>`);
      }
    }
    return rows.length ? `<ul class="evs">${rows.join('')}</ul>` : `<p class="muted">Nenhum evento registrado.</p>`;
  }
  function citeList(cites) {
    const t = T();
    return `<ol class="cites">${cites.map(c => {
      const s = c.source && t.sources[c.source];
      return `<li><b>${esc(s ? s.title : (c.source || 'Fonte'))}</b>${c.date ? ` <small>· ${esc(AF.fmtDate(c.date))}</small>` : ''}${c.quality ? ` <small>· ${esc(QUAL[c.quality] || 'qualidade ' + c.quality)}</small>` : ''}
        ${c.page ? `<div class="cp">${linkify(c.page)}</div>` : ''}${c.text ? `<details><summary>Transcrição</summary><pre>${linkify(c.text)}</pre></details>` : ''}</li>`;
    }).join('')}</ol>`;
  }
  A.drawer = () => {
    const el = $('#drawer');
    const id = S.drawer;
    const t = T();
    if (!id || !t.people[id] || !S.ready) { el.hidden = true; document.body.classList.remove('drawer-open'); el.innerHTML = ''; return; }
    el.hidden = false; document.body.classList.add('drawer-open');
    if (S.editing === id) return A.renderEditor(el, id);
    const p = t.people[id];
    if (p.resumo) {
      el.innerHTML = `<div class="dh"><button class="x" data-act="close" aria-label="Fechar">×</button>${A.avatar(p, 92)}<h2>${esc(AF.fullName(p))}</h2>
        <p class="muted">Cônjuge de alguém da sua linha direta. Para esta pessoa, só o nome está disponível para você.</p></div>`;
      el.scrollTop = 0; return;
    }
    const rel = A.relToRoot(id);
    const sosa = A.sosa().get(id);
    const { father, mother, fam: pfam } = AF.fatherMother(t, id);
    const sibs = AF.sortByBirth(t, AF.siblingsOf(t, id));
    const age = AF.currentAge(p);
    const fams = AF.spousesOf(t, id);
    const ed = S.canEdit;
    const dono = A.isDono();
    const podeFoto = A.nuvem.podeEnviarFoto();
    const eu = A.nuvem.eu || {};
    const sugerir = !ed && eu.pessoa_id === id;
    el.innerHTML = `
      <div class="dh">
        <button class="x" data-act="close" aria-label="Fechar">×</button>
        <label class="ph${dono ? ' can' : ''}" title="${dono ? 'Trocar foto' : ''}">${A.avatar(p, 92)}${dono ? '<input type="file" accept="image/*" data-act="photo" hidden>' : ''}</label>
        <h2>${esc(AF.fullName(p))}</h2>
        ${A.countriesOf(p).length ? `<p class="flagrow">${A.flagsHtml(p, 18)} <small>${esc(A.countriesOf(p).join(' · '))}</small></p>` : ''}
        ${p.nick ? `<p class="nick">“${esc(p.nick)}”</p>` : ''}
        <p class="life">${esc([AF.lifespan(p), age && age.age >= 0 ? (AF.isDeceased(p) ? 'viveu ' : '') + (age.approx ? 'c. ' : '') + age.age + ' anos' : ''].filter(Boolean).join(' · '))}</p>
        ${rel ? `<p class="rel">${esc(rel)}${sosa ? ` · Sosa ${sosa.join(', ')}` : ''}</p>` : ''}
        <div class="row wrap">
          ${S.focus !== id ? `<button class="btn sm" data-act="focus">Centralizar</button>` : ''}
          ${ed ? `<button class="btn sm pri" data-act="edit">Editar</button>` : ''}
          ${sugerir ? `<button class="btn sm pri" data-act="sugerir">Sugerir correção</button>` : ''}
          <button class="btn sm" data-act="rel">Parentesco</button>
          ${ed ? `<button class="btn sm ghost" data-act="more" aria-label="Mais opções">⋯</button>` : ''}
        </div>
      </div>
      ${(p.fotos && p.fotos.length) || p.photo || podeFoto ? `<section><h3>Fotos${(p.fotos && p.fotos.length) || p.photo ? ' (' + ((p.fotos || []).length + (p.photo ? 1 : 0)) + ')' : ''}</h3>
        <div class="gal">${p.photo ? `<button class="gt main" data-gal="-1" title="Foto principal"><img src="${esc(A.photoSrc(p) || '')}" alt="" onerror="this.style.visibility='hidden'"><i>principal</i></button>` : ''}${(p.fotos || []).map((f, i) => `<button class="gt" data-gal="${i}"><img src="${esc(A.fotoSrc(f) || '')}" alt="" loading="lazy" onerror="this.style.visibility='hidden'"></button>`).join('')}${podeFoto ? `<button class="gt add" data-act="photoadd" title="${dono ? 'Adicionar foto' : 'Enviar foto para aprovação'}">+</button>` : ''}</div>
        ${podeFoto && !dono ? '<p class="muted"><small>Fotos enviadas aparecem depois da aprovação.</small></p>' : ''}</section>` : ''}
      ${A.ext ? A.ext.secaoApareceEm(p, id) : ''}
      <section><h3>Fatos e eventos</h3>${eventList(p)}</section>
      <section><h3>Família</h3>
        <div class="grp"><h4>Pais</h4>${father ? personRow(father, 'pai') : ''}${mother ? personRow(mother, 'mãe') : ''}
          ${ed ? `<div class="row wrap">${!father ? `<button class="btn sm ghost" data-add="pai">+ Pai</button>` : ''}${!mother ? `<button class="btn sm ghost" data-add="mae">+ Mãe</button>` : ''}</div>` : ''}
          ${!father && !mother && !ed ? '<p class="muted">Não informados.</p>' : ''}</div>
        <div class="grp"><h4>Irmãos</h4>${sibs.map(s => personRow(s, AF.relationship(t, id, s).label)).join('') || '<p class="muted">Nenhum registrado.</p>'}
          ${ed ? `<div class="row"><button class="btn sm ghost" data-add="irmao">+ Irmão ou irmã</button></div>` : ''}</div>
        ${fams.map(({ fam, spouse }) => {
          const marr = fam.events.find(e => e.type === 'MARR');
          const kids = AF.sortByBirth(t, fam.children);
          return `<div class="grp"><h4>${spouse ? (t.people[spouse] && t.people[spouse].sex === 'F' ? 'Esposa' : t.people[spouse] && t.people[spouse].sex === 'M' ? 'Marido' : 'Cônjuge') : 'Filhos (outro genitor não informado)'}
            ${ed ? `<button class="lnk" data-fam="${esc(fam.id)}">editar união</button>` : ''}</h4>
            ${spouse ? personRow(spouse, [marr && marr.date ? '∞ ' + AF.fmtDate(marr.date) : marr ? '∞' : '', AF.statusPt(fam.status)].filter(Boolean).join(' · ')) : ''}
            ${kids.length ? `<div class="kids">${kids.map(k => personRow(k, T().people[k] && T().people[k].sex === 'F' ? 'filha' : 'filho')).join('')}</div>` : ''}
            ${ed ? `<div class="row"><button class="btn sm ghost" data-add="filho" data-family="${esc(fam.id)}">+ Filho ou filha</button></div>` : ''}</div>`;
        }).join('')}
        ${ed ? `<div class="row wrap"><button class="btn sm ghost" data-add="conjuge">+ Cônjuge</button>${!fams.length ? `<button class="btn sm ghost" data-add="filho">+ Filho ou filha</button>` : ''}</div>` : ''}
      </section>
      ${A.avisoState ? (() => { const st = A.avisoState(id); const cur = p.aviso || 'auto'; return `<section><h3>Avisos</h3><p class="muted">${esc(st.txt)}</p>
        ${S.ready ? `<span class="seg3" role="group" aria-label="Avisos desta pessoa">${[['auto', 'Automático'], ['sempre', 'Sempre'], ['nunca', 'Nunca']].map(([v, l]) => `<button class="${cur === v ? 'on' : ''}" data-avd="${v}">${l}</button>`).join('')}</span>` : ''}</section>`; })() : ''}
      ${p.notes ? `<section><h3>Notas</h3><div class="notes">${linkify(p.notes)}</div></section>` : ''}
      ${A.ext ? A.ext.secaoHistorias(p, id) + A.ext.secaoDocs(p, id) : ''}
      ${(p.emails && p.emails.length) || (p.phones && p.phones.length) ? `<section><h3>Contato</h3>${(p.emails || []).map(m => `<p class="cp">${esc(m)}</p>`).join('')}${(p.phones || []).map(m => `<p class="cp">${esc(m)}</p>`).join('')}</section>` : ''}
      ${p.cites && p.cites.length ? `<section><h3>Fontes (${p.cites.length})</h3>${citeList(p.cites)}</section>` : ''}
      ${pfam && pfam.cites && pfam.cites.length ? '' : ''}
      <section class="meta muted"><small>Código ${esc(p.id)}${p.rin != null && p.rin !== '' ? ' · referência ' + esc(p.rin) : ''}</small></section>`;
    el.scrollTop = 0;
  };
  A.bindDrawer = () => {
    const el = $('#drawer');
    el.addEventListener('click', async (e) => {
      const go = e.target.closest('[data-go]');
      if (go) { A.openPerson(go.dataset.go); return; }
      const add = e.target.closest('[data-add]');
      if (add) { if (A.guard()) A.addRelative(S.drawer, add.dataset.add, add.dataset.family); return; }
      const gal = e.target.closest('[data-gal]');
      if (gal) { A.viewPhoto(S.drawer, +gal.dataset.gal); return; }
      const avd = e.target.closest('[data-avd]');
      if (avd) { A.setAviso(S.drawer, avd.dataset.avd === 'auto' ? null : avd.dataset.avd); return; }
      const fb = e.target.closest('[data-fam]');
      if (fb) { if (A.guard()) A.editFamily(fb.dataset.fam); return; }
      if (A.ext && A.ext.cliqueDrawer(e, S.drawer)) return;
      const b = e.target.closest('[data-act]'); if (!b) return;
      const act = b.dataset.act, id = S.drawer;
      if (act === 'close') { S.drawer = null; S.editing = null; A.drawer(); }
      else if (act === 'focus') A.setFocus(id);
      else if (act === 'edit') { if (A.guard()) { S.editing = id; S.sugerindo = null; A.drawer(); } }
      else if (act === 'sugerir') { S.editing = id; S.sugerindo = id; S.editDraft = null; A.drawer(); }
      else if (act === 'photoadd') A.nuvem.dialogoFoto(id);
      else if (act === 'rel') { S.opts.relA = T().meta.root; S.opts.relB = id; A.show('parentesco'); }
      else if (act === 'more') A.personMenu(id);
    });
    el.addEventListener('change', async (e) => {
      if (e.target.matches('[data-act="photo"]') && e.target.files[0]) {
        if (!A.guard()) return;
        await A.uploadPhoto(S.drawer, e.target.files[0]);
      }
    });
  };
  A.personMenu = async (id) => {
    const t = T(); const p = t.people[id];
    const dono = A.isDono();
    const v = await A.modal(`<h2>${esc(AF.fullName(p))}</h2>
      <div class="menu">
        ${!AF.isDeceased(p) && A.ext ? '<button class="btn" data-close="parabens">Mandar parabéns pelo WhatsApp</button>' : ''}
        ${dono && t.meta.root !== id ? `<button class="btn" data-close="root">Definir como pessoa central (“eu”)</button>` : ''}
        ${dono && p.photo ? `<button class="btn" data-close="nophoto">Tirar a foto principal</button>` : ''}
        ${dono ? '<button class="btn" data-close="merge">Juntar com outra pessoa (duplicata)…</button>' : ''}
        ${dono ? '<button class="btn danger" data-close="del">Excluir pessoa (vai para a lixeira)</button>' : '<button class="btn danger" data-close="pedir">Pedir exclusão ao dono…</button>'}
      </div>
      <div class="row end"><button class="btn" data-close="">Fechar</button></div>`);
    if (!v) return;
    if (v === 'parabens') { A.ext.parabens([id]); return; }
    if (v === 'root') { const b = A.batch('Pessoa central'); b.touchMeta(); T().meta.root = id; A.commit(b); A.toast(AF.fullName(p) + ' agora é a pessoa central.'); }
    else if (v === 'nophoto') { const b = A.batch('Tirar foto principal'); const f = (p.fotos || []).slice(); AF.updatePerson(b, id, { photo: f.shift() || null, fotos: f.concat(p.photo ? [p.photo] : []) }); A.commit(b); A.toast('A foto foi para a galeria.'); }
    else if (v === 'merge') {
      const other = await A.pickPerson('Juntar ' + AF.fullName(p) + ' com…', { exclude: [id] });
      if (other) A.mergeDialog(id, other);
    } else if (v === 'pedir') A.nuvem.pedirExclusao(id);
    else if (v === 'del') {
      const ok = await A.confirm('Excluir ' + AF.fullName(p) + '?', 'A pessoa sai da árvore e vai para a lixeira (em Administração), de onde pode ser restaurada.', 'Excluir', true);
      if (ok) { await A.nuvem.atualizarSePreciso(); if (await A.nuvem.excluirPessoa(id)) A.toast('Pessoa excluída e guardada na lixeira.'); }
    }
  };

  /* ================================================================ fotos */
  async function resizeImage(file, max) {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
      const r = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.round(img.naturalWidth * r); c.height = Math.round(img.naturalHeight * r);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      return await new Promise(res => c.toBlob(res, 'image/jpeg', 0.86));
    } finally { URL.revokeObjectURL(url); }
  }
  A.uploadPhoto = async (id, file, extra) => {
    if (!Store.assets) { A.toast('Envio de fotos indisponível nesta visualização.'); return; }
    A.toast('Enviando foto…');
    try {
      const blob = await resizeImage(file, 900);
      const res = await Store.assets.upload(blob);
      const b = A.batch('Foto de ' + A.name(id));
      const np = { id: res.id, url: res.url || '' }, cur = T().people[id];
      if (extra && cur && cur.photo) AF.updatePerson(b, id, { fotos: (cur.fotos || []).concat([np]) });
      else if (cur && cur.photo && !extra) AF.updatePerson(b, id, { photo: np, fotos: (cur.fotos || []).concat([cur.photo]) });
      else AF.updatePerson(b, id, { photo: np });
      A.commit(b);
      A.toast(extra ? 'Foto adicionada à galeria.' : 'Foto salva.');
    } catch (e) { A.toast('Não foi possível enviar a foto' + (e && e.message ? ': ' + e.message : '.'), 'err'); }
  };

  A.viewPhoto = async (id, i) => {
    const p = T().people[id]; if (!p) return;
    const f = i < 0 ? p.photo : (p.fotos || [])[i]; if (!f) return;
    const src = A.fotoSrc(f) || '';
    const ed = S.canEdit, dono = A.isDono();
    const X = A.ext;
    const v = await A.modal(`<h2>${esc(AF.fullName(p))}</h2>
      ${X ? `<div class="fview">${X.htmlFotoRostos(src, f.rostos)}</div>${X.listaRostos(f.rostos, true)}` : `<p style="text-align:center"><img src="${esc(src)}" alt="" style="max-width:100%;max-height:60vh;border-radius:8px"></p>`}
      <div class="row end wrap">
        ${X && X.podeMarcar() ? `<button class="btn" data-close="rostos">${(f.rostos || []).length ? 'Marcar rostos' : 'Marcar quem está na foto'}</button>` : ''}
        ${dono || A.nuvem.podeEnviarFoto() ? `<button class="btn" data-close="ajustar">${dono ? 'Ajustar foto' : 'Sugerir ajuste'}</button>` : ''}
        ${ed && i >= 0 ? `<button class="btn pri" data-close="main">Tornar principal</button>` : ''}
        ${dono ? `<button class="btn danger" data-close="del">Tirar da galeria</button>` : ''}
        <button class="btn" data-close="">Fechar</button></div>`);
    if (v === 'ajustar') return A.nuvem.ajustarFoto(id, i);
    if (v === 'rostos') return A.ext.marcarRostos(id, i);
    if (v && v.startsWith('go:')) { A.openPerson(v.slice(3)); return; }
    if (!v || !A.guard()) return;
    const fotos = (p.fotos || []).slice();
    if (v === 'main') {
      const b = A.batch('Foto principal'); const old = p.photo; fotos.splice(i, 1); if (old) fotos.push(old);
      AF.updatePerson(b, id, { photo: f, fotos }); A.commit(b);
    } else if (v === 'del') {
      const b = A.batch('Remover foto');
      if (i < 0) { const n = fotos.shift() || null; AF.updatePerson(b, id, { photo: n, fotos }); }
      else { fotos.splice(i, 1); AF.updatePerson(b, id, { fotos }); }
      A.commit(b);
    }
  };

  /* ================================================================ editor da pessoa */
  const EDIT_TYPES = ['BIRT', 'BAPM', 'DEAT', 'BURI', 'OCCU', 'RESI', 'EDUC', 'GRAD', 'RELI', 'NATI', 'EMIG', 'IMMI', 'NATU', 'CENS', 'CONF', 'FCOM', 'TITL', 'CREM', 'RETI', 'MILI', 'EVEN'];
  const VALUE_TYPES = ['OCCU', 'EDUC', 'RELI', 'NATI', 'TITL', 'GRAD', 'FACT', 'EVEN', 'MILI', 'RESI'];
  function allPlaces() {
    const s = new Set();
    for (const p of Object.values(T().people)) for (const e of p.events) if (e.place) s.add(e.place);
    return Array.from(s).sort((a, b) => a.localeCompare(b, 'pt')).slice(0, 3000);
  }
  A.allPlaces = allPlaces;
  function evRow(e, i) {
    const types = EDIT_TYPES.includes(e.type) ? EDIT_TYPES : EDIT_TYPES.concat([e.type]);
    return `<div class="evr" data-i="${i}">
      <select data-k="type" aria-label="Tipo de evento">${types.map(tp => `<option value="${tp}"${tp === e.type ? ' selected' : ''}>${esc(AF.EVENT_TYPES[tp] || tp)}</option>`).join('')}</select>
      <input data-k="date" value="${esc(e.date ? AF.fmtDate(e.date) : '')}" placeholder="Data: 24/06/1971, c. 1900…" aria-label="Data">
      <input data-k="place" value="${esc(e.place || '')}" placeholder="Local" list="placesDL" aria-label="Local">
      <input data-k="value" value="${esc(e.type === 'EVEN' || e.type === 'FACT' ? (e.kind || '') + (e.value ? (e.kind ? ': ' : '') + e.value : '') : (e.value || ''))}" placeholder="${e.type === 'OCCU' ? 'Profissão' : e.type === 'EVEN' ? 'Descrição' : 'Detalhe (opcional)'}" aria-label="Detalhe">
      <button class="btn ghost sm" data-del="${i}" aria-label="Remover evento">×</button>
    </div>`;
  }
  A.rotuloCasada = (sx) => sx === 'M' ? 'Sobrenome de casado' : sx === 'F' ? 'Sobrenome de casada' : 'Sobrenome de casamento';
  A.falecidoTxt = (sx, ja) => (ja ? 'Já ' : '') + (sx === 'M' ? (ja ? 'falecido' : 'Falecido') : sx === 'F' ? (ja ? 'falecida' : 'Falecida') : (ja ? 'falecido(a)' : 'Falecido(a)'));
  A.renderEditor = (el, id) => {
    const p = T().people[id];
    let d = S.editDraft && S.editDraft.id === id ? S.editDraft : null;
    const eu = A.nuvem.eu || {};
    const contatos = !!(eu.ver_contatos || eu.pessoa_id === id);
    if (!d) { d = S.editDraft = AF.clone(p); d.deceased = !!(p.deceased || AF.deathEv(p)); }
    el.innerHTML = `
      <form class="edit" id="editForm" autocomplete="off">
        <div class="dh"><button type="button" class="x" data-act="cancel" aria-label="Fechar">×</button><h2>${S.sugerindo === id ? 'Sugerir correção' : 'Editar pessoa'}</h2>${S.sugerindo === id ? '<p class="muted">As mudanças vão para o dono da árvore aprovar.</p>' : ''}</div>
        <label>Prenome(s)<input id="e_given" value="${esc(d.given)}"></label>
        <label>Sobrenome<input id="e_surname" value="${esc(d.surname)}"></label>
        <fieldset class="seg"><legend>Sexo</legend>
          ${[['M', 'Masculino'], ['F', 'Feminino'], ['U', 'Não informado']].map(([v, l]) => `<label><input type="radio" name="e_sex" value="${v}"${d.sex === v ? ' checked' : ''}> ${l}</label>`).join('')}
        </fieldset>
        <div class="two" id="e_nomes"><label>Apelido<input id="e_nick" value="${esc(d.nick)}"></label>
        <label id="e_marLbl"><span>${A.rotuloCasada(d.sex)}</span><input id="e_married" value="${esc(d.married)}"></label></div>
        <label>Segunda cidadania<select id="e_cid2"><option value="">nenhuma</option>${A.COUNTRIES.map(c => `<option${d.cid2 === c ? ' selected' : ''}>${c}</option>`).join('')}</select></label>
        <label class="chk"><input type="checkbox" id="e_dead"${d.deceased ? ' checked' : ''}> <span id="e_deadTxt">${A.falecidoTxt(d.sex)}</span></label>
        <h3>Eventos <small class="muted">— datas como 24/06/1971, 06/1971, 1971, c. 1900, antes de 1850, entre 1873 e 1875</small></h3>
        <div id="evList">${d.events.map(evRow).join('')}</div>
        <button type="button" class="btn sm ghost" data-act="addev">+ Evento</button>
        <label>Notas<textarea id="e_notes" rows="5">${esc(d.notes)}</textarea></label>
        ${contatos ? `<div class="two"><label>E-mails (um por linha)<textarea id="e_emails" rows="2">${esc((d.emails || []).join('\n'))}</textarea></label>
        ${A.nuvem.vePhones(id) ? `<label>Telefones (um por linha) <small class="muted">· só administradores veem</small><textarea id="e_phones" rows="2">${esc((d.phones || []).join('\n'))}</textarea></label>` : ''}</div>` : ''}
        <div class="row end sticky"><button type="button" class="btn" data-act="cancel">Cancelar</button><button type="submit" class="btn pri">${S.sugerindo === id ? 'Enviar sugestão' : 'Salvar'}</button></div>
      </form>
      <datalist id="placesDL">${allPlaces().map(pl => `<option value="${esc(pl)}">`).join('')}</datalist>`;
    const form = $('#editForm', el);
    const readEvents = () => $$('.evr', form).map((row, i) => {
      const old = d.events[+row.dataset.i] || {};
      const type = $('[data-k="type"]', row).value;
      const dateIn = $('[data-k="date"]', row).value.trim();
      const e = Object.assign({}, old, { type });
      const prevShown = old.date ? AF.fmtDate(old.date) : '';
      if (dateIn !== prevShown) { if (dateIn) e.date = AF.inputToGed(dateIn); else delete e.date; }
      const place = $('[data-k="place"]', row).value.trim(); if (place) e.place = place; else delete e.place;
      const val = $('[data-k="value"]', row).value.trim();
      if (type === 'EVEN' || type === 'FACT') {
        const m = val.match(/^([^:]{1,40}):\s*(.*)$/);
        if (m) { e.kind = m[1].trim(); if (m[2]) e.value = m[2]; else delete e.value; } else { if (val) e.kind = val; else delete e.kind; delete e.value; }
      } else { if (val) e.value = val; else delete e.value; delete e.kind; }
      return e;
    });
    const sync = () => {
      d.given = $('#e_given', form).value.trim(); d.surname = $('#e_surname', form).value.trim();
      d.nick = $('#e_nick', form).value.trim(); d.married = $('#e_married', form).value.trim();
      const sx = form.querySelector('input[name="e_sex"]:checked'); d.sex = sx ? sx.value : 'U';
      d.deceased = $('#e_dead', form).checked;
      d.cid2 = $('#e_cid2', form).value;
      d.events = readEvents();
      d.notes = $('#e_notes', form).value;
      if ($('#e_emails', form)) d.emails = $('#e_emails', form).value.split('\n').map(s => s.trim()).filter(Boolean);
      if ($('#e_phones', form)) d.phones = $('#e_phones', form).value.split('\n').map(s => s.trim()).filter(Boolean);
    };
    form.addEventListener('input', sync);
    // o campo de sobrenome de casada só aparece para mulheres (ou se já estiver preenchido); os textos seguem o sexo
    const ajustaSexo = () => {
      const sx = d.sex, mar = $('#e_marLbl', form);
      mar.hidden = !(sx === 'F' || d.married);
      $('span', mar).textContent = A.rotuloCasada(sx);
      $('#e_nomes', form).classList.toggle('two', !mar.hidden);
      $('#e_deadTxt', form).textContent = A.falecidoTxt(sx);
    };
    form.addEventListener('change', (e) => { if (e.target.name === 'e_sex') { sync(); ajustaSexo(); } });
    ajustaSexo();
    form.addEventListener('click', (e) => {
      const b = e.target.closest('[data-act],[data-del]'); if (!b) return;
      if (b.dataset.del != null) { sync(); d.events.splice(+b.dataset.del, 1); A.renderEditor(el, id); return; }
      if (b.dataset.act === 'addev') { sync(); d.events.push({ type: !AF.getEvent(d, 'BIRT') ? 'BIRT' : (d.deceased && !AF.deathEv(d) ? 'DEAT' : 'RESI') }); A.renderEditor(el, id); const rows = $$('.evr', el); const last = rows[rows.length - 1]; if (last) $('[data-k="type"]', last).focus(); return; }
      if (b.dataset.act === 'cancel') { S.editing = null; S.editDraft = null; S.sugerindo = null; A.drawer(); }
    });
    form.addEventListener('submit', (e) => {
      e.preventDefault(); sync();
      if (!d.given && !d.surname && !confirmNoName()) return;
      const hasDeath = d.events.some(x => ['DEAT', 'BURI', 'CREM'].includes(x.type) && (x.date || x.place || x.cause || x.type === 'DEAT'));
      if (S.sugerindo === id) {
        const prop = { given: d.given, surname: d.surname, nick: d.nick, married: d.married, sex: d.sex, cid2: d.cid2 || '', deceased: !!(d.deceased || hasDeath),
          events: d.events.filter(x => x.date || x.place || x.value || x.kind || ['DEAT'].includes(x.type)), notes: d.notes };
        if (contatos) { prop.emails = d.emails; prop.phones = d.phones; }
        A.nuvem.sugerirEdicao(id, prop).then(ok => { if (ok) { S.editing = null; S.editDraft = null; S.sugerindo = null; A.drawer(); } });
        return;
      }
      const b = A.batch('Editar ' + (AF.fullName(d) || 'pessoa'));
      AF.updatePerson(b, id, { given: d.given, surname: d.surname, nick: d.nick, married: d.married, sex: d.sex, cid2: d.cid2 || '', deceased: !!(d.deceased || hasDeath),
        events: d.events.filter(x => x.date || x.place || x.value || x.kind || ['DEAT'].includes(x.type)), notes: d.notes, emails: d.emails, phones: d.phones });
      A.commit(b);
      S.editing = null; S.editDraft = null; A.drawer();
      A.toast('Alterações salvas.');
    });
    function confirmNoName() { A.toast('Informe ao menos o prenome ou o sobrenome.'); return false; }
  };

  /* ================================================================ adicionar parentes */
  const ADD_TITLES = { pai: 'Adicionar pai', mae: 'Adicionar mãe', conjuge: 'Adicionar cônjuge', filho: 'Adicionar filho ou filha', irmao: 'Adicionar irmão ou irmã' };
  A.addRelative = async (baseId, kind, familyId) => {
    const t = T(); const base = t.people[baseId]; if (!base) return;
    const sexPreset = kind === 'pai' ? 'M' : kind === 'mae' ? 'F' : kind === 'conjuge' ? (base.sex === 'M' ? 'F' : base.sex === 'F' ? 'M' : 'U') : 'U';
    let surnameGuess = '';
    if (kind === 'pai' || kind === 'irmao') surnameGuess = base.surname ? base.surname.split(' ').slice(-1)[0] : '';
    if (kind === 'filho') { const par = base.sex === 'M' ? base : null; surnameGuess = par && par.surname ? par.surname.split(' ').slice(-1)[0] : ''; }
    // para filho: escolher a família (com qual cônjuge)
    const fams = AF.spousesOf(t, baseId);
    const famOptions = kind === 'filho' && fams.length > 1 && !familyId ? `<label>Com quem<select id="r_fam">${fams.map(({ fam, spouse }) => `<option value="${esc(fam.id)}">${spouse ? esc(A.name(spouse)) : 'outro genitor não informado'}</option>`).join('')}<option value="__new">outro genitor (nova união)</option></select></label>` : '';
    const v = await A.modal(`
      <h2>${esc(ADD_TITLES[kind])} <small class="muted">de ${esc(AF.fullName(base))}</small></h2>
      <div class="seg tabs2"><button class="on" data-tab="novo">Nova pessoa</button><button data-tab="existe">Pessoa já cadastrada</button></div>
      <div data-pane="novo">
        <div class="two"><label>Prenome(s)<input id="r_given" autofocus></label><label>Sobrenome<input id="r_surname" value="${esc(surnameGuess)}"></label></div>
        <fieldset class="seg"><legend>Sexo</legend>${[['M', 'Masculino'], ['F', 'Feminino'], ['U', 'Não informado']].map(([vv, l]) => `<label><input type="radio" name="r_sex" value="${vv}"${vv === sexPreset ? ' checked' : ''}> ${l}</label>`).join('')}</fieldset>
        <div class="two"><label>Nascimento<input id="r_bdate" placeholder="24/06/1971, c. 1900…"></label><label>Local<input id="r_bplace" list="placesDL2"></label></div>
        <div class="two"><label>Falecimento<input id="r_ddate" placeholder="se houver"></label><label class="chk"><input type="checkbox" id="r_dead"> <span id="r_deadTxt">${A.falecidoTxt(sexPreset, true)}</span></label></div>
        ${famOptions}
        <div class="row end"><button class="btn" data-close="">Cancelar</button><button class="btn pri" data-act="savenew">Adicionar</button></div>
      </div>
      <div data-pane="existe" hidden>
        <input id="r_q" type="search" placeholder="Procure pelo nome">
        <div id="r_res" class="plist"></div>
        ${famOptions.replace('id="r_fam"', 'id="r_fam2"')}
        <div class="row end"><button class="btn" data-close="">Cancelar</button></div>
      </div>
      <datalist id="placesDL2">${allPlaces().map(pl => `<option value="${esc(pl)}">`).join('')}</datalist>`, {
      onMount(box, close) {
        box.addEventListener('change', (e) => { if (e.target.name === 'r_sex') $('#r_deadTxt', box).textContent = A.falecidoTxt(e.target.value, true); });
        box.addEventListener('click', (e) => {
          const tb = e.target.closest('[data-tab]');
          if (tb) { $$('[data-tab]', box).forEach(x => x.classList.toggle('on', x === tb)); $$('[data-pane]', box).forEach(pn => { pn.hidden = pn.dataset.pane !== tb.dataset.tab; }); const f = box.querySelector(`[data-pane="${tb.dataset.tab}"] input`); if (f) f.focus(); return; }
          if (e.target.closest('[data-act="savenew"]')) {
            const g = $('#r_given', box).value.trim(), s = $('#r_surname', box).value.trim();
            if (!g && !s) { A.toast('Informe ao menos o prenome ou o sobrenome.'); return; }
            const sx = box.querySelector('input[name="r_sex"]:checked');
            const ev = [];
            const bd = $('#r_bdate', box).value.trim(), bp = $('#r_bplace', box).value.trim(), dd = $('#r_ddate', box).value.trim();
            if (bd || bp) ev.push(Object.assign({ type: 'BIRT' }, bd ? { date: AF.inputToGed(bd) } : {}, bp ? { place: bp } : {}));
            if (dd) ev.push({ type: 'DEAT', date: AF.inputToGed(dd) });
            const fam = $('#r_fam', box);
            close({ kind: 'new', data: { given: g, surname: s, sex: sx ? sx.value : 'U', events: ev, deceased: $('#r_dead', box).checked || !!dd }, fam: fam ? fam.value : familyId });
            return;
          }
          const h = e.target.closest('[data-id]');
          if (h) { const fam = $('#r_fam2', box); close({ kind: 'existing', id: h.dataset.id, fam: fam ? fam.value : familyId }); }
        });
        const q = $('#r_q', box), out = $('#r_res', box);
        q.addEventListener('input', () => {
          const vv = q.value.trim();
          const ids = vv ? AF.search(T(), A.index(), vv).map(r => r.id).filter(x => x !== baseId).slice(0, 25) : [];
          out.innerHTML = ids.map(x => `<button class="hit" data-id="${esc(x)}">${A.avatar(T().people[x], 32)}<span><b>${esc(A.name(x))}</b><small>${esc(A.short(x))}</small></span></button>`).join('') || (vv ? '<div class="none">Ninguém encontrado.</div>' : '');
        });
      }
    });
    if (!v) return;
    const b = A.batch(ADD_TITLES[kind] + ' de ' + A.first(baseId));
    try {
      let rid = v.kind === 'existing' ? v.id : AF.addPerson(b, v.data);
      if (v.kind === 'existing' && rid === baseId) throw new Error('Escolha outra pessoa.');
      const famId = v.fam && v.fam !== '__new' ? v.fam : null;
      if (kind === 'pai' || kind === 'mae') {
        const rp = T().people[rid];
        if (kind === 'pai' && rp.sex === 'U') AF.updatePerson(b, rid, { sex: 'M' });
        if (kind === 'mae' && rp.sex === 'U') AF.updatePerson(b, rid, { sex: 'F' });
        AF.addParent(b, baseId, rid);
      } else if (kind === 'conjuge') AF.addSpouse(b, baseId, rid);
      else if (kind === 'filho') {
        if (v.fam === '__new') { const nf = AF.addFamily(b, {}); AF.linkSpouse(b, nf, T().people[baseId].sex === 'F' ? 'wife' : 'husb', baseId); AF.addChild(b, baseId, rid, nf); }
        else AF.addChild(b, baseId, rid, famId);
      } else if (kind === 'irmao') AF.addSibling(b, baseId, rid);
      A.commit(b);
      A.toast('Adicionado: ' + A.name(rid));
    } catch (err) {
      AF.revert(T(), b.before); A.invalidate(); A.dataChanged();
      A.toast(err.message || 'Não foi possível adicionar.', 'err');
    }
  };

  /* ================================================================ editar união (família) */
  A.editFamily = async (fid) => {
    const t = T(); const f = t.families[fid]; if (!f) return;
    const marr = f.events.find(e => e.type === 'MARR') || {};
    const div = f.events.find(e => e.type === 'DIV');
    const v = await A.modal(`
      <h2>União</h2>
      <p class="muted">${esc([f.husb && A.name(f.husb), f.wife && A.name(f.wife)].filter(Boolean).join(' e '))}</p>
      <div class="two"><label>Data do casamento<input id="f_md" value="${esc(marr.date ? AF.fmtDate(marr.date) : '')}" placeholder="24/06/1971"></label><label>Local<input id="f_mp" value="${esc(marr.place || '')}"></label></div>
      <label class="chk"><input type="checkbox" id="f_div"${div ? ' checked' : ''}> Divorciados</label>
      <div class="two"><label>Data do divórcio<input id="f_dd" value="${esc(div && div.date ? AF.fmtDate(div.date) : '')}"></label><label>Situação<input id="f_st" value="${esc(AF.statusPt(f.status))}" placeholder="ex.: Separados"></label></div>
      <label>Notas da união<textarea id="f_notes" rows="3">${esc(f.notes || '')}</textarea></label>
      <div class="row between"><div class="row wrap">
        ${f.husb ? `<button class="btn sm danger ghost" data-close="unh">Desvincular ${esc(A.first(f.husb))}</button>` : ''}
        ${f.wife ? `<button class="btn sm danger ghost" data-close="unw">Desvincular ${esc(A.first(f.wife))}</button>` : ''}</div>
        <div class="row"><button class="btn" data-close="">Cancelar</button><button class="btn pri" data-act="ok">Salvar</button></div></div>`, {
      onMount(box, close) {
        box.addEventListener('click', (e) => {
          if (!e.target.closest('[data-act="ok"]')) return;
          close({ md: $('#f_md', box).value.trim(), mp: $('#f_mp', box).value.trim(), div: $('#f_div', box).checked, dd: $('#f_dd', box).value.trim(), st: $('#f_st', box).value.trim(), notes: $('#f_notes', box).value });
        });
      }
    });
    if (!v) return;
    const b = A.batch('Editar união');
    if (v === 'unh' || v === 'unw') {
      const pid = v === 'unh' ? f.husb : f.wife;
      const ok = await A.confirm('Desvincular ' + A.name(pid) + '?', 'A pessoa continua na árvore; só deixa de fazer parte desta união.', 'Desvincular', true);
      if (!ok) return;
      AF.unlinkSpouse(b, fid, pid); A.commit(b); return;
    }
    let events = f.events.filter(e => e.type !== 'MARR' && e.type !== 'DIV');
    const m = Object.assign({}, marr, { type: 'MARR' });
    if (v.md) m.date = AF.inputToGed(v.md); else delete m.date;
    if (v.mp) m.place = v.mp; else delete m.place;
    events.unshift(m);
    if (v.div) { const d = Object.assign({}, div || {}, { type: 'DIV' }); if (v.dd) d.date = AF.inputToGed(v.dd); else delete d.date; events.push(d); }
    const statusBack = Object.entries(AF.STATUS_PT).find(([en, pt]) => pt === v.st);
    AF.updateFamily(b, fid, { events, status: statusBack ? statusBack[0] : v.st, notes: v.notes });
    A.commit(b);
  };

  /* ================================================================ juntar duplicatas */
  A.mergeDialog = async (aId, bId) => {
    const t = T(); const pa = t.people[aId], pb = t.people[bId];
    const col = (p) => {
      const { father, mother } = AF.fatherMother(t, p.id);
      const sp = AF.spousesOf(t, p.id).map(x => x.spouse && A.name(x.spouse)).filter(Boolean);
      const b = AF.birthEv(p), d = AF.deathEv(p);
      return `<div class="mcol">${A.avatar(p, 54)}<h3>${esc(AF.fullName(p))}</h3>
        <dl><dt>Nascimento</dt><dd>${esc(b ? A.evLine(b) : '—')}</dd><dt>Falecimento</dt><dd>${esc(d ? A.evLine(d) : AF.isDeceased(p) ? 'sim' : '—')}</dd>
        <dt>Pais</dt><dd>${esc([father && A.name(father), mother && A.name(mother)].filter(Boolean).join(' e ') || '—')}</dd>
        <dt>Cônjuges</dt><dd>${esc(sp.join(', ') || '—')}</dd><dt>Filhos</dt><dd>${AF.childrenOf(t, p.id).length}</dd><dt>Código</dt><dd>${esc(p.id)}</dd></dl>
        <label class="chk"><input type="radio" name="keep" value="${esc(p.id)}"${p.id === aId ? ' checked' : ''}> Manter este como principal</label></div>`;
    };
    const v = await A.modal(`<h2>Juntar duplicatas</h2><p class="muted">Os dados da outra pessoa completam os da principal; vínculos de família passam para ela. Dá para desfazer.</p>
      <div class="mgrid">${col(pa)}${col(pb)}</div>
      <div class="row end"><button class="btn" data-close="">Cancelar</button><button class="btn pri" data-act="ok">Juntar</button></div>`, {
      wide: true,
      onMount(box, close) { box.addEventListener('click', (e) => { if (e.target.closest('[data-act="ok"]')) close(box.querySelector('input[name="keep"]:checked').value); }); }
    });
    if (!v) return;
    const keep = v, drop = v === aId ? bId : aId;
    const b = A.batch('Juntar ' + A.name(keep));
    AF.mergePersons(b, keep, drop);
    A.commit(b);
    if (S.focus === drop) S.focus = keep;
    S.drawer = keep; A.drawer();
    A.toast('Pessoas unidas.');
  };

  /* ================================================================ arquivos: zip, downloads, cópia */
  const CRC = (() => { const tb = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; tb[n] = c >>> 0; } return tb; })();
  function crc32(u8) { let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  A.zipOne = (name, text) => {
    const enc = new TextEncoder();
    const data = enc.encode(text), fname = enc.encode(name);
    const crc = crc32(data);
    const d = new Date(); const dt = ((d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1)) & 0xFFFF;
    const dd = (((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()) & 0xFFFF;
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, 0, true);
    lh.setUint16(10, dt, true); lh.setUint16(12, dd, true); lh.setUint32(14, crc, true); lh.setUint32(18, data.length, true);
    lh.setUint32(22, data.length, true); lh.setUint16(26, fname.length, true); lh.setUint16(28, 0, true);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true);
    ch.setUint16(10, 0, true); ch.setUint16(12, dt, true); ch.setUint16(14, dd, true); ch.setUint32(16, crc, true);
    ch.setUint32(20, data.length, true); ch.setUint32(24, data.length, true); ch.setUint16(28, fname.length, true);
    ch.setUint32(42, 0, true);
    const cdOffset = 30 + fname.length + data.length;
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, 1, true); end.setUint16(10, 1, true);
    end.setUint32(12, 46 + fname.length, true); end.setUint32(16, cdOffset, true);
    return new Blob([lh.buffer, fname, data, ch.buffer, fname, end.buffer], { type: 'application/zip' });
  };
  A.download = async (filename, data) => {
    try {
      const blob = data instanceof Blob ? data : new Blob([data], { type: /\.(json)$/i.test(filename) ? 'application/json' : 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a'); a.href = url; a.download = filename; a.rel = 'noopener';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      A.toast('Arquivo pronto: ' + filename);
      return true;
    } catch (e) { A.toast('Não foi possível salvar o arquivo.', 'err'); return false; }
  };
  A.copy = async (text) => {
    try { await navigator.clipboard.writeText(text); A.toast('Copiado.'); }
    catch (e) { A.toast('O navegador não permitiu copiar.', 'err'); }
  };
})();
