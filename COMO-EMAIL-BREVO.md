# Email a funcionar sem domínio e sem Gmail — Brevo (todo no PC)

O Google bloqueou a criação da palavra-passe de aplicação («Não foi possível validar a sua identidade»).
A Brevo é a alternativa que **não depende do Google** e não precisa de domínio.

## O que já está feito e publicado

- `api/enviar-email.js` sabe usar **Brevo** (HTTPS) **ou** Gmail SMTP — escolhe conforme as variáveis
- Testado localmente: envia para **qualquer** destinatário, com **PDF + fotos** em anexo
- O app tenta primeiro esta função e só depois a do Supabase

---

## Passo 1 — Criar conta na Brevo (PC)

1. Vai a **https://www.brevo.com** → **Sign up free**
2. Email: **`edlasiogalhardo@gmail.com`** · Password · Nome · Empresa: `VendaCar`
3. Confirma o email que a Brevo manda à caixa de entrada
4. No primeiro ecrã escolhe **«Transactional emails»** (não campanhas)

> A conta é grátis: **300 emails por dia**, sem cartão.

## Passo 2 — Verificar o remetente (o teu Gmail)

1. No menu da esquerda: **Senders & IP** → separador **Senders**
2. **Add a sender**
3. Preenche:
   - **Sender name:** `VendaCar`
   - **Sender email:** `edlasiogalhardo@gmail.com`
4. **Save** → a Brevo envia um **código de 6 dígitos** para esse Gmail
5. Vai ao Gmail, copia o código, cola e confirma
6. O remetente fica com um ✓ verde

## Passo 3 — Criar a chave da API

1. Canto superior direito: o teu nome → **SMTP & API**
2. Separador **API Keys** → **Generate a new API key**
3. Nome: `VendaCar Vercel` → **Generate**
4. Copia a chave (**começa em `xkeysib-`**) — só aparece uma vez
5. (Opcional, na mesma página) desliga **«Authorised IPs»** se estiver ativo — sem isso a Vercel pode ser recusada

## Passo 4 — Pôr na Vercel

Projeto **`venda_car_ao_`** → **Settings** → **Environment Variables** → adiciona:

| Key | Value |
|---|---|
| `BREVO_API_KEY` | `xkeysib-…` (a chave do Passo 3) |
| `EMAIL_FROM` | `edlasiogalhardo@gmail.com` (o remetente verificado) |
| `EMAIL_FROM_NAME` | `VendaCar` |

Marca **Production + Preview + Development** em cada uma → **Save**.

## Passo 5 — Redeploy (obrigatório)

**Deployments** → no deployment de **Production** → `⋯` → **Redeploy**.

Sem isto as variáveis não entram.

## Passo 6 — Diz-me «está feito»

Eu verifico com Playwright e envio o orçamento real para `edlasiogalhardo@gmail.com`.
O resultado esperado: `{"ok":true,"via":"brevo","anexos":2}` e o email na caixa de entrada.

---

## Problemas comuns

| Mensagem | Causa | Solução |
|---|---|---|
| `falta EMAIL_FROM` | variável não criada ou sem Redeploy | Passo 4 + 5 |
| `Brevo HTTP 401` | chave mal copiada | gerar outra no Passo 3 |
| `Brevo HTTP 400 …sender not valid` | remetente não verificado | Passo 2 |
| `Brevo HTTP 403 …IP` | «Authorised IPs» ativo | desativar no Passo 3 |
| Conta «em revisão» | Brevo pede aprovação manual a contas novas | responder ao email deles ou falar no chat do site |

## Se a Brevo também bloquear

Última alternativa sem domínio: **domínio barato** (~10 €/ano, ex. `.com` ou `.store`) e depois
verificar esse domínio na Brevo/Resend. Com domínio, o remetente passa a ser
`orcamentos@vendacar.ao` e a entrega melhora muito.
