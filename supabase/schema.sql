-- =====================================================================
-- Albero di Famiglia — banco de dados no Supabase
-- Rode este arquivo inteiro uma vez no SQL Editor do Supabase.
-- Pode rodar de novo depois (para atualizar funções): ele não apaga dados.
--
-- Segurança: as tabelas ficam fechadas (RLS sem políticas). Todo acesso
-- passa pelas funções abaixo, que conferem quem é o usuário e o que ele
-- pode ver ou fazer. As fotos ficam num bucket privado com regras próprias.
-- =====================================================================

-- ------------------------------------------------------------ tabelas
create table if not exists public.config (
  chave text primary key,
  valor jsonb not null
);
insert into public.config(chave, valor) values ('rev', '0') on conflict (chave) do nothing;

create table if not exists public.perfis (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text,
  nome text not null default '',
  mensagem text not null default '',
  pessoa_id text,
  status text not null default 'pendente' check (status in ('pendente', 'aprovado', 'recusado', 'bloqueado')),
  nivel text check (nivel in ('linha', 'tudo', 'editor')),
  ver_contatos boolean not null default false,
  enviar_fotos boolean not null default true,
  criado_em timestamptz not null default now(),
  decidido_em timestamptz
);
-- administradores: veem e editam os telefones (o dono sempre é)
alter table public.perfis add column if not exists administrador boolean not null default false;

-- registros da árvore: mesma forma em todas as tabelas
create table if not exists public.pessoas (
  id text primary key check (id ~ '^[A-Za-z0-9_-]{1,60}$'),
  dados jsonb not null,
  versao int not null default 1,
  atualizado_em timestamptz not null default now(),
  atualizado_por uuid
);
create table if not exists public.familias (like public.pessoas including all);
create table if not exists public.fontes (like public.pessoas including all);
-- e-mails, telefones e fontes de pessoas vivas (só para quem tem permissão)
create table if not exists public.privado (like public.pessoas including all);
-- 'arvore' (nome, pessoa central) e 'extras' (linhas do GEDCOM)
create table if not exists public.meta (like public.pessoas including all);

create table if not exists public.sugestoes (
  id bigint generated always as identity primary key,
  tipo text not null check (tipo in ('foto', 'exclusao', 'edicao')),
  autor uuid not null,
  pessoa_id text not null,
  dados jsonb not null default '{}'::jsonb,
  status text not null default 'pendente' check (status in ('pendente', 'aprovada', 'recusada')),
  criado_em timestamptz not null default now(),
  decidido_em timestamptz,
  decidido_por uuid,
  nota text
);
create index if not exists sugestoes_status on public.sugestoes(status);
-- tipos de pedido que os parentes podem mandar (documentos, lembranças e marcação de rostos entraram depois)
alter table public.sugestoes drop constraint if exists sugestoes_tipo_check;
alter table public.sugestoes add constraint sugestoes_tipo_check check (tipo in ('foto', 'exclusao', 'edicao', 'documento', 'historia', 'rostos'));
create index if not exists sugestoes_autor on public.sugestoes(autor);

create table if not exists public.lixeira (
  id bigint generated always as identity primary key,
  pessoa_id text not null,
  nome text,
  snapshot jsonb not null,
  apagado_em timestamptz not null default now(),
  apagado_por uuid,
  pedido_por uuid
);

create table if not exists public.historico (
  id bigint generated always as identity primary key,
  lote uuid not null,
  descricao text,
  quem uuid,
  quando timestamptz not null default now(),
  tabela text not null,
  registro text not null,
  antes jsonb,
  depois jsonb,
  desfeito boolean not null default false
);
create index if not exists historico_lote on public.historico(lote);
create index if not exists historico_quando on public.historico(quando desc);

-- avisos de aniversário: a escolha de cada usuário (vale em todos os aparelhos dele)
create table if not exists public.avisos_usuario (
  user_id uuid primary key references auth.users(id) on delete cascade,
  dados jsonb not null default '{}'::jsonb,
  atualizado_em timestamptz not null default now()
);
alter table public.avisos_usuario add column if not exists ultimo_envio date;

-- notificações no celular: cada aparelho que aceitou receber avisos
create table if not exists public.push_inscricoes (
  endpoint text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  chaves jsonb not null,
  aparelho text,
  criado_em timestamptz not null default now(),
  visto_em timestamptz not null default now()
);
create index if not exists push_inscricoes_user on public.push_inscricoes(user_id);
-- par de chaves (VAPID) que assina as notificações; a privada só o envio diário lê
create table if not exists public.push_chaves (
  id int primary key default 1 check (id = 1),
  publica text not null,
  privada text not null,
  criado_em timestamptz not null default now()
);

