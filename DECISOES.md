# Decisões e desvios da fatia 1 (banco e servidor) para o Rafael revisar

1. **Next.js 16 chama `middleware.ts` de "Proxy"**. RESOLVIDO no review: migrado para `src/proxy.ts` (função `proxy`), mesmos testes. O proxy continua sem autorizar nada.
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

---

# Correções do code review (07-code-review.md) e pontos da Maya (05-design-fatia1.md, seção 6)

Migration nova: `0005_correcoes_do_review.sql`. As provas R1 a R5 de `testes/revisao-rafael/` foram invertidas e movidas para os testes de verdade (a pasta foi apagada).

## Review

- **I-1 limite:** `app.consumir_limite` (chave livre) só o `service_role` executa. O usuário usa `app.consumir_limite_usuario(tipo, máximo, janela)`: exige aal2, aceita só 3 tipos fixos e monta a chave no banco com o id do token. Nova `app.limpar_limites_requisicao` (só serviço) para a rotina de cron.
- **I-2 auditoria:** `registrar_auditoria` exige consultório não nulo, membro ativo e só `ver, baixar, criar, alterar, excluir, exportar`. Evento sem consultório ou de portal: `registrar_auditoria_sistema`, só `service_role`.
- **I-3 convite:** aceitar convite de quem já é membro ativo é recusado (`AC404`); membro desativado volta com papéis e nome do convite. `convidarMembro` avisa "já faz parte da equipe" (função `email_ja_e_membro`, só admin).
- **I-4 dono do banco:** dois testes novos no PGlite com dono não superusuário: com `bypassrls` funciona; sem `bypassrls` o `force` zera tudo (contraprova). **Ainda falta conferir no Supabase dev** (`rolbypassrls` do papel que aplica migrations, dono das tabelas, amostra da matriz).
- **I-5 conexões:** `max: 4`. **Desvio:** NÃO usei `attachDatabasePool` do `@vercel/functions`, porque ele exige postgres.js 4 ("Unsupported postgres.js version", provado), e o Rafael pediu para não subir o `postgres` sem revisão. Fica o `idle_timeout: 20`. Rafael decide se vale migrar para o postgres 4.
- **M-1:** falha do `aposCommit` não vira erro: `aposCommitFalhou` devolve a resposta de contingência (convite: `entregue:false`, sem token) e o log recebe só `apos_commit`. Ações sem contingência definida continuam devolvendo `ERRO_INTERNO`.
- **M-2:** `DATABASE_SSL_CA` opcional (PEM do Supabase); se existir, `rejectUnauthorized: true`. O Davi obtém a CA na S6.
- **M-3:** `engines` = `"24.x"`. Falta o Davi confirmar que a Vercel aceita o Node 24.
- **M-4/M-5:** a matriz agora exige que toda célula negada seja "zero linhas" ou 42501, e tem 9 células de coluna sem permissão (admin não altera `slug`, `excluido_em`, `user_id`, `consultorio_id`, `token_hash` etc.).
- **M-6:** teste de build real (`testes/build/`): `next build` com valores-sentinela e varredura de `.next/static`. **Limite:** a checagem de origem das Server Actions NÃO pôde ser testada de ponta a ponta, porque o Next só registra ação que uma página importa e não há tela (manifesto vazio, provado). Ficaram garantias estáticas (config sem `allowedOrigins`, fachada só com `unknown`, Next fixo) e um `it.todo` para a primeira tela do Caio. **Fechado com as telas:** o teste agora sobe `next start` e prova por POST que a mesma origem chega à ação e que um `Origin` de outro site é recusado em todas as ações. O teste de build leva uns 20 s.
- **M-9** (extra, barato): admin só revoga convite pendente; não desfaz revogação nem mexe em aceito.
- Item 11: `alter default privileges revoke execute on functions from public` (sem `in schema`) na 0005, como segunda camada.
- **Não feitos:** M-7 (padrão `meus_consultorios()` a partir da fatia 2), M-8, M-10 (prefetch, conferir na fumaça).

