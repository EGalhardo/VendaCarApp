# Email no VendaCar (Resend) — 2 passos

O botão **«Enviar por email»** no popup de envio já está no app.
Falta ligar o servidor, porque a chave da Resend **não pode** estar no `index.html` (é público).

## 1. Guardar a chave como segredo

Supabase → projeto `txipjvwwmmgzvxdqjewy` → **Edge Functions → Secrets** → *Add secret*

| Nome | Valor |
|---|---|
| `RESEND_API_KEY` | `re_8QgE…` (a chave que me deste) |

Opcional: `RESEND_FROM` = `VendaCar <orcamentos@o-teu-dominio.com>` (só depois de verificares o domínio).

## 2. Criar a função

**Edge Functions → Create function** → nome exatamente `enviar-orcamento` → colar o conteúdo de
`funcoes/enviar-orcamento.ts` → **Deploy** (deixar *Verify JWT* desligado).

Depois diz-me «função criada» e eu testo o envio real de ponta a ponta.

## Limite atual (importante e honesto)

A chave não tem domínio verificado, por isso a Resend só entrega **no teu próprio email**
(`ca5506173@gmail.com`) — confirmei-o pela API: para qualquer outro destinatário devolve
`403 You can only send testing emails to your own email address`.

Para enviar a clientes reais:

1. **resend.com/domains** → *Add domain* (ex.: `vendacar.ao` ou um subdomínio)
2. Adicionar os registos DNS (SPF/DKIM) que a Resend mostra
3. Esperar a verificação (normalmente minutos)
4. Pôr `RESEND_FROM` = `VendaCar <orcamentos@o-teu-dominio>`

Sem domínio próprio, alternativa: enviar de `onboarding@resend.dev` e pedir à Resend a ativação
de envio para outros destinatários (não é garantido).
