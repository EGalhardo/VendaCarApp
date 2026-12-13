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