## Pontos da Maya

1. **Nome do membro:** coluna própria `membros.nome` e `convites.nome` (2 a 120 caracteres), não `user_metadata`. Todos os membros leem os nomes da equipe pelo RLS de `membros`. `convidarMembro` agora exige `nome`; `criarConsultorio` aceita `nomeAdmin` opcional; o convite copia o nome para o membro. O nome nunca vai para a auditoria (o gatilho grava só o NOME do campo). Nome de quem convidou (e-mail): a tela monta com `membros.nome` do admin.
2. **Refazer 2FA:** entrou na fatia 1 (era pequena). Ação `refazerDoisFatores {membroId}`, só admin: marca `membros.refazer_2fa_em` e o gatilho audita (`campos: ["refazer_2fa"]`). Admin não pede para si mesmo (vale o processo com a Splash, escopo 4.3) nem para membro desativado. O reset real do fator no Supabase Auth precisa de rotina em `src/server/admin/` com a chave de serviço, a fazer na fumaça; essa rotina deve limpar `refazer_2fa_em` ao concluir.
3. **Reativar/reconvidar:** decisão: **reconvidar**, sem ação de "reativar". Convidar o e-mail de um membro desativado é permitido, e o aceite reativa a MESMA linha (o `unique (consultorio_id, user_id)` não quebra: é `on conflict do update`) com papéis e nome do convite. Testado pelas ações.
4. **Link de recuperação de senha:** sugestão de 1 hora. É configuração do painel do Supabase (Auth), não do app; o Davi registra o valor na fumaça. O bloqueio por tentativas de login também é do Supabase [valores a confirmar no painel].
5. (Maya 6) Admin mudar os próprios papéis: permitido, exceto sendo o último admin (regra do banco).

## Telas da fatia 1 (Caio)

Telas de `(auth)` e `(equipe)` feitas a partir do desenho da Maya (`design/fatia1`) e dos textos da Vera. Servidor intocado, salvo o que está em "Acréscimos".

### Acréscimos no servidor (só adição, sem migration)

- Ação `revogarConvite {conviteId}` (só admin; convite pendente do próprio consultório; outro consultório ou já usado/revogado dá "não encontrado"; auditada). A tela da equipe tem o botão "Cancelar convite" e o schema não tinha como fazer isso. Testada (6 casos).
- `src/server/leituras/`: SELECT sob RLS, sem token nem hash de convite no retorno. Convite só aparece para admin (RLS) e só o pendente e não vencido.

### Lacunas do servidor (a Iara resolve; as telas já aceitam o dado quando vier)

1. **Consulta pública do convite** (consultório, papéis e e-mail antes do login). Não existe, então a tela do convite abre em modo genérico (e-mail editável, título genérico). Precisa de uma RPC `security definer` por token, com limite de requisição e sem revelar se o token existe.
2. **E-mail na lista da equipe:** `membros` não tem e-mail (fica no Auth). A lista mostra só o nome; o convite pendente mostra o e-mail. Precisa de coluna ou RPC.
3. **Nome digitado no convite** vai só para o `user_metadata` do `signUp`; `membros.nome` vem do convite.
4. **Cadastro de quem aceita o convite:** `signUp` pelo cliente (com confirmação de e-mail) ou convite pelo admin API do Supabase? A tela tem um estado informativo "confirme seu e-mail" para o primeiro caso. Decidir na fumaça.
5. **Reset real do 2FA** continua só marcando `refazer_2fa_em`. A tela diz "Pedido registrado" e orienta o processo de suporte aprovado.
6. **Supabase real não foi exercitado:** `signInWithPassword`, `mfa.enroll/challengeAndVerify`, renovação de cookie e `exchangeCodeForSession` só foram testados com cliente falso.

### Desvios do desenho

- Último administrador: o aviso aparece sempre, mas o botão só fica desativado quando a escolha tiraria ou desativaria o último admin (no protótipo ficava desativado sempre).
- Lista de consultórios: itens são botões (executam a troca), não links.
- O convite ganhou o campo "nome" (decisão da Maya, ponto 1).
- Links são `<a>` simples, não `next/link` (sem prefetch de páginas autenticadas, ver M-10).
- A lógica de cliente fica nos componentes; as páginas só chamam guarda, leitura e componente.

