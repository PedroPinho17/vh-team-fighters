# Segurança

## 1. Visão de ameaças (resumo)

| Área | Ameaça | Mitigação no código | Estado |
| --- | --- | --- | --- |
| Auth | Registo aberto / escalada | `disableSignUp`; roles; SUPER_ADMIN bypass só em RolesGuard | Implementado |
| Sessões | Sessão após desativação | `user.active`; reject deactivated session | Implementado |
| Contas de gestão | Palavra-passe roubada dá o backoffice | Segundo fator obrigatório para SUPER_ADMIN, ADMIN e PRESIDENT (TOTP ou passkey), verificado no AdminGuard; ver §2 | Implementado |
| Reposição de palavra-passe | Enumeração / *flood* | 429 por IP; corpo genérico só no limite por email (Redis) | Implementado |
| RBAC | Editor acede a faturação | Controllers charges/members só SA/ADMIN | Implementado |
| Input | Injection / payloads grandes | class-validator, Helmet, body limits | Implementado |
| Carregamentos | Carregamento arbitrário | Presign + MIME/pastas | Implementado |
| Ficheiros pessoais | Fotografia de atleta, CV ou documento interno aberto por quem tem o URL | *Bucket* privado (`S3_PRIVATE_BUCKET`) sem leitura anónima; lidos só pela API com permissão; ver §4 | Implementado (exige *bucket* em produção) |
| Rate limit | Abuso público | Redis / in-memory conforme rota | Implementado |
| Segredos | Fuga no repo | `.env` ignorado; só `.env.example` com nomes | Processo |
| Proxy | IP spoofing | `TRUST_PROXY_HOPS`; Express + `clientIp`; ver §3 | Implementado (com ops) |
| RGPD | Dados de menores / atletas | Consentimento; export/erase enrollments; ficha sensível só Admin | Implementado (âmbitos) |
| CSRF / cookies | Roubo de sessão | httpOnly, SameSite=Lax, Secure em prod | Implementado |
| XSS (web) | Script injetado corre na página | CSP com *nonce* por pedido e `'strict-dynamic'`; ver §2 | Só relatório (aplicar com `CSP_ENFORCE=true`) |
| Base de dados | Uma falha na API dá controlo do servidor Postgres | Papel de login próprio (`APP_DB_USER`, sem superutilizador, sem `CREATEDB`/`CREATEROLE`), dono só dos objetos da aplicação; ver §2 | Implementado (exige passo de operação) |
| Assistente (SQL) | Ler/alterar dados fora do perfil, fuga para a IA externa | Vistas + papéis Postgres só de leitura, validador com o *parser* do Postgres, transação READ ONLY com limites, acessos por perfil na BD; ver §6 | Implementado (interno e público) |

## 2. Detalhes implementados

