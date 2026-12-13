# Como publicar a VendaCarApp (site online)

## ✅ ESTÁ ONLINE (R116)

**https://vendacarao.vercel.app**

- Publicado pela Vercel a partir do GitHub (`EGalhardo/VendaCarApp`, branch `main`).
- Versão em produção: commit `7d607c5` · `sha256 e9b80982a56f27b60cb726b552943c845ce3fcaf3f3fd0b4e32476a4a40aa62e`
  (igual ao ficheiro local e ao GitHub).
- Publica sozinho a cada `git push` para `main`.
- Testado no site real: navegação 5/5, 5 carros + 6 orçamentos, versão R116,
  cópia na nuvem a gravar no Supabase (`vendacar_registar`/`vendacar_guardar` → 200),
  idiomas PT/ZH/DE a trocar, 0 erros JS.

O resto deste documento fica como histórico/alternativa.

---

O código está todo no GitHub. O que falta é **ligar a publicação** — o GitHub Pages
nunca foi ativado e o endereço antigo `vendacar-orpin.vercel.app` já não existe
(devolve `DEPLOYMENT_NOT_FOUND`).


## Endereço online já a funcionar (sem configuração nenhuma)

O ficheiro está publicado e servível em HTTPS a partir do próprio GitHub:

**https://cdn.jsdelivr.net/gh/EGalhardo/VendaCarApp@77322bf/index.html**

Servido com `text/html`, 1 739 317 B, `sha256 e9b80982…` — **igual ao local**.
O `@77322bf` é o commit: o endereço fica congelado nessa versão.
Para a versão mais recente: **https://cdn.jsdelivr.net/gh/EGalhardo/VendaCarApp/index.html**

Limites honestos deste caminho: é uma CDN (não tem endereço bonito, o endereço
com `@commit` muda a cada versão) e é um domínio de terceiros. Para o endereço
fixo `https://egalhardo.github.io/VendaCarApp/` continua a ser preciso o passo 1–3
abaixo, que é de 10 segundos e só a conta dona consegue fazer.

## Opção A — GitHub Pages (10 segundos, grátis, atualiza sozinho a cada push)

1. Abrir https://github.com/EGalhardo/VendaCarApp/settings/pages
2. Em **Source** escolher **Deploy from a branch**
3. **Branch:** `main` — pasta: `/ (root)` → **Save**
4. Esperar 1 a 2 minutos. Endereço final:

   **https://egalhardo.github.io/VendaCarApp/**

Não é preciso configurar mais nada: o `index.html` está na raiz do `main`, é um
ficheiro único e **não tem nenhuma dependência externa** (sem CDN, sem fontes
externas) — por isso funciona tal e qual no Pages.

## Opção B — Vercel

Se preferirem a Vercel: criar um projeto novo ligado ao repositório
`EGalhardo/VendaCarApp` (framework: *Other*, sem build) e o site fica em
`https://<nome>.vercel.app`. Depois é só dizer-me o endereço para eu confirmar
que serve a versão certa.

## Como confirmo que está publicado a versão certa

Comparo o `sha256` do ficheiro em produção com o do repositório.
Versão atual (commit `6c9763c`, R115):
`sha256 f021fe5f39eb7cb67441b79169aa21ec45b87bebfbe2a73b669da5b98a92d9c8` (1 732 200 B)

```
4e9f7a1f447ff89a3de3a34724b28ac09d31176a65eef88be5ff7cdc5055d32a  index.html
```

## Se quiserem que eu ligue o Pages por API

Preciso de um token com a permissão **Pages: Read and write** neste repositório
(o token atual não a tem — o GitHub responde `403 Resource not accessible`).
Criar em https://github.com/settings/personal-access-tokens