### Textos novos que a Vera ainda não revisou

- Aviso de confirmação de e-mail no cadastro do convite.
- "O convite foi criado, mas o e-mail não foi enviado." (`entregue: false`, enquanto o SMTP não existe).
- Texto da janela "Refazer o código de segurança".
- Frase "Senha alterada." (aviso na entrada após redefinir) e `mfaConfigurar.tentar`.

### Segurança das telas

- Sem `style` inline (teste varre `src`); CSP de produção conferida por HTTP no teste de build.
- Cada página chama o seu guarda (`exigirLogin`/`exigirEquipe`/`carregarConta`); o `proxy` e o layout não são a defesa.
- Erro do servidor ou do Supabase nunca vira texto na tela (teste varre os componentes).
- `/demo` só existe fora de produção (`pageExtensions` + `notFound()`), provado por 404 no build.
- Marcadores `[CONTATO]` e `[PENDENTE: advogado e Selso]` ficam visíveis de propósito; nenhum `[CONFIRMAR COM CLIENTE]` existe nas telas.

### Rodada de ajustes (revisão do Rafael e da Vera)

- Textos da Vera aplicados como propostos: confirmação de e-mail no convite, convite criado sem e-mail (sem aviso de sucesso), "Pedido registrado. A Splash vai refazer o código depois de confirmar o pedido com você." (a ação só marca e audita), `PAINEL.prontoTexto` e `CONSULTORIO.nenhumLead`. Efeito colateral: o aviso "Revise os dados" do convite perdeu "Digite seu nome e" porque o campo nome saiu (Vera confere de novo).
- Lacuna 3: o cadastro do convite não pede nome e o `signUp` não grava `user_metadata`. O nome vem de `membros.nome`, digitado pelo admin.
- R3-3 (`every` no teste de origem), R3-4 (`server-only` em `leituras/equipe.ts`), R3-5 (`/2fa/configurar` redireciona quem tem aal2).
- Ainda abertos, para a fumaça com a Iara: lacunas 1, 2 e 4, R3-1 e R3-2.

### Correções do QA do Teo (F-1 a F-9)

- F-1: a demo mostra `/demo/codigo` de verdade (serviço de demonstração responde "código") e `/demo/configurar-2fa` na variante real, com cartão; `?estado=convite` mostra o passo 2 do convite.
- F-2: ao abrir "Convidar pessoa" o foco vai para o nome; com erro, o foco vai para o primeiro campo com erro e cada erro tem `role="alert"` e `aria-describedby`.
- F-4: nenhum papel marcado de partida; a validação exige ao menos um.
- F-5: botão Mostrar, logo e links soltos ("Esqueci minha senha", "Voltar para entrar") com 44 px. Links dentro de frase (ciência do aviso) ficam como estão.
- F-6: ações da equipe sem quebra no desktop; no celular voltam a quebrar nos cartões.
- F-7: novo tipo de rota `token` (`/convite/*`, `/nova-senha`) com `Referrer-Policy: no-referrer` por cabeçalho.
- F-8: o teste do catálogo exige ao menos um `expect` dentro de cada caso (e prova que um teste vazio não passa).
- F-9: não reproduzido (execução fria isolada: 45 s, 637 testes). Causa provável: CPU ocupada pelo teste de build na primeira execução. `testTimeout` subiu de 60 s para 120 s. Node 24 continua sem teste (rodamos no 26). Achado extra: o teste E2E falhava com um `.env.local` de modelo (valores vazios); ele agora define as variáveis opcionais e não depende do arquivo.
- F-3: início do painel sem o item Equipe usa "você já pode entrar e usar o painel" (`PAINEL.prontoTextoSemEquipe`, NOVO, a Vera confere); o admin mantém o texto aprovado.

