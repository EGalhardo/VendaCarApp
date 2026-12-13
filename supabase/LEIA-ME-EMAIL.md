# Email com PDF e fotos (Resend) — 2 passos

O botão **«Enviar por email»** no popup de envio já está no app e já monta:
- **PDF do orçamento** (A4, gerado no próprio telemóvel, sem internet nem bibliotecas externas)
- **fotos da viatura** (até 4, as que estiverem no carro)

O email sai pela Resend, através de uma função no servidor — a chave **nunca** entra no `index.html`.

## 1. Guardar a chave

Supabase → projeto `txipjvwwmmgzvxdqjewy` → **Edge Functions → Secrets** → *Add secret*

| Nome | Valor |
|---|---|
| `RESEND_API_KEY` | `re_8QgE…` |
| `RESEND_FROM` *(opcional)* | `VendaCar <orcamentos@o-teu-dominio>` |

## 2. Criar a função

**Edge Functions → Create function** → nome exatamente **`enviar-orcamento`** →
colar o conteúdo de `funcoes/enviar-orcamento.ts` → **Deploy** (*Verify JWT* desligado).

Depois diz-me «função criada» e eu testo o envio real de ponta a ponta.

## O que a função faz

1. Valida o email e os anexos.
2. Aceita **só PDF e imagens** (`application/pdf`, `image/jpeg|png|webp`) — um `.exe` é descartado.
3. Limites: 10 MB por anexo, 38 MB no total (a Resend recusa acima de 40 MB), máximo 10 anexos.
4. Envia o texto (para quem não abre HTML) + o resumo em HTML + os anexos.

## Limites do plano gratuito da Resend (nov/2026)

- **3 000 emails/mês** e **100 por dia**
- **1 email com anexos conta como 1 email** (o peso é que conta para o limite de 40 MB)

## Limite atual da chave (importante)

Sem domínio verificado, a Resend **só entrega no teu email** (`ca5506173@gmail.com`).
Para enviar a clientes: **resend.com/domains** → *Add domain* → DNS (DKIM/SPF) → verificar →
trocar `RESEND_FROM`.

## Limite honesto daquilo que é enviado

- As **fotos** vão em anexo como ficheiros `.jpg`.
- O **PDF** tem a ficha e as fotos lá dentro, mas como **imagem** — um leitor de PDF não consegue
  copiar o texto do documento. Escolhi assim para o PDF ficar leve (~30 KB + fotos) e caber sempre
  no email. Se precisares de texto selecionável no PDF, digo-te o que muda.