- Palavra-passe mínima 12 ([`auth.config.ts`](../../apps/api/src/auth/auth.config.ts)).
- Chaves de acesso WebAuthn; `WEBAUTHN_RP_ID`.
- `mustChangePassword` bloqueia AdminGuard até change-password.
- Segundo fator (plugin `twoFactor` do Better Auth, TOTP de 6 dígitos a 30 s, 10 códigos de recuperação): obrigatório para SUPER_ADMIN, ADMIN e PRESIDENT. Cada sessão grava como foi aberta (`session.authMethod`: `password`, `second-factor` ou `passkey`, decidido pela rota do Better Auth que a criou). O AdminGuard recusa (403 `TWO_FACTOR_REQUIRED`) uma sessão de gestão aberta só com palavra-passe; só ficam abertas as rotas marcadas com `@AllowPendingSecondFactor()` (métodos de entrada, registo de passkey, confirmação do segundo fator). Sem configuração, o backoffice leva a `/admin/segundo-fator` (QR, chave manual, código, códigos de recuperação para copiar ou descarregar). Uma passkey conta como segundo fator. Com o segundo fator ativo, o início de sessão com palavra-passe não abre sessão até o código (ou um código de recuperação, de uso único) ser aceite. Segredo e códigos são gravados cifrados. Desativar o segundo fator é recusado a estes papéis. Recuperação: códigos de recuperação; um Super Admin repõe o de outra conta em Utilizadores (`USER_TWO_FACTOR_RESET`, termina as sessões); para o último Super Admin, ver [`11-operacao.md`](11-operacao.md) §8. EDITOR e restantes papéis não são obrigados.
- Duração das sessões: 12 horas sem uso (`session.expiresIn`), renovada no máximo uma vez por hora (`updateAge`). O Better Auth tem uma só configuração de sessão para todas as contas; como só a equipa do clube entra (os atletas não têm conta), a regra aplica-se a todas.
- AuditLog em operações sensíveis de clube/faturação.
- Módulos desligados → 404/403.
- CSP das páginas web, em duas camadas:
  - **Sempre aplicada** em todas as respostas (`security-headers.ts`): `frame-ancestors 'none'`, `frame-src https://www.google.com`, `object-src 'none'`, `base-uri 'self'`.
  - **Com *nonce***: o `middleware.ts` gera um *nonce* novo por pedido (128 bits) e envia `default-src 'self'`; `script-src 'self' 'nonce-…' 'strict-dynamic'`; `style-src 'self' 'unsafe-inline'` (atributos `style` do React, Leaflet e SweetAlert2); `img-src` com o S3 público, os mosaicos do OpenStreetMap, `data:` e `blob:`; `connect-src` com o `S3_ENDPOINT` (os carregamentos vão direto ao armazenamento com URL assinado), o S3 público e o Sentry; `frame-src` só para o Google Maps; `form-action 'self'`.
  - O Next.js põe o *nonce* nos seus próprios *scripts*, e o *script* inline do backoffice usa `x-nonce`.
  - **Por omissão só relatório**: `Content-Security-Policy-Report-Only`, com relatórios em `/csp-report`, registados em linhas curtas (diretiva, origem bloqueada e caminho da página, sem *query string*; máx. 60 por minuto). Com `CSP_ENFORCE=true` passa a `Content-Security-Policy` e é aplicada.
  - Fora de produção junta `'unsafe-eval'` e `ws:` (React Refresh e HMR) e o Garage local. Origens extra: `CSP_IMG_SRC`, `CSP_CONNECT_SRC`.
  - Verificação em dev (dezembro de 2026): as 20 páginas públicas e de entrada e as 38 do backoffice deram 0 violações, incluindo os mapas depois de aceites.
- CI, job `audit`: o Trivy falha o *build* com avisos HIGH/CRITICAL que tenham correção; a seguir, `pnpm audit --prod --audit-level moderate` mostra também os moderados, sem bloquear (`continue-on-error`). Os moderados têm de ser revistos à mão no registo do job.
- Limite de reposição por email: contagem e prazo (TTL) gravados numa única chamada atómica ao Redis (`INCR_WITH_TTL_LUA`), por isso uma chave nunca fica sem prazo e nunca bloqueia um email para sempre.
- Papel da API no Postgres: com `APP_DB_USER`/`APP_DB_PASSWORD` definidos, o *entrypoint* liga a API (e as migrações) com esse papel, criado por [`docker/db-app-role.sh`](../../docker/db-app-role.sh): `LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE`, dono dos esquemas `public`, `assistant_admin` e `assistant_public` e do que lá está, membro dos quatro papéis do assistente. Assim, mesmo uma injeção de SQL na API não lê ficheiros do servidor, não corre programas (`COPY … PROGRAM`) e não chega a outras bases. Continua dono das tabelas da aplicação, por isso pode alterá-las ou apagá-las: os *backups* continuam necessários. Sem as variáveis, a API usa `POSTGRES_USER` (superutilizador na imagem oficial) e regista um aviso no arranque. A CI (*compose-smoke*) verifica que a ligação da API não é superutilizador. Passos em [`11-operacao.md`](11-operacao.md) §7.

## 3. IP do cliente, `X-Forwarded-For` e Traefik

**Regra única:** só o **Express** interpreta `X-Forwarded-For`. Confia em exatamente `TRUST_PROXY_HOPS` saltos de proxy (variável de ambiente, inteiro 0–3, omissão **1**). Better Auth **não** analisa XFF: lê apenas o cabeçalho `x-vh-client-ip`.

Em **cada** pedido à API, `mountAuthIpMiddleware` **remove** qualquer `x-vh-client-ip` enviado pelo cliente e **grava** o valor de `clientIp(req)` (IP já resolvido pelo Express). Esse cabeçalho alimenta `/api/auth/*` e as chamadas servidor a `auth.api.*` (por exemplo a alteração de palavra-passe em `/api/me/change-password`, que reenvia `req.headers` via `fromNodeHeaders`). Os limitadores Nest usam o mesmo `clientIp(req)` ([`rate-limit.ts`](../../apps/api/src/common/rate-limit.ts)).

