/* Albero di Famiglia — administração (só o dono): aprovações, acessos, lixeira e histórico */
(() => {
  'use strict';
  const AF = window.AF, A = window.AFA, S = A.S, $ = A.$, esc = A.esc;
  const N = A.nuvem;
  const T = () => S.tree;
  const quando = (s) => s ? new Date(s).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
  const nomeDe = (id, fallback) => (T().people[id] ? AF.fullName(T().people[id]) : (fallback || id || '—'));
  const ABAS = [['aprovacoes', 'Aprovações'], ['acessos', 'Pessoas com acesso'], ['telefones', 'Telefones'], ['lixeira', 'Lixeira'], ['historico', 'Histórico']];
  let dados = {};
  let carregando = false;

  async function buscar(aba) {
    carregando = true;
    try {
      if (aba === 'aprovacoes') {
        const [acessos, sugestoes] = await Promise.all([N.rpc('listar_acessos'), N.rpc('listar_sugestoes')]);
        dados.acessos = acessos; dados.sugestoes = sugestoes;
        N.pend = { acessos: acessos.filter(a => a.status === 'pendente').length, sugestoes: sugestoes.filter(s => s.status === 'pendente').length };
        N.adminTab();
      } else if (aba === 'acessos') dados.acessos = await N.rpc('listar_acessos');
      else if (aba === 'lixeira') dados.lixeira = await N.rpc('listar_lixeira');
      else if (aba === 'historico') { dados.historico = await N.rpc('historico_lotes', { p_limite: 40, p_antes: null }); dados.histFim = dados.historico.length < 40; }
      dados.erro = null;
    } catch (e) { dados.erro = N.msgErro(e); }
    carregando = false;
  }

  A.views.admin = {
    mount(root) {
      root.innerHTML = `<div class="adm"><div class="seg tabs2" id="admTabs">${ABAS.map(([k, l]) => `<button data-adm="${k}">${l}</button>`).join('')}</div><div id="admBody"></div></div>`;
      root.onclick = (e) => clique(e);
      S.opts.adm = S.opts.adm || 'aprovacoes';
      if (!A.isDono()) { $('#admBody').innerHTML = '<p class="muted">Só o dono da árvore usa esta área.</p>'; return; }
      abrir(S.opts.adm);
    },
    refresh() { /* os dados desta tela vêm do servidor; ver abrir() */ }
  };
  async function abrir(aba) {
    S.opts.adm = aba;
    document.querySelectorAll('#admTabs [data-adm]').forEach(b => b.classList.toggle('on', b.dataset.adm === aba));
    const body = $('#admBody'); if (!body) return;
    body.innerHTML = '<div class="empty"><div class="spin" aria-hidden="true"></div><p>Carregando…</p></div>';
    await buscar(aba);
    desenhar();
  }
  function desenhar() {
    const body = $('#admBody'); if (!body) return;
    if (dados.erro) { body.innerHTML = `<p class="err">Não foi possível carregar: ${esc(dados.erro)}.</p><button class="btn" data-adm="${esc(S.opts.adm)}">Tentar de novo</button>`; return; }
    const aba = S.opts.adm;
    if (aba === 'aprovacoes') body.innerHTML = htmlAprovacoes();
    else if (aba === 'acessos') body.innerHTML = htmlAcessos();
    else if (aba === 'lixeira') body.innerHTML = htmlLixeira();
    else if (aba === 'telefones') body.innerHTML = htmlTelefones();
    else body.innerHTML = htmlHistorico();
    body.querySelectorAll('img[data-path]').forEach(img => {
      const u = N.fotoUrl({ path: img.dataset.path });
      if (u) img.src = u; else setTimeout(() => { const u2 = N.fotoUrl({ path: img.dataset.path }); if (u2) img.src = u2; }, 900);
    });
  }

  /* ------------------------------------------------ aprovações */
  function campoDiff(atual, prop) {
    const linhas = [];
    const sx = prop.sex || (atual || {}).sex;
    const LAB = { given: 'Prenome', surname: 'Sobrenome', nick: 'Apelido', married: A.rotuloCasada(sx), sex: 'Sexo', cid2: 'Segunda cidadania', deceased: A.falecidoTxt(sx), notes: 'Notas', emails: 'E-mails', phones: 'Telefones', events: 'Eventos' };
    const fmt = (k, v) => {
      if (k === 'events') return (v || []).map(e => AF.evLabel(e) + (e.date ? ' ' + AF.fmtDate(e.date) : '') + (e.place ? ' · ' + e.place : '') + (e.value ? ' · ' + e.value : '')).join('; ') || '—';
      if (Array.isArray(v)) return v.join(', ') || '—';
      if (typeof v === 'boolean') return v ? 'sim' : 'não';
      if (k === 'sex') return { M: 'masculino', F: 'feminino', U: 'não informado' }[v] || v || '—';
      return v == null || v === '' ? '—' : String(v);
    };
    for (const k of Object.keys(LAB)) {
      if (!(k in prop)) continue;
      const a = fmt(k, atual ? atual[k] : null), b = fmt(k, prop[k]);
      if (a !== b) linhas.push(`<tr><th>${LAB[k]}</th><td>${esc(a)}</td><td>${esc(b)}</td></tr>`);
    }
    return linhas.length ? `<table class="diff"><thead><tr><th></th><th>Hoje</th><th>Sugerido</th></tr></thead><tbody>${linhas.join('')}</tbody></table>` : '<p class="muted">Nada diferente do cadastro atual.</p>';
  }
  function htmlSugestao(s) {
    const pessoa = esc(nomeDe(s.pessoa_id, s.pessoa_nome));
    const autor = esc(s.autor_nome || '');
    const d = s.dados || {};
    let corpo = '', botoes = '';
    if (s.tipo === 'foto' && d.substitui) {
      const p = T().people[s.pessoa_id];
      const existe = p && [p.photo].concat(p.fotos || []).some(f => f && f.path === d.substitui);
      corpo = `<div class="sfoto"><img data-path="${esc(d.substitui)}" alt="Foto atual"><span class="seta" aria-hidden="true">→</span><img data-path="${esc(d.caminho || '')}" alt="Foto ajustada"><div><p><b>Ajuste de uma foto de ${pessoa}</b> enviado por ${autor}.</p>${existe ? '' : '<p class="muted">A foto original não está mais na pessoa; se aprovar, ela entra como foto nova.</p>'}</div></div>`;
      botoes = existe ? `<button class="btn pri sm" data-sg="foto-ajuste" data-id="${s.id}">Aprovar ajuste</button>` : `<button class="btn pri sm" data-sg="foto-galeria" data-id="${s.id}">Aprovar na galeria</button>`;
    } else if (s.tipo === 'foto') {
      const outras = (d.outras || []).filter(o => T().people[o]).map(o => esc(nomeDe(o))).join(', ');
      corpo = `<div class="sfoto"><img data-path="${esc(d.caminho || '')}" alt="Foto enviada"><div><p><b>Foto de ${pessoa}</b> enviada por ${autor}${d.principal ? ' — sugerida como <b>principal</b>' : ''}.</p>
        ${outras ? `<p>Também aparecem: ${outras}.</p>` : ''}${d.mensagem ? `<p class="quote">“${esc(d.mensagem)}”</p>` : ''}</div></div>`;
      botoes = `<button class="btn pri sm" data-sg="foto-principal" data-id="${s.id}">Aprovar como principal</button><button class="btn sm" data-sg="foto-galeria" data-id="${s.id}">Aprovar na galeria</button>`;
    } else if (s.tipo === 'exclusao') {
      corpo = `<p><b>${autor}</b> pede para excluir <button class="lnk" data-ver="${esc(s.pessoa_id)}">${pessoa}</button>.</p>${d.motivo ? `<p class="quote">“${esc(d.motivo)}”</p>` : ''}<p class="muted">Se aprovar, a pessoa vai para a lixeira e pode ser restaurada.</p>`;
      botoes = `<button class="btn danger sm" data-sg="excluir" data-id="${s.id}">Excluir (vai para a lixeira)</button>`;
    } else if (s.tipo === 'documento') {
      const X = A.ext;
      corpo = `<p><b>${autor}</b> enviou um documento de <button class="lnk" data-ver="${esc(s.pessoa_id)}">${pessoa}</button>: <b>${esc((X && X.TIPO_DOC[d.tipo]) || 'Documento')}</b>${d.nome ? ' — ' + esc(d.nome) : ''}.</p>
        <p><button class="btn sm" data-sgver="${s.id}">Ver o documento</button></p>`;
      botoes = `<button class="btn pri sm" data-sg="documento" data-id="${s.id}">Aprovar documento</button>`;
    } else if (s.tipo === 'historia') {
      corpo = `<p><b>${autor}</b> escreveu uma lembrança de <button class="lnk" data-ver="${esc(s.pessoa_id)}">${pessoa}</button>:</p><blockquote class="hist"><div>${A.linkify(d.texto || '').replace(/\n/g, '<br>')}</div></blockquote>`;
      botoes = `<button class="btn pri sm" data-sg="historia" data-id="${s.id}">Aprovar lembrança</button>`;
    } else if (s.tipo === 'rostos') {
      const X = A.ext;
      corpo = `<p><b>${autor}</b> marcou quem está numa foto de <button class="lnk" data-ver="${esc(s.pessoa_id)}">${pessoa}</button>:</p>
        <div class="fr sm"><img data-path="${esc(d.caminho || '')}" alt="">${(d.rostos || []).map((r, k) => `<span class="fm" style="left:${(+r.x * 100).toFixed(2)}%;top:${(+r.y * 100).toFixed(2)}%">${k + 1}</span>`).join('')}</div>
        ${X ? X.listaRostos(d.rostos || [], false) : ''}`;
      botoes = `<button class="btn pri sm" data-sg="rostos" data-id="${s.id}">Aprovar marcações</button>`;
    } else if (s.tipo === 'edicao') {
      corpo = `<p><b>${autor}</b> sugere correções no próprio cadastro (<button class="lnk" data-ver="${esc(s.pessoa_id)}">${pessoa}</button>):</p>${campoDiff(T().people[s.pessoa_id], d.pessoa || {})}`;
      botoes = `<button class="btn pri sm" data-sg="editar" data-id="${s.id}">Aprovar correções</button>`;
    }
    return `<li class="aitem"><div class="ahead"><span class="badge">${esc(N.TIPO[s.tipo] || s.tipo)}</span><small class="muted">${quando(s.criado_em)}</small></div>${corpo}
      <div class="row wrap">${botoes}<button class="btn ghost sm" data-sg="recusar" data-id="${s.id}">Recusar</button></div></li>`;
  }
  function htmlAprovacoes() {
    const ped = (dados.acessos || []).filter(a => a.status === 'pendente');
    const sug = (dados.sugestoes || []).filter(s => s.status === 'pendente');
    const fechadas = (dados.sugestoes || []).filter(s => s.status !== 'pendente').slice(0, 15);
    if (!ped.length && !sug.length) return `<p class="ok-msg">Nada esperando aprovação.</p>${fechadas.length ? htmlFechadas(fechadas) : ''}`;
    return `${ped.length ? `<h3>Pedidos de acesso <small>${ped.length}</small></h3><ul class="alist">${ped.map(a => `<li class="aitem"><div class="ahead"><b>${esc(a.nome || '(sem nome)')}</b><small class="muted">${esc(a.email || '')} · ${quando(a.criado_em)}</small></div>
        ${a.mensagem ? `<p class="quote">“${esc(a.mensagem)}”</p>` : ''}
        <div class="row wrap"><button class="btn pri sm" data-ac="aprovar" data-u="${esc(a.user_id)}">Liberar acesso…</button><button class="btn ghost sm" data-ac="recusar" data-u="${esc(a.user_id)}">Recusar</button></div></li>`).join('')}</ul>` : ''}
      ${sug.length ? `<h3>Fotos, documentos, lembranças e correções <small>${sug.length}</small></h3><ul class="alist">${sug.map(htmlSugestao).join('')}</ul>` : ''}
      ${fechadas.length ? htmlFechadas(fechadas) : ''}`;
  }
  function htmlFechadas(lista) {
    return `<details class="fech"><summary>Decididas recentemente</summary><ul class="slist">${lista.map(s => `<li>${esc(N.TIPO[s.tipo] || s.tipo)} · ${esc(nomeDe(s.pessoa_id, s.pessoa_nome))} · ${esc(s.autor_nome || '')} <span class="badge ${esc(s.status)}">${esc(N.STATUS[s.status] || s.status)}</span> <small class="muted">${quando(s.decidido_em)}</small></li>`).join('')}</ul></details>`;
  }

  /* ------------------------------------------------ acessos */
  function htmlAcessos() {
    const lista = (dados.acessos || []).filter(a => !a.dono);
    const convite = '<div class="row wrap"><button class="btn pri sm" data-cv="1">Convidar parente pelo WhatsApp</button></div>';
    if (!lista.length) return convite + '<p class="muted">Ninguém pediu acesso ainda. Mande o endereço do site para a família: cada um cria a conta e pede acesso.</p>';
    const ST = { pendente: 'aguardando', aprovado: 'liberado', recusado: 'recusado', bloqueado: 'suspenso' };
    return convite + `<table class="tbl acc"><thead><tr><th>Pessoa</th><th>Situação</th><th>Na árvore</th><th>Permissões</th><th></th></tr></thead><tbody>
      ${lista.map(a => `<tr><td><b>${esc(a.nome || '(sem nome)')}</b><br><small class="muted">${esc(a.email || '')}</small></td>
        <td><span class="badge ${esc(a.status)}">${esc(ST[a.status] || a.status)}</span>${a.status === 'aprovado' ? '<br><small>' + esc(N.NIVEL[a.nivel] || '') + '</small>' : ''}</td>
        <td>${a.pessoa_id ? `<button class="lnk" data-ver="${esc(a.pessoa_id)}">${esc(nomeDe(a.pessoa_id, a.pessoa_nome))}</button>` : '<small class="muted">não ligada</small>'}</td>
        <td><small>${a.administrador ? '<b>administrador</b> · ' : ''}${a.ver_contatos ? 'vê contatos' : 'sem contatos'} · ${a.enviar_fotos ? 'envia fotos' : 'sem fotos'}</small></td>
        <td class="row wrap"><button class="btn sm" data-ac="aprovar" data-u="${esc(a.user_id)}">${a.status === 'aprovado' ? 'Alterar…' : 'Liberar…'}</button>
          ${a.status === 'aprovado' ? `<button class="btn ghost sm danger" data-ac="bloquear" data-u="${esc(a.user_id)}">Suspender</button>` : ''}</td></tr>`).join('')}</tbody></table>`;
  }
  async function dialogoAcesso(a) {
    const est = { nivel: a.nivel || 'linha', pessoa: a.pessoa_id || null, contatos: !!a.ver_contatos, fotos: a.status === 'aprovado' ? !!a.enviar_fotos : true, admin: !!a.administrador };
    for (;;) {
      const v = await A.modal(`<h2>Acesso de ${esc(a.nome || a.email)}</h2><p class="muted">${esc(a.email || '')}${a.mensagem ? ' — “' + esc(a.mensagem) + '”' : ''}</p>
        <fieldset class="seg vlist"><legend>O que esta pessoa pode ver e fazer</legend>
          <label><input type="radio" name="acNv" value="linha"${est.nivel === 'linha' ? ' checked' : ''}> <span><b>Linha direta</b> — ascendentes e descendentes da pessoa ligada; cônjuges só com o nome</span></label>
          <label><input type="radio" name="acNv" value="tudo"${est.nivel === 'tudo' ? ' checked' : ''}> <span><b>Ver tudo</b> — a árvore inteira, sem editar</span></label>
          <label><input type="radio" name="acNv" value="editor"${est.nivel === 'editor' ? ' checked' : ''}> <span><b>Editor</b> — edita; exclusões e fotos passam por você</span></label></fieldset>
        <p>Quem é na árvore: <b>${est.pessoa ? esc(nomeDe(est.pessoa)) : '—'}</b> <button class="btn sm ghost" data-act="pick">${est.pessoa ? 'Trocar' : 'Escolher'}</button></p>
        <label class="chk"><input type="checkbox" id="acCont"${est.contatos ? ' checked' : ''}> Ver e-mails, documentos e registros de pessoas vivas</label>
        <label class="chk"><input type="checkbox" id="acFot"${est.fotos ? ' checked' : ''}> Pode enviar fotos e documentos (para sua aprovação)</label>
        <label class="chk"><input type="checkbox" id="acAdm"${est.admin ? ' checked' : ''}> <span><b>Administrador</b> — vê e edita os telefones da família</span></label>
        <p id="acMsg" class="amsg err"></p>
        <div class="row end"><button class="btn" data-close="">Cancelar</button><button class="btn pri" data-act="ok">${a.status === 'aprovado' ? 'Salvar' : 'Liberar acesso'}</button></div>`, {
        onMount(box, close) {
          const ler = () => { const r = box.querySelector('input[name="acNv"]:checked'); est.nivel = r ? r.value : est.nivel; est.contatos = $('#acCont', box).checked; est.fotos = $('#acFot', box).checked; est.admin = $('#acAdm', box).checked; };
          box.addEventListener('click', (e) => {
            if (e.target.closest('[data-act="pick"]')) { ler(); close('pick'); }
            if (e.target.closest('[data-act="ok"]')) { ler(); if (est.nivel === 'linha' && !est.pessoa) { $('#acMsg', box).textContent = 'Para “Linha direta”, escolha quem é esta pessoa na árvore.'; return; } close('ok'); }
          });
        }
      });
      if (v === 'pick') {
        const sug = a.nome ? AF.search(T(), A.index(), a.nome).slice(0, 4).map(r => r.id) : [];
        const id = await A.pickPerson('Quem é ' + (a.nome || 'esta pessoa') + ' na árvore?', { suggest: sug });
        if (id && T().people[id] && !T().people[id].resumo) est.pessoa = id;
        continue;
      }
      if (v !== 'ok') return false;
      try {
        await N.rpc('decidir_acesso', { p_user: a.user_id, p_status: 'aprovado', p_nivel: est.nivel, p_pessoa: est.pessoa, p_contatos: est.contatos, p_fotos: est.fotos, p_admin: est.admin });
        A.toast('Acesso liberado para ' + (a.nome || a.email) + '.');
        if (a.status !== 'aprovado' && A.ext) await A.ext.avisarLiberado(a, est.pessoa);
        return true;
      } catch (e) { A.toast('Não foi possível salvar: ' + N.msgErro(e), 'err'); return false; }
    }
  }

  /* ------------------------------------------------ telefones (só administradores veem) */
  function htmlTelefones() {
    const t = T(); const raiz = t.meta.root;
    const vivos = Object.values(t.people).filter(p => !p.resumo && p.given && !AF.isDeceased(p) && (!AF.birthYear(p) || AF.birthYear(p) > AF.todayParts().y - 100));
    const com = vivos.filter(p => (p.phones || []).length);
    const sem = vivos.filter(p => !(p.phones || []).length && p.id !== raiz).map(p => {
      const r = raiz ? AF.relationship(t, raiz, p.id) : null;
      const ok = r && r.kind !== 'caminho' && r.kind !== 'nenhum';
      return { p, r: ok ? r : null, d: ok && r.path ? r.path.length + (r.kind === 'afinidade' ? 1 : 0) : 99 };
    }).sort((a, b) => a.d - b.d || AF.fullName(a.p).localeCompare(AF.fullName(b.p))).slice(0, 60);
    const errados = telefonesErrados();
    return `${errados.length ? `<section class="panel aviso-tel"><h3>${errados.length} ${errados.length === 1 ? 'telefone parece estar' : 'telefones parecem estar'} com o começo errado</h3>
        <p class="muted">Eles ficaram com o código da operadora (como 015 ou +15) no lugar do código do Brasil, +55. Confira e corrija.</p>
        <div class="tblwrap"><table class="tbl"><thead><tr><th></th><th>Pessoa</th><th>Como está</th><th>Como fica</th></tr></thead><tbody>
        ${errados.map((x, i) => `<tr><td><input type="checkbox" data-te="${i}" checked aria-label="Corrigir"></td><td>${esc(AF.fullName(x.p))}</td><td><s>${esc(x.tel)}</s></td><td><b>${esc(x.novo)}</b></td></tr>`).join('')}
        </tbody></table></div><div class="row"><button class="btn pri" data-tf="corrigir">Corrigir os marcados</button></div></section>` : ''}
      <p class="muted">Os telefones ficam guardados só para você e para quem você marcar como <b>administrador</b> em "Pessoas com acesso". Eles servem para os parabéns pelo WhatsApp.</p>
      <p><b>${com.length}</b> de ${vivos.length} pessoas vivas têm telefone na árvore.</p>
      <div class="row wrap"><button class="btn pri" data-tf="importar">Buscar nos contatos do celular</button></div>
      ${sem.length ? `<h3>Parentes mais próximos ainda sem telefone</h3><ul class="alist">${sem.map(({ p, r }) => `<li class="aitem"><div class="ahead"><b>${esc(AF.fullName(p))}</b><small class="muted">${esc([AF.lifespan(p), r ? r.label : ''].filter(Boolean).join(' · '))}</small></div>
        <div class="row"><button class="btn sm" data-tf="add" data-p="${esc(p.id)}">+ Telefone</button></div></li>`).join('')}</ul>` : ''}`;
  }
  function telefonesErrados() {
    const out = [];
    for (const p of Object.values(T().people)) (p.phones || []).forEach((tel, k) => { const novo = A.ext.corrigirTel(tel); if (novo) out.push({ p, k, tel, novo }); });
    return out;
  }
  function corrigirTelefones() {
    const lista = telefonesErrados();
    const marcados = new Set(Array.from(document.querySelectorAll('[data-te]:checked')).map(c => +c.dataset.te));
    const b = A.batch('Correção do código +55 nos telefones');
    const porPessoa = new Map();
    lista.forEach((x, i) => { if (!marcados.has(i)) return; if (!porPessoa.has(x.p.id)) porPessoa.set(x.p.id, (x.p.phones || []).slice()); porPessoa.get(x.p.id)[x.k] = x.novo; });
    for (const [id, phones] of porPessoa) AF.updatePerson(b, id, { phones: Array.from(new Set(phones)) });
    if (!porPessoa.size) return;
    A.commit(b);
    A.toast(`${marcados.size} ${marcados.size === 1 ? 'telefone corrigido' : 'telefones corrigidos'}.`, null, { rotulo: 'Desfazer', fn: A.undo });
    desenhar();
  }
  async function addTelefone(id) {
    const p = T().people[id]; if (!p) return;
    const v = await A.modal(`<h2>Telefone de ${esc(AF.fullName(p))}</h2>
      <label>Celular com DDD<input id="tfNum" inputmode="tel" placeholder="(24) 99999-1234" autocomplete="off"></label>
      <p class="amsg err" id="tfMsg"></p>
      <div class="row end"><button class="btn" data-close="">Cancelar</button><button class="btn pri" data-act="ok">Guardar</button></div>`, {
      onMount(box, close) {
        const ok = () => { const n = $('#tfNum', box).value.trim(); if (!A.ext.telWhats(n)) { $('#tfMsg', box).textContent = 'Confira o número: precisa do DDD.'; return; } close(n); };
        box.addEventListener('click', (e) => { if (e.target.closest('[data-act="ok"]')) ok(); });
        $('#tfNum', box).addEventListener('keydown', (e) => { if (e.key === 'Enter') ok(); });
        setTimeout(() => $('#tfNum', box).focus(), 50);
      }
    });
    if (!v) return;
    const b = A.batch('Telefone de ' + A.name(id));
    AF.updatePerson(b, id, { phones: (p.phones || []).concat([A.ext.formatarTel(v)]) });
    A.commit(b);
    A.toast('Telefone guardado.');
    desenhar();
  }

  /* ------------------------------------------------ refazer o que foi desfeito por engano */
  // o "desfazer" grava um lote novo ("Desfazer: ..."); refazer é desfazer esse lote
  function loteDoDesfazer(h) {
    return (dados.historico || []).find(x => !x.desfeito && x.descricao === String('Desfazer: ' + (h.descricao || '')).slice(0, 200) && x.quando >= h.quando) || null;
  }
  async function refazerLote(lote, descricao) {
    if (!lote) return;
    try { await N.enviar(); await N.rpc('desfazer_lote', { p_lote: lote }); await N.recarregar(); A.toast('Refeito: ' + (descricao || 'alteração') + '.'); }
    catch (err) {
      if (/alterado_depois/.test(String(err && err.message))) A.toast('Não dá para refazer: alguém mexeu nos mesmos registros depois.', 'err');
      else A.toast('Não deu certo: ' + N.msgErro(err), 'err');
    }
    if (S.view === 'admin' && S.opts.adm === 'historico') abrir('historico');
  }

  /* ------------------------------------------------ lixeira */
  function htmlLixeira() {
    const l = dados.lixeira || [];
    if (!l.length) return '<p class="muted">A lixeira está vazia.</p>';
    return `<p class="muted">Pessoas excluídas ficam aqui até você restaurar ou excluir de vez. As fotos delas também ficam guardadas.</p>
      <ul class="alist">${l.map(x => `<li class="aitem"><div class="ahead"><b>${esc(x.nome || x.pessoa_id)}</b><small class="muted">excluída em ${quando(x.apagado_em)} por ${esc(x.apagado_por || '')}${x.pedido_por ? ' · pedido de ' + esc(x.pedido_por) : ''}</small></div>
        <div class="row wrap"><button class="btn pri sm" data-lx="restaurar" data-id="${x.id}">Restaurar</button><button class="btn ghost sm danger" data-lx="apagar" data-id="${x.id}">Excluir de vez</button></div></li>`).join('')}</ul>
      <div class="row end"><button class="btn ghost danger sm" data-lx="esvaziar">Esvaziar a lixeira</button></div>`;
  }
  async function apagarDeVez(ids) {
    const caminhos = [];
    for (const id of ids) {
      try {
        const r = await N.rpc('ler_lixeira', { p_id: id });
        const p = r && r.snapshot && r.snapshot.pessoa;
        if (p) for (const f of [p.photo].concat(p.fotos || [])) if (f && f.path) caminhos.push(f.path);
      } catch (e) { /* segue */ }
    }
    if (caminhos.length) { try { await N.sb.storage.from('fotos').remove(caminhos); } catch (e) { /* fotos ficam; sem problema */ } }
    await N.rpc('apagar_da_lixeira', { p_ids: ids });
  }

  /* ------------------------------------------------ histórico */
  function resumoRegs(h) {
    const pes = h.registros.filter(r => r.t === 'pessoas');
    const outros = h.registros.length - pes.length;
    const nomes = pes.slice(0, 4).map(r => (r.a === 'novo' ? '+ ' : r.a === 'apagado' ? '− ' : '') + (r.nome || r.r)).join(', ');
    return esc(nomes + (pes.length > 4 ? ` e mais ${pes.length - 4}` : '')) + (outros ? ` <small class="muted">(${outros} ${outros === 1 ? 'outro registro' : 'outros registros'})</small>` : '');
  }
  function htmlHistorico() {
    const l = dados.historico || [];
    if (!l.length) return '<p class="muted">Nenhuma alteração registrada ainda.</p>';
    return `<p class="muted">Tudo o que foi gravado na árvore, de quem e quando. “Desfazer” volta a alteração inteira, se ninguém mexeu nos mesmos registros depois.</p>
      <ul class="hlist">${l.map(h => `<li class="${h.desfeito ? 'desf' : ''}"><div class="ahead"><b>${esc(h.descricao || 'Alteração')}</b><small class="muted">${quando(h.quando)} · ${esc(h.quem || '')}</small></div>
        <div>${resumoRegs(h)}</div>
        <div class="row wrap">${h.desfeito ? `<span class="badge">desfeito</span>${loteDoDesfazer(h) ? `<button class="btn sm" data-hs="refazer" data-l="${esc(h.lote)}">Refazer</button>` : ''}` : `<button class="btn sm" data-hs="desfazer" data-l="${esc(h.lote)}">Desfazer</button>`}<button class="btn ghost sm" data-hs="ver" data-l="${esc(h.lote)}">Detalhes</button></div></li>`).join('')}</ul>
      ${dados.histFim ? '' : '<div class="row center"><button class="btn" data-hs="mais">Carregar mais</button></div>'}`;
  }
  async function detalhesLote(lote) {
    let regs = [];
    try { regs = await N.rpc('historico_lote', { p_lote: lote }); } catch (e) { A.toast('Não foi possível abrir: ' + N.msgErro(e), 'err'); return; }
    const TAB = { pessoas: 'Pessoa', familias: 'União', fontes: 'Fonte', privado: 'Contatos', meta: 'Configuração' };
    const linha = (r) => {
      const a = r.antes || {}, d = r.depois || {};
      const nome = r.t === 'pessoas' ? AF.fullName(r.depois || r.antes || {}) : r.t === 'familias' ? [d.husb || a.husb, d.wife || a.wife].filter(Boolean).map(x => nomeDe(x)).join(' e ') : r.r;
      let o;
      if (!r.antes) o = 'criado';
      else if (!r.depois) o = 'apagado';
      else {
        const chaves = Array.from(new Set(Object.keys(a).concat(Object.keys(d)))).filter(k => JSON.stringify(a[k]) !== JSON.stringify(d[k]));
        const LAB = { given: 'prenome', surname: 'sobrenome', nick: 'apelido', married: 'sobrenome de casamento', sex: 'sexo', events: 'eventos', notes: 'notas', famc: 'pais', fams: 'uniões', children: 'filhos', husb: 'marido', wife: 'esposa', photo: 'foto', fotos: 'galeria', deceased: 'falecido', cid2: 'cidadania', emails: 'e-mails', phones: 'telefones', cites: 'fontes', name: 'nome da árvore', root: 'pessoa central' };
        o = 'alterado: ' + (chaves.map(k => LAB[k] || k).join(', ') || '—');
      }
      return `<li><b>${esc(TAB[r.t] || r.t)}</b> ${esc(nome || r.r)} <small class="muted">— ${esc(o)}</small></li>`;
    };
    await A.modal(`<h2>Detalhes da alteração</h2><ul class="slist">${regs.map(linha).join('')}</ul><div class="row end"><button class="btn" data-close="">Fechar</button></div>`);
  }

  /* ------------------------------------------------ cliques */
  async function clique(e) {
    const t = e.target;
    const aba = t.closest('[data-adm]'); if (aba) return abrir(aba.dataset.adm);
    if (t.closest('[data-cv]')) { if (A.ext) A.ext.convidar(); return; }
    const tf = t.closest('[data-tf]');
    if (tf) {
      if (tf.dataset.tf === 'importar') { await A.ext.importarTelefones(); desenhar(); }
      else if (tf.dataset.tf === 'corrigir') corrigirTelefones();
      else addTelefone(tf.dataset.p);
      return;
    }
    const sv = t.closest('[data-sgver]');
    if (sv) {
      const s = (dados.sugestoes || []).find(x => String(x.id) === sv.dataset.sgver);
      if (s && A.ext) A.ext.abrirDoc({ path: s.dados.caminho, mime: s.dados.mime }, (A.ext.TIPO_DOC[s.dados.tipo] || 'Documento') + ' — ' + nomeDe(s.pessoa_id, s.pessoa_nome));
      return;
    }
    const verP = t.closest('[data-ver]');
    if (verP) { if (T().people[verP.dataset.ver]) A.openPerson(verP.dataset.ver); else A.toast('Esta pessoa não está mais na árvore.'); return; }
    const ac = t.closest('[data-ac]');
    if (ac) {
      const a = (dados.acessos || []).find(x => x.user_id === ac.dataset.u); if (!a) return;
      if (ac.dataset.ac === 'aprovar') { if (await dialogoAcesso(a)) abrir(S.opts.adm); return; }
      const st = ac.dataset.ac === 'recusar' ? 'recusado' : 'bloqueado';
      const ok = await A.confirm(st === 'recusado' ? 'Recusar o pedido?' : 'Suspender o acesso?', st === 'recusado' ? esc(a.nome || a.email) + ' não verá a árvore. Ele pode pedir de novo.' : esc(a.nome || a.email) + ' perde o acesso na hora. Você pode liberar de novo depois.', st === 'recusado' ? 'Recusar' : 'Suspender', true);
      if (!ok) return;
      try { await N.rpc('decidir_acesso', { p_user: a.user_id, p_status: st, p_nivel: a.nivel, p_pessoa: a.pessoa_id, p_contatos: false, p_fotos: false }); abrir(S.opts.adm); }
      catch (err) { A.toast('Não deu certo: ' + N.msgErro(err), 'err'); }
      return;
    }
    const sg = t.closest('[data-sg]');
    if (sg) {
      const s = (dados.sugestoes || []).find(x => String(x.id) === sg.dataset.id); if (!s) return;
      sg.disabled = true;
      try { await decidirSugestao(s, sg.dataset.sg); } finally { sg.disabled = false; }
      abrir('aprovacoes');
      return;
    }
    const lx = t.closest('[data-lx]');
    if (lx) {
      const item = (dados.lixeira || []).find(x => String(x.id) === lx.dataset.id);
      if (lx.dataset.lx === 'restaurar' && item) { await N.atualizarSePreciso(); if (await N.restaurar(item)) abrir('lixeira'); }
      else if (lx.dataset.lx === 'apagar' && item) {
        if (!await A.confirm('Excluir de vez?', esc(item.nome || '') + ' e as fotos dela serão apagadas para sempre. Isso não pode ser desfeito.', 'Excluir de vez', true)) return;
        try { await apagarDeVez([item.id]); A.toast('Excluída de vez.'); } catch (err) { A.toast('Não deu certo: ' + N.msgErro(err), 'err'); }
        abrir('lixeira');
      } else if (lx.dataset.lx === 'esvaziar') {
        const ids = (dados.lixeira || []).map(x => x.id);
        if (!ids.length || !await A.confirm('Esvaziar a lixeira?', ids.length + (ids.length === 1 ? ' pessoa será apagada' : ' pessoas serão apagadas') + ' para sempre, com as fotos. Isso não pode ser desfeito.', 'Esvaziar', true)) return;
        try { await apagarDeVez(ids); A.toast('Lixeira esvaziada.'); } catch (err) { A.toast('Não deu certo: ' + N.msgErro(err), 'err'); }
        abrir('lixeira');
      }
      return;
    }
    const hs = t.closest('[data-hs]');
    if (hs) {
      if (hs.dataset.hs === 'ver') return detalhesLote(hs.dataset.l);
      if (hs.dataset.hs === 'mais') {
        const l = dados.historico || []; const ult = l[l.length - 1];
        try { const mais = await N.rpc('historico_lotes', { p_limite: 40, p_antes: ult ? ult.quando : null }); dados.historico = l.concat(mais); dados.histFim = mais.length < 40; desenhar(); }
        catch (err) { A.toast('Não deu certo: ' + N.msgErro(err), 'err'); }
        return;
      }
      if (hs.dataset.hs === 'refazer') {
        const h = (dados.historico || []).find(x => x.lote === hs.dataset.l); const u = h && loteDoDesfazer(h); if (!u) return;
        await refazerLote(u.lote, h.descricao);
        return;
      }
      if (hs.dataset.hs === 'desfazer') {
        const h = (dados.historico || []).find(x => x.lote === hs.dataset.l); if (!h) return;
        if (!await A.confirm('Desfazer “' + (h.descricao || 'alteração') + '”?', 'Os registros voltam a ser como eram antes desta alteração. O próprio desfazer também fica no histórico.', 'Desfazer')) return;
        try {
          await N.enviar(); const r = await N.rpc('desfazer_lote', { p_lote: h.lote }); await N.recarregar();
          A.toast('Alteração desfeita.', null, { rotulo: 'Refazer', fn: () => refazerLote(r && r.lote, h.descricao) });
        }
        catch (err) {
          if (/alterado_depois/.test(String(err && err.message))) A.toast('Não dá para desfazer: alguém mexeu nos mesmos registros depois. Desfaça antes as alterações mais novas.', 'err');
          else A.toast('Não deu certo: ' + N.msgErro(err), 'err');
        }
        abrir('historico');
      }
    }
  }

  async function decidirSugestao(s, acao) {
    const d = s.dados || {};
    try {
      if (acao === 'recusar') {
        const v = await A.modal(`<h2>Recusar?</h2><label>Motivo para ${esc(s.autor_nome || 'quem enviou')} (opcional)<textarea id="rcNota" rows="2" maxlength="300"></textarea></label>
          <div class="row end"><button class="btn" data-close="">Cancelar</button><button class="btn danger" data-act="ok">Recusar</button></div>`, {
          onMount(box, close) { box.addEventListener('click', (e) => { if (e.target.closest('[data-act="ok"]')) close({ n: $('#rcNota', box).value.trim() }); }); }
        });
        if (!v) return;
        if ((s.tipo === 'foto' || s.tipo === 'documento') && d.caminho) { try { await N.sb.storage.from(s.tipo === 'documento' ? 'documentos' : 'fotos').remove([d.caminho]); } catch (e) { /* segue */ } }
        await N.rpc('decidir_sugestao', { p_id: s.id, p_status: 'recusada', p_nota: v.n || null });
        A.toast('Recusada.');
        return;
      }
      await N.atualizarSePreciso();
      const t = T();
      if (!t.people[s.pessoa_id]) { A.toast('Esta pessoa não está mais na árvore; recuse a sugestão.', 'err'); return; }
      if (acao === 'foto-principal' || acao === 'foto-galeria' || acao === 'foto-ajuste') {
        const ext = (String(d.caminho).split('.').pop() || 'jpg').toLowerCase();
        const novo = `${s.pessoa_id}/${String(d.caminho).split('/').pop().replace(/\.[^.]+$/, '')}.${ext}`;
        const { error } = await N.sb.storage.from('fotos').move(d.caminho, novo);
        if (error) throw error;
        const copias = [];
        for (const o of (d.outras || []).filter(x => t.people[x] && !t.people[x].resumo)) {
          const dest = `${o}/${novo.split('/').pop().replace(/\.[^.]+$/, '')}-${Math.random().toString(16).slice(2, 8)}.${ext}`;
          const r = await N.sb.storage.from('fotos').copy(novo, dest);
          if (!r.error) copias.push([o, dest]);
        }
        const b = A.batch('Foto de ' + A.name(s.pessoa_id));
        const cur = t.people[s.pessoa_id];
        if (acao === 'foto-ajuste') {
          const troca = (x) => { const o = Object.assign({}, x, { path: novo }); delete o.src; return o; };
          if (cur.photo && cur.photo.path === d.substitui) AF.updatePerson(b, s.pessoa_id, { photo: troca(cur.photo) });
          else AF.updatePerson(b, s.pessoa_id, { fotos: (cur.fotos || []).map(f => (f && f.path === d.substitui ? troca(f) : f)) });
        } else if (acao === 'foto-principal' || !cur.photo) AF.updatePerson(b, s.pessoa_id, { photo: { path: novo }, fotos: cur.photo ? (cur.fotos || []).concat([cur.photo]) : (cur.fotos || []) });
        else AF.updatePerson(b, s.pessoa_id, { fotos: (cur.fotos || []).concat([{ path: novo }]) });
        for (const [o, pth] of copias) { const po = t.people[o]; if (!po.photo) AF.updatePerson(b, o, { photo: { path: pth } }); else AF.updatePerson(b, o, { fotos: (po.fotos || []).concat([{ path: pth }]) }); }
        await N.gravarAgora(b, 'Foto de ' + A.name(s.pessoa_id) + ' (enviada por ' + (s.autor_nome || '') + ')', { sugestao: { id: s.id, status: 'aprovada' } });
        A.toast('Foto aprovada.');
      } else if (acao === 'documento') {
        const ext = /\.pdf$/i.test(d.caminho || '') ? 'pdf' : 'jpg';
        const novo = `${s.pessoa_id}/${String(d.caminho).split('/').pop().replace(/\.[^.]+$/, '')}.${ext}`;
        const { error } = await N.sb.storage.from('documentos').move(d.caminho, novo);
        if (error) throw error;
        const cur = t.people[s.pessoa_id];
        const b = A.batch('Documento de ' + A.name(s.pessoa_id));
        AF.updatePerson(b, s.pessoa_id, { docs: (cur.docs || []).concat([{ path: novo, tipo: d.tipo || 'outro', nome: String(d.nome || '').slice(0, 120), mime: ext === 'pdf' ? 'application/pdf' : 'image/jpeg', em: s.criado_em || new Date().toISOString(), por: s.autor_nome || '' }]) });
        await N.gravarAgora(b, 'Documento de ' + A.name(s.pessoa_id) + ' (enviado por ' + (s.autor_nome || '') + ')', { sugestao: { id: s.id, status: 'aprovada' } });
        A.toast('Documento aprovado.');
      } else if (acao === 'historia') {
        const cur = t.people[s.pessoa_id];
        const b = A.batch('Lembrança de ' + A.name(s.pessoa_id));
        AF.updatePerson(b, s.pessoa_id, { historias: (cur.historias || []).concat([{ id: N.novoId(), texto: String(d.texto || '').slice(0, 20000), autor: s.autor_nome || '', em: s.criado_em || new Date().toISOString() }]) });
        await N.gravarAgora(b, 'Lembrança de ' + A.name(s.pessoa_id) + ' (escrita por ' + (s.autor_nome || '') + ')', { sugestao: { id: s.id, status: 'aprovada' } });
        A.toast('Lembrança aprovada.');
      } else if (acao === 'rostos') {
        const rostos = (Array.isArray(d.rostos) ? d.rostos : []).filter(r => r && t.people[r.pid] && isFinite(+r.x) && isFinite(+r.y)).slice(0, 60).map(r => ({ x: Math.min(1, Math.max(0, +r.x)), y: Math.min(1, Math.max(0, +r.y)), pid: r.pid }));
        const b = A.batch('Rostos marcados numa foto de ' + A.name(s.pessoa_id));
        const n = A.ext.aplicarRostos(b, d.chave || d.caminho, rostos);
        if (!n) { A.toast('Esta foto não está mais na árvore; recuse a sugestão.', 'err'); return; }
        await N.gravarAgora(b, 'Rostos marcados numa foto de ' + A.name(s.pessoa_id) + ' (por ' + (s.autor_nome || '') + ')', { sugestao: { id: s.id, status: 'aprovada' } });
        A.toast('Marcações aprovadas.');
      } else if (acao === 'excluir') {
        if (!await A.confirm('Excluir ' + nomeDe(s.pessoa_id) + '?', 'A pessoa sai da árvore e vai para a lixeira, de onde pode ser restaurada.', 'Excluir', true)) return;
        if (await N.excluirPessoa(s.pessoa_id, s)) A.toast('Excluída e guardada na lixeira.');
      } else if (acao === 'editar') {
        const prop = d.pessoa || {};
        const campos = {};
        for (const k of ['given', 'surname', 'nick', 'married', 'sex', 'cid2', 'deceased', 'events', 'notes', 'emails', 'phones']) if (k in prop) campos[k] = prop[k];
        if (Array.isArray(campos.events)) campos.events = campos.events.filter(x => x && typeof x === 'object' && typeof x.type === 'string').slice(0, 60);
        for (const k of ['emails', 'phones']) if (k in campos) campos[k] = (Array.isArray(campos[k]) ? campos[k] : []).map(String).slice(0, 10);
        const b = A.batch('Correção de ' + A.name(s.pessoa_id));
        AF.updatePerson(b, s.pessoa_id, campos);
        await N.gravarAgora(b, 'Correção de ' + A.name(s.pessoa_id) + ' (sugerida por ' + (s.autor_nome || '') + ')', { sugestao: { id: s.id, status: 'aprovada' } });
        A.toast('Correções aplicadas.');
      }
    } catch (e) { A.toast('Não deu certo: ' + N.msgErro(e), 'err'); }
  }
})();
