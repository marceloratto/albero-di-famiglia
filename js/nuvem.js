/* Albero di Famiglia — nuvem: login, leitura e gravação no Supabase, fotos, pedidos e sugestões */
(() => {
  'use strict';
  const AF = window.AF, A = window.AFA, S = A.S, $ = A.$, $$ = A.$$, esc = A.esc;
  const T = () => S.tree;
  const CFG = window.ALBERO_CONFIG || {};
  const N = A.nuvem = {};
  let sb = null;
  const ver = { pessoas: {}, familias: {}, fontes: {}, privado: {}, meta: {} };
  N.ver = ver;
  N.eu = null; N.rev = null; N.pend = { acessos: 0, sugestoes: 0 }; N.desatualizado = false;
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const NIVEL = { dono: 'Dono da árvore', editor: 'Editor', tudo: 'Vê a árvore toda', linha: 'Vê a linha direta' };
  N.NIVEL = NIVEL;
  A.isDono = () => !!(N.eu && N.eu.nivel === 'dono');
  A.podeEditar = () => !!(N.eu && (N.eu.nivel === 'dono' || N.eu.nivel === 'editor'));

  /* ------------------------------------------------ erros em português */
  function texto(e) { return String((e && (e.message || e.error_description || e.msg)) || e || ''); }
  N.msgErro = (e) => {
    const m = texto(e);
    if (/conflito|alterado_depois/.test(m)) return 'outra pessoa alterou este registro ao mesmo tempo';
    if (/sem_permissao|permission denied|row-level security|42501/.test(m)) return 'sem permissão para isso';
    if (/Failed to fetch|NetworkError|network|Load failed/i.test(m)) return 'sem conexão com o servidor';
    if (/Invalid login credentials/i.test(m)) return 'e-mail ou senha incorretos';
    if (/already registered|already been registered/i.test(m)) return 'este e-mail já tem conta; use “Entrar”';
    if (/Password should be|weak password|at least/i.test(m)) return 'a senha precisa de pelo menos 8 caracteres, com letras e números';
    if (/Email not confirmed/i.test(m)) return 'confirme o e-mail antes de entrar (veja a caixa de entrada)';
    if (/rate limit|too many/i.test(m)) return 'muitas tentativas; espere alguns minutos';
    if (/Email address .* (is )?invalid|not authorized/i.test(m)) return 'este e-mail não pôde receber mensagens do sistema';
    if (/muitas_pendentes/.test(m)) return 'você já tem muitas sugestões esperando aprovação';
    if (/pessoa_invalida/.test(m)) return 'pessoa não encontrada';
    if (/foto_nao_encontrada|caminho_invalido/.test(m)) return 'a foto não chegou ao servidor; tente de novo';
    if (/ja_tem_dono/.test(m)) return 'esta árvore já tem dono';
    if (/familia_em_uso/.test(m)) return 'esta união ainda tem pessoas ligadas';
    if (/ja_desfeito/.test(m)) return 'esta alteração já foi desfeita';
    if (/The resource already exists|Duplicate/i.test(m)) return 'arquivo repetido; tente de novo';
    if (/Payload too large|exceeded the maximum/i.test(m)) return 'arquivo grande demais';
    return m.replace(/^.*?:\s*/, '') || 'erro';
  };
  const ehConflito = (e) => /conflito|40001/.test(texto(e) + (e && e.code || ''));
  const ehPermissao = (e) => /sem_permissao|42501|permission denied/.test(texto(e) + (e && e.code || ''));
  const ehRede = (e) => /Failed to fetch|NetworkError|network|Load failed|timeout|503|502|504/i.test(texto(e));

  async function rpc(fn, args) {
    const { data, error } = await sb.rpc(fn, args || {});
    if (error) throw error;
    return data;
  }
  N.rpc = rpc;
  async function comRetentativa(fn) {
    let espera = 800;
    for (let i = 0; ; i++) {
      try { return await fn(); } catch (e) { if (i < 3 && ehRede(e)) { await sleep(espera); espera *= 2; continue; } throw e; }
    }
  }

  /* ------------------------------------------------ início */
  N.iniciar = async () => {
    if (!CFG.supabaseUrl || !CFG.supabaseKey || !window.supabase) return telaConfig();
    N.recuperando = /type=recovery/.test(location.hash) || /type=recovery/.test(location.search);
    sb = N.sb = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
    sb.auth.onAuthStateChange((ev) => {
      if (ev === 'PASSWORD_RECOVERY') { N.recuperando = true; telaNovaSenha(); }
      else if (ev === 'SIGNED_OUT') { location.hash = ''; location.reload(); }
    });
    let sessao = null;
    try { const { data } = await sb.auth.getSession(); sessao = data && data.session; } catch (e) { /* sem sessão */ }
    if (N.recuperando && sessao) return telaNovaSenha();
    if (!sessao) return telaEntrada('entrar');
    await carregarTudo(true);
  };
  N.sair = async () => {
    try { await sb.auth.signOut(); } catch (e) { /* segue */ }
    location.hash = ''; location.reload();
  };

  async function carregarTudo(primeira) {
    let d;
    try { d = await comRetentativa(() => rpc('carregar')); }
    catch (e) {
      if (/login_necessario|JWT|28000/.test(texto(e))) return telaEntrada('entrar');
      if (primeira) A.loadNote('Não foi possível abrir a árvore: ' + N.msgErro(e) + '. Recarregue a página para tentar de novo.');
      else A.toast('Não foi possível atualizar a árvore: ' + N.msgErro(e), 'err');
      return;
    }
    N.eu = d.eu; N.rev = d.rev; N.donoDefinido = !!d.dono_definido; N.desatualizado = false;
    if (!d.eu.nivel) return telaPedido(d);
    if (d.pend) N.pend = d.pend;
    N.chavePush = d.push || null;
    montarArvore(d);
    S.canEdit = A.podeEditar();
    S.role = d.eu.nivel;
    document.body.classList.remove('sem-acesso');
    N.contaBotao(); N.adminTab();
    await N.preUrls();
    if (primeira || !S.ready) { S.ready = true; A.afterLoad(); }
    else { A.invalidate(); A.dataChanged(true); }
    agendarVerificacao();
    agendarAvisos(primeira ? 4000 : 2500);
    if (primeira) { garantirChavePush(); N.push.renovar(); }
  }
  N.recarregar = () => carregarTudo(false);
  // antes de decidir algo, garante que a árvore na tela é a mais nova
  N.atualizarSePreciso = async () => {
    try {
      await N.enviar();
      const v = await rpc('versao_global');
      if (v && (JSON.stringify(v.rev) !== JSON.stringify(N.rev) || N.desatualizado)) await carregarTudo(false);
    } catch (e) { /* segue com o que tem */ }
  };

  function montarArvore(d) {
    const meta = d.meta ? d.meta.d || {} : {};
    const t = AF.emptyTree(meta.name || 'Família');
    Object.assign(t.meta, meta);
    for (const k of Object.keys(ver)) ver[k] = {};
    if (d.meta) ver.meta.arvore = d.meta.v;
    if (d.extras) { ver.meta.extras = d.extras.v; t.extras = (d.extras.d && d.extras.d.lines) || []; }
    const priv = {};
    for (const r of d.privado || []) { priv[r.id] = r.d || {}; ver.privado[r.id] = r.v; }
    for (const r of d.pessoas || []) {
      const p = r.d; ver.pessoas[r.id] = r.v;
      for (const k of ['events', 'famc', 'fams', 'cites']) if (!Array.isArray(p[k])) p[k] = [];
      const pv = priv[r.id];
      p.emails = pv && Array.isArray(pv.emails) ? pv.emails : [];
      p.phones = pv && Array.isArray(pv.phones) ? pv.phones : [];
      if (pv && Array.isArray(pv.cites) && pv.cites.length) p.cites = p.cites.concat(pv.cites);
      if (pv && Array.isArray(pv.docs) && pv.docs.length) { const tem = new Set((p.docs || []).map(x => x.path)); p.docs = (p.docs || []).concat(pv.docs.filter(x => x && !tem.has(x.path))); }
      t.people[r.id] = p;
    }
    for (const r of d.resumos || []) {
      t.people[r.id] = Object.assign(AF.blankPerson(r.id), { given: r.given || '', surname: r.surname || '', sex: r.sex || 'U', fams: r.fams || [], resumo: true });
    }
    for (const r of d.familias || []) { const f = r.d; for (const k of ['children', 'events', 'cites']) if (!Array.isArray(f[k])) f[k] = []; t.families[r.id] = f; ver.familias[r.id] = r.v; }
    for (const r of d.fontes || []) { t.sources[r.id] = r.d; ver.fontes[r.id] = r.v; }
    // para quem não é o dono, a pessoa central é a própria pessoa (só nesta tela; não é gravado)
    if (d.eu.nivel !== 'dono' && d.eu.pessoa_id && t.people[d.eu.pessoa_id]) t.meta.root = d.eu.pessoa_id;
    aplicarAvisos(t, d.avisos);
    S.tree = t; S.undo = []; S.redo = []; S.editing = null; S.editDraft = null; S.sugerindo = null;
  }

  /* ------------------------------------------------ avisos: de cada usuário, guardados na conta (e neste aparelho) */
  const chaveAv = () => 'af-avisos-' + (N.eu ? N.eu.id : 'x');
  function lerAvisos() { try { return JSON.parse(localStorage.getItem(chaveAv()) || 'null'); } catch (e) { return null; } }
  function gravarAvisosLocal(o) { try { localStorage.setItem(chaveAv(), JSON.stringify(o)); } catch (e) { /* sem armazenamento */ } }
  function aplicarAvisos(t, srv) {
    let o;
    if (srv && typeof srv === 'object') { o = { cfg: srv.cfg || null, pessoas: srv.pessoas || {} }; gravarAvisosLocal(o); }
    else {
      o = lerAvisos();
      if (!o) {
        o = { cfg: t.meta.avisos || null, pessoas: {} };
        if (A.isDono()) for (const p of Object.values(t.people)) if (p.aviso) o.pessoas[p.id] = p.aviso;
        gravarAvisosLocal(o);
      }
    }
    if (o.cfg) t.meta.avisos = o.cfg; else delete t.meta.avisos;
    for (const p of Object.values(t.people)) p.aviso = (o.pessoas && o.pessoas[p.id]) || null;
  }
  N.salvarAvisosCfg = (cfg) => { const o = lerAvisos() || { pessoas: {} }; o.cfg = cfg; gravarAvisosLocal(o); T().meta.avisos = cfg; agendarAvisos(1200); };
  N.salvarAvisoPessoa = (id, val) => {
    const o = lerAvisos() || { cfg: null, pessoas: {} }; o.pessoas = o.pessoas || {};
    if (val) o.pessoas[id] = val; else delete o.pessoas[id];
    gravarAvisosLocal(o);
    const p = T().people[id]; if (p) p.aviso = val || null;
    agendarAvisos(1200);
  };
  // a lista pronta (datas, títulos e parentesco) vai para a conta, para o envio diário das notificações
  let avisoTimer = null, avisoEnviado = null;
  function agendarAvisos(ms) { clearTimeout(avisoTimer); avisoTimer = setTimeout(() => N.sincronizarAvisos().catch(() => {}), ms || 1500); }
  N.sincronizarAvisos = async (forcar) => {
    const t = T(); if (!t || !N.eu || !N.eu.nivel) return;
    const o = lerAvisos() || { cfg: null, pessoas: {} };
    const cfg = AF.avisoCfg(t);
    const lista = [];
    for (const e of AF.avisoEvents(t, AF.avisoPeople(t))) {
      const x = AF.avisoTexto(t, e); if (!x) continue;
      lista.push({ k: e.kind, m: e.m, d: e.d, y: e.y || null, v: e.alive ? 1 : 0, t: x.title, x: x.rel || '', i: e.ids.join(',') });
      if (lista.length >= 1200) break;
    }
    const dados = { v: 1, cfg: o.cfg || null, pessoas: o.pessoas || {}, envio: { hora: cfg.hora, antes: cfg.antes }, lista };
    const j = JSON.stringify(dados);
    if (!forcar && j === avisoEnviado) return;
    await rpc('salvar_avisos', { p_dados: dados });
    avisoEnviado = j;
  };

  /* ------------------------------------------------ notificações no celular (Web Push) */
  const b64u = (bytes) => btoa(String.fromCharCode.apply(null, Array.from(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const deB64u = (s) => { s = String(s).replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return Uint8Array.from(atob(s), c => c.charCodeAt(0)); };
  // o navegador do dono cria o par de chaves uma vez; a parte privada fica guardada só para o envio diário
  async function garantirChavePush() {
    if (N.chavePush || !A.isDono() || !(window.crypto && crypto.subtle)) return N.chavePush;
    try {
      const k = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
      const jwk = await crypto.subtle.exportKey('jwk', k.privateKey);
      const pub = new Uint8Array(65); pub[0] = 4; pub.set(deB64u(jwk.x), 1); pub.set(deB64u(jwk.y), 33);
      N.chavePush = await rpc('definir_chave_push', { p_publica: b64u(pub), p_privada: jwk.d });
      N.erroChave = null;
    } catch (e) { N.erroChave = e; /* tenta de novo na próxima vez */ }
    return N.chavePush;
  }
  const ehIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const instalado = () => (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
  function aparelho() {
    const u = navigator.userAgent;
    const so = /iPhone/.test(u) ? 'iPhone' : /iPad/.test(u) || ehIOS() ? 'iPad' : /Android/.test(u) ? 'Android' : /Windows/.test(u) ? 'Windows' : /Mac/.test(u) ? 'Mac' : /Linux/.test(u) ? 'Linux' : 'Aparelho';
    const nav = /EdgA?\//.test(u) ? 'Edge' : /SamsungBrowser/.test(u) ? 'Samsung' : /Firefox|FxiOS/.test(u) ? 'Firefox' : /Chrome|CriOS/.test(u) ? 'Chrome' : /Safari/.test(u) ? 'Safari' : '';
    return (so + (nav ? ' · ' + nav : '') + (instalado() ? ' (tela de início)' : '')).slice(0, 80);
  }
  async function registro() {
    if (!('serviceWorker' in navigator)) return null;
    try { return (await navigator.serviceWorker.getRegistration('./')) || null; } catch (e) { return null; }
  }
  const mesmaChave = (sub, chave) => {
    try { const a = new Uint8Array(sub.options.applicationServerKey), b = deB64u(chave); return a.length === b.length && a.every((x, i) => x === b[i]); }
    catch (e) { return true; }
  };
  async function gravarInscricao(sub) {
    const j = sub.toJSON();
    await rpc('salvar_inscricao', { p_endpoint: j.endpoint, p_chaves: j.keys, p_aparelho: aparelho() });
  }
  N.push = {
    // situação deste aparelho
    async estado() {
      if (!window.isSecureContext || !('serviceWorker' in navigator)) return ehIOS() && !instalado() ? 'ios-instalar' : 'sem-suporte';
      if (ehIOS() && !instalado()) return 'ios-instalar';
      if (!('PushManager' in window) || !('Notification' in window)) return ehIOS() ? 'ios-antigo' : 'sem-suporte';
      if (Notification.permission === 'denied') return 'negado';
      const reg = await registro();
      const sub = reg && reg.pushManager ? await reg.pushManager.getSubscription().catch(() => null) : null;
      return sub && Notification.permission === 'granted' ? 'ativo' : 'desligado';
    },
    // chamado direto do toque no botão: o pedido de permissão precisa vir primeiro
    async ativar() {
      let perm;
      try { perm = await Notification.requestPermission(); } catch (e) { perm = Notification.permission; }
      if (perm !== 'granted') return perm === 'denied' ? 'negado' : 'desligado';
      const chave = N.chavePush || await garantirChavePush();
      if (!chave) {
        if (A.isDono() && N.erroChave && /definir_chave_push|function|schema cache|PGRST/i.test(texto(N.erroChave))) A.toast('Falta atualizar o banco: no Supabase, rode de novo o arquivo supabase/schema.sql (veja o README).', 'err');
        else A.toast('Os avisos ainda não foram ligados pelo dono da árvore. Peça para ele abrir o programa uma vez.', 'err');
        return 'desligado';
      }
      try {
        await navigator.serviceWorker.register('sw.js', { scope: './' });
        const reg = await navigator.serviceWorker.ready;
        let sub = await reg.pushManager.getSubscription();
        if (sub && !mesmaChave(sub, chave)) { await sub.unsubscribe().catch(() => {}); sub = null; }
        if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: deB64u(chave) });
        await gravarInscricao(sub);
        await N.sincronizarAvisos(true);
        A.toast('Avisos ligados neste aparelho.');
        return 'ativo';
      } catch (e) {
        A.toast('Não foi possível ligar os avisos neste aparelho: ' + N.msgErro(e), 'err');
        return await N.push.estado();
      }
    },
    async desligar() {
      const reg = await registro();
      const sub = reg && await reg.pushManager.getSubscription().catch(() => null);
      if (sub) {
        const ep = sub.endpoint;
        await sub.unsubscribe().catch(() => {});
        await rpc('remover_inscricao', { p_endpoint: ep }).catch(() => {});
      }
      A.toast('Avisos desligados neste aparelho.');
      return 'desligado';
    },
    // mostra na hora uma notificação, para ver como chega
    async testar() {
      const reg = await registro();
      if (!reg) return;
      await reg.showNotification('Albero di Famiglia', { body: 'Assim chegam os avisos de aniversário neste aparelho.', icon: 'img/icone-192.png', badge: 'img/icone-192.png', tag: 'albero-teste', data: { url: './#avisos' } });
    },
    // a cada abertura: confirma que este aparelho continua inscrito na conta certa
    async renovar() {
      try {
        if (await N.push.estado() !== 'ativo') return;
        const reg = await registro();
        let sub = await reg.pushManager.getSubscription();
        if (N.chavePush && !mesmaChave(sub, N.chavePush)) {
          await sub.unsubscribe().catch(() => {});
          sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: deB64u(N.chavePush) });
        }
        await gravarInscricao(sub);
      } catch (e) { /* tenta na próxima abertura */ }
    }
  };

  /* ------------------------------------------------ gravação */
  const fila = { people: new Set(), families: new Set(), sources: new Set(), meta: false, labels: [] };
  const filaTemAlgo = () => fila.people.size || fila.families.size || fila.sources.size || fila.meta;
  let filaTimer = null;
  let cadeia = Promise.resolve();
  function enfileirar(fn) { const p = cadeia.then(fn, fn); cadeia = p.catch(() => {}); return p; }
  N.ocupado = () => !!(filaTemAlgo() || S.saving);

  N.marcar = (ch, label) => {
    for (const id of ch.people || []) fila.people.add(id);
    for (const id of ch.families || []) fila.families.add(id);
    for (const id of ch.sources || []) fila.sources.add(id);
    if (ch.meta) fila.meta = true;
    fila.labels.push(label || 'Alteração');
    clearTimeout(filaTimer); filaTimer = setTimeout(() => N.enviar(), 350);
    A.saveState();
  };
  N.enviar = () => enfileirar(enviarFila);

  function separar(p) {
    const pub = AF.clone(p); delete pub.emails; delete pub.phones; delete pub.resumo; delete pub.aviso;
    const priv = { emails: (p.emails || []).slice(), phones: (p.phones || []).slice() };
    if (!AF.isDeceased(p) && (p.cites || []).length) { priv.cites = AF.clone(p.cites); pub.cites = []; }
    // documentos de quem está vivo ficam junto dos contatos (só o dono, quem vê contatos e a própria pessoa)
    if ((p.docs || []).length && !N.docsPublicos(p)) { priv.docs = AF.clone(p.docs); delete pub.docs; }
    return [pub, priv];
  }
  // mesma regra do banco (_docs_publicos): faleceu, ou nasceu há mais de 110 anos
  N.docsPublicos = (p) => {
    if (AF.isDeceased(p)) return true;
    const b = (p.events || []).find(e => e.type === 'BIRT');
    const m = b && b.date && /(\d{4})/.exec(b.date);
    return !!(m && +m[1] < AF.todayParts().y - 110);
  };
  function rotulo(labels) { return labels.length > 1 ? labels[0] + ' (+' + (labels.length - 1) + ')' : (labels[0] || 'Alteração'); }
  function montarLote(snap) {
    const t = T(); const dono = A.isDono(); const contatos = !!(N.eu && N.eu.ver_contatos);
    const lote = { descricao: rotulo(snap.labels || []) };
    const add = (tab, id, d) => { (lote[tab] = lote[tab] || {})[id] = { d, b: ver[tab][id] != null ? ver[tab][id] : null }; };
    for (const id of snap.people || []) {
      const p = t.people[id];
      if (p && p.resumo) continue;
      if (!p) {
        if (ver.pessoas[id] != null) add('pessoas', id, null);
        if (ver.privado[id] != null && (dono || contatos)) add('privado', id, null);
        continue;
      }
      const [pub, priv] = separar(p);
      add('pessoas', id, pub);
      if (contatos) {
        const tem = priv.emails.length || priv.phones.length || (priv.cites && priv.cites.length) || (priv.docs && priv.docs.length);
        if (tem || ver.privado[id] != null) add('privado', id, priv);
      }
    }
    for (const id of snap.families || []) { const f = t.families[id]; if (!f && ver.familias[id] == null) continue; add('familias', id, f ? AF.clone(f) : null); }
    for (const id of snap.sources || []) { const s = t.sources[id]; if (!s && ver.fontes[id] == null) continue; add('fontes', id, s ? AF.clone(s) : null); }
    if (snap.meta && dono) { const m = AF.clone(t.meta); delete m.updated; delete m.avisos; add('meta', 'arvore', m); }
    return lote;
  }
  function aplicarVersoes(versoes) {
    for (const tab of Object.keys(versoes || {})) for (const [id, v] of Object.entries(versoes[tab])) {
      if (!ver[tab]) continue;
      if (v === 0) delete ver[tab][id]; else ver[tab][id] = v;
    }
  }
  function anotarRev(r) {
    const antes = Number(N.rev);
    N.rev = r.rev;
    if (!(Number(r.rev) === antes + 1)) N.desatualizado = true;
  }
  async function enviarFila() {
    if (!filaTemAlgo()) return;
    const snap = { people: [...fila.people], families: [...fila.families], sources: [...fila.sources], meta: fila.meta, labels: fila.labels.slice() };
    fila.people.clear(); fila.families.clear(); fila.sources.clear(); fila.meta = false; fila.labels = [];
    const lote = montarLote(snap);
    if (Object.keys(lote).length === 1) { A.saveState(); return; }
    S.saving++; A.saveState();
    try {
      const r = await comRetentativa(() => rpc('salvar_lote', { lote }));
      aplicarVersoes(r.versoes); anotarRev(r);
      S.saveError = false;
    } catch (e) {
      if (ehConflito(e)) {
        A.toast('Outra pessoa alterou um destes registros ao mesmo tempo. A árvore foi recarregada; confira e refaça a alteração.', 'err');
        await carregarTudo(false);
      } else if (ehPermissao(e)) {
        A.toast('Sem permissão para esta alteração. A árvore foi recarregada.', 'err');
        await carregarTudo(false);
      } else {
        for (const id of snap.people) fila.people.add(id);
        for (const id of snap.families) fila.families.add(id);
        for (const id of snap.sources) fila.sources.add(id);
        if (snap.meta) fila.meta = true;
        fila.labels.unshift(...snap.labels);
        S.saveError = true;
        A.toast('Não foi possível salvar agora (' + N.msgErro(e) + '). Vou tentar de novo.', 'err');
        clearTimeout(filaTimer); filaTimer = setTimeout(() => N.enviar(), 8000);
      }
    } finally { S.saving--; A.saveState(); }
  }
  // grava um lote na hora, com dados extras (lixeira, sugestão), fora do desfazer local
  N.gravarAgora = (b, label, extra) => enfileirar(async () => {
    await enviarFila();
    const ch = b.changed();
    const lote = Object.assign(montarLote({ people: ch.people, families: ch.families, sources: ch.sources, meta: ch.meta, labels: [label] }), extra || {});
    S.saving++; A.saveState();
    try {
      const r = await rpc('salvar_lote', { lote });
      aplicarVersoes(r.versoes); anotarRev(r);
      A.invalidate(); A.dataChanged();
      return r;
    } catch (e) {
      AF.revert(T(), b.before); A.invalidate(); A.dataChanged();
      if (ehConflito(e)) { await carregarTudo(false); throw new Error('outra pessoa alterou estes dados agora há pouco; a árvore foi atualizada, tente de novo'); }
      throw e;
    } finally { S.saving--; A.saveState(); }
  });

  // importação: troca a árvore inteira (só o dono), em blocos
  N.substituir = async (novo, onProgress, fotos) => {
    if (!A.isDono()) throw new Error('Só o dono pode importar.');
    await N.enviar();
    let semArquivo = 0;
    const jobs = [];
    for (const p of Object.values(novo.people)) {
      const lista = [];
      if (p.photo) lista.push(['photo', p.photo]);
      for (const f of p.fotos || []) lista.push(['fotos', f]);
      for (const [, f] of lista) {
        if (f && f.path) continue;
        let bytes = f && f.id && fotos ? fotos.get(f.id) : null;
        if (!bytes && f && typeof f.url === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(f.url)) {
          try { bytes = Uint8Array.from(atob(f.url.split(',')[1]), c => c.charCodeAt(0)); } catch (e) { bytes = null; }
        }
        if (bytes) jobs.push({ p, f, bytes }); else if (f) f.__sem = true;
      }
    }
    let feitos = 0; const totalPassos = jobs.length + 1;
    const fila2 = jobs.slice();
    async function trabalhador() {
      while (fila2.length) {
        const j = fila2.shift();
        try {
          const tipo = j.bytes[0] === 0x89 ? 'image/png' : 'image/jpeg';
          const path = await N.subirFoto(j.p.id, new Blob([j.bytes], { type: tipo }), tipo === 'image/png' ? 'png' : 'jpg');
          delete j.f.id; delete j.f.url; j.f.path = path;
        } catch (e) { j.f.__sem = true; }
        feitos++; if (onProgress) onProgress(feitos, totalPassos + 10, 'fotos');
      }
    }
    await Promise.all([trabalhador(), trabalhador(), trabalhador(), trabalhador()]);
    for (const p of Object.values(novo.people)) {
      if (p.photo && p.photo.__sem) { p.photo = null; semArquivo++; }
      if (p.fotos) { const n0 = p.fotos.length; p.fotos = p.fotos.filter(f => !f.__sem); semArquivo += n0 - p.fotos.length; }
      if (!p.photo && p.fotos && p.fotos.length) p.photo = p.fotos.shift();
    }
    // avisos que o dono tinha na versão anterior continuam valendo para ele
    const av = lerAvisos() || { cfg: null, pessoas: {} }; av.pessoas = av.pessoas || {};
    if (!av.cfg && novo.meta.avisos) av.cfg = novo.meta.avisos;
    for (const p of Object.values(novo.people)) if (p.aviso && !(p.id in av.pessoas)) av.pessoas[p.id] = p.aviso;
    gravarAvisosLocal(av);
    const antigo = T();
    const ids = (a, b) => Array.from(new Set(Object.keys(a).concat(Object.keys(b)))).sort(AF.idCompare);
    const pessoas = ids(antigo.people, novo.people).filter(id => !(antigo.people[id] && antigo.people[id].resumo));
    const familias = ids(antigo.families, novo.families);
    const fontes = ids(antigo.sources, novo.sources);
    novo.meta.root = novo.meta.root && novo.people[novo.meta.root] ? novo.meta.root : Object.keys(novo.people)[0] || null;
    S.tree = novo; S.undo = []; S.redo = []; A.invalidate();
    const partes = [];
    const TAM = 120;
    partes.push({ people: [], families: [], sources: fontes, meta: true });
    for (let i = 0; i < pessoas.length; i += TAM) partes.push({ people: pessoas.slice(i, i + TAM), families: [], sources: [] });
    for (let i = 0; i < familias.length; i += TAM * 2) partes.push({ people: [], families: familias.slice(i, i + TAM * 2), sources: [] });
    let n = 0;
    for (const parte of partes) {
      n++;
      parte.labels = ['Importação (' + n + '/' + partes.length + ')'];
      const lote = montarLote(parte);
      if (novo.extras && parte.meta) (lote.meta = lote.meta || {}).extras = { d: { lines: novo.extras }, b: ver.meta.extras != null ? ver.meta.extras : null };
      const r = await comRetentativa(() => enfileirar(() => rpc('salvar_lote', { lote })));
      aplicarVersoes(r.versoes); anotarRev(r);
      if (onProgress) onProgress(jobs.length + n, jobs.length + partes.length, 'dados');
    }
    await N.preUrls();
    return { semArquivo };
  };

  /* ------------------------------------------------ verificação de novidades */
  let verifTimer = null;
  function agendarVerificacao() { clearTimeout(verifTimer); verifTimer = setTimeout(verificar, 40000); }
  async function verificar() {
    try {
      if (document.visibilityState !== 'hidden' && S.ready && sb) {
        const v = await rpc('versao_global');
        if (!v) { location.reload(); return; }
        if (v.pend) { N.pend = v.pend; N.adminTab(); }
        const mudou = JSON.stringify(v.rev) !== JSON.stringify(N.rev) || N.desatualizado;
        if (mudou && !N.ocupado() && !S.editing && $('#modal').hidden) await carregarTudo(false);
      }
    } catch (e) { /* tenta depois */ }
    agendarVerificacao();
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && S.ready) { clearTimeout(verifTimer); verificar(); }
  });

  /* ------------------------------------------------ fotos (Storage) */
  const urls = new Map();
  let pedidas = new Set(); let urlTimer = null; let redesenho = null;
  const VALIDADE = 6 * 3600;
  N.fotoUrl = (f) => {
    if (!f) return null;
    if (f.path) {
      const c = urls.get(f.path);
      if (c && c.exp > Date.now() + 60000) return c.url;
      if (sb) { pedidas.add(f.path); clearTimeout(urlTimer); urlTimer = setTimeout(() => buscarUrls(true), 40); }
      return null;
    }
    if (f.url && /^(https:\/\/|data:image\/(jpeg|png|webp);base64,)/.test(f.url)) return f.url;
    return null;
  };
  A.photoSrc = (p) => (p && p.photo ? N.fotoUrl(p.photo) : null);
  A.fotoSrc = (f) => N.fotoUrl(f);
  async function buscarUrls(redesenhar) {
    const lista = Array.from(pedidas); pedidas = new Set();
    if (!lista.length || !sb) return;
    for (let i = 0; i < lista.length; i += 150) {
      const parte = lista.slice(i, i + 150);
      try {
        const { data, error } = await sb.storage.from('fotos').createSignedUrls(parte, VALIDADE);
        const exp = Date.now() + VALIDADE * 1000;
        if (error) { for (const pth of parte) urls.set(pth, { url: null, exp: Date.now() + 300000 }); continue; }
        const vistos = new Set();
        for (const r of data || []) { if (!r || !r.path) continue; vistos.add(r.path); urls.set(r.path, { url: r.signedUrl || null, exp: r.signedUrl ? exp : Date.now() + 300000 }); }
        for (const pth of parte) if (!vistos.has(pth)) urls.set(pth, { url: null, exp: Date.now() + 300000 });
      } catch (e) { /* sem rede: tenta na próxima */ }
    }
    if (redesenhar) {
      clearTimeout(redesenho);
      redesenho = setTimeout(() => { if (!S.ready) return; A.header(); A.refreshView(); if (!S.editing) A.drawer(); }, 60);
    }
  }
  N.preUrls = async () => {
    for (const p of Object.values(T().people)) if (p.photo && p.photo.path) { const c = urls.get(p.photo.path); if (!c || c.exp < Date.now() + 60000) pedidas.add(p.photo.path); }
    await buscarUrls(false);
  };
  function novoId() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    const b = crypto.getRandomValues(new Uint8Array(16)); b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
    const h = Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
  }
  N.reduzir = async (file, max) => {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('Não foi possível abrir esta imagem.')); i.src = url; });
      const r = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.naturalWidth * r)); c.height = Math.max(1, Math.round(img.naturalHeight * r));
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      return await new Promise((res, rej) => c.toBlob(b => b ? res(b) : rej(new Error('Falha ao preparar a imagem.')), 'image/jpeg', 0.86));
    } finally { URL.revokeObjectURL(url); }
  };
  N.subirFoto = async (pasta, blob, ext) => {
    const path = `${pasta}/${novoId()}.${ext || 'jpg'}`;
    const { error } = await sb.storage.from('fotos').upload(path, blob, { contentType: blob.type || 'image/jpeg', upsert: false, cacheControl: '31536000' });
    if (error) throw error;
    return path;
  };
  N.podeEnviarFoto = () => !!(N.eu && (A.isDono() || N.eu.enviar_fotos));
  N.novoId = novoId;
  // documentos (certidões): bucket próprio, aceita PDF
  N.subirDoc = async (pasta, blob, ext) => {
    const path = `${pasta}/${novoId()}.${ext}`;
    const { error } = await sb.storage.from('documentos').upload(path, blob, { contentType: blob.type || (ext === 'pdf' ? 'application/pdf' : 'image/jpeg'), upsert: false, cacheControl: '3600' });
    if (error) throw error;
    return path;
  };
  N.docUrl = async (path) => {
    const { data, error } = await sb.storage.from('documentos').createSignedUrl(path, 3600);
    if (error) throw error;
    return data.signedUrl;
  };
  // quem vê os documentos de pessoas vivas
  N.veDocsPrivados = (id) => !!(N.eu && (A.isDono() || N.eu.ver_contatos || N.eu.pessoa_id === id));
  // telefones: só o dono e os administradores (e a própria pessoa)
  N.ehAdmin = () => !!(N.eu && (A.isDono() || N.eu.administrador));
  N.vePhones = (id) => N.ehAdmin() || !!(N.eu && id && N.eu.pessoa_id === id);

  /* ------------------------------------------------ editor de foto: girar, mover, aproximar */
  // src: File/Blob ou endereço da imagem. Devolve { blob, estado } ou null.
  N.editorFoto = async (src, opts) => {
    opts = opts || {};
    const url = typeof src === 'string' ? src : URL.createObjectURL(src);
    let img;
    try {
      img = await new Promise((res, rej) => {
        const i = new Image(); if (typeof src === 'string') i.crossOrigin = 'anonymous';
        i.onload = () => res(i); i.onerror = () => rej(new Error('Não foi possível abrir esta foto.')); i.src = url;
      });
    } catch (e) { A.toast(e.message, 'err'); return null; }
    const ini = opts.estado || {};
    const st = { rot: ini.rot || 0, fino: ini.fino || 0, zoom: ini.zoom || 1, px: ini.px || 0, py: ini.py || 0, formato: ini.formato || opts.formato || 'quadrada' };
    const W0 = img.naturalWidth, H0 = img.naturalHeight;
    let cv, ctx, Fw = 0, Fh = 0;
    const rad = (g) => g * Math.PI / 180;
    const dims = () => (st.rot % 180 === 0 ? [W0, H0] : [H0, W0]);
    function quadro() {
      const [iw, ih] = dims();
      const A2 = st.formato === 'quadrada' ? 1 : st.formato === '3x4' ? 3 / 4 : st.formato === '4x3' ? 4 / 3 : iw / ih;
      const maxW = Math.min(560, (cv.parentElement.clientWidth || 360));
      const maxH = Math.max(220, Math.min(window.innerHeight * 0.5, 520));
      let w = maxW, h = w / A2; if (h > maxH) { h = maxH; w = h * A2; }
      Fw = Math.round(w); Fh = Math.round(h);
      const dpr = window.devicePixelRatio || 1;
      cv.width = Math.round(Fw * dpr); cv.height = Math.round(Fh * dpr); cv.style.width = Fw + 'px'; cv.style.height = Fh + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    function escalas() {
      const [iw, ih] = dims(); const c = Math.abs(Math.cos(rad(st.fino))), sn = Math.abs(Math.sin(rad(st.fino)));
      const s0 = Math.max((Fw * c + Fh * sn) / iw, (Fw * sn + Fh * c) / ih);
      return { s: s0 * st.zoom, iw, ih, c, sn };
    }
    function prender() {
      // o quadro precisa ficar sempre dentro da foto
      const { s, iw, ih, c, sn } = escalas();
      const ex = (Fw / 2) * c + (Fh / 2) * sn, ey = (Fw / 2) * sn + (Fh / 2) * c;
      const a = rad(st.fino), ca = Math.cos(a), sa = Math.sin(a);
      // centro do quadro nas coordenadas da foto (sem o giro fino)
      let qx = -(ca * st.px + sa * st.py), qy = -(-sa * st.px + ca * st.py);
      const lx = Math.max(0, s * iw / 2 - ex), ly = Math.max(0, s * ih / 2 - ey);
      qx = Math.max(-lx, Math.min(lx, qx)); qy = Math.max(-ly, Math.min(ly, qy));
      st.px = -(ca * qx - sa * qy); st.py = -(sa * qx + ca * qy);
    }
    function pintar(g, w, h, k, guia) {
      const { s } = escalas();
      g.save(); g.fillStyle = '#222'; g.fillRect(0, 0, w, h);
      g.translate(w / 2 + st.px * k, h / 2 + st.py * k);
      g.rotate(rad(st.rot + st.fino)); g.scale(s * k, s * k);
      g.imageSmoothingQuality = 'high';
      g.drawImage(img, -W0 / 2, -H0 / 2);
      g.restore();
      if (guia) {
        g.save(); g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 1;
        for (const t of [1 / 3, 2 / 3]) { g.beginPath(); g.moveTo(w * t, 0); g.lineTo(w * t, h); g.moveTo(0, h * t); g.lineTo(w, h * t); g.stroke(); }
        if (st.formato === 'quadrada') {
          g.fillStyle = 'rgba(0,0,0,.38)'; g.beginPath(); g.rect(0, 0, w, h); g.arc(w / 2, h / 2, Math.min(w, h) / 2 - 1, 0, Math.PI * 2, true); g.fill('evenodd');
          g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 2; g.beginPath(); g.arc(w / 2, h / 2, Math.min(w, h) / 2 - 1, 0, Math.PI * 2); g.stroke();
        }
        g.restore();
      }
    }
    const desenhar = () => { if (!ctx) return; prender(); pintar(ctx, Fw, Fh, 1, true); };
    const FMT = [['quadrada', 'Quadrada (foto principal)'], ['3x4', 'Retrato 3×4'], ['4x3', 'Paisagem 4×3'], ['original', 'Formato original']];
    const v = await A.modal(`<h2>Ajustar foto${opts.titulo ? ' <small class="muted">de ' + esc(opts.titulo) + '</small>' : ''}</h2>
      <div class="pe-wrap"><canvas id="peCv" tabindex="0" aria-label="Foto: arraste para mover; use + e − para aproximar"></canvas></div>
      <p class="muted pe-dica">Arraste para centralizar a pessoa. Aproxime com o controle, a roda do mouse ou dois dedos.</p>
      <div class="pe-ctl">
        <div class="row wrap"><button class="btn sm" data-pe="esq" aria-label="Girar 90° para a esquerda">⟲ 90°</button><button class="btn sm" data-pe="dir" aria-label="Girar 90° para a direita">⟳ 90°</button>
          <button class="btn sm ghost" data-pe="zero">Recomeçar</button></div>
        <label class="rng">Aproximar <span class="row"><button class="btn sm ghost" data-pe="menos" aria-label="Afastar">−</button><input type="range" id="peZoom" min="1" max="5" step="0.01" value="${st.zoom}"><button class="btn sm ghost" data-pe="mais" aria-label="Aproximar">+</button></span></label>
        <label class="rng">Endireitar <span class="row"><input type="range" id="peFino" min="-30" max="30" step="0.5" value="${st.fino}"><output id="peFinoOut">${st.fino}°</output></span></label>
        <label>Formato<select id="peFmt">${FMT.map(([k, l]) => `<option value="${k}"${k === st.formato ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
      </div>
      <div class="row end"><button class="btn" data-close="">Cancelar</button><button class="btn pri" data-act="ok">Usar esta foto</button></div>`, {
      onMount(box, close) {
        cv = $('#peCv', box); ctx = cv.getContext('2d');
        quadro(); desenhar(); setTimeout(() => { quadro(); desenhar(); }, 30);
        const zoomEl = $('#peZoom', box), finoEl = $('#peFino', box), finoOut = $('#peFinoOut', box);
        const setZoom = (z) => { st.zoom = Math.max(1, Math.min(5, z)); zoomEl.value = st.zoom; desenhar(); };
        zoomEl.addEventListener('input', () => setZoom(+zoomEl.value));
        finoEl.addEventListener('input', () => { st.fino = +finoEl.value; finoOut.textContent = st.fino + '°'; desenhar(); });
        $('#peFmt', box).addEventListener('change', (e) => { st.formato = e.target.value; quadro(); desenhar(); });
        box.addEventListener('click', (e) => {
          const b = e.target.closest('[data-pe]');
          if (b) {
            const a = b.dataset.pe;
            if (a === 'esq' || a === 'dir') { st.rot = (st.rot + (a === 'dir' ? 90 : 270)) % 360; const t = st.px; st.px = a === 'dir' ? -st.py : st.py; st.py = a === 'dir' ? t : -t; quadro(); desenhar(); }
            else if (a === 'mais') setZoom(st.zoom * 1.15);
            else if (a === 'menos') setZoom(st.zoom / 1.15);
            else if (a === 'zero') { st.rot = 0; st.fino = 0; st.zoom = 1; st.px = 0; st.py = 0; finoEl.value = 0; finoOut.textContent = '0°'; zoomEl.value = 1; quadro(); desenhar(); }
            return;
          }
          if (e.target.closest('[data-act="ok"]')) close('ok');
        });
        // arrastar e pinçar
        const ptrs = new Map(); let ult = null;
        const meio = () => { const a = Array.from(ptrs.values()); return a.length === 2 ? { x: (a[0].x + a[1].x) / 2, y: (a[0].y + a[1].y) / 2, d: Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) } : a[0]; };
        cv.addEventListener('pointerdown', (e) => { cv.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); ult = meio(); e.preventDefault(); });
        cv.addEventListener('pointermove', (e) => {
          if (!ptrs.has(e.pointerId)) return;
          ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
          const m = meio(); if (!ult || !m) { ult = m; return; }
          st.px += m.x - ult.x; st.py += m.y - ult.y;
          if (m.d && ult.d) setZoom(st.zoom * (m.d / ult.d)); else desenhar();
          ult = m;
        });
        const fim = (e) => { ptrs.delete(e.pointerId); ult = meio() || null; };
        cv.addEventListener('pointerup', fim); cv.addEventListener('pointercancel', fim);
        cv.addEventListener('wheel', (e) => { e.preventDefault(); setZoom(st.zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1)); }, { passive: false });
        cv.addEventListener('keydown', (e) => {
          const passo = e.shiftKey ? 30 : 8;
          if (e.key === 'ArrowLeft') st.px -= passo; else if (e.key === 'ArrowRight') st.px += passo;
          else if (e.key === 'ArrowUp') st.py -= passo; else if (e.key === 'ArrowDown') st.py += passo;
          else if (e.key === '+' || e.key === '=') return setZoom(st.zoom * 1.1);
          else if (e.key === '-') return setZoom(st.zoom / 1.1);
          else return;
          e.preventDefault(); desenhar();
        });
        cv.style.touchAction = 'none';
      }
    });
    if (typeof src !== 'string') URL.revokeObjectURL(url);
    if (v !== 'ok') return null;
    // saída: até 1400 px no lado maior, sem passar da resolução que a foto tem
    const { s } = escalas();
    const k = Math.max(0.2, Math.min(1400 / Math.max(Fw, Fh), 1 / s));
    const out = document.createElement('canvas'); out.width = Math.round(Fw * k); out.height = Math.round(Fh * k);
    pintar(out.getContext('2d'), out.width, out.height, k, false);
    try {
      const blob = await new Promise((res, rej) => out.toBlob(b => b ? res(b) : rej(new Error('Falha ao gerar a foto.')), 'image/jpeg', 0.88));
      return { blob, estado: { rot: st.rot, fino: st.fino, zoom: st.zoom, px: st.px, py: st.py, formato: st.formato } };
    } catch (e) {
      A.toast('Não foi possível gerar a foto ajustada (a imagem pode estar protegida contra cópia).', 'err');
      return null;
    }
  };
  // ajustar uma foto que já está na árvore: o dono troca na hora; os outros mandam para aprovação
  N.ajustarFoto = async (id, i) => {
    const p = T().people[id]; if (!p) return;
    const f = i < 0 ? p.photo : (p.fotos || [])[i]; if (!f) return;
    let src = N.fotoUrl(f);
    if (!src && f.path) { pedidas.add(f.path); await buscarUrls(false); src = N.fotoUrl(f); }
    if (!src) { A.toast('Não foi possível abrir esta foto.', 'err'); return; }
    // baixa a foto inteira para editar aqui mesmo (assim o navegador deixa gerar a nova)
    let original;
    try {
      const resp = await fetch(src, { cache: 'no-store' });
      if (!resp.ok) throw new Error(resp.status);
      original = await resp.blob();
    } catch (e) { A.toast('Não foi possível abrir esta foto para ajustar.', 'err'); return; }
    const r = await N.editorFoto(original, { formato: i < 0 ? 'quadrada' : 'original', titulo: AF.fullName(p) });
    if (!r) return;
    try {
      if (A.isDono()) {
        const path = await N.subirFoto(id, r.blob);
        const b = A.batch('Ajustar foto de ' + A.name(id));
        const cur = T().people[id];
        const troca = (x) => { const o = Object.assign({}, x, { path }); delete o.src; return o; };
        if (i < 0) AF.updatePerson(b, id, { photo: troca(cur.photo) });
        else { const fotos = (cur.fotos || []).slice(); fotos[i] = troca(fotos[i]); AF.updatePerson(b, id, { fotos }); }
        A.commit(b);
        A.toast('Foto ajustada.');
      } else {
        const path = await N.subirFoto('pendentes/' + N.eu.id, r.blob);
        await rpc('enviar_sugestao', { p_tipo: 'foto', p_pessoa: id, p_dados: { caminho: path, principal: i < 0, substitui: f.path || null, mensagem: 'Ajuste de foto' } });
        A.toast('Ajuste enviado. A foto muda depois da aprovação.');
      }
    } catch (e) { A.toast('Não foi possível salvar o ajuste: ' + N.msgErro(e), 'err'); }
  };

  // diálogo único de foto: o dono grava direto; os outros enviam para aprovação
  N.dialogoFoto = async (id, preset) => {
    const t = T(); const p = t.people[id]; if (!p || p.resumo) return;
    if (!N.podeEnviarFoto()) { A.toast('Sua conta não envia fotos.'); return; }
    const dono = A.isDono();
    let estado = { file: preset && preset.file || null, principal: preset ? !!preset.principal : !p.photo, outras: [], msg: '', ajuste: null, editada: null };
    for (;;) {
      const v = await A.modal(`<h2>${dono ? 'Adicionar foto' : 'Enviar foto'} <small class="muted">de ${esc(AF.fullName(p))}</small></h2>
        ${dono ? '' : '<p class="muted">A foto aparece para todos depois que o dono da árvore aprovar.</p>'}
        <label class="file ft"><input type="file" id="ftArq" accept="image/*"><span>${estado.file ? 'Trocar foto (' + esc(estado.file.name || 'imagem') + ')' : 'Escolher foto'}</span></label>
        <div class="ftprev" id="ftPrev">${estado.file ? '<img alt="">' : ''}</div>
        <div class="row"><button class="btn sm" data-act="ajustar"${estado.file ? '' : ' hidden'}>Ajustar: girar, mover, aproximar${estado.editada ? ' (ajustada)' : ''}</button></div>
        <label class="chk"><input type="checkbox" id="ftPrin"${estado.principal ? ' checked' : ''}> ${dono ? 'Usar como foto principal' : 'Sugerir como foto principal'}</label>
        <p class="flbl">Quem mais aparece na foto? <small class="muted">(opcional; a foto entra na galeria de cada um)</small></p>
        <div class="chips">${estado.outras.map(o => `<span class="chip">${esc(A.name(o))} <button class="lnk" data-tira="${esc(o)}" aria-label="Tirar">×</button></span>`).join('')}<button class="btn sm ghost" data-act="marcar">+ Marcar pessoa</button></div>
        ${dono ? '' : `<label>Recado para o dono (opcional)<textarea id="ftMsg" rows="2" maxlength="500">${esc(estado.msg)}</textarea></label>`}
        <div class="row end"><button class="btn" data-close="">Cancelar</button><button class="btn pri" data-act="ok"${estado.file ? '' : ' disabled'}>${dono ? 'Salvar foto' : 'Enviar para aprovação'}</button></div>`, {
        onMount(box, close) {
          const prev = $('#ftPrev', box), ok = box.querySelector('[data-act="ok"]');
          const mostra = () => { if (!estado.file) return; const u = URL.createObjectURL(estado.editada || estado.file); prev.innerHTML = `<img alt="" src="${u}">`; };
          mostra();
          const ler = () => { estado.principal = $('#ftPrin', box).checked; const m = $('#ftMsg', box); if (m) estado.msg = m.value; };
          $('#ftArq', box).addEventListener('change', (e) => { const f = e.target.files[0]; if (!f) return; estado.file = f; estado.editada = null; estado.ajuste = null; mostra(); ok.disabled = false; box.querySelector('[data-act="ajustar"]').hidden = false; box.querySelector('label.file span').textContent = 'Trocar foto (' + (f.name || 'imagem') + ')'; });
          box.addEventListener('click', (e) => {
            const tira = e.target.closest('[data-tira]');
            if (tira) { ler(); estado.outras = estado.outras.filter(x => x !== tira.dataset.tira); close('re'); return; }
            if (e.target.closest('[data-act="marcar"]')) { ler(); close('marcar'); return; }
            if (e.target.closest('[data-act="ajustar"]')) { ler(); close('ajustar'); return; }
            if (e.target.closest('[data-act="ok"]')) { ler(); close('ok'); }
          });
        }
      });
      if (v === 're') continue;
      if (v === 'ajustar') {
        const r = await N.editorFoto(estado.file, { formato: estado.principal ? 'quadrada' : 'original', estado: estado.ajuste, titulo: AF.fullName(p) });
        if (r) { estado.editada = r.blob; estado.ajuste = r.estado; }
        continue;
      }
      if (v === 'marcar') {
        const o = await A.pickPerson('Quem mais aparece na foto?', { exclude: [id].concat(estado.outras) });
        if (o && !estado.outras.includes(o) && o !== id && !(T().people[o] || {}).resumo) estado.outras.push(o);
        continue;
      }
      if (v !== 'ok' || !estado.file) return;
      break;
    }
    A.toast(dono ? 'Enviando foto…' : 'Enviando foto para aprovação…');
    try {
      const blob = estado.editada || await N.reduzir(estado.file, 1400);
      if (dono) {
        const path = await N.subirFoto(id, blob);
        const extras = [];
        for (const o of estado.outras) extras.push([o, await N.subirFoto(o, blob)]);
        const b = A.batch('Foto de ' + A.name(id));
        const cur = T().people[id];
        if (estado.principal) AF.updatePerson(b, id, { photo: { path }, fotos: cur.photo ? (cur.fotos || []).concat([cur.photo]) : (cur.fotos || []) });
        else if (!cur.photo) AF.updatePerson(b, id, { photo: { path } });
        else AF.updatePerson(b, id, { fotos: (cur.fotos || []).concat([{ path }]) });
        for (const [o, pth] of extras) {
          const po = T().people[o]; if (!po) continue;
          if (!po.photo) AF.updatePerson(b, o, { photo: { path: pth } }); else AF.updatePerson(b, o, { fotos: (po.fotos || []).concat([{ path: pth }]) });
        }
        A.commit(b);
        A.toast('Foto salva.');
      } else {
        const path = await N.subirFoto('pendentes/' + N.eu.id, blob);
        await rpc('enviar_sugestao', { p_tipo: 'foto', p_pessoa: id, p_dados: { caminho: path, principal: estado.principal, outras: estado.outras, mensagem: estado.msg || '' } });
        A.toast('Foto enviada. Ela aparece depois da aprovação.');
      }
    } catch (e) { A.toast('Não foi possível enviar a foto: ' + N.msgErro(e), 'err'); }
  };
  // troca direta da foto principal (só o dono)
  A.uploadPhoto = async (id, file, extra) => {
    if (!A.isDono()) return N.dialogoFoto(id, { file, principal: !extra });
    A.toast('Enviando foto…');
    try {
      const blob = await N.reduzir(file, 1400);
      const path = await N.subirFoto(id, blob);
      const b = A.batch('Foto de ' + A.name(id));
      const cur = T().people[id];
      if (extra && cur.photo) AF.updatePerson(b, id, { fotos: (cur.fotos || []).concat([{ path }]) });
      else AF.updatePerson(b, id, { photo: { path }, fotos: cur.photo ? (cur.fotos || []).concat([cur.photo]) : (cur.fotos || []) });
      A.commit(b);
      A.toast(extra ? 'Foto adicionada à galeria.' : 'Foto salva.');
    } catch (e) { A.toast('Não foi possível enviar a foto: ' + N.msgErro(e), 'err'); }
  };

  /* ------------------------------------------------ pedidos e sugestões */
  N.pedirExclusao = async (id) => {
    const p = T().people[id]; if (!p) return;
    const v = await A.modal(`<h2>Pedir exclusão</h2><p>${esc(AF.fullName(p))} só sai da árvore depois que o dono confirmar. Se ele aprovar, a pessoa vai para a lixeira e pode ser recuperada.</p>
      <label>Motivo<textarea id="pxMot" rows="3" maxlength="500" placeholder="Ex.: cadastro duplicado de…"></textarea></label>
      <div class="row end"><button class="btn" data-close="">Cancelar</button><button class="btn pri" data-act="ok">Enviar pedido</button></div>`, {
      onMount(box, close) { box.addEventListener('click', (e) => { if (e.target.closest('[data-act="ok"]')) close({ m: $('#pxMot', box).value.trim() }); }); }
    });
    if (!v) return;
    try { await rpc('enviar_sugestao', { p_tipo: 'exclusao', p_pessoa: id, p_dados: { motivo: v.m } }); A.toast('Pedido de exclusão enviado ao dono da árvore.'); }
    catch (e) { A.toast('Não foi possível enviar o pedido: ' + N.msgErro(e), 'err'); }
  };
  N.sugerirEdicao = async (id, proposto) => {
    try { await rpc('enviar_sugestao', { p_tipo: 'edicao', p_pessoa: id, p_dados: { pessoa: proposto } }); A.toast('Sugestão enviada. As mudanças aparecem depois da aprovação.'); return true; }
    catch (e) { A.toast('Não foi possível enviar a sugestão: ' + N.msgErro(e), 'err'); return false; }
  };
  const TIPO = { foto: 'Foto', exclusao: 'Pedido de exclusão', edicao: 'Correção no próprio cadastro', documento: 'Documento', historia: 'Lembrança', rostos: 'Rostos marcados' };
  const STATUS = { pendente: 'aguardando', aprovada: 'aprovada', recusada: 'recusada' };
  N.TIPO = TIPO; N.STATUS = STATUS;
  N.minhasSugestoes = async () => {
    let lista = [];
    try { lista = await rpc('listar_sugestoes'); } catch (e) { A.toast('Não foi possível abrir: ' + N.msgErro(e), 'err'); return; }
    await A.modal(`<h2>Minhas sugestões</h2>
      ${lista.length ? `<ul class="slist">${lista.map(s => `<li><b>${esc(TIPO[s.tipo] || s.tipo)}</b> · ${esc(s.pessoa_nome || s.pessoa_id)}
        <span class="badge ${esc(s.status)}">${esc(STATUS[s.status] || s.status)}</span><br><small class="muted">${esc(new Date(s.criado_em).toLocaleString('pt-BR'))}${s.nota ? ' · ' + esc(s.nota) : ''}</small></li>`).join('')}</ul>` : '<p class="muted">Você ainda não enviou sugestões.</p>'}
      <div class="row end"><button class="btn" data-close="">Fechar</button></div>`);
  };

  /* ------------------------------------------------ exclusão pelo dono (vai para a lixeira) */
  N.excluirPessoa = async (id, sug) => {
    const t = T(); const p = t.people[id]; if (!p) return false;
    const snapshot = { pessoa: AF.clone(p), familias: {} };
    const b = A.batch('Excluir ' + AF.fullName(p));
    AF.deletePerson(b, id);
    for (const fid of Object.keys(b.before.families)) if (b.before.families[fid]) snapshot.familias[fid] = b.before.families[fid];
    const extra = { lixeira: [{ pessoa_id: id, nome: AF.fullName(p), snapshot, pedido_por: sug ? sug.autor : null }] };
    if (sug) extra.sugestao = { id: sug.id, status: 'aprovada' };
    try {
      await N.gravarAgora(b, 'Excluir ' + AF.fullName(p), extra);
      if (S.drawer === id) { S.drawer = null; A.drawer(); }
      return true;
    } catch (e) { A.toast('Não foi possível excluir: ' + N.msgErro(e), 'err'); return false; }
  };
  N.restaurar = async (item) => {
    let r;
    try { r = await rpc('ler_lixeira', { p_id: item.id }); } catch (e) { A.toast('Não foi possível abrir: ' + N.msgErro(e), 'err'); return false; }
    const snap = r && r.snapshot; if (!snap || !snap.pessoa) return false;
    const p = snap.pessoa; const t = T();
    if (t.people[p.id]) { A.toast('Já existe uma pessoa com o código ' + p.id + '.', 'err'); return false; }
    const b = A.batch('Restaurar ' + (item.nome || p.id));
    b.touchP(p.id);
    t.people[p.id] = Object.assign(AF.normalizePerson(AF.clone(p)), { famc: [], fams: [] });
    const recriar = (fid) => {
      if (t.families[fid] || !snap.familias || !snap.familias[fid]) return !!t.families[fid];
      const sf = snap.familias[fid];
      b.touchF(fid);
      t.families[fid] = Object.assign(AF.normalizeFamily(AF.clone(sf)), { husb: null, wife: null, children: [] });
      for (const role of ['husb', 'wife']) if (sf[role] && sf[role] !== p.id && t.people[sf[role]]) AF.linkSpouse(b, fid, role, sf[role]);
      for (const c of sf.children || []) if (c !== p.id && t.people[c]) AF.linkChild(b, fid, c);
      return true;
    };
    let avisos = 0;
    for (const fid of p.famc || []) if (recriar(fid)) AF.linkChild(b, fid, p.id); else avisos++;
    for (const fid of p.fams || []) {
      if (!recriar(fid)) { avisos++; continue; }
      const sf = snap.familias && snap.familias[fid];
      const role = sf ? (sf.husb === p.id ? 'husb' : 'wife') : AF.roleFor(p.sex, t.families[fid]);
      if (role && !t.families[fid][role]) AF.linkSpouse(b, fid, role, p.id); else avisos++;
    }
    try {
      await N.gravarAgora(b, 'Restaurar ' + (item.nome || p.id), { restaurar: item.id });
      A.toast((item.nome || 'Pessoa') + ' voltou para a árvore.' + (avisos ? ' Alguns vínculos não puderam ser refeitos; confira a família.' : ''));
      return true;
    } catch (e) { A.toast('Não foi possível restaurar: ' + N.msgErro(e), 'err'); return false; }
  };

  /* ------------------------------------------------ pacote (.zip) com dados e fotos */
  N.lerZip = async (buf) => {
    const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
    // localiza o diretório central (fim do arquivo)
    let end = -1;
    for (let i = buf.length - 22; i >= Math.max(0, buf.length - 70000); i--) if (dv.getUint32(i, true) === 0x06054b50) { end = i; break; }
    if (end < 0) throw new Error('Arquivo .zip inválido.');
    const total = dv.getUint16(end + 10, true);
    let off = dv.getUint32(end + 16, true);
    const out = new Map();
    for (let k = 0; k < total; k++) {
      if (dv.getUint32(off, true) !== 0x02014b50) throw new Error('Arquivo .zip inválido.');
      const method = dv.getUint16(off + 10, true), csize = dv.getUint32(off + 20, true);
      const nlen = dv.getUint16(off + 28, true), xlen = dv.getUint16(off + 30, true), clen = dv.getUint16(off + 32, true);
      const local = dv.getUint32(off + 42, true);
      const name = new TextDecoder().decode(buf.slice(off + 46, off + 46 + nlen));
      off += 46 + nlen + xlen + clen;
      if (name.endsWith('/')) continue;
      const lnl = dv.getUint16(local + 26, true), lxl = dv.getUint16(local + 28, true);
      const start = local + 30 + lnl + lxl;
      let data = buf.slice(start, start + csize);
      if (method === 8) {
        if (!('DecompressionStream' in window)) throw new Error('Este navegador não abre .zip compactado.');
        const ds = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
        data = new Uint8Array(await new Response(ds).arrayBuffer());
      } else if (method !== 0) throw new Error('Formato de compactação não suportado.');
      out.set(name, data);
    }
    return out;
  };

  /* ------------------------------------------------ telas de entrada */
  function telaBase(html) {
    document.body.classList.add('sem-acesso');
    S.ready = false;
    $('#drawer').hidden = true;
    const root = $('#view'); root.className = 'view v-entrada'; root.onclick = null;
    root.innerHTML = `<section class="entrada"><img class="cover" src="img/capa.jpg" alt="Capa do Albero di Famiglia: ratinho de boné verde, branco e vermelho tocando violão sob uma árvore"><div class="ecard">${html}</div></section>`;
    return root;
  }
  function telaConfig() {
    telaBase(`<h1>Falta configurar</h1><p>Preencha o endereço e a chave pública do Supabase no arquivo <code>config.js</code> deste site. O passo a passo está no README do repositório.</p>`);
  }
  function msg(root, t, erro) { const el = $('#aMsg', root); if (el) { el.textContent = t; el.className = 'amsg' + (erro ? ' err' : ''); } }
  function telaEntrada(modo) {
    const nome = CFG.nomeArvore || 'Árvore da família';
    const abas = `<div class="seg tabs2" role="tablist"><button type="button" data-m="entrar" class="${modo === 'entrar' ? 'on' : ''}">Entrar</button><button type="button" data-m="criar" class="${modo === 'criar' ? 'on' : ''}">Criar conta</button></div>`;
    let corpo;
    if (modo === 'criar') corpo = `<form id="fConta" autocomplete="on">
        <label>Seu nome completo<input id="aNome" autocomplete="name" required maxlength="120"></label>
        <label>E-mail<input id="aEmail" type="email" autocomplete="email" required></label>
        <label>Senha <small class="muted">(pelo menos 8 caracteres)</small><input id="aSenha" type="password" autocomplete="new-password" required minlength="8"></label>
        <label>Repita a senha<input id="aSenha2" type="password" autocomplete="new-password" required minlength="8"></label>
        <button class="btn pri lg" type="submit">Criar conta</button></form>`;
    else if (modo === 'esqueci') corpo = `<form id="fEsq"><p>Digite o e-mail da sua conta. Se ele estiver cadastrado, chega um link para criar uma senha nova.</p>
        <label>E-mail<input id="aEmail" type="email" autocomplete="email" required></label>
        <button class="btn pri lg" type="submit">Enviar link</button> <button type="button" class="lnk" data-m="entrar">Voltar</button></form>`;
    else corpo = `<form id="fEntrar" autocomplete="on">
        <label>E-mail<input id="aEmail" type="email" autocomplete="email" required></label>
        <label>Senha<input id="aSenha" type="password" autocomplete="current-password" required></label>
        <button class="btn pri lg" type="submit">Entrar</button> <button type="button" class="lnk" data-m="esqueci">Esqueci a senha</button></form>`;
    const root = telaBase(`<h1>Albero di Famiglia</h1><p class="sub">${esc(nome)}</p>
      <p class="muted">Para ver a árvore, entre com sua conta ou crie uma e peça acesso. Cada pedido é aprovado pelo responsável pela árvore.</p>
      ${modo === 'esqueci' ? '' : abas}${corpo}<p id="aMsg" class="amsg" role="status" aria-live="polite"></p>`);
    root.onclick = (e) => { const m = e.target.closest('[data-m]'); if (m) telaEntrada(m.dataset.m); };
    const f = $('form', root); const first = $('input', f); if (first) setTimeout(() => { if (!f.contains(document.activeElement)) first.focus(); }, 30);
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const bt = $('button[type="submit"]', f); bt.disabled = true;
      const email = $('#aEmail', f).value.trim();
      try {
        if (modo === 'entrar') {
          msg(root, 'Entrando…');
          const { error } = await sb.auth.signInWithPassword({ email, password: $('#aSenha', f).value });
          if (error) throw error;
          await carregarTudo(true);
        } else if (modo === 'criar') {
          const nome2 = $('#aNome', f).value.trim(), s1 = $('#aSenha', f).value, s2 = $('#aSenha2', f).value;
          if (s1 !== s2) throw new Error('As duas senhas não são iguais.');
          if (s1.length < 8) throw new Error('A senha precisa de pelo menos 8 caracteres.');
          msg(root, 'Criando a conta…');
          const { data, error } = await sb.auth.signUp({ email, password: s1, options: { data: { nome: nome2 }, emailRedirectTo: location.origin + location.pathname } });
          if (error) throw error;
          try { sessionStorage.setItem('af-nome', nome2); } catch (x) { /* ok */ }
          if (data && data.session) await carregarTudo(true);
          else telaBase(`<h1>Confirme seu e-mail</h1><p>Enviamos um link para <b>${esc(email)}</b>. Abra o e-mail, clique no link e depois volte aqui para entrar.</p>
            <p class="muted">Não chegou? Veja a caixa de spam ou peça ajuda ao responsável pela árvore.</p><button class="btn" data-m="entrar">Voltar para Entrar</button>`).onclick = (ev) => { if (ev.target.closest('[data-m]')) telaEntrada('entrar'); };
        } else if (modo === 'esqueci') {
          msg(root, 'Enviando…');
          const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
          if (error) throw error;
          msg(root, 'Se este e-mail tiver conta, o link chega em alguns minutos. Se não chegar, peça ajuda ao responsável pela árvore.');
        }
      } catch (err) {
        msg(root, err && err.message && /senha|iguais/.test(err.message) ? err.message : 'Não deu certo: ' + N.msgErro(err) + '.', true);
      } finally { bt.disabled = false; }
    });
  }
  function telaNovaSenha() {
    const root = telaBase(`<h1>Nova senha</h1><form id="fNova"><label>Nova senha <small class="muted">(pelo menos 8 caracteres)</small><input id="nSenha" type="password" autocomplete="new-password" required minlength="8"></label>
      <label>Repita a senha<input id="nSenha2" type="password" autocomplete="new-password" required minlength="8"></label>
      <button class="btn pri lg" type="submit">Salvar senha</button></form><p id="aMsg" class="amsg" role="status"></p>`);
    $('form', root).addEventListener('submit', async (e) => {
      e.preventDefault();
      const a = $('#nSenha', root).value, b = $('#nSenha2', root).value;
      if (a !== b) return msg(root, 'As duas senhas não são iguais.', true);
      try {
        const { error } = await sb.auth.updateUser({ password: a });
        if (error) throw error;
        N.recuperando = false;
        try { history.replaceState(null, '', location.pathname); } catch (x) { /* ok */ }
        msg(root, 'Senha salva. Abrindo a árvore…');
        await carregarTudo(true);
      } catch (err) { msg(root, 'Não deu certo: ' + N.msgErro(err) + '.', true); }
    });
  }
  function telaPedido(d) {
    const eu = d.eu;
    let nomeSalvo = eu.nome || '';
    try { nomeSalvo = nomeSalvo || sessionStorage.getItem('af-nome') || ''; } catch (x) { /* ok */ }
    const donoCard = !d.dono_definido ? `<div class="aviso"><b>Esta árvore ainda não tem dono.</b> Se você é o responsável por ela, assuma agora; depois disso, ninguém mais consegue.
      <div class="row"><button class="btn pri" data-a="dono">Sou o dono da árvore</button></div></div>` : '';
    let html;
    if (eu.status === 'pendente') html = `<h1>Pedido enviado</h1><p>Olá, ${esc(eu.nome || eu.email)}. Seu pedido de acesso está com o responsável pela árvore. Assim que ele aprovar, a árvore aparece aqui.</p>
      <div class="row wrap"><button class="btn pri" data-a="ver">Verificar agora</button><button class="btn" data-a="editar">Corrigir meu pedido</button><button class="btn ghost" data-a="sair">Sair</button></div>`;
    else if (eu.status === 'bloqueado') html = `<h1>Acesso suspenso</h1><p>O acesso desta conta (${esc(eu.email)}) foi suspenso pelo responsável pela árvore.</p><div class="row"><button class="btn" data-a="sair">Sair</button></div>`;
    else html = `<h1>${eu.status === 'recusado' ? 'Pedido não aprovado' : 'Pedir acesso'}</h1>
      ${eu.status === 'recusado' ? '<p>Seu pedido anterior não foi aprovado. Se quiser, envie de novo explicando quem você é.</p>' : `<p>Você entrou como <b>${esc(eu.email)}</b>. Conte quem você é para o responsável liberar o acesso.</p>`}
      <form id="fPed"><label>Seu nome completo<input id="pNome" required maxlength="120" value="${esc(nomeSalvo)}"></label>
      <label>Como você é parente da família? <small class="muted">(ex.: neta do Duhi e da Maria Luiza)</small><textarea id="pMsg" rows="3" maxlength="1000">${esc(eu.mensagem || '')}</textarea></label>
      <div class="row wrap"><button class="btn pri" type="submit">Enviar pedido</button><button class="btn ghost" type="button" data-a="sair">Sair</button></div></form>`;
    const root = telaBase(html + donoCard + '<p id="aMsg" class="amsg" role="status"></p>');
    root.onclick = async (e) => {
      const a = e.target.closest('[data-a]'); if (!a) return;
      if (a.dataset.a === 'sair') return N.sair();
      if (a.dataset.a === 'ver') { msg(root, 'Verificando…'); return carregarTudo(true); }
      if (a.dataset.a === 'editar') return telaPedido(Object.assign({}, d, { eu: Object.assign({}, eu, { status: 'novo' }) }));
      if (a.dataset.a === 'dono') {
        const ok = await A.confirm('Assumir a árvore?', 'Você vira o dono: aprova acessos, fotos e exclusões. Só uma conta pode ser dona.', 'Sou o dono');
        if (!ok) return;
        try { await rpc('assumir_dono'); await carregarTudo(true); } catch (err) { msg(root, 'Não deu certo: ' + N.msgErro(err) + '.', true); }
      }
    };
    const f = $('#fPed', root);
    if (f) f.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await rpc('pedir_acesso', { p_nome: $('#pNome', f).value.trim(), p_mensagem: $('#pMsg', f).value.trim() });
        await carregarTudo(true);
      } catch (err) { msg(root, 'Não deu certo: ' + N.msgErro(err) + '.', true); }
    });
  }

  /* ------------------------------------------------ conta e administração no cabeçalho */
  N.contaBotao = () => {
    const b = $('#bConta'); if (!b || !N.eu) return;
    const nome = N.eu.nome || N.eu.email || '';
    const ini = nome.split(/[\s@.]+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('') || '?';
    b.hidden = false; b.textContent = ini; b.title = nome + ' — ' + (NIVEL[N.eu.nivel] || '');
  };
  N.menuConta = async () => {
    if (!N.eu) return;
    const eu = N.eu;
    const pessoa = eu.pessoa_id && T().people[eu.pessoa_id] ? AF.fullName(T().people[eu.pessoa_id]) : '';
    const v = await A.modal(`<h2>${esc(eu.nome || eu.email)}</h2>
      <p class="muted">${esc(eu.email)}<br>${esc(NIVEL[eu.nivel] || '')}${pessoa ? ' · ligado a ' + esc(pessoa) : ''}</p>
      <ul class="tips">${eu.nivel === 'linha' ? '<li>Você vê seus ascendentes e descendentes; cônjuges aparecem só com o nome.</li>' : ''}
        ${eu.ver_contatos ? '<li>Você vê e-mails e telefones de pessoas vivas.</li>' : ''}
        ${eu.enviar_fotos && eu.nivel !== 'dono' ? '<li>Você pode enviar fotos; elas aparecem depois da aprovação.</li>' : ''}
        ${eu.nivel === 'editor' ? '<li>Você edita a árvore; exclusões viram pedidos para o dono.</li>' : ''}
        ${eu.pessoa_id && eu.nivel !== 'dono' && eu.nivel !== 'editor' ? '<li>No seu próprio cadastro, use “Sugerir correção”.</li>' : ''}</ul>
      <div class="menu">${eu.nivel !== 'dono' ? '<button class="btn" data-close="sug">Minhas sugestões</button>' : '<button class="btn" data-close="adm">Administração</button>'}
        ${pessoa ? '<button class="btn" data-close="eu">Ir para o meu cadastro</button>' : ''}
        <button class="btn" data-close="avisos">Meus avisos de aniversário</button>
        <button class="btn" data-close="sair">Sair desta conta</button></div>
      <div class="row end"><button class="btn" data-close="">Fechar</button></div>`);
    if (v === 'sair') N.sair();
    else if (v === 'sug') N.minhasSugestoes();
    else if (v === 'adm') A.show('admin');
    else if (v === 'avisos') A.show('avisos');
    else if (v === 'eu') A.setFocus(eu.pessoa_id, { drawer: true, view: 'familia' });
  };
  N.adminTab = () => {
    const a = $('#tabAdmin'); if (!a) return;
    a.hidden = !A.isDono();
    const n = (N.pend.acessos || 0) + (N.pend.sugestoes || 0);
    a.innerHTML = 'Administração' + (n ? ` <span class="nbadge">${n}</span>` : '');
  };
})();
