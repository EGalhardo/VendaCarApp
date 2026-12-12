# VendaCarApp — várias empresas (SaaS) + envio de orçamentos por email

Documento de arquitetura e decisões. Responde à tua pergunta e deixa o caminho
pronto a executar. **Não alterei o app** — isto é a proposta para aprovares.

---

## 1. Resposta curta à pergunta do email

**Sim, é possível — e o Resend é a peça certa.** Mas há uma diferença importante
entre «cada empresa envia do seu próprio endereço» e «cada empresa aparece como
remetente»:

| Modelo | Como funciona | O que o cliente vê | Custo/trabalho |
|---|---|---|---|
| **A. Domínio partilhado** *(recomendado para arrancar)* | Tudo sai de `orcamentos@vendacar.ao`. O nome do stand vai no remetente (`"Stand X" <orcamentos@vendacar.ao>`), no `Reply-To` (responde direto ao stand) e no corpo/assinatura com logo e contactos do stand. | «Stand X» como remetente; ao responder, vai para o email do stand | Grátis (plano Free do Resend). Zero trabalho para o stand. |
| **B. Domínio próprio de cada stand** | Cada stand verifica o seu domínio no Resend (registos SPF/DKIM no DNS) e envia de `orcamentos@standx.co.ao` | Só o domínio do stand | Cada stand precisa de **ter** domínio e acesso ao DNS. No Resend: Free = 3 domínios, Pro = 10, +$20/mês por +100 |
| **C. Cada stand com a sua conta Resend (chave própria)** | O stand cria conta, gera a chave e cola no Perfil; a quota é dele | Só o domínio do stand | Isola custos e abusos, mas obriga o stand a configurar tudo |

**Regra de ouro:** o **plano A** serve 95% dos stands e é o único que funciona
sem lhes pedir DNS. O plano B fica como opção do plano pago («domínio próprio»).

**Importante:** o Resend **nunca** pode ser chamado com a chave dentro do
`index.html` — qualquer pessoa lê o ficheiro e fica com a chave (spam + conta
queimada). O envio tem de passar por uma **Edge Function do Supabase** que:
valida a sessão → confirma que o orçamento pertence àquela empresa → gera o PDF →
chama o Resend com a chave guardada em segredo.

### O email de hoje não serve para isto
- `mailto:` não leva anexos → o PDF do orçamento tem de ser gerado no servidor
  (Edge Function com `pdf-lib`) e anexado pelo Resend.
- O SMTP incluído no Supabase é só para emails de autenticação (limite baixíssimo
  no plano grátis) — **não** serve para mandar orçamentos.
- O vídeo de 32 s (0,55 MB) pode ir em anexo se quiseres, mas o normal é link.

### Limites do Resend (verificados hoje)
- **Free:** 3 000 emails/mês, máx. **100/dia**, 3 domínios.
- **Pro $20/mês:** 50 000 emails, sem limite diário, 10 domínios.
- Só o que sai pelo `/emails` conta; um envio para 3 destinatários = 3 emails.

---

## 2. O que «multi-empresa» obriga a mudar (é o trabalho maior)

O app hoje guarda **tudo no telemóvel** (`localStorage` + IndexedDB): carros,
orçamentos, clientes e fotos. Isso não pode continuar — com vários stands:

1. os dados têm de viver no **servidor** (Supabase), não no dispositivo;
2. **cada linha** tem de saber a que empresa pertence;
3. tem de haver **login** e a base de dados tem de recusar tudo o que não é da
   empresa do utilizador.

### 2.1 Base de dados (esboço)

```sql
-- empresas / tenants
create table empresas (
  id uuid primary key default gen_random_uuid(),
  nome text not null,              -- «Stand Kilamba»
  slug text unique not null,       -- usado no URL
  nif text, telefone text,
  logo_url text, email_orcamentos text,
  plano text not null default 'trial',       -- basico | profissional | ilimitado
  estado text not null default 'trial',      -- trial | ativa | suspensa
  trial_fim date, suspensa_em date,
  criado_em timestamptz default now()
);

-- quem entra em que empresa
create table membros (
  user_id uuid references auth.users(id) on delete cascade,
  empresa_id uuid references empresas(id) on delete cascade,
  papel text not null default 'vendedor',    -- dono | admin | vendedor
  primary key (user_id, empresa_id)
);

-- planos = o «x produtos» que pediste
create table planos (
  id text primary key,             -- basico | profissional | ilimitado
  preco_mensal numeric not null,
  max_produtos int,                -- null = ilimitado
  max_utilizadores int,
  max_emails_mes int,
  dominio_proprio boolean default false
);
```