Implementação:

- [`env.ts`](../../apps/api/src/env.ts) valida `TRUST_PROXY_HOPS`.
- [`main.ts`](../../apps/api/src/main.ts): `app.set("trust proxy", hops)`; o middleware de IP é o **primeiro** middleware Express (antes de Helmet, CORS, *body parsers* e rotas Nest).
- [`auth-ip.middleware.ts`](../../apps/api/src/auth/auth-ip.middleware.ts): carimba o IP em todos os pedidos; só encaminha para Better Auth se o caminho for `/api/auth` ou `/api/auth/…`.
- [`auth.config.ts`](../../apps/api/src/auth/auth.config.ts): `authIpAddressHeaders = ["x-vh-client-ip"]`; sem `trustedProxies` no Better Auth.

**Operação (Traefik / Coolify):**

- O proxy deve **substituir** a cadeia XFF (não usar `forwardedHeaders.insecure`).
- A porta **3001** da API não deve ser acessível na Internet sem proxy — apenas a web (`:3000`) ou Traefik no mesmo domínio.
- Topologia válida: (A) só web exposta e Next faz *rewrite* `/api` → `INTERNAL_API_URL` (XFF reencaminhado); ou (B) Traefik encaminha `/api/*` diretamente à API. Em ambos os casos `TRUST_PROXY_HOPS=1` é o valor típico com um salto de proxy.
- Com **Cloudflare** à frente: configurar `forwardedHeaders.trustedIPs` no Traefik para os intervalos Cloudflare e manter `TRUST_PROXY_HOPS=1`.
- **Verificação:** um `curl` externo com XFF forjado não deve alterar o IP que a API regista/limita (testar com cabeçalho `x-vh-client-ip` ignorado e IP real vindo do proxy).

## 4. RGPD

- `Enrollment.privacyConsent` / `consentAt`.
- `gdpr-export` / `gdpr-erase` admin (pedidos de inscrição). Cada apagamento fica no `AuditLog` (`ENROLLMENT_GDPR_ERASE`, com quem apagou e o id do pedido, nunca os dados apagados). Se a escrita no `AuditLog` falhar, o apagamento mantém-se e a falha fica no registo da API.
- Página `/privacidade`.
- Campos `address`, `citizenCardNumber`, NIF, encarregados — backoffice Admin; NEVER_TRANSLATE para PII.
- **Atletas e sócios (ficha, separador «Privacidade»)**, área Atletas (Super Administrador, Administrador e Presidente; o Editor não tem acesso):
  - **Exportação** (art. 15.º e 20.º): `GET /api/admin/members/:id/gdpr-export?format=json|csv` devolve a ficha completa (incluindo NIF, cartão de cidadão e morada), modalidades, cobranças, pagamentos, graduações, exames, notificações recebidas, lembretes e histórico. Resposta `no-store`; CSV com aspas em todas as células e fórmulas neutralizadas. Cada exportação fica no `AuditLog` (`MEMBER_GDPR_EXPORT`, só o formato).
  - **Anonimização** (art. 17.º): `POST /api/admin/members/:id/anonymise`, só para atletas arquivados e com o nome escrito para confirmar; não se pode anular. Numa transação: a ficha perde nome (passa a «Atleta anonimizado <id>»), contactos, NIF, cartão de cidadão, data de nascimento, morada, encarregado, notas, número de sócio, ligação a lutador/treinador e consentimento; a fotografia é apagada do *bucket*; o pedido de inscrição de origem é apagado como no `gdpr-erase`; as graduações deixam de ser públicas e perdem as notas. **As cobranças e os pagamentos ficam** (retenção fiscal), com os motivos de ajuste/dispensa e as notas dos pagamentos trocados por «(anonimizado)»; a referência do pagamento mantém-se (é o que permite conciliar com o banco). Os lembretes ficam com um endereço reservado `@anon.vh.local` e as notificações sem destino, assunto nem texto. No `AuditLog`, o nome do atleta e do encarregado sai de todas as entradas que os referem (chaves `fullName`/`memberName` e qualquer valor igual ao nome). A anonimização fica registada (`MEMBER_ANONYMISED`, só contagens). Depois disso a ficha não pode ser editada.
  - **Autorização de publicação** (`PUT /api/admin/members/:id/publication-consent`): data, quem autorizou e se foi o próprio ou o encarregado de educação. Para um menor (pela data de nascimento) só o encarregado pode autorizar. Sem autorização registada, a API recusa marcar uma graduação como visível e a página pública de graduações não mostra o atleta. Retirar a autorização desmarca todas as graduações públicas do atleta. O `AuditLog` guarda só se foi o próprio ou o encarregado, nunca o nome. Os atletas que já existiam antes desta versão começam sem autorização.
