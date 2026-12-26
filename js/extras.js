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
  // número em formato internacional, só dígitos. Entende os jeitos comuns de guardar número no Brasil:
  // (24) 99999-1234 · 024 99999-1234 · 015 24 99999-1234 (código da operadora) · 0015 55 24… · +55 24…
  const OPERADORAS = new Set(['12', '14', '15', '21', '23', '25', '31', '41', '43']);
  const nacionalBR = (x) => /^[1-9][1-9](9\d{8}|[2-5]\d{7})$/.test(x);
  const semOperadora = (x) => (x.length === 12 || x.length === 13) && OPERADORAS.has(x.slice(0, 2)) && nacionalBR(x.slice(2)) ? x.slice(2) : null;
  E.telWhats = (tel, corrigirMais) => {
    const bruto = String(tel || '').trim();
    let d = bruto.replace(/\D/g, '');
    if (!d) return '';
    if (bruto.startsWith('+') && !corrigirMais) return d.length >= 8 ? d : '';
    if (d.startsWith('00')) {
      d = d.slice(2);
      if (!d.startsWith('55') && /^\d{2}55/.test(d) && nacionalBR(d.slice(4))) d = d.slice(2);   // 00 + operadora + 55…
      else { const s = semOperadora(d); if (s) return '55' + s; }
      return d.length >= 8 ? d : '';
    }
    if (d.startsWith('0')) d = d.replace(/^0+/, '');
    if (d.startsWith('55') && nacionalBR(d.slice(2))) return d;
    if (nacionalBR(d)) return '55' + d;
    const s = semOperadora(d); if (s) return '55' + s;
    return d.length >= 11 ? d : '';
  };
  // telefones já guardados com o código da operadora no lugar do +55 (ex.: +15 24 99999-1234)
  E.corrigirTel = (tel) => {
    const bruto = String(tel || '').trim();
    const atual = bruto.replace(/\D/g, '');
    // só o que tem prefixo errado: "+15…", "+015…", "015 24…", "15 24 99999-1234"; "(24) 99999-1234" está certo
    const temPrefixo = bruto.startsWith('+') || !!semOperadora(atual.replace(/^0+/, ''));
    if (!temPrefixo) return null;
    const novo = E.telWhats(tel, true);
    if (!novo || novo === atual || !novo.startsWith('55') || atual.startsWith('55')) return null;
    return E.formatarTel('+' + novo);
  };
  E.linkWhats = (tel, msg) => {
    const n = E.telWhats(tel, true);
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
    if (e.kind !== 'falec' && (e.kind !== 'nasc' || e.alive) && e.ids.every(x => t.people[x])) {
      zap = `<button class="btn sm zap" data-parabens="${esc(e.ids.join(','))}">Mandar parabéns pelo WhatsApp</button>`;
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
    const pb = e.target.closest('[data-parabens]');
    if (pb) E.parabens(pb.dataset.parabens.split(','));
  });

  /* ================================================================ robô de parabéns */
  // como quem manda chama a pessoa: "pai", "vó", "tio Zé", ou só o nome (apelido, se tiver)
  const capital = (x) => x ? x.charAt(0).toUpperCase() + x.slice(1) : x;
  E.chamado = (p) => {
    const nk = String(p.nick || '').replace(/["“”]/g, '').trim();
    if (nk && nk.length <= 18 && nk.split(/\s+/).length <= 2) return nk;
    return primeiro(p);
  };
  E.remetente = () => { const t = T(); const id = (N.eu && N.eu.pessoa_id) || (ehDono() ? t.meta.root : null); return id && t.people[id] ? id : null; };
  E.vocativo = (t, rid, id) => {
    const p = t.people[id]; const nome = E.chamado(p);
    if (!rid || rid === id) return { v: nome, grupo: 'geral' };
    const r = AF.relationship(t, rid, id);
    const lab = String((r && r.label) || '').toLowerCase();
    if (lab === 'pai' || lab === 'mãe') return { v: lab, grupo: 'pais' };
    if (lab === 'avô') return { v: 'vô', grupo: 'avos' };
    if (lab === 'avó') return { v: 'vó', grupo: 'avos' };
    if (/^ti[oa]\b/.test(lab)) {
      const tio = lab.startsWith('tia') ? 'tia' : 'tio';
      return { v: /^ti[oa]\b/i.test(nome) ? nome.toLowerCase().replace(/^ti[oa]/, tio) : tio + ' ' + nome, grupo: 'tios' };
    }
    if (/^bisav/.test(lab)) return { v: nome, grupo: 'avos' };
    return { v: nome, grupo: 'geral' };
  };
  // mensagens curtas, do jeito que a gente escreve no WhatsApp (sem frases de cartão)
  const MSG = {
    pais: [
      'Feliz aniversário, {v}! Hoje o dia é todo seu. Obrigad{o} por tudo o que você faz por mim e por estar sempre por perto. Que Deus te abençoe com muita saúde e alegria. Te amo muito! ❤️',
      '{V}, parabéns! Que sorte a minha ter você. Desejo um dia bem gostoso, cheio de carinho, e um ano com muita saúde e paz. Um beijo enorme, te amo!',
      'Parabéns, {v}! Mais um ano pra gente comemorar junto. Muita saúde, muita paz e tudo de bom que você merece, que é muito. Te amo! ❤️'],
    avos: [
      'Feliz aniversário, {v}! Que alegria poder comemorar mais um ano da sua vida. Desejo muita saúde, paz e a família sempre por perto. Um beijo grande e um abraço bem apertado. Te amo!',
      '{V}, parabéns pelo seu dia! Obrigad{o} por todo o carinho de sempre. Que Deus te abençoe e te dê muitos anos de vida, com saúde e alegria. Beijo carinhoso ❤️',
      'Parabéns, {v}! Hoje é dia de festa e de muito carinho pra você. Desejo muita saúde, alegria e muitos anos ao nosso lado. Um beijo enorme!'],
    tios: [
      'Parabéns, {v}! Desejo um dia muito feliz, com a família reunida e muita alegria. Que o próximo ano seja cheio de saúde e paz. Um beijo grande!',
      'Feliz aniversário, {v}! Que Deus te abençoe e te dê muitos anos de vida, com saúde e tudo de bom. Aproveita bastante o seu dia. Um abraço apertado!',
      '{V}, feliz aniversário! Passando pra te desejar tudo de bom hoje e sempre: muita saúde, paz e muitos motivos pra sorrir. Um beijo e um abraço!',
      'Oi, {v}! Hoje é seu dia e eu não podia deixar de mandar um abraço. Muita saúde, alegria e um ano cheio de coisas boas. Feliz aniversário! 🎉'],
    geral: [
      'Feliz aniversário, {v}! Desejo um dia cheio de alegria, com gente querida por perto. Que o ano que começa traga muita saúde e coisas boas. Aproveita! 🎉',
      'Parabéns, {v}! Que o seu novo ano seja leve, cheio de saúde e de motivos pra comemorar. Um beijo grande e aproveita muito o dia!',
      '{V}, feliz aniversário! Tudo de bom pra você hoje e sempre, viu? Muita saúde, paz e sucesso em tudo o que vier. Um abraço apertado!',
      'Parabéns pelo seu dia, {v}! Que venha um ano incrível, com muita saúde, alegria e conquistas. Comemora bastante! 🎂',
      'Oi, {v}! Passando pra te desejar um feliz aniversário. Que o seu dia seja muito bom e o ano, melhor ainda. Beijos!'],
    criancas: [
      'Feliz aniversário, {v}! {idade} anos! Que dia mais especial. Aproveita muito a festa, os presentes e o bolo. Um beijo grande e um abraço bem apertado! 🎈',
      'Parabéns, {v}! Que você cresça com muita saúde, muita alegria e muito carinho por perto. Brinca bastante hoje! Um beijo enorme 🎉',
      'Oi, {v}! Feliz aniversário! Que dia legal pra comemorar. Desejo muita saúde, muita brincadeira e um ano cheio de alegria. Um beijo grande! 🎈'],
    redonda: [
      'Parabéns pelos {idade} anos, {v}! Data redonda merece uma comemoração caprichada. Desejo muita saúde, alegria e muitos anos pela frente. Um beijo grande! 🎉',
      'Feliz aniversário, {v}! {idade} anos é motivo de muita festa. Que venham muitos mais, com saúde, paz e a família por perto. Um abraço apertado! 🎉'],
    casam: [
      'Feliz aniversário de casamento, {v}! Que bonito ver vocês juntos. Desejo muitos anos mais, com muita saúde, amor e parceria. Um beijo grande pros dois ❤️',
      'Parabéns pelo aniversário de casamento, {v}! Que essa história continue cheia de amor, alegria e companheirismo. Muitas felicidades pra vocês! Beijos',
      '{V}, feliz aniversário de casamento! Vocês são um exemplo pra família. Que venham muitos anos de amor e saúde. Um abraço nos dois ❤️'],
    casamAnos: [
      'Parabéns pelos {anos} anos de casados, {v}! Que bonito chegar até aqui juntos. Desejo muitos anos mais, com saúde, amor e muita parceria. Um beijo grande pros dois ❤️',
      'Feliz aniversário de casamento, {v}! {anos} anos de história juntos, que lindo. Que venham muitos mais, cheios de amor e saúde. Beijos!']
  };

  const hashTxt = (x) => { let h = 0; for (const ch of String(x)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h; };
  E.msgParabens = (ids, variante) => {
    const t = T(); const rid = E.remetente(); const hj = AF.todayParts();
    const eu = rid && t.people[rid];
    const fe = eu && eu.sex === 'F';
    let lista, vars;
    if (ids.length > 1) {
      const vs = ids.map(id => E.vocativo(t, rid, id));
      const fam = AF.spousesOf(t, ids[0]).find(x => x.spouse === ids[1]);
      const marr = fam && fam.fam.events.find(e => e.type === 'MARR');
      const ano = marr && AF.dateYear(marr.date);
      const anos = ano ? hj.y - ano : null;
      lista = anos ? MSG.casamAnos.concat(MSG.casam) : MSG.casam;
      vars = { v: vs.map(x => x.v).join(' e '), anos };
    } else {
      const p = t.people[ids[0]]; const vc = E.vocativo(t, rid, ids[0]);
      const ano = AF.birthYear(p); const idade = ano ? hj.y - ano : null;
      const redonda = idade && ((idade >= 30 && idade % 10 === 0) || idade === 15 || idade === 18 || idade === 25);
      lista = idade != null && idade < 13 ? MSG.criancas : (vc.grupo === 'geral' && idade >= 60 ? MSG.tios : MSG[vc.grupo]);
      if (redonda && vc.grupo !== 'pais') lista = MSG.redonda.concat(lista);
      vars = { v: vc.v, idade };
      if (idade == null) lista = lista.filter(x => !x.includes('{idade}'));
    }
    const k = (hashTxt(ids.join() + hj.y) + (variante || 0)) % lista.length;
    let m = lista[k];
    m = m.replace(/\{V\}/g, capital(vars.v)).replace(/\{v\}/g, vars.v).replace(/\{idade\}/g, vars.idade).replace(/\{anos\}/g, vars.anos).replace(/\{o\}/g, fe ? 'a' : 'o');
    return m;
  };
  E.parabens = async (ids) => {
    const t = T(); ids = ids.filter(x => t.people[x]); if (!ids.length) return;
    const nomes = ids.map(id => E.vocativo(t, E.remetente(), id).v);
    const tels = [];
    for (const id of ids) for (const tel of (t.people[id].phones || [])) if (E.telWhats(tel)) tels.push([id, tel]);
    let variante = 0;
    await A.modal(`<h2>Parabéns para ${esc(nomes.map(capital).join(' e '))}</h2>
      <label>Mensagem <small class="muted">· dá para mudar antes de mandar</small><textarea id="pbMsg" rows="6">${esc(E.msgParabens(ids, 0))}</textarea></label>
      ${tels.length ? `<label>Mandar para<select id="pbPara">${tels.map(([id, tel], i) => `<option value="${i}">${esc(AF.fullName(t.people[id]))} · ${esc(tel)}</option>`).join('')}<option value="-1">escolher o contato no WhatsApp</option></select></label>`
        : `<p class="muted"><small>${N.ehAdmin() ? 'Sem telefone na árvore: você escolhe o contato no WhatsApp.' : 'Os telefones só aparecem para administradores: você escolhe o contato no WhatsApp.'}</small></p>`}
      <div class="row end wrap"><button class="btn" data-close="">Fechar</button><button class="btn" data-act="outra">Outra mensagem</button><button class="btn" data-act="copiar">Copiar</button><a class="btn pri zap" id="pbWa" target="_blank" rel="noopener" href="#">Abrir no WhatsApp</a></div>`, {
      onMount(box, close) {
        const ta = $('#pbMsg', box), a = $('#pbWa', box), sel = $('#pbPara', box);
        const upd = () => { const i = sel ? +sel.value : -1; a.href = E.linkWhats(i >= 0 ? tels[i][1] : '', ta.value); };
        ta.addEventListener('input', upd); if (sel) sel.addEventListener('change', upd); upd();
        box.addEventListener('click', async (e) => {
          if (e.target.closest('[data-act="outra"]')) { variante++; ta.value = E.msgParabens(ids, variante); upd(); }
          if (e.target.closest('[data-act="copiar"]')) { try { await navigator.clipboard.writeText(ta.value); } catch (er) { ta.select(); try { document.execCommand('copy'); } catch (er2) { /* sem cópia */ } } A.toast('Mensagem copiada.'); }
          if (e.target.closest('#pbWa')) setTimeout(() => close('enviado'), 400);
        });
      }
    });
  };
  // a notificação do dia abre direto a mensagem (#parabens/I3 ou #parabens/I1,I2)
  function abrirDoEndereco() {
    const m = /^#parabens\/(.+)$/.exec(location.hash || '');
    if (!m) return;
    if (!S.ready || !T() || !N.eu || !N.eu.nivel) { setTimeout(abrirDoEndereco, 500); return; }
    try { history.replaceState(null, '', '#' + (S.view || 'familia')); } catch (e) { /* segue */ }
    E.parabens(decodeURIComponent(m[1]).split(','));
  }
  addEventListener('hashchange', abrirDoEndereco);
  setTimeout(abrirDoEndereco, 300);

  /* ================================================================ telefones dos contatos do celular */
  const PARTICULAS = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'di', 'del', 'della', 'van', 'von', 'y']);
  const TRATAMENTO = new Set(['tio', 'tia', 'vo', 'vovo', 'avo', 'primo', 'prima', 'madrinha', 'padrinho', 'dinda', 'dindo', 'sogro', 'sogra', 'cunhado', 'cunhada', 'mae', 'pai', 'irmao', 'irma', 'sobrinho', 'sobrinha', 'afilhado', 'afilhada', 'dona', 'seu', 'sr', 'sra', 'dr', 'dra', 'tiozao', 'tiazinha']);
  const toks = (x) => AF.norm(x || '').split(' ').filter(w => w && !PARTICULAS.has(w));
  function decodeQP(v) {
    const b = [];
    for (let i = 0; i < v.length; i++) {
      if (v[i] === '=' && /^[0-9A-Fa-f]{2}$/.test(v.substr(i + 1, 2))) { b.push(parseInt(v.substr(i + 1, 2), 16)); i += 2; }
      else b.push(v.charCodeAt(i) & 255);
    }
    try { return new TextDecoder('utf-8').decode(new Uint8Array(b)); } catch (e) { return v; }
  }
  E.lerVcf = (txt) => {
    const brutas = String(txt).replace(/\r\n?/g, '\n').split('\n'); const linhas = [];
    let pulando = false;
    for (const l of brutas) {
      const ult = linhas[linhas.length - 1];
      if (/^[ \t]/.test(l) && linhas.length) { if (!pulando) linhas[linhas.length - 1] = ult + l.slice(1); continue; }
      pulando = /^(PHOTO|LOGO|SOUND|KEY|X-[A-Z-]*IMAGE)[;:]/i.test(l);
      if (pulando) continue;
      else if (ult && /QUOTED-PRINTABLE/i.test(ult.split(':')[0]) && /=$/.test(ult)) linhas[linhas.length - 1] = ult.slice(0, -1) + l;
      else linhas.push(l);
    }
    const out = []; let c = null;
    for (const l of linhas) {
      if (/^BEGIN:VCARD/i.test(l)) { c = { nome: '', apelido: '', tels: [] }; continue; }
      if (/^END:VCARD/i.test(l)) { if (c && c.nome && c.tels.length) out.push(c); c = null; continue; }
      if (!c) continue;
      const i = l.indexOf(':'); if (i < 0) continue;
      const cab = l.slice(0, i), val = l.slice(i + 1);
      const [prop, ...params] = cab.split(';');
      const P = prop.replace(/^item\d+\./i, '').toUpperCase();
      const qp = params.some(x => /QUOTED-PRINTABLE/i.test(x));
      const dec = (v) => (qp ? decodeQP(v) : v).replace(/\\([,;\\])/g, '$1').replace(/\\n/gi, ' ').trim();
      if (P === 'FN') c.nome = dec(val);
      else if (P === 'N' && !c.nome) { const [fam, giv, mid] = val.split(/(?<!\\);/).map(dec); c.nome = [giv, mid, fam].filter(Boolean).join(' '); }
      else if (P === 'NICKNAME') c.apelido = dec(val);
      else if (P === 'TEL') { const tel = dec(val).replace(/^tel:/i, ''); if (tel) c.tels.push({ tel, tipo: params.join(';').toLowerCase() }); }
    }
    return out;
  };
  function lerCsvLinhas(txt) {
    const rows = []; let row = [], cel = '', q = false;
    for (let i = 0; i < txt.length; i++) {
      const ch = txt[i];
      if (q) { if (ch === '"') { if (txt[i + 1] === '"') { cel += '"'; i++; } else q = false; } else cel += ch; continue; }
      if (ch === '"') q = true;
      else if (ch === ',' || ch === ';' && !txt.slice(0, 400).includes(',')) { row.push(cel); cel = ''; }
      else if (ch === '\n' || ch === '\r') { if (ch === '\r' && txt[i + 1] === '\n') i++; row.push(cel); rows.push(row); row = []; cel = ''; }
      else cel += ch;
    }
    if (cel || row.length) { row.push(cel); rows.push(row); }
    return rows.filter(r => r.some(x => x.trim()));
  }
  E.lerCsv = (txt) => {
    const rows = lerCsvLinhas(String(txt).replace(/^\uFEFF/, '')); if (rows.length < 2) return [];
    const h = rows[0].map(x => x.trim().toLowerCase());
    const col = (re) => h.findIndex(x => re.test(x));
    const cNome = col(/^(name|nome|display name|nome de exibição|full name|nome completo)$/);
    const cPartes = [col(/^(first name|given name|primeiro nome|nome próprio)$/), col(/^(middle name|additional name|nome do meio)$/), col(/^(last name|family name|sobrenome)$/)].filter(i => i >= 0);
    const cApel = col(/^(nickname|apelido)$/);
    const cTels = h.map((x, i) => [x, i]).filter(([x]) => /(phone|telefone|celular|mobile)/.test(x) && !/(label|type|tipo|rótulo)/.test(x)).map(([, i]) => i);
    const out = [];
    for (const r of rows.slice(1)) {
      const nome = (cNome >= 0 && r[cNome] && r[cNome].trim()) || cPartes.map(i => r[i] || '').join(' ').replace(/\s+/g, ' ').trim();
      const tels = [];
      for (const i of cTels) for (const tel of String(r[i] || '').split(':::')) if (tel.trim()) tels.push({ tel: tel.trim(), tipo: h[i] });
      if (nome && tels.length) out.push({ nome, apelido: cApel >= 0 ? (r[cApel] || '').trim() : '', tels });
    }
    return out;
  };
  // número em formato internacional, só dígitos (Brasil por padrão)
  E.digitosTel = (tel) => { const d = E.telWhats(tel); return d; };
  E.formatarTel = (tel) => {
    const d = E.telWhats(tel); if (!d) return String(tel || '').trim();
    if (d.startsWith('55') && (d.length === 12 || d.length === 13)) { const dd = d.slice(2, 4), n = d.slice(4); return `+55 ${dd} ${n.slice(0, n.length - 4)}-${n.slice(-4)}`; }
    return '+' + d;
  };
  const celularBR = (d) => /^55\d{2}9\d{8}$/.test(d);
  function provavelmenteVivo(p) {
    if (AF.isDeceased(p)) return false;
    const a = AF.birthYear(p); return !a || a > AF.todayParts().y - 100;
  }
  // tokens prontos (contato: c.ct, c.ap; pessoa: x.giv, x.sur, x.nick, x.conhecidos)
  function pontuar(c, x) {
    const { ct, ap } = c, { giv, nick } = x;
    if (!ct.length && !ap.length) return 0;
    if (!giv.length) return 0;
    const prim = ct[0] || ap[0];
    const nomeBate = prim === giv[0] || (nick.length && (nick.join(' ') === ct.join(' ') || nick[0] === prim)) || (ap.length && (ap[0] === giv[0] || (nick.length && ap.join(' ') === nick.join(' '))));
    if (!nomeBate) return 0;
    const resto = ct.slice(1);
    const conhecidos = x.conhecidos;
    const bate = resto.filter(w => conhecidos.has(w)).length;
    const estranhos = resto.filter(w => !conhecidos.has(w) && w.length > 2).length;
    if (estranhos && !bate) return 0;
    if (bate >= 2) return 3;
    if (bate === 1) return estranhos ? 1 : 2;
    return 1;   // só o primeiro nome ou o apelido
  }
  E.casarContatos = (contatos) => {
    const t = T(); const raiz = E.remetente() || t.meta.root;
    // índice pelo primeiro nome e pelo apelido: cada contato só é comparado com quem tem o mesmo nome
    const indice = new Map();
    for (const p of Object.values(t.people)) {
      if (p.resumo || !provavelmenteVivo(p)) continue;
      const giv = toks(p.given); if (!giv.length) continue;
      const sur = toks([p.surname, p.married].filter(Boolean).join(' ')), nick = toks(p.nick);
      const x = { p, giv, nick, conhecidos: new Set(giv.concat(sur)) };
      for (const k of new Set([giv[0], nick[0]].filter(Boolean))) { if (!indice.has(k)) indice.set(k, []); indice.get(k).push(x); }
    }
    const porPessoa = new Map(); const porContato = new Map();
    contatos.forEach((c, ci) => {
      const cc = { ct: toks(c.nome).filter(w => !TRATAMENTO.has(w)), ap: toks(c.apelido) };
      const cand = new Set([].concat(indice.get(cc.ct[0]) || [], indice.get(cc.ap[0]) || []));
      for (const x of cand) {
        const sc = pontuar(cc, x); if (!sc) continue;
        const p = x.p;
        if (!porPessoa.has(p.id)) porPessoa.set(p.id, []);
        porPessoa.get(p.id).push({ ci, sc });
        porContato.set(ci, (porContato.get(ci) || 0) + 1);
      }
    });
    const out = [];
    for (const [pid, cs] of porPessoa) {
      cs.sort((a, b) => b.sc - a.sc);
      const top = cs.filter(x => x.sc === cs[0].sc);
      if (cs[0].sc < 2 && top.length > 2) continue;     // primeiro nome que aparece em muitos contatos: não adianta sugerir
      const p = t.people[pid];
      const ja = new Set((p.phones || []).map(E.telWhats).filter(Boolean));
      for (const { ci, sc } of top.slice(0, 3)) {
        const c = contatos[ci];
        const tels = c.tels.map(x => ({ ...x, d: E.telWhats(x.tel) })).filter(x => x.d);
        if (!tels.length) continue;
        tels.sort((a, b) => (celularBR(b.d) ? 1 : 0) - (celularBR(a.d) ? 1 : 0) || (/cell|mobile|celular/.test(b.tipo) ? 1 : 0) - (/cell|mobile|celular/.test(a.tipo) ? 1 : 0));
        const novos = tels.filter(x => !ja.has(x.d));
        const ambiguo = top.length > 1 || (porContato.get(ci) || 0) > 1;
        const r = raiz && raiz !== pid ? AF.relationship(t, raiz, pid) : null;
        out.push({ pid, ci, sc, contato: c.nome + (c.apelido ? ' (' + c.apelido + ')' : ''), tels, novos, jaTem: !novos.length, ambiguo, rel: r && r.kind !== 'nenhum' && r.kind !== 'caminho' ? r.label : '',
          dist: r && r.path ? r.path.length : 99 });
      }
    }
    out.sort((a, b) => (b.sc >= 2 && !b.ambiguo) - (a.sc >= 2 && !a.ambiguo) || a.dist - b.dist || AF.fullName(t.people[a.pid]).localeCompare(AF.fullName(t.people[b.pid])));
    return out;
  };
  E.importarTelefones = async () => {
    if (!N.ehAdmin() || !podeEditar()) { A.toast('Só administradores que editam a árvore podem importar telefones.'); return; }
    const picker = 'contacts' in navigator && navigator.contacts && typeof navigator.contacts.select === 'function';
    const v = await A.modal(`<h2>Telefones dos contatos do celular</h2>
      <p>O WhatsApp não deixa outros programas lerem os contatos dele. Mas os contatos do WhatsApp são os mesmos da agenda do seu celular: exporte a agenda e o programa encontra quem é da árvore. Você confere tudo antes de guardar.</p>
      ${picker ? '<div class="row"><button class="btn pri" data-act="picker">Escolher contatos do celular</button></div>' : ''}
      <label class="file ft"><span>Arquivo de contatos (.vcf ou .csv)</span><input type="file" id="tcArq" accept=".vcf,.vcard,.csv,text/vcard,text/x-vcard,text/csv"><span class="fn">Escolher arquivo…</span></label>
      <details class="alt"><summary>Como exportar a agenda</summary><ol class="steps">
        <li><b>iPhone:</b> no app Contatos, toque em <b>Listas</b> (no alto, à esquerda), toque e segure <b>Todos os Contatos</b> › <b>Exportar</b> e salve o arquivo. Depois escolha esse arquivo aqui.</li>
        <li><b>Android ou Google:</b> em contacts.google.com, <b>Exportar</b> › vCard ou CSV do Google. No celular Android, o botão "Escolher contatos do celular" também funciona.</li>
        <li><b>iCloud:</b> em icloud.com › Contatos, selecione todos › <b>Exportar vCard</b>.</li></ol></details>
      <p class="muted"><small>O arquivo é lido aqui mesmo, no seu aparelho, e não é enviado para lugar nenhum. Só os telefones que você confirmar ficam na árvore, visíveis só para administradores.</small></p>
      <p class="amsg err" id="tcMsg"></p>
      <div class="row end"><button class="btn" data-close="">Cancelar</button></div>`, {
      onMount(box, close) {
        $('#tcArq', box).addEventListener('change', async (e) => {
          const f = e.target.files[0]; if (!f) return;
          const txt = await f.text();
          const lista = /BEGIN:VCARD/i.test(txt) ? E.lerVcf(txt) : E.lerCsv(txt);
          if (!lista.length) { $('#tcMsg', box).textContent = 'Não encontrei contatos com telefone neste arquivo. Ele precisa ser .vcf (vCard) ou .csv.'; return; }
          close({ lista });
        });
        box.addEventListener('click', async (e) => {
          if (!e.target.closest('[data-act="picker"]')) return;
          try {
            const sel = await navigator.contacts.select(['name', 'tel'], { multiple: true });
            const lista = (sel || []).map(c => ({ nome: (c.name || [])[0] || '', apelido: '', tels: (c.tel || []).map(tel => ({ tel, tipo: '' })) })).filter(c => c.nome && c.tels.length);
            if (lista.length) close({ lista });
          } catch (er) { $('#tcMsg', box).textContent = 'Não foi possível abrir os contatos: ' + (er.message || er); }
        });
      }
    });
    if (!v || !v.lista) return;
    await E.revisarTelefones(v.lista);
  };
  E.revisarTelefones = async (lista) => {
    const t = T();
    const achados = E.casarContatos(lista);
    const bons = achados.filter(a => !a.jaTem && a.sc >= 2 && !a.ambiguo);
    const talvez = achados.filter(a => !a.jaTem && !(a.sc >= 2 && !a.ambiguo));
    const jaTem = new Set(achados.filter(a => a.jaTem).map(a => a.pid)).size;
    const linha = (a, i, marcado) => `<tr><td><input type="checkbox" data-i="${i}"${marcado ? ' checked' : ''} aria-label="Guardar"></td>
      <td><b>${esc(AF.fullName(t.people[a.pid]))}</b><br><small class="muted">${esc([AF.lifespan(t.people[a.pid]), a.rel].filter(Boolean).join(' · '))}</small></td>
      <td>${esc(a.contato)}</td>
      <td><select data-tel="${i}">${a.novos.map((x, k) => `<option value="${k}">${esc(E.formatarTel(x.tel))}</option>`).join('')}</select>
        <a class="lnk" href="https://wa.me/${esc(a.novos[0].d)}" target="_blank" rel="noopener" data-wa="${i}">testar no WhatsApp</a></td></tr>`;
    const todos = bons.concat(talvez);
    if (!todos.length) {
      await A.modal(`<h2>Nenhum telefone novo</h2><p>Li ${lista.length} contatos.${jaTem ? ` ${jaTem} pessoas da árvore já estavam com o telefone guardado.` : ''} Não encontrei outras pessoas da árvore com o mesmo nome.</p><div class="row end"><button class="btn pri" data-close="">Fechar</button></div>`);
      return;
    }
    const v = await A.modal(`<h2>Quem da árvore está nos seus contatos</h2>
      <p class="muted">${lista.length} contatos lidos · ${bons.length} com nome e sobrenome iguais${talvez.length ? ` · ${talvez.length} talvez` : ''}${jaTem ? ` · ${jaTem} já tinham o telefone` : ''}. Confira antes de guardar: "testar no WhatsApp" abre a conversa com o número, e o WhatsApp avisa se ele não tem conta.</p>
      <div class="tblwrap"><table class="tbl tels"><thead><tr><th></th><th>Na árvore</th><th>Nos contatos</th><th>Telefone</th></tr></thead><tbody>
        ${bons.length ? bons.map((a, i) => linha(a, i, true)).join('') : ''}
        ${talvez.length ? `<tr><td colspan="4" class="sub">Talvez (só o primeiro nome ou mais de uma pessoa possível): marque só se tiver certeza</td></tr>` + talvez.map((a, j) => linha(a, bons.length + j, false)).join('') : ''}
      </tbody></table></div>
      <div class="row end"><button class="btn" data-close="">Cancelar</button><button class="btn pri" data-act="ok">Guardar os marcados</button></div>`, {
      wide: true,
      onMount(box, close) {
        box.addEventListener('change', (e) => {
          const s = e.target.closest('[data-tel]'); if (!s) return;
          const i = +s.dataset.tel; const a = todos[i]; const w = box.querySelector(`[data-wa="${i}"]`);
          if (w) w.href = 'https://wa.me/' + a.novos[+s.value].d;
        });
        box.addEventListener('click', (e) => {
          if (!e.target.closest('[data-act="ok"]')) return;
          const escolhidos = Array.from(box.querySelectorAll('input[data-i]:checked')).map(c => { const i = +c.dataset.i; return { a: todos[i], k: +box.querySelector(`[data-tel="${i}"]`).value }; });
          close({ escolhidos });
        });
      }
    });
    if (!v || !v.escolhidos || !v.escolhidos.length) return;
    const porPessoa = new Map();
    for (const { a, k } of v.escolhidos) { if (!porPessoa.has(a.pid)) porPessoa.set(a.pid, []); porPessoa.get(a.pid).push(E.formatarTel(a.novos[k].tel)); }
    const b = A.batch('Telefones importados dos contatos');
    for (const [pid, novos] of porPessoa) {
      const p = t.people[pid]; const ja = new Set((p.phones || []).map(E.telWhats));
      const add = novos.filter(x => !ja.has(E.telWhats(x)));
      if (add.length) AF.updatePerson(b, pid, { phones: (p.phones || []).concat(add) });
    }
    A.commit(b);
    A.toast(`${porPessoa.size} ${porPessoa.size === 1 ? 'telefone guardado' : 'telefones guardados'}. Só administradores veem.`);
  };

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