-- tudo fechado: só as funções (SECURITY DEFINER) leem e gravam
do $$
declare t text;
begin
  foreach t in array array['config','perfis','pessoas','familias','fontes','privado','meta','sugestoes','lixeira','historico','avisos_usuario','push_inscricoes','push_chaves'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    -- o backup e o envio de avisos (chave secret / service_role) leem
    execute format('grant select on public.%I to service_role', t);
  end loop;
  -- o envio de avisos marca o dia enviado e tira aparelhos que não existem mais
  grant update (ultimo_envio) on public.avisos_usuario to service_role;
  grant delete on public.push_inscricoes to service_role;
end $$;

-- ------------------------------------------------------------ funções internas
create or replace function public.dono_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select (valor #>> '{}')::uuid from public.config where chave = 'dono'
$$;

create or replace function public.eh_dono() returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and auth.uid() = public.dono_id()
$$;

-- 'dono' | 'editor' | 'tudo' | 'linha' | null (sem acesso)
create or replace function public.meu_nivel() returns text
language sql stable security definer set search_path = '' as $$
  select case when public.eh_dono() then 'dono'
    else (select p.nivel from public.perfis p where p.user_id = auth.uid() and p.status = 'aprovado') end
$$;

-- a pessoa, todos os ascendentes e todos os descendentes
create or replace function public.linha_de(p_id text) returns table(id text)
language sql stable security definer set search_path = '' as $$
  with recursive
  anc(id) as (
    select p_id where p_id is not null
    union
    select x.pid
    from anc
    join public.familias f on (f.dados -> 'children') ? anc.id
    cross join lateral (values (f.dados ->> 'husb'), (f.dados ->> 'wife')) as x(pid)
    where x.pid is not null
  ),
  des(id) as (
    select p_id where p_id is not null
    union
    select c.cid
    from des
    join public.familias f on (f.dados ->> 'husb') = des.id or (f.dados ->> 'wife') = des.id
    cross join lateral jsonb_array_elements_text(coalesce(f.dados -> 'children', '[]'::jsonb)) as c(cid)
  )
  select anc.id from anc union select des.id from des
$$;

create or replace function public.pode_ver_pessoa(p text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare nv text := public.meu_nivel(); pid text;
begin
  if nv in ('dono', 'editor', 'tudo') then return true; end if;
  if nv = 'linha' then
    select pf.pessoa_id into pid from public.perfis pf where pf.user_id = auth.uid();
    return exists (select 1 from public.linha_de(pid) l where l.id = p);
  end if;
  return false;
end $$;

create or replace function public._pendencias() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'acessos', (select count(*) from public.perfis where status = 'pendente'),
    'sugestoes', (select count(*) from public.sugestoes where status = 'pendente'))
$$;

create or replace function public._nome_usuario(u uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce(nullif(p.nome, ''), p.email, (select a.email from auth.users a where a.id = u), '')
  from (select u) x left join public.perfis p on p.user_id = u
$$;

create or replace function public._nome_pessoa(d jsonb) returns text
language sql immutable set search_path = '' as $$
  select trim(coalesce(d ->> 'given', '') || ' ' || coalesce(d ->> 'surname', ''))
$$;

-- grava um registro com controle de versão e histórico
create or replace function public._gravar(tab text, rid text, novo jsonb, base int, lid uuid, descr text, pode_apagar boolean)
returns int
language plpgsql security definer set search_path = '' as $$
declare old_d jsonb; old_v int; nv int;
begin
  if tab not in ('pessoas', 'familias', 'fontes', 'privado', 'meta') then raise exception 'tabela_invalida'; end if;
  execute format('select dados, versao from public.%I where id = $1 for update', tab) into old_d, old_v using rid;
  if (old_v is not null and (base is null or base <> old_v)) or (old_v is null and base is not null) then
    raise exception 'conflito:%:%', tab, rid using errcode = '40001';
  end if;
  if novo is null then
    if old_v is null then return 0; end if;
    if not pode_apagar then raise exception 'sem_permissao_apagar:%', rid using errcode = '42501'; end if;
    execute format('delete from public.%I where id = $1', tab) using rid;
    insert into public.historico(lote, descricao, quem, tabela, registro, antes, depois)
      values (lid, descr, auth.uid(), tab, rid, jsonb_build_object('d', old_d, 'v', old_v), null);
    return 0;
  end if;
  if old_v is null then
    nv := 1;
    execute format('insert into public.%I(id, dados, versao, atualizado_em, atualizado_por) values ($1, $2, 1, now(), $3)', tab)
      using rid, novo, auth.uid();
  else
    if old_d = novo then return old_v; end if;
    nv := old_v + 1;
    execute format('update public.%I set dados = $2, versao = $3, atualizado_em = now(), atualizado_por = $4 where id = $1', tab)
      using rid, novo, nv, auth.uid();
  end if;
  insert into public.historico(lote, descricao, quem, tabela, registro, antes, depois)
    values (lid, descr, auth.uid(), tab, rid,
      case when old_v is null then null else jsonb_build_object('d', old_d, 'v', old_v) end,
      jsonb_build_object('d', novo, 'v', nv));
  return nv;
end $$;

-- o editor pode apagar uma pessoa que ele mesmo criou e que ninguém mais alterou
create or replace function public._criado_por(rid text, u uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  with ult as (
    select max(h.id) as id from public.historico h where h.tabela = 'pessoas' and h.registro = rid and h.antes is null)
  select exists (select 1 from public.historico h, ult where h.id = ult.id and h.quem = u)
     and not exists (select 1 from public.historico h, ult where h.tabela = 'pessoas' and h.registro = rid and h.id > ult.id and h.quem is distinct from u)
$$;

create or replace function public._bump() returns jsonb
language sql security definer set search_path = '' as $$
  update public.config set valor = to_jsonb(coalesce((valor #>> '{}')::bigint, 0) + 1) where chave = 'rev' returning valor
$$;

-- ------------------------------------------------------------ leitura
create or replace function public.carregar() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  pf public.perfis%rowtype;
  nv text;
  dono uuid := public.dono_id();
  vis text[];
  fvis text[];
  contatos boolean;
  adm boolean;
  res jsonb;
begin
  if uid is null then raise exception 'login_necessario' using errcode = '28000'; end if;
  select * into pf from public.perfis where user_id = uid;
  nv := public.meu_nivel();
  adm := coalesce(nv = 'dono' or (nv is not null and pf.administrador), false);
  res := jsonb_build_object(
    'eu', jsonb_build_object(
      'id', uid,
      'email', (select a.email from auth.users a where a.id = uid),
      'nome', coalesce(pf.nome, ''),
      'status', case when uid = dono then 'aprovado' else coalesce(pf.status, 'novo') end,
      'nivel', nv,
      'pessoa_id', pf.pessoa_id,
      'ver_contatos', coalesce(nv = 'dono' or pf.ver_contatos or (nv is not null and pf.administrador), false),
      'administrador', adm,
      'enviar_fotos', coalesce(nv = 'dono' or pf.enviar_fotos, false),
      'dono', coalesce(uid = dono, false)),
    'dono_definido', dono is not null,
    'rev', (select valor from public.config where chave = 'rev'));
  if nv is null then return res; end if;
  contatos := nv = 'dono' or coalesce(pf.ver_contatos, false) or adm;

  res := res || jsonb_build_object(
    'meta', (select jsonb_build_object('d', m.dados, 'v', m.versao) from public.meta m where m.id = 'arvore'),
    'fontes', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'd', s.dados, 'v', s.versao)) from public.fontes s), '[]'::jsonb));
  if nv in ('dono', 'editor') then
    res := res || jsonb_build_object('extras', (select jsonb_build_object('d', m.dados, 'v', m.versao) from public.meta m where m.id = 'extras'));
  end if;

  if nv = 'linha' then
    select coalesce(array_agg(l.id), '{}') into vis from public.linha_de(pf.pessoa_id) l;
    select coalesce(array_agg(f.id), '{}') into fvis from public.familias f
      where (f.dados ->> 'husb') = any(vis) or (f.dados ->> 'wife') = any(vis)
         or exists (select 1 from jsonb_array_elements_text(coalesce(f.dados -> 'children', '[]'::jsonb)) c(x) where c.x = any(vis));
    res := res || jsonb_build_object(
      'pessoas', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'v', p.versao, 'd',
          p.dados || jsonb_build_object(
            'famc', coalesce((select jsonb_agg(a.x) from jsonb_array_elements_text(coalesce(p.dados -> 'famc', '[]'::jsonb)) a(x) where a.x = any(fvis)), '[]'::jsonb),
            'fams', coalesce((select jsonb_agg(a.x) from jsonb_array_elements_text(coalesce(p.dados -> 'fams', '[]'::jsonb)) a(x) where a.x = any(fvis)), '[]'::jsonb))))
        from public.pessoas p where p.id = any(vis)), '[]'::jsonb),
      'familias', coalesce((select jsonb_agg(jsonb_build_object('id', f.id, 'v', f.versao, 'd',
          f.dados || jsonb_build_object(
            'children', coalesce((select jsonb_agg(a.x) from jsonb_array_elements_text(coalesce(f.dados -> 'children', '[]'::jsonb)) a(x) where a.x = any(vis)), '[]'::jsonb))))
        from public.familias f where f.id = any(fvis)), '[]'::jsonb),
      -- cônjuges de quem está na linha: só o nome
      'resumos', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'given', p.dados ->> 'given', 'surname', p.dados ->> 'surname', 'sex', p.dados ->> 'sex',
          'fams', coalesce((select jsonb_agg(a.x) from jsonb_array_elements_text(coalesce(p.dados -> 'fams', '[]'::jsonb)) a(x) where a.x = any(fvis)), '[]'::jsonb)))
        from public.pessoas p
        where not (p.id = any(vis)) and p.id in (
          select s.pid from public.familias f cross join lateral (values (f.dados ->> 'husb'), (f.dados ->> 'wife')) s(pid)
          where f.id = any(fvis) and s.pid is not null)), '[]'::jsonb),
      -- telefones: só administradores (e a própria pessoa)
      'privado', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'v', r.versao,
          'd', case when adm or r.id = pf.pessoa_id then r.dados else r.dados - 'phones' end))
        from public.privado r where (contatos and r.id = any(vis)) or r.id = pf.pessoa_id), '[]'::jsonb));
  else
    res := res || jsonb_build_object(
      'pessoas', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'd', p.dados, 'v', p.versao)) from public.pessoas p), '[]'::jsonb),
      'familias', coalesce((select jsonb_agg(jsonb_build_object('id', f.id, 'd', f.dados, 'v', f.versao)) from public.familias f), '[]'::jsonb),
      'privado', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'v', r.versao,
          'd', case when adm or r.id = pf.pessoa_id then r.dados else r.dados - 'phones' end))
        from public.privado r where contatos or r.id = pf.pessoa_id), '[]'::jsonb));
  end if;
  if nv = 'dono' then res := res || jsonb_build_object('pend', public._pendencias()); end if;
  res := res || jsonb_build_object('avisos', (select a.dados from public.avisos_usuario a where a.user_id = uid),
                                   'push', (select k.publica from public.push_chaves k where k.id = 1));
  return res;
