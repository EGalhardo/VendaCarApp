# Email a funcionar sem domínio (Gmail) — guia rápido

## O que já está feito (publicado)

- `api/enviar-email.js` — função serverless no teu site, envia pelo Gmail com **nodemailer**
- O app tenta **primeiro** `/api/enviar-email` (no teu domínio) e só depois a função do Supabase
- Já envia: **PDF do orçamento + fotos da viatura** em anexo, texto e resumo em HTML
- Limite: 3,5 MB por email (a Vercel corta pedidos acima de 4,5 MB) — as fotos seguem em JPEG comprimido (~17 KB cada), por isso cabe folgado

## Passo 1 — criar a palavra-passe de aplicação (no Gmail)

Estás no ecrã certo (o do 2FA). Procura no fundo da página *«Palavras-passe de aplicação»*
(link direto: **myaccount.google.com/apppasswords**).

1. Escreve um nome: `VendaCar`
2. **Criar**
3. Aparece uma caixa com **16 caracteres** (tipo `abcd efgh ijkl mnop`)
4. Copia **sem espaços** → `abcdefghijklmnop`

> Se o link disser «não disponível»: a verificação em 2 passos tem de estar ativa (já está, pelo que mostraste) e **as chaves de acesso/passkeys podem bloquear** este ecrã — nesse caso usa o link direto acima no telemóvel.

## Passo 2 — pôr as credenciais na Vercel

1. **vercel.com** → projeto `venda_car_ao_` → **Settings** → **Environment Variables**
2. Adiciona:

| Nome | Valor |
|---|---|
| `GMAIL_USER` | o teu endereço Gmail completo |
| `GMAIL_APP_PASSWORD` | os 16 caracteres do Passo 1 |
| `EMAIL_FROM_NAME` | `VendaCar` |

3. Em **Environments** marca as três (Production, Preview, Development) → **Save**
4. **Deployments** → no último, menu `⋯` → **Redeploy**

## Passo 3 — testar

No site: abrir um carro → **Orçamento** → **Enviar por email** → escrever o destinatário → enviar.
Eu depois confirmo com Playwright: o pedido, a resposta da função e a chegada do email.

## Se o Gmail bloquear

O Gmail pode recusar (`535`, `534`, `Invalid login`) quando:
- a palavra-passe tem espaços (copiar os 16 caracteres juntos)
- a conta tem **2FA desligado** (tem de estar ligado — está)
- a conta é **Workspace** com política que proíbe SMTP (nesse caso só com Brevo ou domínio)

Alternativa sem Gmail: **Brevo** (300 emails/dia, grátis) — verifica o remetente por código de 6 dígitos e não precisa de domínio.