- **Lutadores e treinadores**: dar a «Autorização para publicação» exige o nome de quem autorizou; a data fica registada. Perfis que já tinham a autorização ficam com a data da última alteração e sem autor até serem editados.
- **Retenção do `AuditLog`**: um job diário (03:30, Lisboa) apaga as entradas com mais de `AUDIT_LOG_RETENTION_MONTHS` meses (omissão 24, de 1 a 120; um valor inválido impede o arranque). Cada limpeza com entradas apagadas fica registada (`AUDIT_LOG_PURGED`, só a contagem e o prazo).
- **Cifra de NIF e cartão de cidadão (avaliação, não implementado)**: hoje estão em texto na base, protegidos pelo acesso à base (papel `vh_app`, sem superutilizador), pelo backup cifrado com `age` e por nunca saírem para o assistente, para listas exportadas ou para rotas públicas. Cifrar a coluna na aplicação (por exemplo AES-256-GCM com uma chave fora da base) protegeria contra uma cópia da base ou de um backup sem a chave, mas não contra quem controla a API. Custos: perde-se a procura e a deteção de duplicados por NIF (seria preciso um índice cego com HMAC), a chave passa a ser um segredo crítico com rotação e recuperação próprias (perdê-la é perder os dados), e as vistas do assistente com NIF deixam de funcionar sem decifrar na API. Para o volume e o risco de um clube, a recomendação é não cifrar agora e rever se o clube passar a guardar mais dados de identificação ou se a base for alojada fora do servidor do clube.
- Ficheiros pessoais no *bucket* privado (`S3_PRIVATE_BUCKET`, obrigatório em produção e diferente de `S3_BUCKET`): `members/` (fotografias de atletas), `cvs/` (CV de treinadores) e `assistant-docs/`. O *bucket* não tem website e a CORS só permite `PUT` (carregamento com URL assinado). A chave guardada na base não muda; a API escolhe o *bucket* pela pasta. Leitura no backoffice por `GET /api/admin/media/private/:pasta/:nome`: `members` exige uma das áreas Atletas, Sócios, Inscritos ou Pagamentos, e `cvs` exige Lutadores / Treinadores. Responde só imagens (`members`) ou PDF (`cvs`), com `Cache-Control: private, max-age=300` e `nosniff`. Carregar para estas pastas exige as mesmas áreas. O CV de um treinador publicado continua público por `/api/public/people/:id/cv`. A CI confirma que uma fotografia carregada não abre pelo website do Garage e abre pela API.

## 5. Pendente / a reforçar

- Completar `aria-invalid` em formulários Parcial ([`ux-checklist.md`](../ux-checklist.md)) — acessibilidade, não só segurança.
- Cron automático de lembretes (hoje manual) — risco operacional, não de intrusão.
- Revisão contínua de dependências (Trivy ignore list).
- Prazo de retenção do `AuditLog` (omissão 24 meses) e dos backups — **A confirmar com o clube**.

## 6. Assistente: consultas em SQL (`consultar_dados`)

O assistente interno pode responder a perguntas livres com uma consulta SQL escrita pelo modelo. Camadas, da mais externa para a mais interna:

1. **Perfil e módulos** ([`sql-catalog.ts`](../../apps/api/src/assistant-sql/sql-catalog.ts)): sem a área `clube.assistente` (Membro/EDITOR, sem perfil) não há ferramenta. Cada vista tem a área de `can()` e os módulos de que depende. Um EDITOR, mesmo que um dia receba a área, fica limitado às vistas de conteúdo e ao papel `vh_assistant_editor`.
2. **Acessos por perfil** (`AssistantSqlScopeView`, página «Acessos do assistente»): o Super Administrador liga/desliga vistas e colunas por perfil, sempre dentro do teto do código. As colunas sensíveis (NIF, cartão de cidadão, data de nascimento, contactos, morada, encarregado, notas, referências, contrapartidas, email das contas) estão em vistas próprias de dados pessoais (`atletas_identificacao`, `atletas_contactos`, `inscricoes_contactos`, …), com a chave para juntar à vista base; começam desligadas e a vista só é oferecida ao modelo quando tem pelo menos uma coluna sensível ligada; ligar uma pede confirmação explícita (os valores passam a ser enviados ao fornecedor de IA externo) e fica no `AuditLog` com antes/depois. No âmbito público nunca há colunas sensíveis: o servidor recusa-as mesmo num pedido direto. Credenciais (palavras-passe, *tokens*, segredos, valores cifrados) não existem em nenhuma vista e o servidor recusa qualquer nome com esse aspeto. Cache de 60 s por processo, invalidada ao guardar (noutro processo da API a alteração chega no máximo em 60 s).
3. **Validador** ([`sql-validator.ts`](../../apps/api/src/assistant-sql/sql-validator.ts)): usa o *parser* do próprio Postgres (`libpg-query`). Uma única instrução `SELECT` (pode ter `WITH`, sem `RECURSIVE`), sem comentários, `;`, `$`, `INTO`, `FOR UPDATE`, `VALUES`; só vistas do esquema do perfil, sem nome de esquema; só nós da árvore, funções (agregados, datas, números, texto simples), tipos e operadores em listas fechadas; `*` e referências à linha inteira recusados; cada coluna tem de estar ligada na vista de onde vem. O resultado é embrulhado num `LIMIT` (100 por omissão, 500 no máximo).
4. **Execução** ([`sql-executor.ts`](../../apps/api/src/assistant-sql/sql-executor.ts)): na ligação normal da API, `BEGIN TRANSACTION READ ONLY`, `SET LOCAL statement_timeout = 5000`, `lock_timeout = 1000`, `search_path` = esquema do perfil e `SET LOCAL ROLE` para o papel NOLOGIN; termina sempre em `ROLLBACK`. Uma ligação que falhe a meio é destruída, nunca volta ao *pool* com outro papel. Células cortadas a 500 caracteres, resultado limitado a 256 KB. Mensagens de erro do Postgres nunca mostram valores das linhas.
5. **Base de dados**: os papéis só têm `SELECT` nas vistas (`security_barrier`) e nada no esquema `public`; mesmo que o validador falhasse, o Postgres recusa ler tabelas, escrever ou ver vistas de outro perfil. As vistas base de `assistant_admin` já não têm colunas sensíveis, e as vistas de dados pessoais só podem ser lidas pelo papel `vh_assistant_admin_pii` (`vh_assistant_admin`, `vh_assistant_editor` e `vh_assistant_public` não têm `SELECT` nelas). A API só usa esse papel numa consulta que lê uma vista de dados pessoais oferecida ao perfil (com uma coluna sensível ligada); essa consulta fica no `AuditLog` com `personalData: true`. Assim, um erro no validador nunca expõe um NIF ou um contacto a uma consulta normal. Dentro de uma vista de dados pessoais lida com esse papel, a escolha de colunas (por exemplo NIF ligado, cartão de cidadão desligado) continua a depender do validador (teste `assistant-sql.pg.spec.ts`).
6. **Para o modelo**: os nomes de pessoas que a base conhece (atletas e encarregados de educação, sócios, pessoas, pedidos de inscrição, contas do backoffice) são trocados por pseudónimos na pergunta, em qualquer célula, nos nomes das colunas, nas mensagens de erro e no texto das outras ferramentas. A procura é por subcadeia, sem distinguir maiúsculas nem acentos e com os nomes mais longos primeiro, porque o SQL livre pode renomear ou colar colunas. O validador recusa juntar colunas de nomes num só valor (`string_agg`, `concat`, `concat_ws`, `format`, `||`, também através de aliases e CTE) e só aceita `btrim`/`ltrim`/`rtrim` com um argumento. Sem a lista de nomes a pergunta é recusada. Um nome que não está na base (por exemplo, escrito pelo utilizador sobre alguém que não está registado) segue como foi escrito. Teste de fuga em `assistant-sql.pg.spec.ts`; só 50 linhas seguem para o modelo, a tabela do ecrã tem os nomes reais. Números da resposta que não aparecem nos dados lidos são assinalados ao utilizador («Confirma na tabela»). Cada consulta fica no `AuditLog` (SQL com pseudónimos, vistas, linhas, erro), no máximo 4 consultas por pergunta e o limite de pedidos do assistente mantém-se.