end $$;

-- o dono cria o par de chaves das notificações uma vez (o navegador dele gera)
create or replace function public.definir_chave_push(p_publica text, p_privada text) returns text
language plpgsql volatile security definer set search_path = '' as $$
declare k text;
begin
  if not public.eh_dono() then raise exception 'sem_permissao' using errcode = '42501'; end if;
  if coalesce(p_publica, '') !~ '^[A-Za-z0-9_-]{86,88}$' or coalesce(p_privada, '') !~ '^[A-Za-z0-9_-]{42,44}$' then raise exception 'chave_invalida'; end if;
  insert into public.push_chaves(id, publica, privada) values (1, p_publica, p_privada) on conflict (id) do nothing;
  select publica into k from public.push_chaves where id = 1;
  return k;
end $$;

-- aparelho que aceitou receber avisos
create or replace function public.salvar_inscricao(p_endpoint text, p_chaves jsonb, p_aparelho text) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null or public.meu_nivel() is null then raise exception 'sem_permissao' using errcode = '42501'; end if;
  if coalesce(p_endpoint, '') !~ '^https://[^\s]+$' or length(p_endpoint) > 1000 then raise exception 'inscricao_invalida'; end if;
  if p_chaves is null or coalesce(p_chaves ->> 'p256dh', '') !~ '^[A-Za-z0-9_=-]{80,100}$' or coalesce(p_chaves ->> 'auth', '') !~ '^[A-Za-z0-9_=-]{16,30}$' then
    raise exception 'inscricao_invalida';
  end if;
  insert into public.push_inscricoes(endpoint, user_id, chaves, aparelho)
  values (p_endpoint, uid, jsonb_build_object('p256dh', p_chaves ->> 'p256dh', 'auth', p_chaves ->> 'auth'), left(coalesce(p_aparelho, ''), 80))
  on conflict (endpoint) do update set user_id = uid, chaves = excluded.chaves, aparelho = excluded.aparelho, visto_em = now();
  -- no máximo 10 aparelhos por pessoa: os mais antigos saem
  delete from public.push_inscricoes where endpoint in (
    select endpoint from public.push_inscricoes where user_id = uid order by visto_em desc offset 10);
  return true;
