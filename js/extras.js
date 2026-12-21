/* Albero di Famiglia — documentos, lembranças, rostos nas fotos, linha da cidadania,
   “hoje na família”, convites pelo WhatsApp e livro da família */
(() => {
  'use strict';
  const AF = window.AF, A = window.AFA, S = A.S, $ = A.$, esc = A.esc;
  const N = A.nuvem;
  const T = () => S.tree;
  const E = A.ext = {};
  const texto = (s) => A.linkify(s || '').replace(/\n/g, '<br>');
  const dataBr = (iso) => { try { return iso ? new Date(iso).toLocaleDateString('pt-BR') : ''; } catch (e) { return ''; } };
  const meuNome = () => (N.eu && (N.eu.nome || String(N.eu.email || '').split('@')[0])) || '';
  const podeEditar = () => !!S.canEdit;
  const ehDono = () => A.isDono();
  const primeiro = (p) => p ? String(p.given || AF.fullName(p)).split(' ')[0] : '';
  const bissexto = (y) => y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0);
  E.site = () => location.origin + location.pathname.replace(/[^/]*$/, '');

  /* ================================================================ WhatsApp */
  E.telWhats = (tel) => {
    let d = String(tel || '').replace(/\D/g, '');
    if (!d) return '';
    if (d.startsWith('00')) d = d.slice(2);
    else if (d.length <= 12) { d = d.replace(/^0+/, ''); if (d.length === 10 || d.length === 11) d = '55' + d; }
    return d.length >= 11 ? d : '';
  };
  E.linkWhats = (tel, msg) => {
    const n = E.telWhats(tel);
    return 'https://wa.me/' + (n ? n : '') + '?text=' + encodeURIComponent(msg);
  };

  /* ================================================================ documentos (certidões) */
  const TIPOS_DOC = [['nasc', 'Certidão de nascimento'], ['batismo', 'Registro de batismo'], ['casam', 'Certidão de casamento'], ['obito', 'Certidão de óbito'],
    ['cnn', 'Certidão negativa de naturalização'], ['apostila', 'Apostila de Haia'], ['traducao', 'Tradução juramentada'], ['identidade', 'Documento de identidade'], ['outro', 'Outro documento']];
  const TIPO_DOC = Object.fromEntries(TIPOS_DOC);
  E.TIPO_DOC = TIPO_DOC;
  const ehPdf = (d) => /pdf$/i.test(d.mime || '') || /\.pdf$/i.test(d.path || '');

  E.secaoDocs = (p, id) => {
    const docs = p.docs || [];
    const podeAdd = N.podeEnviarFoto();
    const oculto = !N.docsPublicos(p) && !N.veDocsPrivados(id);
    if (!docs.length && !podeAdd && !oculto) return '';
    return `<section><h3>Documentos${docs.length ? ' (' + docs.length + ')' : ''}</h3>
      ${docs.length ? `<div class="docs">${docs.map((d, i) => `<div class="doc"><button class="docb" data-doc="${i}"><span class="di" aria-hidden="true">${ehPdf(d) ? 'PDF' : 'IMG'}</span><span><b>${esc(TIPO_DOC[d.tipo] || 'Documento')}</b><small>${esc([d.nome, dataBr(d.em)].filter(Boolean).join(' · '))}</small></span></button>${ehDono() ? `<button class="x" data-docdel="${i}" aria-label="Tirar este documento">×</button>` : ''}</div>`).join('')}</div>`
        : `<p class="muted">${oculto ? 'Os documentos de pessoas vivas só aparecem para quem tem permissão de ver contatos.' : 'Nenhum documento ainda. Certidões de nascimento, casamento e óbito ficam guardadas aqui.'}</p>`}
      ${podeAdd ? `<div class="row"><button class="btn sm ghost" data-x="docadd">+ Documento</button>${!ehDono() ? '<small class="muted">vai para aprovação</small>' : ''}</div>` : ''}</section>`;
  };

  E.abrirDoc = async (d, titulo) => {
    if (!d || !d.path) return;
    if (ehPdf(d)) {
      // a janela abre já no toque (senão o navegador bloqueia) e recebe o endereço depois
      const w = window.open('', '_blank');
      let u;
      try { u = await N.docUrl(d.path); } catch (e) { if (w) w.close(); A.toast('Não foi possível abrir o documento: ' + N.msgErro(e), 'err'); return; }
      if (w) { try { w.location.href = u; return; } catch (e) { /* segue para o link */ } }
      await A.modal(`<h2>${esc(titulo)}</h2><p>O documento está pronto.</p><div class="row end"><button class="btn" data-close="">Fechar</button><a class="btn pri" href="${esc(u)}" target="_blank" rel="noopener" data-close="ok">Abrir o PDF</a></div>`);
      return;
    }
    let u;
    try { u = await N.docUrl(d.path); } catch (e) { A.toast('Não foi possível abrir o documento: ' + N.msgErro(e), 'err'); return; }
    await A.modal(`<h2>${esc(titulo)}</h2>${d.nome ? `<p class="muted">${esc(d.nome)}</p>` : ''}<p class="docimg"><img src="${esc(u)}" alt="${esc(titulo)}"></p>
      <div class="row end"><a class="btn" href="${esc(u)}" target="_blank" rel="noopener">Abrir em tamanho real</a><button class="btn" data-close="">Fechar</button></div>`, { wide: true });
  };

  E.addDoc = async (id, tipoPreset) => {
    const p = T().people[id]; if (!p) return;
    if (!N.podeEnviarFoto()) { A.toast('Você não tem permissão para enviar documentos.'); return; }
    const dono = ehDono();
    const v = await A.modal(`<h2>Documento de ${esc(AF.fullName(p))}</h2>
      <label>Tipo<select id="dcTipo">${TIPOS_DOC.map(([k, l]) => `<option value="${k}"${k === (tipoPreset || 'nasc') ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
      <label>Descrição (opcional)<input id="dcNome" maxlength="120" placeholder="Ex.: inteiro teor, cartório de Petrópolis, 1931"></label>
      <label class="file ft"><span>Arquivo: PDF ou foto, até 10 MB</span><input type="file" id="dcArq" accept="application/pdf,image/*"><span class="fn" id="dcFn">Escolher arquivo…</span></label>
      ${dono ? '' : '<p class="muted">O documento aparece depois da aprovação do dono da árvore.</p>'}
      <p class="amsg err" id="dcMsg"></p>
      <div class="row end"><button class="btn" data-close="">Cancelar</button><button class="btn pri" data-act="ok" disabled>${dono ? 'Guardar' : 'Enviar'}</button></div>`, {
      onMount(box, close) {
        let arq = null;
        const ok = box.querySelector('[data-act="ok"]');
        $('#dcArq', box).addEventListener('change', (e) => {
          arq = e.target.files[0] || null; $('#dcMsg', box).textContent = '';
          $('#dcFn', box).textContent = arq ? arq.name : 'Escolher arquivo…';
          const pdf = arq && (arq.type === 'application/pdf' || /\.pdf$/i.test(arq.name));
          if (arq && !pdf && !/^image\//.test(arq.type)) { $('#dcMsg', box).textContent = 'Use um PDF ou uma foto.'; arq = null; }
          else if (arq && pdf && arq.size > 10 * 1024 * 1024) { $('#dcMsg', box).textContent = 'Este PDF tem mais de 10 MB. Reduza o arquivo e tente de novo.'; arq = null; }
          ok.disabled = !arq;
        });
        ok.addEventListener('click', () => { if (arq) close({ arq, tipo: $('#dcTipo', box).value, nome: $('#dcNome', box).value.trim() }); });
      }
    });
    if (!v) return;
    A.toast('Enviando o documento…');
    try {
      const pdf = v.arq.type === 'application/pdf' || /\.pdf$/i.test(v.arq.name);
      const blob = pdf ? v.arq : await N.reduzir(v.arq, 2600);
      const ext = pdf ? 'pdf' : 'jpg', mime = pdf ? 'application/pdf' : 'image/jpeg';
      if (dono) {
        const path = await N.subirDoc(id, blob, ext);
        const b = A.batch('Documento de ' + A.name(id));
        AF.updatePerson(b, id, { docs: (T().people[id].docs || []).concat([{ path, tipo: v.tipo, nome: v.nome, mime, em: new Date().toISOString(), por: meuNome() }]) });
        A.commit(b);
        A.toast('Documento guardado.');
      } else {
        const path = await N.subirDoc('pendentes/' + N.eu.id, blob, ext);
        await N.rpc('enviar_sugestao', { p_tipo: 'documento', p_pessoa: id, p_dados: { caminho: path, tipo: v.tipo, nome: v.nome, mime } });
        A.toast('Documento enviado. Ele aparece depois da aprovação.');
      }
    } catch (e) { A.toast('Não foi possível enviar o documento: ' + N.msgErro(e), 'err'); }
  };

  E.tirarDoc = async (id, i) => {
    const p = T().people[id]; const d = (p.docs || [])[i]; if (!d) return;
    if (!await A.confirm('Tirar este documento?', esc(TIPO_DOC[d.tipo] || 'Documento') + ' sai do cadastro de ' + esc(AF.fullName(p)) + '. Dá para desfazer pelo histórico.', 'Tirar', true)) return;
    const docs = (p.docs || []).slice(); docs.splice(i, 1);
    const b = A.batch('Tirar documento de ' + A.name(id));
    AF.updatePerson(b, id, { docs });
    A.commit(b);
  };

  /* ================================================================ histórias e lembranças */
  E.secaoHistorias = (p, id) => {
    const hs = p.historias || [];
    return `<section><h3>Histórias e lembranças${hs.length ? ' (' + hs.length + ')' : ''}</h3>
      ${hs.map((h, i) => `<blockquote class="hist"><div>${texto(h.texto)}</div><footer>— ${esc(h.autor || 'alguém da família')}${h.em ? ', ' + dataBr(h.em) : ''}${podeEditar() ? ` <button class="lnk" data-histdel="${i}">tirar</button>` : ''}</footer></blockquote>`).join('')
        || `<p class="muted">Ninguém escreveu ainda. Conte um caso, um jeito, uma lembrança de ${esc(primeiro(p))}.</p>`}
      <div class="row"><button class="btn sm ghost" data-x="histadd">+ Escrever uma lembrança</button></div></section>`;
  };
  E.addHistoria = async (id) => {
    const p = T().people[id]; if (!p) return;
    const direto = podeEditar();
    const v = await A.modal(`<h2>Lembrança de ${esc(AF.fullName(p))}</h2>
      <label>O que você lembra ou ouviu contar<textarea id="hsTxt" rows="8" maxlength="20000" placeholder="Um caso, um jeito de falar, uma receita, uma viagem…"></textarea></label>
      <p class="muted">Vai assinado como <b>${esc(meuNome())}</b>.${direto ? '' : ' Aparece depois da aprovação do dono da árvore.'}</p>
      <div class="row end"><button class="btn" data-close="">Cancelar</button><button class="btn pri" data-act="ok">${direto ? 'Guardar' : 'Enviar'}</button></div>`, {
      onMount(box, close) {
        box.addEventListener('click', (e) => { if (e.target.closest('[data-act="ok"]')) { const t = $('#hsTxt', box).value.trim(); if (t) close({ t }); else $('#hsTxt', box).focus(); } });
      }
    });
    if (!v) return;
    if (direto) {
      const b = A.batch('Lembrança de ' + A.name(id));
      AF.updatePerson(b, id, { historias: (T().people[id].historias || []).concat([{ id: N.novoId(), texto: v.t, autor: meuNome(), em: new Date().toISOString() }]) });
      A.commit(b);
      A.toast('Lembrança guardada.');
    } else {
      try { await N.rpc('enviar_sugestao', { p_tipo: 'historia', p_pessoa: id, p_dados: { texto: v.t } }); A.toast('Lembrança enviada. Ela aparece depois da aprovação.'); }
      catch (e) { A.toast('Não foi possível enviar: ' + N.msgErro(e), 'err'); }
    }
  };
  E.tirarHistoria = async (id, i) => {
    const p = T().people[id]; const h = (p.historias || [])[i]; if (!h) return;
    if (!A.guard()) return;
    if (!await A.confirm('Tirar esta lembrança?', 'Escrita por ' + esc(h.autor || 'alguém') + '. Dá para desfazer pelo histórico.', 'Tirar', true)) return;
    const hs = (p.historias || []).slice(); hs.splice(i, 1);
    const b = A.batch('Tirar lembrança de ' + A.name(id));
    AF.updatePerson(b, id, { historias: hs });
    A.commit(b);
  };

  /* ================================================================ rostos nas fotos */
  // cópias da mesma foto (uma por pessoa) compartilham a "origem"
  const chave = (f) => (f && (f.orig || f.path)) || '';
  E.chaveFoto = chave;
  // a foto ocupa a largura disponível (até ~62% da altura da tela), mesmo quando o arquivo é pequeno
  E.ajustarFr = (img) => {
    const fr = img.parentElement; if (!fr || fr.classList.contains('sm') || !img.naturalWidth) return;
    const ar = img.naturalWidth / img.naturalHeight;
    fr.style.width = `min(100%, ${(62 * ar).toFixed(2)}vh, ${Math.round(900 * ar)}px)`;
    img.style.width = '100%'; img.style.maxHeight = 'none';
  };
  E.htmlFotoRostos = (src, rostos, cls) => `<div class="fr${cls ? ' ' + cls : ''}"><img src="${esc(src || '')}" alt="" onload="AFA.ext.ajustarFr(this)">${(rostos || []).map((r, k) =>
    `<span class="fm" data-k="${k}" style="left:${(r.x * 100).toFixed(2)}%;top:${(r.y * 100).toFixed(2)}%" title="${esc(T().people[r.pid] ? A.name(r.pid) : '')}">${k + 1}</span>`).join('')}</div>`;
  E.listaRostos = (rostos, comLink) => (rostos || []).length ? `<p class="fnomes">${rostos.map((r, k) => {
    const nm = T().people[r.pid] ? A.name(r.pid) : '(pessoa fora da sua vista)';
    return comLink && T().people[r.pid] ? `<button class="lnk" data-close="go:${esc(r.pid)}"><b>${k + 1}</b> ${esc(nm)}</button>` : `<span><b>${k + 1}</b> ${esc(nm)}</span>`;
  }).join(' ')}</p>` : '';
  function sugestoesPara(id) {
    const t = T(); const out = new Set([id]);
    for (const x of AF.parentsOf(t, id)) out.add(x);
    for (const { fam, spouse } of AF.spousesOf(t, id)) { if (spouse) out.add(spouse); for (const c of fam.children) out.add(c); }
    for (const x of AF.siblingsOf(t, id)) out.add(x);
    return Array.from(out);
  }
  E.podeMarcar = () => podeEditar() || N.podeEnviarFoto();
  E.marcarRostos = async (id, i) => {
    const p = T().people[id]; if (!p) return;
    const f = i < 0 ? p.photo : (p.fotos || [])[i]; if (!f) return;
    const src = A.fotoSrc(f);
    if (!src) { A.toast('A foto ainda está carregando. Tente de novo em instantes.'); return; }
    const direto = podeEditar(), dono = ehDono();
    let rostos = (f.rostos || []).map(r => ({ x: r.x, y: r.y, pid: r.pid }));
    let copia = true;
    for (;;) {
      const v = await A.modal(`<h2>Quem está na foto?</h2>
        <p class="muted">Toque no rosto de cada pessoa e escolha quem é. Para tirar uma marcação, toque no número.</p>
        <div class="fview">${E.htmlFotoRostos(src, rostos, 'edit')}</div>
        ${E.listaRostos(rostos, false)}
        ${dono ? `<label class="chk"><input type="checkbox" id="frCopia"${copia ? ' checked' : ''}> Pôr a foto também na galeria de quem foi marcado</label>` : ''}
        ${direto ? '' : '<p class="muted">As marcações aparecem depois da aprovação do dono da árvore.</p>'}
        <div class="row end"><button class="btn" data-close="">Cancelar</button><button class="btn pri" data-act="ok">${direto ? 'Salvar' : 'Enviar'}</button></div>`, {
        wide: true,
        onMount(box, close) {
          const fr = $('.fr', box);
          const cb = $('#frCopia', box); if (cb) cb.addEventListener('change', () => { copia = cb.checked; });
          fr.addEventListener('click', (e) => {
            const m = e.target.closest('.fm');
            if (m) { close({ tirar: +m.dataset.k }); return; }
            const r = $('img', fr).getBoundingClientRect();
            const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
            if (x < 0 || x > 1 || y < 0 || y > 1) return;
            close({ add: { x: Math.round(x * 10000) / 10000, y: Math.round(y * 10000) / 10000 } });
          });
          box.addEventListener('click', (e) => { if (e.target.closest('[data-act="ok"]')) close({ ok: true }); });
        }
      });
      if (!v) return;
      if (v.tirar != null) { rostos.splice(v.tirar, 1); continue; }
      if (v.add) {
        const pid = await A.pickPerson('Quem é esta pessoa?', { suggest: sugestoesPara(id), exclude: rostos.map(r => r.pid) });
        if (pid && T().people[pid] && !T().people[pid].resumo) rostos.push(Object.assign({}, v.add, { pid }));
        continue;
      }
      if (v.ok) { await salvarRostos(id, f, rostos, dono && copia, direto); return; }
    }
  };
  // grava as marcações em todas as cópias da mesma foto
  E.aplicarRostos = (b, k, rostos) => {
    const t = T(); let n = 0;
    for (const q of Object.values(t.people)) {
      if (q.resumo) continue;
      let mudou = false;
      const ph = q.photo && chave(q.photo) === k ? Object.assign({}, q.photo, { rostos }) : q.photo;
      if (ph !== q.photo) mudou = true;
      const fs = (q.fotos || []).map(g => (g && chave(g) === k ? (mudou = true, Object.assign({}, g, { rostos })) : g));
      if (mudou) { AF.updatePerson(b, q.id, { photo: ph, fotos: fs }); n++; }
    }
    return n;
  };
  async function salvarRostos(id, f, rostos, copiar, direto) {
    const k = chave(f);
    if (!direto) {
      try { await N.rpc('enviar_sugestao', { p_tipo: 'rostos', p_pessoa: id, p_dados: { caminho: f.path, chave: k, rostos } }); A.toast('Marcações enviadas para aprovação.'); }
      catch (e) { A.toast('Não foi possível enviar: ' + N.msgErro(e), 'err'); }
      return;
    }
    const t = T();
    const b = A.batch('Rostos marcados numa foto de ' + A.name(id));
    E.aplicarRostos(b, k, rostos);
    if (copiar && f.path) {
      const tem = (q) => [q.photo].concat(q.fotos || []).some(g => g && chave(g) === k);
      for (const r of rostos) {
        const q = t.people[r.pid];
        if (!q || q.resumo || tem(q)) continue;
        const dest = `${r.pid}/${N.novoId()}.jpg`;
        const res = await N.sb.storage.from('fotos').copy(f.path, dest);
        if (res.error) continue;
        AF.updatePerson(b, r.pid, { fotos: (q.fotos || []).concat([{ path: dest, orig: k, rostos }]) });
      }
    }
    A.commit(b);
    A.toast('Marcações salvas.');
  }
  E.secaoApareceEm = (p, id) => {
    const t = T();
    const minhas = new Set([p.photo].concat(p.fotos || []).filter(Boolean).map(chave));
    const vistos = new Set(); const itens = [];
    for (const q of Object.values(t.people)) {
      if (q.id === id || q.resumo) continue;
      const lista = [[q.photo, -1]].concat((q.fotos || []).map((g, k) => [g, k]));
      for (const [g, k] of lista) {
        if (!g || !(g.rostos || []).some(r => r.pid === id)) continue;
        const c = chave(g); if (minhas.has(c) || vistos.has(c)) continue;
        vistos.add(c); itens.push([q.id, k, g]);
      }
    }
    if (!itens.length) return '';
    return `<section><h3>Aparece também em</h3><div class="gal">${itens.slice(0, 40).map(([qid, k, g]) => `<button class="gt" data-galp="${esc(qid)}" data-k="${k}" title="Foto de ${esc(A.name(qid))}"><img src="${esc(A.fotoSrc(g) || '')}" alt="" loading="lazy" onerror="this.style.visibility='hidden'"></button>`).join('')}</div></section>`;
  };

  /* ================================================================ cliques no painel da pessoa */
  // devolve true quando o clique era daqui
  E.cliqueDrawer = (e, id) => {
    const x = e.target.closest('[data-x],[data-doc],[data-docdel],[data-histdel],[data-galp]');
    if (!x) return false;
    const p = T().people[id]; if (!p) return true;
    if (x.dataset.x === 'docadd') E.addDoc(id);
    else if (x.dataset.x === 'histadd') E.addHistoria(id);
    else if (x.dataset.doc != null) { const d = (p.docs || [])[+x.dataset.doc]; if (d) E.abrirDoc(d, (TIPO_DOC[d.tipo] || 'Documento') + ' — ' + AF.fullName(p)); }
    else if (x.dataset.docdel != null) E.tirarDoc(id, +x.dataset.docdel);
    else if (x.dataset.histdel != null) E.tirarHistoria(id, +x.dataset.histdel);
    else if (x.dataset.galp) A.viewPhoto(x.dataset.galp, +x.dataset.k);
    return true;
  };

  /* ================================================================ hoje na família */
  function linhaHoje(t, e, hj) {
    const tx = AF.avisoTexto(t, e); if (!tx) return '';
    const anos = e.y ? hj.y - e.y : null;
    let det = '';
    if (e.kind === 'nasc') det = e.alive ? (anos ? anos + ' anos' : '') : (anos ? 'faria ' + anos + ' anos' : '');
    else if (e.kind === 'casam') det = anos ? anos + ' anos de casados' : '';
    else det = anos ? 'há ' + anos + ' anos' : '';
    let zap = '';
    if (e.kind !== 'falec' && (e.kind !== 'nasc' || e.alive)) {
      const ids = e.ids.filter(x => t.people[x]);
      const quem = ids.map(x => t.people[x]).find(q => (q.phones || []).length && !AF.isDeceased(q));
      if (quem) {
        const msg = e.kind === 'nasc' ? `Feliz aniversário, ${primeiro(quem)}! 🎉` : `Feliz aniversário de casamento! ${anos ? anos + ' anos juntos. ' : ''}🎉`;
        zap = `<a class="btn sm zap" href="${esc(E.linkWhats(quem.phones[0], msg))}" target="_blank" rel="noopener">Mandar parabéns pelo WhatsApp</a>`;
      }
    }
    return `<li>${A.avatar(t.people[e.ids[0]], 34)}<span class="ht"><button class="lnk hn" data-go="${esc(e.ids[0])}">${esc(tx.title)}</button>${det ? ` <small>· ${esc(det)}</small>` : ''}${tx.rel ? `<small class="muted"> · ${esc(tx.rel)}</small>` : ''}</span>${zap}</li>`;
  }
  E.hoje = () => {
    const el = $('#hoje'); if (!el) return;
    const t = T();
    if (!S.ready || !t || !Object.keys(t.people).length || !N.eu || !N.eu.nivel) { el.hidden = true; return; }
    const hj = AF.todayParts(); const dia = `${hj.y}-${hj.m}-${hj.d}`;
    let fechado = null; try { fechado = localStorage.getItem('af-hoje-' + N.eu.id); } catch (e) { /* sem armazenamento */ }
    if (fechado === dia) { el.hidden = true; return; }
    let evs = [];
    try { evs = AF.avisoEvents(t, AF.avisoPeople(t)).filter(e => (e.m === hj.m && e.d === hj.d) || (e.m === 2 && e.d === 29 && hj.m === 2 && hj.d === 28 && !bissexto(hj.y))); }
    catch (e) { evs = []; }
    if (!evs.length) { el.hidden = true; el.innerHTML = ''; return; }
    const ord = { nasc: 0, casam: 1, falec: 2 };
    evs.sort((a, b) => (ord[a.kind] - ord[b.kind]) || ((b.alive ? 1 : 0) - (a.alive ? 1 : 0)));
    el.hidden = false;
    el.innerHTML = `<div class="hoje-in"><div class="hh"><b>Hoje na família</b><button class="x" data-hoje="fechar" aria-label="Esconder até amanhã" title="Esconder até amanhã">×</button></div>
      <ul>${evs.slice(0, 8).map(e => linhaHoje(t, e, hj)).join('')}</ul>${evs.length > 8 ? `<p class="muted"><small>e mais ${evs.length - 8} na aba Avisos</small></p>` : ''}</div>`;
  };
  // redesenha junto com o cabeçalho (ao carregar e a cada mudança), sem repetir à toa
  let hojeTimer = null;
  const cab = A.header;
  A.header = function () { const r = cab.apply(this, arguments); clearTimeout(hojeTimer); hojeTimer = setTimeout(E.hoje, 250); return r; };
  document.addEventListener('click', (e) => {
    const h = e.target.closest('#hoje [data-hoje="fechar"]');
    if (h) { const hj = AF.todayParts(); try { localStorage.setItem('af-hoje-' + N.eu.id, `${hj.y}-${hj.m}-${hj.d}`); } catch (er) { /* sem armazenamento */ } $('#hoje').hidden = true; return; }
    const g = e.target.closest('#hoje [data-go]');
    if (g) A.openPerson(g.dataset.go);
  });

  /* ================================================================ convites pelo WhatsApp */
  E.convidar = async () => {
    let pid = null; let msg = null;
    for (;;) {
      const p = pid && T().people[pid];
      const tel = p && (p.phones || [])[0];
      const padrao = `Oi${p ? ' ' + primeiro(p) : ''}! Estou montando a árvore da nossa família no Albero di Famiglia e queria que você participasse.\n\n1. Abra ${E.site()}\n2. Toque em "Criar conta" e cadastre seu e-mail e uma senha\n3. Peça acesso: eu libero em seguida.\n\nUm abraço,\n${meuNome()}`;
      const v = await A.modal(`<h2>Convidar pelo WhatsApp</h2>
        <p>Para: <b>${p ? esc(AF.fullName(p)) : 'você escolhe no WhatsApp'}</b>${tel ? ` <small class="muted">${esc(tel)}</small>` : p ? ' <small class="muted">(sem telefone na árvore: escolha o contato no WhatsApp)</small>' : ''}
          <button class="btn sm ghost" data-act="pick">${p ? 'Trocar' : 'Escolher da árvore'}</button></p>
        <label>Mensagem<textarea id="cvMsg" rows="10">${esc(msg || padrao)}</textarea></label>
        <div class="row end wrap"><button class="btn" data-close="">Fechar</button><button class="btn" data-act="copiar">Copiar mensagem</button><a class="btn pri" id="cvWa" target="_blank" rel="noopener" href="#">Abrir no WhatsApp</a></div>`, {
        onMount(box, close) {
          const ta = $('#cvMsg', box), a = $('#cvWa', box);
          const upd = () => { a.href = E.linkWhats(tel || '', ta.value); };
          ta.addEventListener('input', upd); upd();
          box.addEventListener('click', async (e) => {
            if (e.target.closest('[data-act="pick"]')) { msg = ta.value === padrao ? null : ta.value; close('pick'); return; }
            if (e.target.closest('[data-act="copiar"]')) {
              try { await navigator.clipboard.writeText(ta.value); } catch (er) { ta.select(); try { document.execCommand('copy'); } catch (er2) { /* sem cópia */ } }
              A.toast('Mensagem copiada.');
            }
            if (e.target.closest('#cvWa')) setTimeout(() => close('enviado'), 400);
          });
        }
      });
      if (v === 'pick') { const id = await A.pickPerson('Convidar quem?', {}); if (id) pid = id; continue; }
      return v;
    }
  };
  E.avisarLiberado = async (a, pid) => {
    const p = pid && T().people[pid];
    const tel = p && (p.phones || [])[0];
    const nome = String(a.nome || '').split(' ')[0];
    const msg = `Oi${nome ? ' ' + nome : ''}! Liberei seu acesso à árvore da família: ${E.site()}\nÉ só entrar com o e-mail e a senha que você cadastrou.`;
    await A.modal(`<h2>Avisar ${esc(a.nome || a.email || '')}?</h2>
      <p>Mande uma mensagem pelo WhatsApp dizendo que o acesso foi liberado.${tel ? '' : ' <small class="muted">(sem telefone na árvore: você escolhe o contato no WhatsApp)</small>'}</p>
      <p class="quote">${texto(msg)}</p>
      <div class="row end"><button class="btn" data-close="">Agora não</button><a class="btn pri" target="_blank" rel="noopener" data-close="ok" href="${esc(E.linkWhats(tel || '', msg))}">Avisar pelo WhatsApp</a></div>`);
  };

  /* ================================================================ impressão (livro e listas) */
  E.abrirImpressao = (titulo, corpo, auto) => {
    E.fecharImpressao();
    const el = document.createElement('div');
    el.id = 'livro';
    el.innerHTML = `<style>@page{size:A4;margin:16mm 14mm}</style>
      <div class="lbar"><b>${esc(titulo)}</b><span class="row"><button class="btn sm" data-lv="print">Imprimir ou salvar em PDF</button><button class="btn sm ghost" data-lv="fechar">Fechar</button></span></div>
      <div class="folhas">${corpo}</div>`;
    document.body.appendChild(el);
    document.body.classList.add('livro-aberto');
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-lv]'); if (!b) return;
      if (b.dataset.lv === 'print') E.imprimirQuandoPronto(el);
      else E.fecharImpressao();
    });
    el.focus && el.focus();
    if (auto) E.imprimirQuandoPronto(el);
    return el;
  };
  E.imprimirQuandoPronto = async (el) => {
    const imgs = Array.from(el.querySelectorAll('img'));
    await Promise.race([
      Promise.all(imgs.map(i => i.complete ? null : new Promise(r => { i.onload = i.onerror = r; }))),
      new Promise(r => setTimeout(r, 12000))
    ]);
    window.print();
  };
  E.fecharImpressao = () => { const o = $('#livro'); if (o) o.remove(); document.body.classList.remove('livro-aberto'); };
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('#livro')) E.fecharImpressao(); });

  /* ================================================================ linha da cidadania */
  function antepassados(t, alvo) {
    const ger = new Map([[alvo, 0]]); const fila = [alvo];
    while (fila.length) { const x = fila.shift(); for (const pa of AF.parentsOf(t, x)) if (!ger.has(pa)) { ger.set(pa, ger.get(x) + 1); fila.push(pa); } }
    ger.delete(alvo);
    return ger;
  }
  function caminho(t, anc, alvo) {
    const prox = new Map([[alvo, null]]); const fila = [alvo];
    while (fila.length) { const x = fila.shift(); if (x === anc) break; for (const pa of AF.parentsOf(t, x)) if (!prox.has(pa)) { prox.set(pa, x); fila.push(pa); } }
    if (!prox.has(anc)) return null;
    const out = []; let c = anc; while (c) { out.push(c); c = prox.get(c); }
    return out;
  }
  const estrangeiro = (p) => A.countriesOf(p).some(c => c !== 'Brasil');
  // o mais próximo nascido fora do Brasil; se a pessoa tem segunda cidadania, prefere um antepassado daquele país
  E.antenatoPadrao = (t, alvo) => {
    const g = antepassados(t, alvo);
    const alvoP = t.people[alvo];
    const paises = new Set([alvoP && alvoP.cid2].filter(c => c && c !== 'Brasil'));
    let melhor = null, doPais = null;
    for (const [id, n] of g) {
      const cs = A.countriesOf(t.people[id]);
      if (cs.some(c => paises.has(c)) && (!doPais || n < doPais[1])) doPais = [id, n];
      if (cs.some(c => c !== 'Brasil') && (!melhor || n < melhor[1])) melhor = [id, n];
    }
    return (doPais || melhor || [null])[0];
  };
  function docsDe(t, ids, tipos) {
    const out = [];
    for (const id of ids) { const q = t.people[id]; if (!q) continue; (q.docs || []).forEach((d, i) => { if (tipos.includes(d.tipo)) out.push([id, i, d]); }); }
    return out;
  }
  function celula(lista, pid, tipo, aplica, podeAdd) {
    if (!aplica) return '<span class="muted">—</span>';
    if (lista.length) return lista.map(([id, i, d]) => `<button class="tag m" data-cdoc="${esc(id)}:${i}" title="${esc(d.nome || '')}">✓ ${esc(TIPO_DOC[d.tipo] ? TIPO_DOC[d.tipo].replace(/^Certidão de |^Registro de /, '') : 'ok')}</button>`).join(' ');
    return podeAdd ? `<button class="tag erro" data-cadd="${esc(pid)}:${tipo}">falta · enviar</button>` : '<span class="tag erro">falta</span>';
  }
  function tabelaCidadania(t, linha) {
    const podeAdd = N.podeEnviarFoto();
    let faltam = 0;
    const linhas = linha.map((id, k) => {
      const p = t.people[id];
      const prox = linha[k + 1];
      // casamento: com o outro genitor de quem vem depois na linha
      let conj = null, temCas = false;
      if (prox) {
        const fam = (t.people[prox].famc || []).map(f => t.families[f]).find(f => f && (f.husb === id || f.wife === id));
        if (fam) { conj = fam.husb === id ? fam.wife : fam.husb; temCas = true; }
      } else { const sp = AF.spousesOf(t, id).find(x => x.spouse); if (sp) { conj = sp.spouse; temCas = true; } }
      const nasc = docsDe(t, [id], ['nasc', 'batismo']);
      const cas = docsDe(t, [id].concat(conj ? [conj] : []), ['casam']);
      const morto = AF.isDeceased(p);
      const obi = docsDe(t, [id], ['obito']);
      const outros = docsDe(t, [id], ['cnn', 'apostila', 'traducao', 'identidade', 'outro']);
      if (!nasc.length) faltam++;
      if (temCas && !cas.length) faltam++;
      if (morto && !obi.length) faltam++;
      return `<tr><td class="ger">${k + 1}</td>
        <td><button class="lnk pn" data-go="${esc(id)}">${esc(AF.fullName(p))}</button> ${A.flagsHtml(p, 12)}<br><small class="muted">${esc(AF.lifespan(p))}</small></td>
        <td>${celula(nasc, id, 'nasc', true, podeAdd)}</td>
        <td>${celula(cas, id, 'casam', temCas, podeAdd)}${conj && t.people[conj] ? `<br><small class="muted">com ${esc(AF.fullName(t.people[conj]))}</small>` : ''}</td>
        <td>${celula(obi, id, 'obito', morto, podeAdd)}</td>
        <td>${outros.map(([pid, i, d]) => `<button class="tag" data-cdoc="${esc(pid)}:${i}">${esc(TIPO_DOC[d.tipo] || 'Documento')}</button>`).join(' ') || '<span class="muted">—</span>'}</td></tr>`;
    }).join('');
    return { faltam, html: `<table class="tbl cid"><thead><tr><th>Geração</th><th>Pessoa</th><th>Nascimento</th><th>Casamento</th><th>Óbito</th><th>Outros</th></tr></thead><tbody>${linhas}</tbody></table>` };
  }
  A.views.cidadania = {
    mount(root) {
      root.innerHTML = `<div class="panel"><h2>Linha da cidadania</h2>
        <p class="muted">A linha de descendência do antepassado estrangeiro até a pessoa escolhida, com as certidões de cada geração: o que já está guardado e o que falta.</p>
        <div class="row wrap cidbar"><label class="inl">De <select id="cidAnt"></select></label>
          <span>até <b id="cidAlvo"></b> <button class="btn sm ghost" data-c="alvo">Trocar</button></span>
          <button class="btn sm" data-c="print">Imprimir a lista</button></div>
        <div id="cidCorpo"></div></div>`;
      root.addEventListener('change', (e) => { if (e.target.id === 'cidAnt') { S.opts.cidAnt = e.target.value; this.refresh(); } });
      root.addEventListener('click', async (e) => {
        const c = e.target.closest('[data-c]');
        if (c && c.dataset.c === 'alvo') { const id = await A.pickPerson('Até quem vai a linha?', { suggest: [T().meta.root] }); if (id) { S.opts.cidAlvo = id; S.opts.cidAnt = null; this.refresh(); } return; }
        if (c && c.dataset.c === 'print') { this.imprimir(); return; }
        const g = e.target.closest('[data-go]'); if (g) { A.openPerson(g.dataset.go); return; }
        const d = e.target.closest('[data-cdoc]');
        if (d) { const [pid, i] = d.dataset.cdoc.split(':'); const q = T().people[pid]; const doc = q && (q.docs || [])[+i]; if (doc) E.abrirDoc(doc, (TIPO_DOC[doc.tipo] || 'Documento') + ' — ' + AF.fullName(q)); return; }
        const a = e.target.closest('[data-cadd]');
        if (a) { const [pid, tipo] = a.dataset.cadd.split(':'); await E.addDoc(pid, tipo); }
      });
    },
    estado() {
      const t = T();
      let alvo = S.opts.cidAlvo && t.people[S.opts.cidAlvo] ? S.opts.cidAlvo : t.meta.root;
      if (!alvo || !t.people[alvo]) alvo = Object.keys(t.people)[0];
      const ger = antepassados(t, alvo);
      let anc = S.opts.cidAnt && ger.has(S.opts.cidAnt) ? S.opts.cidAnt : E.antenatoPadrao(t, alvo);
      return { t, alvo, ger, anc };
    },
    refresh() {
      const { t, alvo, ger, anc } = this.estado();
      const sel = $('#cidAnt'); if (!sel) return;
      const lista = Array.from(ger.entries()).sort((a, b) => a[1] - b[1]);
      const estr = lista.filter(([id]) => estrangeiro(t.people[id]));
      const rotulo = ([id, n]) => { const p = t.people[id]; const r = AF.relationship(t, alvo, id); return `${AF.fullName(p)} — ${r && r.label ? r.label : n + 'ª geração'}${A.countriesOf(p).length ? ' · ' + A.countriesOf(p).join(', ') : ''}`; };
      sel.innerHTML = (anc ? '' : '<option value="">escolha o antepassado</option>')
        + (estr.length ? `<optgroup label="Nascidos fora do Brasil ou com outra cidadania">${estr.map(x => `<option value="${esc(x[0])}"${x[0] === anc ? ' selected' : ''}>${esc(rotulo(x))}</option>`).join('')}</optgroup>` : '')
        + `<optgroup label="Todos os antepassados">${lista.filter(x => !estr.includes(x)).map(x => `<option value="${esc(x[0])}"${x[0] === anc ? ' selected' : ''}>${esc(rotulo(x))}</option>`).join('')}</optgroup>`;
      $('#cidAlvo').textContent = AF.fullName(t.people[alvo]);
      const corpo = $('#cidCorpo');
      if (!anc) { corpo.innerHTML = '<p class="muted">Nenhum antepassado nascido fora do Brasil ou com segunda cidadania foi encontrado. Escolha um antepassado na lista acima.</p>'; return; }
      const linha = caminho(t, anc, alvo);
      if (!linha) { corpo.innerHTML = '<p class="muted">Não foi possível montar a linha.</p>'; return; }
      const { faltam, html } = tabelaCidadania(t, linha);
      const vivosOcultos = linha.some(id => !N.docsPublicos(t.people[id]) && !N.veDocsPrivados(id));
      corpo.innerHTML = `<p class="cidres">${faltam ? `<span class="tag erro">${faltam} ${faltam === 1 ? 'documento faltando' : 'documentos faltando'}</span>` : '<span class="tag m">Todas as certidões principais estão guardadas</span>'} <small class="muted">${linha.length} gerações</small></p>
        <div class="tblwrap">${html}</div>
        ${vivosOcultos ? '<p class="muted"><small>Documentos de pessoas vivas só aparecem para quem tem permissão de ver contatos; para você, eles podem aparecer como “falta”.</small></p>' : ''}
        <p class="muted"><small>Para guardar uma certidão, toque em “falta · enviar” ou abra a pessoa e use “+ Documento”.</small></p>`;
    },
    imprimir() {
      const { t, alvo, anc } = this.estado();
      const linha = anc && caminho(t, anc, alvo); if (!linha) return;
      const { faltam, html } = tabelaCidadania(t, linha);
      E.abrirImpressao('Linha da cidadania', `<div class="lv-lista"><h1>Linha da cidadania</h1><p>De <b>${esc(AF.fullName(t.people[anc]))}</b> até <b>${esc(AF.fullName(t.people[alvo]))}</b> · ${linha.length} gerações · ${faltam ? faltam + (faltam === 1 ? ' documento faltando' : ' documentos faltando') : 'nenhum documento faltando'}</p>
        ${html.replace(/ · enviar/g, '')}<p class="lv-rod">Gerado em ${new Date().toLocaleDateString('pt-BR')} pelo Albero di Famiglia.</p></div>`);
    }
  };

  /* ================================================================ livro da família */
  function descendentes(t, raiz, maxGer) {
    const lista = [{ id: raiz, num: '1', ger: 1 }]; const visto = new Set([raiz]);
    for (let i = 0; i < lista.length; i++) {
      const it = lista[i];
      if (maxGer && it.ger >= maxGer) continue;
      const filhos = [];
      for (const { fam } of AF.spousesOf(t, it.id)) for (const c of fam.children) if (!filhos.includes(c)) filhos.push(c);
      let n = 0;
      for (const c of AF.sortByBirth(t, filhos)) {
        if (visto.has(c) || !t.people[c] || t.people[c].resumo) continue;
        visto.add(c); n++;
        lista.push({ id: c, num: it.num + '.' + n, ger: it.ger + 1 });
      }
    }
    return lista;
  }
  function quandoOnde(ev) {
    if (!ev) return '';
    const d = ev.date ? AF.fmtDate(ev.date) : '';
    return (d ? ' em ' + d : '') + (ev.place ? (d ? ', em ' : ' em ') + ev.place : '');
  }
  function nomeVida(t, id) { const q = t.people[id]; if (!q) return ''; const v = AF.lifespan(q); return esc(AF.fullName(q)) + (v ? ` <span class="lv-v">(${esc(v)})</span>` : ''); }
  function paisDe(t, id) { const { father, mother } = AF.fatherMother(t, id); return [father, mother].filter(Boolean).map(x => esc(AF.fullName(t.people[x]))).join(' e '); }
  function verbete(t, it, numDe, o) {
    const p = t.people[it.id];
    const fem = p.sex === 'F', masc = p.sex === 'M';
    const fr = [];
    const nasc = AF.birthEv(p), mort = AF.deathEv(p);
    if (nasc && (nasc.date || nasc.place)) fr.push('Nasceu' + quandoOnde(nasc) + '.');
    const pais = paisDe(t, it.id);
    if (pais) fr.push((fem ? 'Filha' : masc ? 'Filho' : 'Filho(a)') + ' de ' + pais + '.');
    const occ = (p.events || []).filter(e => e.type === 'OCCU' && e.value).map(e => e.value);
    if (occ.length) fr.push('Profissão: ' + esc(Array.from(new Set(occ)).join(', ')) + '.');
    if (mort) fr.push('Faleceu' + quandoOnde(mort) + '.');
    const unioes = AF.spousesOf(t, it.id).map(({ fam, spouse }) => {
      const marr = fam.events.find(e => e.type === 'MARR');
      const filhos = AF.sortByBirth(t, fam.children).filter(c => t.people[c] && !t.people[c].resumo);
      let s = '';
      if (spouse && t.people[spouse]) {
        const sp = t.people[spouse];
        const pp = paisDe(t, spouse);
        s = (marr ? 'Casou-se' + quandoOnde(marr) + (marr.date || marr.place ? ',' : '') : 'Uniu-se') + ' com <b>' + nomeVida(t, spouse) + '</b>' + (pp ? ', ' + (sp.sex === 'F' ? 'filha' : sp.sex === 'M' ? 'filho' : 'filho(a)') + ' de ' + pp : '') + '.';
      }
      const um = filhos.length === 1 && t.people[filhos[0]];
      if (filhos.length) s += ' ' + (um ? (um.sex === 'F' ? 'Filha: ' : um.sex === 'M' ? 'Filho: ' : 'Filho(a): ') : 'Filhos: ') + filhos.map(c => (numDe.has(c) ? `<span class="lv-n">${numDe.get(c)}</span> ` : '') + esc(AF.fullName(t.people[c])) + (AF.birthYear(t.people[c]) ? ' (' + AF.birthYear(t.people[c]) + ')' : '')).join('; ') + '.';
      return s.trim();
    }).filter(Boolean);
    const foto = o.fotos ? A.photoSrc(p) : null;
    const hs = o.historias ? (p.historias || []) : [];
    return `<article class="lv-p${foto ? '' : ' sem'}">${foto ? `<img src="${esc(foto)}" alt="">` : ''}<div>
      <h3><span class="lv-n">${it.num}</span> ${esc(AF.fullName(p))}${p.nick ? ` <i>“${esc(p.nick)}”</i>` : ''} <span class="lv-v">${esc(AF.lifespan(p))}</span></h3>
      ${fr.length ? `<p>${fr.join(' ')}</p>` : ''}${unioes.map(u => `<p>${u}</p>`).join('')}
      ${o.notas && p.notes ? `<p class="lv-nota">${texto(p.notes)}</p>` : ''}
      ${hs.map(h => `<blockquote>${texto(h.texto)}<footer>— ${esc(h.autor || '')}</footer></blockquote>`).join('')}</div></article>`;
  }
  E.livro = async () => {
    const t = T();
    let raiz = S.focus && t.people[S.focus] ? S.focus : t.meta.root;
    const o = { ger: 0, fotos: true, historias: true, notas: true, indice: true, titulo: '', sub: '' };
    for (;;) {
      const p = t.people[raiz];
      const n = descendentes(t, raiz, o.ger || 0).length;
      const v = await A.modal(`<h2>Livro da família</h2>
        <p class="muted">Um livro para imprimir ou salvar em PDF, com os descendentes de uma pessoa, geração por geração, numerados (1, 1.1, 1.1.1…).</p>
        <p>Começar por <b>${esc(AF.fullName(p))}</b> <button class="btn sm ghost" data-act="pick">Trocar</button></p>
        <label>Quantas gerações<select id="lvGer">${[[0, 'todas'], [2, '2'], [3, '3'], [4, '4'], [5, '5'], [6, '6'], [8, '8']].map(([k, l]) => `<option value="${k}"${+k === o.ger ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
        <label>Título<input id="lvTit" value="${esc(o.titulo || 'Família ' + (p.surname || '').split(' ').pop())}"></label>
        <label>Subtítulo<input id="lvSub" value="${esc(o.sub || 'Descendentes de ' + AF.fullName(p))}"></label>
        <div class="two">
          <label class="chk"><input type="checkbox" id="lvFot"${o.fotos ? ' checked' : ''}> Fotos</label>
          <label class="chk"><input type="checkbox" id="lvHis"${o.historias ? ' checked' : ''}> Histórias e lembranças</label>
          <label class="chk"><input type="checkbox" id="lvNot"${o.notas ? ' checked' : ''}> Notas</label>
          <label class="chk"><input type="checkbox" id="lvInd"${o.indice ? ' checked' : ''}> Índice de nomes</label></div>
        <p class="muted" id="lvQt">${n} ${n === 1 ? 'pessoa' : 'pessoas'}.</p>
        <div class="row end"><button class="btn" data-close="">Cancelar</button><button class="btn pri" data-act="ok">Montar o livro</button></div>`, {
        onMount(box, close) {
          const ler = () => { o.ger = +$('#lvGer', box).value; o.titulo = $('#lvTit', box).value; o.sub = $('#lvSub', box).value; o.fotos = $('#lvFot', box).checked; o.historias = $('#lvHis', box).checked; o.notas = $('#lvNot', box).checked; o.indice = $('#lvInd', box).checked; };
          $('#lvGer', box).addEventListener('change', () => { ler(); const k = descendentes(t, raiz, o.ger || 0).length; $('#lvQt', box).textContent = k + (k === 1 ? ' pessoa.' : ' pessoas.'); });
          box.addEventListener('click', (e) => {
            if (e.target.closest('[data-act="pick"]')) { ler(); o.titulo = ''; o.sub = ''; close('pick'); }
            if (e.target.closest('[data-act="ok"]')) { ler(); close('ok'); }
          });
        }
      });
      if (v === 'pick') { const id = await A.pickPerson('Começar o livro por quem?', { suggest: [t.meta.root, S.focus].filter(Boolean) }); if (id && t.people[id] && !t.people[id].resumo) raiz = id; continue; }
      if (v !== 'ok') return;
      break;
    }
    A.toast('Montando o livro…');
    if (o.fotos) { try { await N.preUrls(); } catch (e) { /* segue sem algumas fotos */ } }
    const lista = descendentes(t, raiz, o.ger || 0);
    const numDe = new Map(lista.map(x => [x.id, x.num]));
    let html = `<section class="lv-capa"><img src="img/capa.jpg" alt="" onerror="this.remove()"><h1>${esc(o.titulo)}</h1><p class="lv-sub">${esc(o.sub)}</p>
      <p class="lv-data">${esc(new Date().toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }))}</p><p class="lv-rod">Feito com o Albero di Famiglia</p></section>`;
    html += `<section class="lv-intro"><h2>Como ler este livro</h2><p>As pessoas estão organizadas por geração. Cada uma tem um número: a primeira pessoa é a <b>1</b>; os filhos dela são <b>1.1</b>, <b>1.2</b>…; os netos, <b>1.1.1</b>, <b>1.1.2</b>… e assim por diante. O número mostra de quem cada pessoa descende.</p>
      <p>${lista.length} pessoas em ${Math.max(...lista.map(x => x.ger))} gerações.</p></section>`;
    let g = 0;
    for (const it of lista) {
      if (it.ger !== g) { g = it.ger; html += `<h2 class="lv-ger">${g}ª geração</h2>`; }
      html += verbete(t, it, numDe, o);
    }
    if (o.indice) {
      const idx = lista.map(x => { const q = t.people[x.id]; return { k: AF.norm((q.surname || '') + ' ' + (q.given || '')), nome: (q.surname ? q.surname + ', ' : '') + (q.given || ''), num: x.num }; }).sort((a, b) => a.k.localeCompare(b.k));
      html += `<section class="lv-idx"><h2>Índice de nomes</h2><ul>${idx.map(x => `<li>${esc(x.nome)} <span>${x.num}</span></li>`).join('')}</ul></section>`;
    }
    E.abrirImpressao(o.titulo, html);
  };
})();