## Rodada 3 da Iara: convite pela Admin API, consulta pública, e-mails da equipe, recuperação por token_hash

A migration `0006_convite_publico_e_emails.sql` está escrita e testada no PGlite, mas **NÃO foi aplicada no Supabase**: o Davi aplica depois do commit. Nenhuma chave de serviço existe neste ambiente; os testes usam dublê.

1. **Lacuna 4 (convite pela Admin API).** `src/server/admin/auth-admin.ts` (`server-only`) chama `auth.admin.generateLink({ type: 'invite' })`: cria a conta SEM senha e SEM enviar e-mail do Supabase, e devolve `hashed_token`. `src/server/admin/convites.ts` monta o link único do nosso e-mail: conta nova `APP_URL/auth/confirmar?token_hash=...&type=invite#<token do convite>`; conta que já existe (`email_exists`) `APP_URL/convite?existente=1#<token>`. `convidarMembro` chama isso no `aposCommit` e entrega via `entregarConvite` (agora com `link` e `contaNova`). Se faltar a chave ou o Supabase falhar, o convite fica criado e a resposta é `entregue:false` (já existia o aviso "não enviado"). A tela nunca mais chama `signUp`; **o cadastro público precisa ser desligado no painel** (Authentication > Sign In / Providers > "Allow new users to sign up" desligado). Sem isso, qualquer pessoa ainda poderia criar conta; com isso desligado, só a Admin API cria.
   - Conta nova: `/auth/confirmar` confirma o e-mail no servidor e abre a sessão; a tela do convite então só define a senha (`updateUser`), ativa o código de segurança e aceita o convite. `ServicoAuth.criarConta` virou `definirSenhaConvite(senha)`; sem sessão devolve `sem-sessao` e nada é trocado.
   - Conta existente: a tela NUNCA define senha (evita trocar a senha de quem já tem conta). Se já há sessão com código de segurança, aceita direto; senão manda entrar e abrir o link de novo (o `#` não sobrevive ao login: limitação conhecida, aceitável na fatia 1).
2. **Lacuna 1 (consulta pública).** `app.convite_publico(p_token_hash)`, só `service_role`. Chamada por `src/server/admin/convite-publico.ts` pelo papel de serviço (`src/server/db/como-servico.ts`, `set local role service_role`), com limite de 30 consultas por 15 min por `HMAC(IP)` (`IP_CHAVE_HASH`; só o HMAC é guardado). Devolve consultório, papéis e e-mail mascarado (`ma***@exemplo.com`); inexistente, usado, revogado, vencido e consultório excluído dão a mesma resposta. `POST /api/convite/consultar` (token no corpo, `no-store`).
   - **R3-2 resolvido:** o token mora depois do `#`. A rota `/convite/[token]` foi removida; a página `/convite` (cliente) lê o `#`, apaga da barra de endereços e manda por POST. Mexe na tela do Caio: `FluxoConvite` não tem mais campo de e-mail digitável (mostra o mascarado), ganhou `existente`, e `PaginaConviteCliente` é nova.
   - **A conferir na fumaça:** o papel de conexão (`postgres` do pooler) precisa poder fazer `set local role service_role`. Se não puder, a consulta falha fechada (500 genérico) e o Davi/Rafael decidem entre conceder a associação ao papel ou chamar por RPC com a chave de serviço.
3. **Lacuna 2.** `app.emails_da_equipe(p_consultorio)`, `security definer`, só `tem_papel` admin (aal2), lê `auth.users`; para quem não é admin devolve zero linhas. `carregarEquipe` a usa e preenche `membro.email` (a tela da equipe ainda não exibe; o dado já chega). Nada foi copiado para `membros`.
4. **R3-1 (recuperação).** Confirmado na documentação oficial do Supabase (modelos de e-mail e `verifyOtp` com `token_hash`): o link do e-mail aponta para a nossa rota. `GET /auth/confirmar?token_hash=...&type=invite|recovery` chama `verifyOtp` no servidor e grava a sessão em cookie; o destino é FIXO por tipo (sem redirecionamento aberto); funciona em outro aparelho. `/nova-senha` não lê mais `?code`; `validarLinkRecuperacao()` só confere a sessão.
5. **R2-2 (de bônus, mesma migration).** `app.consumir_limite_usuario(p_tipo)`: máximo e janela agora são fixos dentro do banco, por tipo. Quem chama não escolhe mais.
6. Texto da Vera aplicado em `PAINEL.prontoTextoSemEquipe` ("aparecem no menu, conforme o seu papel"). Textos novos para a Vera: `AUTH.convite.semSessao`, `entrarPrimeiro`, `carregandoConvite`; saiu `confirmarEmail` e `erroDados`.

