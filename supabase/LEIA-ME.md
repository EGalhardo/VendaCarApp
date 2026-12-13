# Ligar o Supabase ao VendaCar App (sistema híbrido)

## O que já está feito

- O app **guarda tudo no aparelho** (localStorage + IndexedDB), como sempre.
- Depois de cada alteração envia **uma cópia completa** (carros, orçamentos, dados da loja) para o Supabase, 2,5 s depois.
- Sem internet: fica «Sem internet — fica à espera» e volta a tentar sozinho.
- No **Perfil → Cópia na nuvem** vês o estado e podes desligar/ligar.
- A chave usada no ficheiro é a **publishable** (pública). A **secret/service_role nunca entra no app**.

## Falta 1 passo teu (2 minutos)

O projeto `txipjvwwmmgzvxdqjewy` está vazio e a conta Supabase ligada a esta conversa
não tem permissão sobre ele (só a dona pode criar tabelas). Por isso:

1. Abre https://supabase.com/dashboard/project/txipjvwwmmgzvxdqjewy/sql/new
2. Cola **todo** o conteúdo de `00_TUDO.sql`
3. **Run**
4. Diz-me «SQL aplicado» e eu testo no site real (registo, guardar, ler e histórico).

Até lá o app funciona na mesma — só mostra «Erro ao enviar» na linha da nuvem,
porque as funções ainda não existem na base de dados.

## Ficheiros

| Ficheiro | O que é |
|---|---|
| `00_TUDO.sql` | estrutura + funções, num só bloco (é este que se cola) |
| `01_estrutura.sql` | tabelas: lojas, dispositivos, dados, versões |
| `02_funcoes.sql` | `vendacar_registar`, `vendacar_guardar`, `vendacar_ler`, `vendacar_historico` |

## Segurança (honesto)

Nenhuma tabela está exposta à chave pública: o acesso passa só pelas 4 funções.
Cada telemóvel tem um `device_id` aleatório com 20+ caracteres e só escreve na sua linha.
Isto serve para a fase 1 (sem login). Quando entrar o **login**, a mesma estrutura passa
a usar `user_id` / `loja_id` e o RLS fecha o acesso por utilizador — a coluna `user_id`
já está criada à espera disso.