### 6.1 Chat público

O chat público do site (`POST /api/public/chat`) usa a mesma ferramenta, sempre no âmbito público:

- **Âmbito fixo**: o código ([`assistant-sql.service.ts`](../../apps/api/src/assistant-sql/assistant-sql.service.ts), `executePublic`) só corre consultas com o esquema `assistant_public` e o papel `vh_assistant_public`; qualquer outro acesso é recusado antes do validador. O papel público não tem permissões no esquema `assistant_admin` nem nas tabelas (teste `assistant-sql.pg.spec.ts`).
- **Acessos**: vale o que estiver ligado no âmbito «público» da página «Acessos do assistente»; colunas desligadas são recusadas pelo nome. Colunas sensíveis nunca existem no âmbito público (retiradas do teto no código e recusadas ao guardar). Sem nenhuma vista ligada, ou se os acessos não puderem ser lidos, o chat responde só com o contexto público, como antes.
- **Sem SQL para o visitante**: a resposta é só texto; não há tabela nem consulta, e blocos de código que o modelo escreva são retirados. As vistas públicas só têm o que o site mostra, por isso não há pseudónimos.
- **Limites**: os mesmos de antes (10 pedidos por IP em 10 min, limite diário global), 4 consultas por pergunta, 50 linhas para o modelo. Cada consulta fica no registo da API (sucesso, linhas, vistas, erro), sem dados do visitante.
- O módulo do chat público importa apenas `AssistantSqlModule` (vistas, validador, execução e acessos), nunca o módulo do assistente interno.

## 7. Documentos do assistente (PDF)

Página «Documentos do assistente» (`/admin/assistente/documentos`, API `/api/admin/assistant/documents`, [`assistant-documents.service.ts`](../../apps/api/src/assistant-documents/assistant-documents.service.ts)):

- **Quem gere**: só quem tem a área `clube.assistente` (Super Administrador, Administrador e Presidente, que tem as áreas do Administrador). O Editor não vê a página nem a API. Criar, alterar, trocar o ficheiro e apagar ficam no `AuditLog` (`ASSISTANT_DOCUMENT_CREATE/UPDATE/REPLACE/DELETE`, com nome, visibilidade e páginas; nunca o texto).
- **Validação no servidor**: limite de 10 MB no próprio *upload* (413 acima disso), assinatura `%PDF-` obrigatória (o tipo e a extensão enviados pelo browser não contam), PDFs protegidos com palavra-passe recusados, máximo de 300 páginas e de 100 documentos, texto cortado a 20 000 caracteres por página e caracteres nulos retirados. A leitura usa `unpdf` (pdf.js), sem executar JavaScript do PDF. Se a leitura ou a gravação falhar, o ficheiro já guardado é apagado.
- **Armazenamento**: no *bucket* privado (`S3_PRIVATE_BUCKET`, sem leitura anónima nem website), com chave aleatória `assistant-docs/<uuid>.pdf` que nunca chega ao browser; a pasta não está nas pastas de `presign` e só é servida pela API (`/file`, `Content-Disposition: inline`, `nosniff`).
- **Público e Interno**: o chat do site só procura e só entrega documentos **Públicos** (`visibility = 'PUBLIC'` na consulta e na rota `/api/public/assistant-documents/:id/file`, 404 para Internos). O assistente do backoffice vê os dois. Um documento que passe de Público a Interno pode ainda estar em cache no browser de um visitante até 5 min (`max-age=300`).
- **Para o modelo**: só seguem até 5 excertos (1 800 caracteres cada) por pesquisa, no máximo 3 pesquisas por pergunta. No assistente interno os nomes conhecidos de pessoas nos excertos são trocados por pseudónimos, como nas consultas. As fontes mostradas ao utilizador são montadas pela API (nome do documento e página), nunca pelo modelo, e o site só aceita endereços das rotas `/file#page=N` da própria API.
- **Dados pessoais**: a página avisa, em destaque, para não carregar documentos com dados pessoais de atletas (fichas, contactos, saúde, pagamentos): o texto segue para o fornecedor de IA externo e um documento Público pode ser lido por qualquer visitante.
- **Pesquisa**: *full-text* do Postgres com a configuração `portuguese` (uma linha por página, índice GIN), sem `pgvector` nem *embeddings* externos; não ignora acentos. A pesquisa usa só lexemas da pergunta (sem operadores vindos do utilizador), com consulta parametrizada.