end $$;

create or replace function public.remover_inscricao(p_endpoint text) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'sem_permissao' using errcode = '42501'; end if;
  delete from public.push_inscricoes where endpoint = p_endpoint and user_id = auth.uid();
  return found;
end $$;

create or replace function public.salvar_avisos(p_dados jsonb) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
begin
  if auth.uid() is null or public.meu_nivel() is null then raise exception 'sem_permissao' using errcode = '42501'; end if;
  if p_dados is null or jsonb_typeof(p_dados) <> 'object' or pg_column_size(p_dados) > 200000 then raise exception 'dados_invalidos'; end if;
  insert into public.avisos_usuario(user_id, dados, atualizado_em) values (auth.uid(), p_dados, now())
  on conflict (user_id) do update set dados = excluded.dados, atualizado_em = now();
  return true;
end $$;

-- número que muda a cada gravação (para os aparelhos saberem que há novidade)
create or replace function public.versao_global() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('rev', (select valor from public.config where chave = 'rev'),
    'pend', case when public.eh_dono() then public._pendencias() else null end)
  where public.meu_nivel() is not null
$$;

-- ------------------------------------------------------------ gravação
-- lote = { descricao, pessoas: {id: {d, b}}, familias: {...}, fontes: {...}, privado: {...}, meta: {...},
--          lixeira: [{pessoa_id, nome, snapshot, pedido_por}], restaurar: id, sugestao: {id, status, nota} }
-- d = registro novo (null = apagar); b = versão em que a alteração se baseou (null = registro novo)
create or replace function public.salvar_lote(lote jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  nv text := public.meu_nivel();
  dono boolean := public.eh_dono();
  contatos boolean;
  adm boolean;
  minha_pessoa text;
  lid uuid := gen_random_uuid();
  descr text := left(coalesce(lote ->> 'descricao', ''), 200);
  t text;
  r record;
  novo jsonb;
  base int;
  v int;
  versoes jsonb := '{}'::jsonb;
  apagar_fam text[] := '{}';
begin
  if uid is null or nv is null or nv not in ('dono', 'editor') then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  if lote is null or jsonb_typeof(lote) <> 'object' then raise exception 'lote_invalido'; end if;
  if pg_column_size(lote) > 5000000 then raise exception 'lote_grande'; end if;
  contatos := dono or exists (select 1 from public.perfis where user_id = uid and (ver_contatos or administrador));
  adm := dono or exists (select 1 from public.perfis where user_id = uid and administrador);
  select pessoa_id into minha_pessoa from public.perfis where user_id = uid;
  if not dono and (lote ? 'meta' or lote ? 'lixeira' or lote ? 'restaurar' or lote ? 'sugestao') then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  if not contatos and lote ? 'privado' then raise exception 'sem_permissao_contatos' using errcode = '42501'; end if;

  foreach t in array array['fontes', 'pessoas', 'familias', 'privado', 'meta'] loop
    if lote ? t then
      if jsonb_typeof(lote -> t) <> 'object' then raise exception 'lote_invalido'; end if;
      versoes := versoes || jsonb_build_object(t, '{}'::jsonb);
      for r in select e.key, e.value from jsonb_each(lote -> t) e loop
        novo := r.value -> 'd';
        if novo is not null and jsonb_typeof(novo) = 'null' then novo := null; end if;
        base := nullif(r.value ->> 'b', '')::int;
        if novo is not null then
          if jsonb_typeof(novo) <> 'object' then raise exception 'registro_invalido:%', r.key; end if;
          if pg_column_size(novo) > 300000 then raise exception 'registro_grande:%', r.key; end if;
          if t in ('pessoas', 'familias', 'fontes') and coalesce(novo ->> 'id', '') <> r.key then
            raise exception 'id_invalido:%', r.key;
          end if;
          if t = 'pessoas' then novo := novo - 'emails' - 'phones'; end if;
          -- quem não é administrador não vê os telefones: o que está gravado continua
          if t = 'privado' and not adm and r.key is distinct from minha_pessoa then
            novo := (novo - 'phones') || jsonb_build_object('phones', coalesce((select x.dados -> 'phones' from public.privado x where x.id = r.key), '[]'::jsonb));
          end if;
        elsif t = 'familias' and not dono then
          apagar_fam := apagar_fam || r.key;   -- confere depois que as pessoas foram gravadas
          continue;
        end if;
        v := public._gravar(t, r.key, novo, base, lid, descr,
          dono
          or (novo is null and t = 'pessoas' and public._criado_por(r.key, uid))
          or (novo is null and t = 'privado' and not exists (select 1 from public.pessoas p where p.id = r.key)));
        versoes := jsonb_set(versoes, array[t, r.key], to_jsonb(v));
      end loop;
    end if;
  end loop;

  -- o editor só apaga famílias que ficaram sem ninguém ligado a elas
  foreach t in array apagar_fam loop
    if exists (select 1 from public.pessoas p where (p.dados -> 'famc') ? t or (p.dados -> 'fams') ? t) then
      raise exception 'familia_em_uso:%', t using errcode = '42501';
    end if;
    v := public._gravar('familias', t, null, nullif(lote -> 'familias' -> t ->> 'b', '')::int, lid, descr, true);
    versoes := jsonb_set(versoes, array['familias', t], to_jsonb(v));
  end loop;

  if lote ? 'lixeira' then
    insert into public.lixeira(pessoa_id, nome, snapshot, apagado_por, pedido_por)
    select e ->> 'pessoa_id', left(e ->> 'nome', 200), e -> 'snapshot', uid, nullif(e ->> 'pedido_por', '')::uuid
    from jsonb_array_elements(lote -> 'lixeira') e;
  end if;
  if lote ? 'restaurar' then
    delete from public.lixeira where id = (lote ->> 'restaurar')::bigint;
  end if;
  if lote ? 'sugestao' then
    if (lote -> 'sugestao' ->> 'status') not in ('aprovada', 'recusada') then raise exception 'status_invalido'; end if;
    update public.sugestoes set status = lote -> 'sugestao' ->> 'status', decidido_em = now(), decidido_por = uid,
      nota = left(lote -> 'sugestao' ->> 'nota', 500)
    where id = (lote -> 'sugestao' ->> 'id')::bigint and status = 'pendente';
  end if;

  return jsonb_build_object('lote', lid, 'versoes', versoes, 'rev', public._bump());
end $$;

-- ------------------------------------------------------------ acesso
create or replace function public.assumir_dono() returns boolean
language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := auth.uid(); n int; em text;
begin
  if uid is null then raise exception 'login_necessario' using errcode = '28000'; end if;
  insert into public.config(chave, valor) values ('dono', to_jsonb(uid::text)) on conflict (chave) do nothing;
  get diagnostics n = row_count;
  if n = 0 then raise exception 'ja_tem_dono' using errcode = '42501'; end if;
  select a.email into em from auth.users a where a.id = uid;
  insert into public.perfis(user_id, email, nome, status, nivel, ver_contatos, enviar_fotos, decidido_em)
  values (uid, em, coalesce((select a.raw_user_meta_data ->> 'nome' from auth.users a where a.id = uid), ''), 'aprovado', 'editor', true, true, now())
  on conflict (user_id) do update set status = 'aprovado', nivel = 'editor', ver_contatos = true, enviar_fotos = true, decidido_em = now();
  perform public._bump();
  return true;
end $$;

create or replace function public.pedir_acesso(p_nome text, p_mensagem text) returns text
language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := auth.uid(); st text;
begin
  if uid is null then raise exception 'login_necessario' using errcode = '28000'; end if;
  if coalesce(trim(p_nome), '') = '' then raise exception 'nome_obrigatorio'; end if;
  insert into public.perfis(user_id, email, nome, mensagem)
  values (uid, (select a.email from auth.users a where a.id = uid), left(trim(p_nome), 120), left(trim(coalesce(p_mensagem, '')), 1000))
  on conflict (user_id) do update set
    nome = excluded.nome,
    mensagem = excluded.mensagem,
    criado_em = case when public.perfis.status = 'recusado' then now() else public.perfis.criado_em end,
    status = case when public.perfis.status = 'recusado' then 'pendente' else public.perfis.status end
  returning status into st;
  return st;
end $$;

create or replace function public.listar_acessos() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.eh_dono() then raise exception 'sem_permissao' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'user_id', p.user_id, 'email', p.email, 'nome', p.nome, 'mensagem', p.mensagem, 'pessoa_id', p.pessoa_id,
      'pessoa_nome', (select public._nome_pessoa(x.dados) from public.pessoas x where x.id = p.pessoa_id),
      'status', p.status, 'nivel', p.nivel, 'ver_contatos', p.ver_contatos, 'enviar_fotos', p.enviar_fotos, 'administrador', p.administrador,
      'criado_em', p.criado_em, 'decidido_em', p.decidido_em, 'dono', p.user_id = public.dono_id())
    order by (p.status = 'pendente') desc, p.criado_em desc)
    from public.perfis p), '[]'::jsonb);