### O que o Selso precisa fazer
- Colocar `SUPABASE_SECRET_KEY` na Vercel como **Sensitive** e no `.env.local` (nunca no chat nem no código).
- Conferir `IP_CHAVE_HASH` (também Sensitive).
- **Desligar o cadastro público** no painel do Supabase.
- Trocar os modelos de e-mail de Invite (não usado: nosso e-mail leva o link) e de **Reset Password** para `{{ .SiteURL }}/auth/confirmar?token_hash={{ .TokenHash }}&type=recovery`.
- Depois, o Davi aplica a 0006 no Supabase dev.


## Rodada 4 da Iara: ajustes do Rafael (R4-1 a R4-6) e da Vera (rodada 3)

A migration `0006` continua **não aplicada** (foi reescrita aqui, antes de o Davi aplicar). Nenhuma chave real neste ambiente.

**Rafael**
1. **R4-1.** Nada de `service_role`. A 0006 cria `app_publico` (só executa `convite_publico` e `consumir_limite`) e `app_rotina` (só `contas_de_convites_vencidos` e `registrar_auditoria_sistema`): `nologin`, `noinherit`, sem `bypassrls`, sem leitura de tabela (testado: nenhuma tabela de `app` nem `auth.users`). `grant ... to current_user` no fim do bloco de papéis dá ao papel que aplica a migration a associação com `SET` [a confirmar na fumaça, S3 item 15]. `comoServico` virou `comoPublico` / `comoRotina` (`src/server/db/como-papel.ts`). A troca da conexão para `app_servidor` (item 18) segue para antes da produção.
2. **R4-2.** `GET /auth/confirmar` é uma página com o botão "Continuar" e **não consome nada**. O `verifyOtp` roda no `POST /auth/confirmar/verificar` (confere `Origin`, destino fixo por tipo). O `#` do convite nunca sai do navegador: quem soma o `#` ao destino é o componente, depois da resposta.
3. **R4-3.** Validade do convite passou de 48 h para **24 h** (`CONVITE_VALIDADE_HORAS`, `src/server/convites/validade.ts`), igual ao máximo do link do Auth. **O Selso precisa deixar a validade do link em 24 h no painel** (Auth > Email > OTP expiry = 86400 s) [a confirmar o limite no painel]. Reconvite: cada `convidarMembro` chama `generateLink` de novo, então conta nunca confirmada recebe link novo (testado com dublê; o comportamento real do `generateLink` para conta não confirmada fica na fumaça). Link vencido ou usado de **convite** vai para `/link-vencido` (nova página), não para `/entrar`. Os textos "vale por 48 horas" viraram "24 horas" (Vera revisar).
4. **R4-4.** `definirSenhaConvite` só troca a senha se o `amr` do token tem `otp`/`invite` de até 1 h e **nenhum** `password` (`sessaoVeioDoConvite`). Recusa em dúvida (falha fechada). **A conferir na fumaça:** o formato real do `amr`. Se o Supabase usar outro nome de método, a conta nova fica sem poder definir a senha e o ajuste é de uma linha. Painel: ligar a troca de senha segura (pede reautenticação) [a confirmar no plano].
5. **R4-5.** `emails_da_equipe` avalia `tem_papel` uma vez (`(select ...)`).
6. **R4-6.** `src/instrumentation.ts` registra no log, ao subir em produção, os **nomes** de `SUPABASE_SECRET_KEY`, `IP_CHAVE_HASH` e `CRON_SECRET` que faltam (nunca valores).

