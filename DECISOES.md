# Decisões e desvios da fatia 1 (banco e servidor) para o Rafael revisar

1. **Next.js 16 chama `middleware.ts` de "Proxy"** (o build mostra `Proxy (Middleware)`). Mantive `src/middleware.ts` como o escopo pede e ele funciona. Rafael decide se migra para `proxy.ts`.
2. **TypeScript 5.9.3, não 7.x.** O npm oferece TS 7, mas o Next 16 e o Vitest foram validados com 5.x. `@types/node` na 24 (LTS-alvo). `postgres` na 3.4.11 (a 4.x existe; não avaliei).
3. **Node:** `.nvmrc` = 24, `engines >=22.12`. A versão que a Vercel aceita **não foi verificada** (a confirmar no site oficial).
4. **`auditoria.consultorio_id` pode ser nulo** (eventos sem consultório, como login falho). Toda leitura exige consultório não nulo, então esses eventos só aparecem para a Splash.
5. **Auditoria de membros por gatilho; as outras ações pelo wrapper.** `mudarPapel` e `desativarMembro` não chamam o wrapper de auditoria para não duplicar.
6. **Token do convite não volta ao navegador** do admin. Vai só ao entregador (`convites/entrega.ts`); sem SMTP (S7) o padrão informa `entregue: false`. Enquanto isso, convite não é utilizável em ambiente real.
7. **Convite exige e-mail confirmado e igual** ao da conta (`auth.users`), além de aal2. Todo motivo de recusa devolve o mesmo erro (`AC404`).
8. **Limites por usuário** (não por IP, pois não há rota pública nesta fatia): criar consultório 5/h, convidar 50/h, aceitar convite 10 por 15 min. O contador roda em transação própria, para sobreviver à falha da ação.
9. **FK para `auth.users` com `on delete restrict`**: apagar usuário do Auth com vínculo é bloqueado de propósito (o fluxo de remoção/LGPD vem depois).
10. **Último admin:** gatilho com trava de linha no consultório (serializa trocas simultâneas). A concorrência real **não foi testada** (PGlite tem uma conexão só); precisa da fumaça no Supabase dev.
11. **`alter default privileges in schema` não remove o EXECUTE de `public`** em funções novas. Cada migration termina com `revoke execute on all functions ... from public, anon` e cada função liberada tem `grant` próprio. Um teste confere que nenhuma função é executável por `anon` ou `public`.
12. **Bug pego pela matriz de RLS:** o parâmetro `papeis` de `tem_papel` era sombreado pela coluna `m.papeis` (SQL prefere coluna). Renomeado para `p_papeis`. Lição: parâmetros de funções SQL levam prefixo `p_`.
13. **CSP:** em produção `style-src 'self' 'nonce-...'`, sem `unsafe-inline`: atributo `style=""` inline fica bloqueado (usar classes/CSS Modules). Em desenvolvimento libera `unsafe-inline` e `unsafe-eval`.
14. **Consultório ativo** fica no cookie `consultorio_ativo` (HttpOnly, SameSite=Lax, Secure em produção). Nunca é confiado: cada ação confere a participação no banco.
15. **Sem renovação de sessão no middleware** (escopo da fatia só pedia cabeçalhos). Entra com o Supabase dev.
16. **Em PGlite o dono é superusuário** e ignora RLS/`force`. A matriz testa os papéis `authenticated`, `anon` e `service_role`; a recusa de `update/delete/truncate` na auditoria é provada também para o dono (gatilho).
17. **`@supabase/ssr` e o driver `postgres` foram testados só com dublês**, não com Supabase real (fumaça pendente).
18. **Cobertura:** os arquivos `.tsx` (layout e página mínima) não entram no relatório porque o parser de cobertura não lê JSX; são triviais.
19. Casos "papel errado" de ações sem papel (criar consultório, aceitar convite, trocar consultório) têm um equivalente honesto descrito no título do teste (limite, e-mail errado, membro desativado).