end $$;

drop function if exists public.decidir_acesso(uuid, text, text, text, boolean, boolean);
create or replace function public.decidir_acesso(p_user uuid, p_status text, p_nivel text, p_pessoa text, p_contatos boolean, p_fotos boolean, p_admin boolean default false)
returns boolean
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not public.eh_dono() then raise exception 'sem_permissao' using errcode = '42501'; end if;
  if p_user = public.dono_id() then raise exception 'nao_altera_dono'; end if;
  if p_status not in ('pendente', 'aprovado', 'recusado', 'bloqueado') then raise exception 'status_invalido'; end if;
  if p_status = 'aprovado' then
    if p_nivel not in ('linha', 'tudo', 'editor') then raise exception 'nivel_invalido'; end if;
    if p_nivel = 'linha' and p_pessoa is null then raise exception 'pessoa_obrigatoria'; end if;
  end if;
  if p_pessoa is not null and not exists (select 1 from public.pessoas where id = p_pessoa) then raise exception 'pessoa_invalida'; end if;
  update public.perfis set status = p_status,
    nivel = case when p_status = 'aprovado' then p_nivel else nivel end,
    pessoa_id = p_pessoa,
    ver_contatos = coalesce(p_contatos, false),
    enviar_fotos = coalesce(p_fotos, false),
    administrador = coalesce(p_admin, false),
    decidido_em = now()
  where user_id = p_user;
  if not found then raise exception 'usuario_nao_encontrado'; end if;
  perform public._bump();
  return true;