**Vera**
5. `entrarPrimeiro` com o texto dela ("O e-mail deste convite já tem uma conta... Não encontra o e-mail? Peça um novo convite a quem convidou você.").
6. `?existente=1` só vale depois de o token ser validado na consulta pública; token inválido, vencido, usado ou consulta limitada mostram a tela genérica, sem a frase (testado nos 4 casos).
7. Logado com outra conta: o aceite nem é tentado; tela "Este convite é para outro e-mail." com botão "Sair e entrar com outra conta". A comparação é entre a máscara do e-mail da sessão e a do convite (mesma regra no banco e no navegador, testada igual). **Texto proposto pela Iara, marcar para a Vera.**
8. Máscara: até 3 caracteres antes do `@` mostra 1 (já era assim no banco); testado nos limites 1, 2, 3 e 4.
9. **Rotina de limpeza.** `app.contas_de_convites_vencidos(p_dias)` lista contas sem vínculo de membro, sem convite pendente ou aceito e com o último convite vencido há mais de N dias. `GET /api/rotinas/limpar-convites` (cron, `Authorization: Bearer CRON_SECRET`) apaga pela Admin API (`deleteUser`) e grava auditoria de sistema (`excluir`, `contas_de_convite`, sem e-mail). Prazo em `CONVITE_RETENCAO_DIAS` (padrão **30, provisório**; o advogado define o final). **Não agendei:** não há `vercel.json` com cron; o Davi agenda (diária) junto com o deploy.

### Textos novos para a Vera
`AUTH.confirmar` (página do botão Continuar), `AUTH.linkVencidoConvite`, `AUTH.convite.outroEmail`; ajuste "24 horas" em `EQUIPE.convite.ajuda` e `enviado`.

### O que o Selso precisa fazer (acréscimos)
- Validade do link do Auth em 24 h; `CRON_SECRET` (Sensitive) e, se quiser outro prazo, `CONVITE_RETENCAO_DIAS`.
- O Davi aplica a 0006 e agenda a rotina.


## Rodada 5 da Iara: ajustes da Vera (rodada 4) e do Rafael (R5-1, R5-2)

A 0006 continua **não aplicada** (mudanças feitas nela).

- **Vera R4-1.** Botão da página do link: convite = "Não esperava este convite"; nova senha = "Não fui eu que pedi". Os dois levam a `/nada-alterado?tipo=...` ("Tudo certo, nada foi alterado." + texto por tipo, exatamente como a Vera propôs). A página não chama o servidor, não consome o link e não registra nada.
- **Vera R4-2.** `AUTH.linkVencidoConvite`: título "Este link não está mais válido." e texto "Ele pode ter vencido (o link do convite vale por 24 horas), já ter sido usado ou ter sido cancelado. Peça um novo convite a quem convidou você." (título e texto separados, como no arquivo dela; o pedido do coordenador juntava os dois). Link inexistente cai na mesma página.
- **Vera R4-3.** O default de 48 h da 0004 foi trocado para 24 h na 0006 (`alter column expira_em set default`). A aplicação já gravava 24 h explicitamente; nenhum outro `insert` em `convites` existe em `src/` (conferido). README atualizado. Teste: insert sem `expira_em` grava 24 h.
- **R5-1.** `contas_de_convites_vencidos` exige `auth.users.invited_at is not null`. Teste: conta sem `invited_at` nunca entra. **A conferir na fumaça:** que o `generateLink` de convite preenche `invited_at` no Supabase real; se não preencher, a lista fica VAZIA (falha segura) e o ajuste é outro critério. Rota: `GET /api/rotinas/limpar-convites?modo=listar` devolve só `{ modo: "listar", candidatas: N }`, sem apagar, sem auditar e sem tocar na Admin API (exige o mesmo `CRON_SECRET`). Na primeira execução no dev, rodar assim antes de o Davi agendar o cron.
- **R5-2.** `convites_email_idx` na 0006.
