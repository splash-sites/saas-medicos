# saas-medicos (app)

Nome de código do SaaS para consultórios (o nome do produto ainda não foi definido).
Esta é a **fatia 1: banco, servidor e telas** (escopo técnico: `../02-escopo-tecnico.md`).
Só dados fictícios. Nenhum dado real de paciente (padrão P3).

## O que já existe

- Next.js (App Router) + TypeScript estrito, versões fixas.
- `supabase/migrations/`: consultórios, membros (admin, médico, secretária, financeiro), convites (token só como hash, validade de 24 h em todo caminho), profissionais, auditoria append-only, limites de requisição, funções de RLS e de auditoria. Schema `app`, não exposto na API.
- `src/server/db`: `comoUsuario` (transação com claims + `set local role authenticated`).
- `src/server/acoes`: wrapper `acao` (zod, usuário verificado, aal2, papel, consultório ativo, auditoria, erro genérico) e as 8 ações: criar consultório, convidar membro, aceitar convite, mudar papel, desativar membro, refazer 2FA (só marca), trocar consultório ativo e revogar convite. O catálogo (`index.ts`) é conferido por teste.
- `src/server/leituras/`: leituras só de SELECT, sob RLS, para as telas (consultórios do usuário, equipe) e os guardas das páginas (`pagina.ts`: login, aal2, consultório ativo).
- Telas (Caio): `src/app/(auth)` (entrar, 2FA, configurar 2FA, convite, recuperar e nova senha) e `src/app/(equipe)` (escolher consultório, início, equipe). Componentes em `src/componentes`, textos em `src/lib/textos.ts` (fonte única), CSS próprio em `src/app/estilos.css` (sem `style` inline, por causa da CSP). Login e 2FA ficam em `src/lib/servicos/auth-supabase.ts`, injetado por contexto e testado com cliente falso.
- Demonstração com dados fictícios, só em desenvolvimento: `npm run dev` e abrir `/demo`. Os arquivos `*.dev.tsx` não entram no build de produção (404 provado por teste).
- `src/proxy.ts` (Next 16, antes middleware): cabeçalhos de segurança (CSP com nonce etc.). Não autoriza nada.

## Instalar e rodar os testes

Requisitos: Node 24 (`.nvmrc`; `engines` "24.x"), sem Docker e sem rede para os testes.

```
npm install
npm test                 # Vitest + PGlite
npm run test:cobertura   # com cobertura (limites da seção 5.4 do escopo)
npx tsc --noEmit
npm run build            # confere que o Next compila
# o teste de build (testes/build) roda `next build` sozinho e leva cerca de 20 s
```

Os testes aplicam `supabase/testes/base-supabase.sql` (auth falso, SÓ para PGlite) e depois todas as migrations do zero.

## Variáveis de ambiente (só nomes; ver `.env.example`)

Valores nunca vão para o Git. Quem digita é o Selso. O app valida com zod e não sobe em produção se faltar alguma obrigatória.

| Nome | Obrigatória agora | Para quê |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | sim | Endereço do projeto Supabase |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | sim | Chave pública do navegador (sozinha não lê tabela) |
| `DATABASE_URL` | sim | Pooler do Supabase (modo transação), usuário de banco da aplicação |
| `APP_URL` | sim | URL do sistema da equipe |
| `DATABASE_SSL_CA` | não | CA do pooler (PEM); se existir, o certificado é conferido |
| `SUPABASE_SECRET_KEY` | não (fatias futuras) | Chave de serviço, só em `src/server/admin/` |
| `SUPABASE_JWT_ISSUER`, `SUPABASE_JWKS_URL` | não | Verificação de token, se o modo de chave exigir |
| `CPF_CHAVE_CIFRA_V1`, `CPF_CHAVE_CIFRA_ATUAL`, `CPF_CHAVE_HASH` | não (fatia 2) | Cifra e busca por CPF |
| `PORTAL_CHAVE_HASH`, `PORTAL_URL` | não (fatia 6) | Portal do paciente |
| `IP_CHAVE_HASH` | não | HMAC de IP nos limites |
| `CRON_SECRET` | não | Rotinas agendadas |

## Como as permissões funcionam

1. Cada requisição abre uma transação como o usuário (`comoUsuario`). O banco aplica o RLS.
2. Toda política de equipe exige `aal2` (MFA). Sem ele, nada é lido.
3. `acao` confere login, MFA, consultório ativo e papel antes de executar. Nada depende do proxy.
4. Mudanças em `membros` são auditadas por gatilho; as demais ações gravam auditoria pelo wrapper.

## O que falta

- Lacunas do servidor que as telas expõem: ver a seção "Telas da fatia 1" em `DECISOES.md` (consulta pública do convite, e-mail na lista da equipe, reset real do 2FA, e-mail de confirmação do cadastro).
- Supabase **dev** (S3 do escopo): login real, `@supabase/ssr` testado de verdade, renovação de sessão e a **fumaça** das migrations no Postgres do Supabase. Hoje só o PGlite foi usado.
- Vercel (S5/S6): projeto, preview, variáveis. Nada foi publicado.
- Envio do e-mail de convite (SMTP, S7): `src/server/convites/entrega.ts` é um ponto de encaixe; o padrão não envia nada.
- Rotas de rotina (limpeza de `limites_requisicao`), Playwright (E2E), `server-only` no teste de build do pacote do navegador.
- Fatias 2 a 7.