end $$;

-- ------------------------------------------------------------ sugestões (fotos, exclusões, edição do próprio cadastro)
create or replace function public.enviar_sugestao(p_tipo text, p_pessoa text, p_dados jsonb) returns bigint
language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := auth.uid(); nv text := public.meu_nivel(); pf public.perfis%rowtype; nid bigint; extra text;
begin
  if uid is null or nv is null then raise exception 'sem_permissao' using errcode = '42501'; end if;
  select * into pf from public.perfis where user_id = uid;
  if not exists (select 1 from public.pessoas where id = p_pessoa) or not public.pode_ver_pessoa(p_pessoa) then
    raise exception 'pessoa_invalida';
  end if;
  if p_dados is null or jsonb_typeof(p_dados) <> 'object' or pg_column_size(p_dados) > 100000 then raise exception 'dados_invalidos'; end if;
  if (select count(*) from public.sugestoes where autor = uid and status = 'pendente') >= 60 then raise exception 'muitas_pendentes'; end if;
  if p_tipo = 'foto' then
    if not (nv = 'dono' or pf.enviar_fotos) then raise exception 'sem_permissao' using errcode = '42501'; end if;
    if coalesce(p_dados ->> 'caminho', '') !~ ('^pendentes/' || uid::text || '/[0-9a-f-]{36}\.(jpg|jpeg|png|webp)$') then
      raise exception 'caminho_invalido';
    end if;
    if not exists (select 1 from storage.objects o where o.bucket_id = 'fotos' and o.name = p_dados ->> 'caminho') then
      raise exception 'foto_nao_encontrada';
    end if;
    for extra in select jsonb_array_elements_text(coalesce(p_dados -> 'outras', '[]'::jsonb)) loop
      if not public.pode_ver_pessoa(extra) then raise exception 'pessoa_invalida'; end if;
    end loop;
  elsif p_tipo = 'documento' then
    if not (nv = 'dono' or pf.enviar_fotos) then raise exception 'sem_permissao' using errcode = '42501'; end if;
    if coalesce(p_dados ->> 'caminho', '') !~ ('^pendentes/' || uid::text || '/[0-9a-f-]{36}\.(jpg|jpeg|png|webp|pdf)$') then
      raise exception 'caminho_invalido';
    end if;
    if not exists (select 1 from storage.objects o where o.bucket_id = 'documentos' and o.name = p_dados ->> 'caminho') then
      raise exception 'documento_nao_encontrado';
    end if;
  elsif p_tipo = 'historia' then
    if length(coalesce(p_dados ->> 'texto', '')) not between 1 and 20000 then raise exception 'dados_invalidos'; end if;
  elsif p_tipo = 'rostos' then
    if not (nv in ('dono', 'editor') or pf.enviar_fotos) then raise exception 'sem_permissao' using errcode = '42501'; end if;
    if jsonb_typeof(p_dados -> 'rostos') <> 'array' or jsonb_array_length(p_dados -> 'rostos') > 60 or coalesce(p_dados ->> 'caminho', '') = '' then
      raise exception 'dados_invalidos';
    end if;
    for extra in select r ->> 'pid' from jsonb_array_elements(p_dados -> 'rostos') r loop
      if extra is null or not public.pode_ver_pessoa(extra) then raise exception 'pessoa_invalida'; end if;
    end loop;
  elsif p_tipo = 'exclusao' then
    if nv <> 'editor' then raise exception 'sem_permissao' using errcode = '42501'; end if;
  elsif p_tipo = 'edicao' then
    if pf.pessoa_id is distinct from p_pessoa then raise exception 'sem_permissao' using errcode = '42501'; end if;
  else
    raise exception 'tipo_invalido';
  end if;
  insert into public.sugestoes(tipo, autor, pessoa_id, dados) values (p_tipo, uid, p_pessoa, p_dados) returning id into nid;
  return nid;
end $$;

create or replace function public.listar_sugestoes() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare dono boolean := public.eh_dono();
begin
  if public.meu_nivel() is null then raise exception 'sem_permissao' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(x.j order by x.pend desc, x.criado_em desc) from (
    select (s.status = 'pendente') as pend, s.criado_em, jsonb_build_object(
      'id', s.id, 'tipo', s.tipo, 'pessoa_id', s.pessoa_id, 'dados', s.dados, 'status', s.status,
      'autor', s.autor, 'autor_nome', public._nome_usuario(s.autor),
      'pessoa_nome', (select public._nome_pessoa(p.dados) from public.pessoas p where p.id = s.pessoa_id),
      'criado_em', s.criado_em, 'decidido_em', s.decidido_em, 'nota', s.nota) as j
    from public.sugestoes s
    where (dono or s.autor = auth.uid())
      and (s.status = 'pendente' or s.criado_em > now() - interval '120 days')
    order by s.criado_em desc
    limit 300) x), '[]'::jsonb);
end $$;

