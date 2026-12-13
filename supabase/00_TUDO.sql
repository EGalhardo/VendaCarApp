-- =====================================================================
-- VendaCar App · estrutura da base de dados (sistema hibrido)
-- Correr no SQL Editor do projeto txipjvwwmmgzvxdqjewy
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- lojas
-- Uma "loja" = um posto de venda. Sem login (fase 1) cada dispositivo
-- pertence a uma loja atraves de um codigo. Com login (fase 2) passa a
-- haver um utilizador por loja / por vendedor.
create table if not exists public.vendacar_lojas (
  id          uuid primary key default gen_random_uuid(),
  nome        text not null default 'A minha loja',
  criada_em   timestamptz not null default now()
);

-- ---------------------------------------------------------- dispositivos
create table if not exists public.vendacar_dispositivos (
  device_id   text primary key,               -- uuid gerado no telemovel
  loja_id     uuid references public.vendacar_lojas(id) on delete cascade,
  user_id     uuid,                            -- fase 2 (login): auth.users.id
  nome        text,                            -- "Telemovel do Renato"
  plataforma  text,
  ultimo_visto timestamptz not null default now(),
  criado_em   timestamptz not null default now()
);

-- ---------------------------------------------------- dados sincronizados
create table if not exists public.vendacar_dados (
  device_id   text primary key references public.vendacar_dispositivos(device_id) on delete cascade,
  loja_id     uuid references public.vendacar_lojas(id) on delete cascade,
  carros      jsonb not null default '[]'::jsonb,
  orcamentos  jsonb not null default '[]'::jsonb,
  loja        jsonb not null default '{}'::jsonb,
  alterado_em timestamptz not null default now(),
  versao      integer not null default 0
);

create index if not exists vendacar_dados_loja_idx on public.vendacar_dados (loja_id);

-- ------------------------------------------------------------- historico
-- Uma linha por envio: permite voltar atras e auditar.
create table if not exists public.vendacar_versoes (
  id          bigserial primary key,
  device_id   text references public.vendacar_dispositivos(device_id) on delete cascade,
  loja_id     uuid references public.vendacar_lojas(id) on delete cascade,
  carros      jsonb,
  orcamentos  jsonb,
  loja        jsonb,
  criado_em   timestamptz not null default now()
);
create index if not exists vendacar_versoes_disp_idx on public.vendacar_versoes (device_id, criado_em desc);

-- ------------------------------------------------------------------ RLS
alter table public.vendacar_lojas        enable row level security;
alter table public.vendacar_dispositivos enable row level security;
alter table public.vendacar_dados        enable row level security;
alter table public.vendacar_versoes      enable row level security;

-- Fase 1 (sem login): o app usa a chave publishable. A politica deixa que
--   cada pedido so toque na linha do seu proprio device_id, enviado no
--   cabecalho x-vendacar-disp. O PostgreSQL nao ve cabecalhos, por isso
--   a chave publishable NAO tem acesso direto: o acesso passa pela funcao
--   vendacar_guardar / vendacar_ler, que sao as unicas expostas.
revoke all on public.vendacar_lojas        from anon, authenticated;
revoke all on public.vendacar_dispositivos from anon, authenticated;
revoke all on public.vendacar_dados        from anon, authenticated;
revoke all on public.vendacar_versoes      from anon, authenticated;

-- Sem politicas = ninguem entra por baixo. O acesso e feito pelas funcoes.
-- =====================================================================
-- VendaCar App · funcoes de acesso (RPC) — correr DEPOIS de 01_estrutura.sql
-- O app chama estas funcoes com a chave publishable. Nenhuma tabela esta
-- exposta diretamente: e a funcao que decide o que se escreve.
-- =====================================================================

-- registar um dispositivo novo (cria a loja dele)
create or replace function public.vendacar_registar(
  p_device text, p_nome text default null, p_plataforma text default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_loja uuid; v_disp text;
begin
  if p_device is null or length(p_device) < 20 then
    raise exception 'device invalido';
  end if;

  select loja_id into v_loja from vendacar_dispositivos where device_id = p_device;
  if v_loja is null then
    insert into vendacar_lojas (nome) values ('A minha loja') returning id into v_loja;
    insert into vendacar_dispositivos (device_id, loja_id, nome, plataforma)
      values (p_device, v_loja, p_nome, p_plataforma);
    insert into vendacar_dados (device_id, loja_id) values (p_device, v_loja);
  else
    update vendacar_dispositivos
       set ultimo_visto = now(),
           nome = coalesce(p_nome, nome),
           plataforma = coalesce(p_plataforma, plataforma)
     where device_id = p_device;
  end if;

  return jsonb_build_object('ok', true, 'loja_id', v_loja, 'device_id', p_device);
end $$;

-- guardar (envia o retrato completo; devolve a versao nova)
create or replace function public.vendacar_guardar(
  p_device text, p_carros jsonb, p_orcamentos jsonb, p_loja jsonb
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_loja uuid; v_versao int; v_quando timestamptz;
begin
  select loja_id into v_loja from vendacar_dispositivos where device_id = p_device;
  if v_loja is null then raise exception 'dispositivo nao registado'; end if;

  update vendacar_dados
     set carros = coalesce(p_carros, '[]'::jsonb),
         orcamentos = coalesce(p_orcamentos, '[]'::jsonb),
         loja = coalesce(p_loja, '{}'::jsonb),
         alterado_em = now(),
         versao = versao + 1
   where device_id = p_device
  returning versao, alterado_em into v_versao, v_quando;

  insert into vendacar_versoes (device_id, loja_id, carros, orcamentos, loja)
    values (p_device, v_loja, p_carros, p_orcamentos, p_loja);

  return jsonb_build_object('ok', true, 'versao', v_versao, 'alterado_em', v_quando);
end $$;

-- ler o que esta na nuvem
create or replace function public.vendacar_ler(p_device text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r vendacar_dados;
begin
  select * into r from vendacar_dados where device_id = p_device;
  if r.device_id is null then return jsonb_build_object('ok', false); end if;
  return jsonb_build_object('ok', true, 'carros', r.carros, 'orcamentos', r.orcamentos,
                            'loja', r.loja, 'versao', r.versao, 'alterado_em', r.alterado_em);
end $$;

-- ultimas versoes (para restaurar no futuro)
create or replace function public.vendacar_historico(p_device text, p_limite int default 10)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r jsonb;
begin
  select coalesce(jsonb_agg(v), '[]'::jsonb) into r from (
    select id, criado_em, carros, orcamentos, loja
      from vendacar_versoes where device_id = p_device
     order by criado_em desc limit greatest(1, least(p_limite, 50))
  ) v;
  return jsonb_build_object('ok', true, 'versoes', r);
end $$;

-- so estas funcoes ficam acessiveis a chave publica do app
revoke all on function public.vendacar_registar(text,text,text)  from public;
revoke all on function public.vendacar_guardar(text,jsonb,jsonb,jsonb) from public;
revoke all on function public.vendacar_ler(text) from public;
revoke all on function public.vendacar_historico(text,int) from public;

grant execute on function public.vendacar_registar(text,text,text)      to anon, authenticated;
grant execute on function public.vendacar_guardar(text,jsonb,jsonb,jsonb) to anon, authenticated;
grant execute on function public.vendacar_ler(text)                     to anon, authenticated;
grant execute on function public.vendacar_historico(text,int)           to anon, authenticated;