Nas tabelas que já existem, um campo e um índice:

```sql
alter table carros     add column empresa_id uuid not null references empresas(id);
alter table orcamentos add column empresa_id uuid not null references empresas(id);
alter table clientes   add column empresa_id uuid not null references empresas(id);
create index on carros (empresa_id);
```

### 2.2 Isolamento (RLS) — a parte que impede um stand de ver o outro

```sql
create or replace function minha_empresa() returns uuid
language sql stable as $$
  select empresa_id from membros where user_id = auth.uid() limit 1
$$;

alter table carros enable row level security;
create policy "so_a_minha_empresa" on carros
  for all
  using  (empresa_id = minha_empresa())
  with check (empresa_id = minha_empresa());
-- repetir para orcamentos, clientes, fotos
```

Enquanto isto não estiver ligado, «multi-empresa» é só cosmético: qualquer
chamada à API leria os dados dos outros.

### 2.3 O limite «x produtos» tem de ser imposto no servidor

Um limite só no JavaScript é contornável (basta chamar a API). Com um trigger:

```sql
create or replace function checar_limite_produtos() returns trigger
language plpgsql as $$
declare lim int; qtd int;
begin
  select p.max_produtos into lim
    from empresas e join planos p on p.id = e.plano
   where e.id = new.empresa_id;

  select count(*) into qtd from carros where empresa_id = new.empresa_id;

  if lim is not null and qtd >= lim then
    raise exception 'Limite de % produtos do plano atingido', lim;
  end if;
  return new;
end $$;

create trigger limite_produtos before insert on carros
for each row execute function checar_limite_produtos();
```

No ecrã: «3 de 5 carros usados — mudar de plano».

### 2.4 Fotografias e vídeo
Passam do IndexedDB para o **Supabase Storage**, numa pasta por empresa
(`empresa/<id>/carro/<id>/1.jpg`), com políticas iguais às da base de dados.
Assim as fotos aparecem em qualquer telemóvel do stand (hoje só no que as tirou).

### 2.5 Faturação mensal
- **Começar simples (recomendado em Angola):** plano + `pagamentos`
  (mês, valor, estado, comprovativo) e confirmação manual do pagamento pelo
  administrador. Uma tarefa agendada marca `suspensa` quando passa o prazo.
- **Automático:** Stripe resolve bem cartões internacionais; para Multicaixa/EMIS
  é preciso intermediário local. Fica para quando houver volume.

---

## 3. Ordem de execução sugerida

| Fase | O que se faz | Esforço |
|---|---|---|
| **0** | Decidir: projeto Supabase (novo), planos e preços, limite de produtos por plano | 1 conversa |
| **1** | Login + `empresas`/`membros` + RLS + migrar carros/orçamentos/clientes/fotos para o servidor; app continua igual em aspecto | 2–3 semanas |
| **2** | Limites por plano (trigger + avisos no ecrã), painel do dono (utilizadores, estado da assinatura) | 4–6 dias |
| **3** | Faturação: planos, pagamentos, suspensão automática, recibo | 3–5 dias |
| **4** | **Email com Resend**: Edge Function `enviar-orcamento`, PDF gerado no servidor, marca do stand, `Reply-To`, registo de envios por empresa | 3–4 dias |
| **5** | Domínio próprio por stand (opcional, plano pago) | 2–3 dias |

A fase 1 é a que **não pode ser saltada**: sem ela, o email «particular» de cada
empresa não teria sequer de onde saber qual é a empresa.

---

## 4. Riscos a ter em conta
- **Dados no telemóvel vs servidor:** a migração precisa de um primeiro login que
  suba o que já existe no dispositivo do cliente, senão perdem os orçamentos.
- **Segredos:** chave do Resend só em *Secrets* do Supabase; nunca no HTML.
- **Antiabuso:** um stand a enviar SPAM com o teu domínio pode queimar a
  reputação de todos. Limite de emails por plano + `Reply-To` correto +
  monitorizar devoluções.
- **Domínio próprio**: muitos stands não têm domínio. Por isso o modelo A é o
  padrão e o B é extra pago.