create or replace function public.decidir_sugestao(p_id bigint, p_status text, p_nota text) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not public.eh_dono() then raise exception 'sem_permissao' using errcode = '42501'; end if;
  if p_status not in ('aprovada', 'recusada') then raise exception 'status_invalido'; end if;
  update public.sugestoes set status = p_status, decidido_em = now(), decidido_por = auth.uid(), nota = left(p_nota, 500)
  where id = p_id and status = 'pendente';
  return found;
end $$;

-- ------------------------------------------------------------ lixeira
create or replace function public.listar_lixeira() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.eh_dono() then raise exception 'sem_permissao' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'pessoa_id', l.pessoa_id, 'nome', l.nome,
      'apagado_em', l.apagado_em, 'apagado_por', public._nome_usuario(l.apagado_por),
      'pedido_por', case when l.pedido_por is null then null else public._nome_usuario(l.pedido_por) end)
    order by l.apagado_em desc) from public.lixeira l), '[]'::jsonb);
end $$;

create or replace function public.ler_lixeira(p_id bigint) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.eh_dono() then raise exception 'sem_permissao' using errcode = '42501'; end if;
  return (select jsonb_build_object('id', l.id, 'pessoa_id', l.pessoa_id, 'nome', l.nome, 'snapshot', l.snapshot) from public.lixeira l where l.id = p_id);
end $$;

create or replace function public.apagar_da_lixeira(p_ids bigint[]) returns int
language plpgsql volatile security definer set search_path = '' as $$
declare n int;
begin
  if not public.eh_dono() then raise exception 'sem_permissao' using errcode = '42501'; end if;
  delete from public.lixeira where id = any(p_ids);
  get diagnostics n = row_count;
  return n;
end $$;

-- ------------------------------------------------------------ histórico
create or replace function public.historico_lotes(p_limite int, p_antes timestamptz) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.eh_dono() then raise exception 'sem_permissao' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(x.j order by x.quando desc) from (
    select min(h.quando) as quando, jsonb_build_object(
      'lote', h.lote, 'descricao', min(h.descricao), 'quando', min(h.quando),
      'quem', public._nome_usuario((array_agg(h.quem))[1]), 'desfeito', bool_or(h.desfeito), 'n', count(*),
      'registros', jsonb_agg(jsonb_build_object('t', h.tabela, 'r', h.registro,
        'a', case when h.antes is null then 'novo' when h.depois is null then 'apagado' else 'alterado' end,
        'nome', case when h.tabela = 'pessoas' then public._nome_pessoa(coalesce(h.depois -> 'd', h.antes -> 'd')) else null end)
        order by h.id)) as j
    from public.historico h
    where p_antes is null or h.quando < p_antes
    group by h.lote
    order by min(h.quando) desc
    limit least(greatest(coalesce(p_limite, 50), 1), 200)) x), '[]'::jsonb);
end $$;

create or replace function public.historico_lote(p_lote uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.eh_dono() then raise exception 'sem_permissao' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('t', h.tabela, 'r', h.registro, 'antes', h.antes -> 'd', 'depois', h.depois -> 'd') order by h.id)
    from public.historico h where h.lote = p_lote), '[]'::jsonb);
end $$;

create or replace function public.desfazer_lote(p_lote uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare h record; cur_d jsonb; cur_v int; nl uuid := gen_random_uuid(); descr text;
begin
  if not public.eh_dono() then raise exception 'sem_permissao' using errcode = '42501'; end if;
  if not exists (select 1 from public.historico where lote = p_lote) then raise exception 'lote_nao_encontrado'; end if;
  if exists (select 1 from public.historico where lote = p_lote and desfeito) then raise exception 'ja_desfeito'; end if;
  select min(descricao) into descr from public.historico where lote = p_lote;
  -- só desfaz se cada registro ainda está como esta alteração deixou
  for h in select * from public.historico where lote = p_lote order by id desc loop
    execute format('select dados, versao from public.%I where id = $1', h.tabela) into cur_d, cur_v using h.registro;
    if (h.depois is null and cur_v is not null) or (h.depois is not null and (cur_d is null or cur_d <> h.depois -> 'd')) then
      raise exception 'alterado_depois:%:%', h.tabela, h.registro using errcode = '40001';
    end if;
  end loop;
  for h in select * from public.historico where lote = p_lote order by id desc loop
    execute format('select versao from public.%I where id = $1', h.tabela) into cur_v using h.registro;
    perform public._gravar(h.tabela, h.registro, h.antes -> 'd', cur_v, nl, left('Desfazer: ' || coalesce(descr, ''), 200), true);
  end loop;
  update public.historico set desfeito = true where lote = p_lote;
  return jsonb_build_object('lote', nl, 'rev', public._bump());
end $$;

create or replace function public.pendencias() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.eh_dono() then raise exception 'sem_permissao' using errcode = '42501'; end if;
  return public._pendencias();
end $$;

-- ------------------------------------------------------------ fotos (Storage)
create or replace function public.pode_ler_foto(nome text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  if public.eh_dono() then return true; end if;
  if public.meu_nivel() is null then return false; end if;
  if split_part(nome, '/', 1) = 'pendentes' then return split_part(nome, '/', 2) = auth.uid()::text; end if;
  return public.pode_ver_pessoa(split_part(nome, '/', 1));
end $$;

create or replace function public.pode_enviar_foto(nome text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  if public.eh_dono() then return true; end if;
  if public.meu_nivel() is null then return false; end if;
  if not exists (select 1 from public.perfis where user_id = auth.uid() and enviar_fotos) then return false; end if;
  return nome ~ ('^pendentes/' || auth.uid()::text || '/[0-9a-f-]{36}\.(jpg|jpeg|png|webp)$');
end $$;

-- documentos (certidões etc.): de quem já faleceu (ou nasceu há mais de 110 anos), todos que veem a pessoa;
-- de quem está vivo, só o dono, quem pode ver contatos e a própria pessoa
create or replace function public._docs_publicos(pid text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select coalesce((p.dados ->> 'deceased')::boolean, false)
        or exists (select 1 from jsonb_array_elements(coalesce(p.dados -> 'events', '[]'::jsonb)) e where e ->> 'type' in ('DEAT', 'BURI', 'CREM'))
        or exists (select 1 from jsonb_array_elements(coalesce(p.dados -> 'events', '[]'::jsonb)) e
                   where e ->> 'type' = 'BIRT' and substring(e ->> 'date' from '(\d{4})')::int < extract(year from current_date)::int - 110)
    from public.pessoas p where p.id = pid), false);
$$;

create or replace function public.pode_ler_documento(nome text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare pid text := split_part(nome, '/', 1);
begin
  if public.eh_dono() then return true; end if;
  if public.meu_nivel() is null then return false; end if;
  if pid = 'pendentes' then return split_part(nome, '/', 2) = auth.uid()::text; end if;
  if not public.pode_ver_pessoa(pid) then return false; end if;
  if public._docs_publicos(pid) then return true; end if;
  return exists (select 1 from public.perfis where user_id = auth.uid() and (ver_contatos or administrador or pessoa_id = pid));
end $$;

create or replace function public.pode_enviar_documento(nome text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  if public.eh_dono() then return true; end if;
  if public.meu_nivel() is null then return false; end if;
  if not exists (select 1 from public.perfis where user_id = auth.uid() and enviar_fotos) then return false; end if;
  return nome ~ ('^pendentes/' || auth.uid()::text || '/[0-9a-f-]{36}\.(jpg|jpeg|png|webp|pdf)$');
end $$;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('documentos', 'documentos', false, 10485760, array['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "albero_ler_documentos" on storage.objects;
drop policy if exists "albero_enviar_documentos" on storage.objects;
drop policy if exists "albero_dono_altera_documentos" on storage.objects;
drop policy if exists "albero_dono_apaga_documentos" on storage.objects;
create policy "albero_ler_documentos" on storage.objects for select to authenticated
  using (bucket_id = 'documentos' and public.pode_ler_documento(name));
create policy "albero_enviar_documentos" on storage.objects for insert to authenticated
  with check (bucket_id = 'documentos' and public.pode_enviar_documento(name));
create policy "albero_dono_altera_documentos" on storage.objects for update to authenticated
  using (bucket_id = 'documentos' and public.eh_dono()) with check (bucket_id = 'documentos' and public.eh_dono());
create policy "albero_dono_apaga_documentos" on storage.objects for delete to authenticated
  using (bucket_id = 'documentos' and public.eh_dono());

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos', 'fotos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "albero_ler_fotos" on storage.objects;
drop policy if exists "albero_enviar_fotos" on storage.objects;
drop policy if exists "albero_dono_altera_fotos" on storage.objects;
drop policy if exists "albero_dono_apaga_fotos" on storage.objects;
create policy "albero_ler_fotos" on storage.objects for select to authenticated
  using (bucket_id = 'fotos' and public.pode_ler_foto(name));
create policy "albero_enviar_fotos" on storage.objects for insert to authenticated
  with check (bucket_id = 'fotos' and public.pode_enviar_foto(name));
create policy "albero_dono_altera_fotos" on storage.objects for update to authenticated
  using (bucket_id = 'fotos' and public.eh_dono()) with check (bucket_id = 'fotos' and public.eh_dono());
create policy "albero_dono_apaga_fotos" on storage.objects for delete to authenticated
  using (bucket_id = 'fotos' and public.eh_dono());

-- ------------------------------------------------------------ permissões das funções
do $$
declare f text;
begin
  -- internas: ninguém de fora chama
  foreach f in array array[
    'public.dono_id()', 'public.linha_de(text)', 'public._pendencias()', 'public._nome_usuario(uuid)',
    'public._nome_pessoa(jsonb)', 'public._gravar(text, text, jsonb, int, uuid, text, boolean)', 'public._bump()', 'public._criado_por(text, uuid)', 'public._docs_publicos(text)'] loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
  end loop;
  -- chamadas pelo programa (só com login)
  foreach f in array array[
    'public.eh_dono()', 'public.meu_nivel()', 'public.pode_ver_pessoa(text)', 'public.carregar()', 'public.versao_global()',
    'public.salvar_lote(jsonb)', 'public.assumir_dono()', 'public.pedir_acesso(text, text)', 'public.listar_acessos()',
    'public.decidir_acesso(uuid, text, text, text, boolean, boolean, boolean)', 'public.enviar_sugestao(text, text, jsonb)',
    'public.listar_sugestoes()', 'public.decidir_sugestao(bigint, text, text)', 'public.listar_lixeira()',
    'public.ler_lixeira(bigint)', 'public.apagar_da_lixeira(bigint[])', 'public.historico_lotes(int, timestamptz)',
    'public.historico_lote(uuid)', 'public.desfazer_lote(uuid)', 'public.pendencias()',
    'public.pode_ler_foto(text)', 'public.pode_enviar_foto(text)', 'public.salvar_avisos(jsonb)',
    'public.pode_ler_documento(text)', 'public.pode_enviar_documento(text)',
    'public.definir_chave_push(text, text)', 'public.salvar_inscricao(text, jsonb, text)', 'public.remover_inscricao(text)'] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
