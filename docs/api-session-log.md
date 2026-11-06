# Log de Sessões de Trabalho: Routines API

Registro cronológico de decisões técnicas e correções aplicadas ao projeto, fora do que já está formalizado em `api-technical-docs.md` e `api-roadmap.md`. Serve para reconstruir o raciocínio por trás de uma mudança sem precisar vasculhar histórico de conversa.

---

## 2026-09-29 — Substituição de JWT manual por Better Auth

**Decisão:** o plano original (access token JWT em memória + refresh token em cookie `httpOnly`, com `hash.ts` próprio via bcrypt) foi **descartado**. A autenticação passou a ser 100% gerenciada pelo **Better Auth**.

**Impacto direto:**
- Não existe mais módulo `src/modules/auth/` com `controller`/`service`/`repository` próprios — o Better Auth gera e expõe suas próprias rotas sob `/api/auth/*`.
- `src/shared/middlewares/auth.middleware.ts` só protege rotas de domínio (`tasks`, `sessions`, `settings`), extraindo a sessão via `auth.api.getSession(request)`.
- `src/shared/utils/hash.ts` não existe — hash de senha e credenciais ficam sob responsabilidade interna do Better Auth (tabela `Account`).
- Os models `User`, `Session`, `Account`, `Verification` no `schema.prisma` passaram a seguir o contrato exigido pelo adapter do Prisma do Better Auth, e não mais uma modelagem livre.
- Nomenclatura: como o Better Auth usa nativamente `Session` para login, o registro de ciclos de Pomodoro foi modelado como **`FocusSession`** (não `Session`) para evitar conflito de import no Prisma Client.

**Por quê:** evitar reimplementar na mão rotação de refresh token, hashing e validação de sessão — superfície de ataque menor e menos código para manter.

Essa decisão já está refletida como canônica em `CLAUDE.md` e `docs/api-technical-docs.md`.

---

## 2026-09-30 — Correção do `schema.prisma`

O schema tinha sido escrito antes da migração para Better Auth e ficou fora do contrato esperado pela lib, além de ter erros de sintaxe e typos. Todas as correções abaixo foram aplicadas e validadas com `pnpm exec prisma validate` (schema válido).

| Model | Problema encontrado | Correção | Por quê |
|---|---|---|---|
| `FocusSession` | `userId User onDelete: Cascade` — sintaxe inválida (campo de relação escrito como se fosse o tipo da coluna) | `userId String` + `user User @relation(...)` separados | Campo de FK e campo de relação são coisas diferentes no Prisma; a sintaxe original nem compilava |
| `FocusSession` → `Task` | relação com `onDelete: Cascade` | `onDelete: SetNull` | Se a `Task` for deletada, o histórico de foco (stats, streak) não deve desaparecer — só perde a referência à tarefa |
| `TimerSettings` | model vazio (sem campos) | Adicionados `id`, `userId @unique`, `focusDuration`, `shortBreakDuration`, `longBreakDuration`, `createdAt`, `updatedAt` | Model nunca tinha sido modelado, só declarado |
| `TimerSettings` | typo `longBreaakDuration` | `longBreakDuration` | Esse é o nome que a API expõe em `GET/PUT /settings` — typo propagaria para todo o resto do código |
| `TimerSettings` | `userId` usado como `@id` direto | `id String @id` próprio + `userId String @unique` | Mantém o mesmo padrão de PK (UUID próprio) usado em todos os outros models do projeto |
| `Account` | typo `acessToken`, `acessTokenExpireAt` | `accessToken`; unificado em `expiresAt` (era dois campos: `acessTokenExpireAt` + `refreshTokenExpiresAt`) | O Better Auth consulta esses campos pelo nome exato — nome errado quebra silenciosamente o fluxo OAuth |
| `Account` | campo `scope` sem uso definido/documentado | Removido | Não está no contrato documentado em `api-technical-docs.md`; evita dívida de manutenção |
| `Verification` | typo `indentifier` | `identifier` | Mesmo motivo do `accessToken` — é o nome que o Better Auth espera para gravar/ler o registro |
| `Verification` | `createdAt`/`updatedAt` obrigatórios | Tornados `DateTime?` (opcionais) | O Better Auth nem sempre envia esses dois campos ao criar o registro; obrigatório geraria erro de constraint |
| `Task` | typo `timeSpentMinuted` | `timeSpentMinutes` | Nome usado em todo o resto do projeto (docs, endpoints, stats) |
| `Task` | `pomodorosNeeded` sem valor padrão | `@default(1)` | Evita que `POST /tasks` sem esse campo quebre com erro 500 |
| `User`, `Session`, `Account`, `Verification`, `Task`, `FocusSession`, `TimerSettings` | sem `@@map(...)` | Adicionado `@@map` em todos (`user`, `session`, `account`, `verification`, `task`, `focus_session`, `timer_settings`) | Convenção snake_case no Postgres + o adapter do Better Auth espera encontrar as tabelas de auth com esses nomes exatos em minúsculo |

**Estado resultante:** o `schema.prisma` já contém a modelagem completa de **todos** os models (Better Auth + domínio), validada e à frente do cronograma formal das Fases 2–5 do roadmap (ver nota em `api-roadmap.md`). Pendente: aplicar a migração (`pnpm db:migrate`) e implementar as camadas de código (service/repository/controller) de cada módulo.

---

## 2026-11-05 — Revisão geral, `.env` que não carregava e migration recriada

Revisão do código contra a documentação antes de retomar a Fase 1. Resultado consolidado em `spec/spec.md` e `spec/task.md`.

### 1. `pnpm dev` não subia — o `.env` não era carregado por ninguém

**Problema:** `src/config/env.ts` validava `process.env`, mas nada populava essas variáveis. O `tsx` não lê `.env` automaticamente e o único `import "dotenv/config"` do projeto está no `prisma.config.ts`, que só roda em comandos da CLI do Prisma. Resultado: a API lançava `Variáveis de ambiente inválidas` com todas as 6 variáveis, mesmo com o `.env` preenchido corretamente.

**Correção:** o script `dev` passou a usar o flag nativo do Node 24 — `tsx watch --env-file=.env src/server.ts`.

**Por quê:** evita adicionar `dotenv` como dependência de runtime, e o script `start` de produção continua lendo variáveis do ambiente real, sem depender de arquivo.

**Validado:** `GET /health` responde `200` com `{"data":{"status":"ok"}}`, headers do helmet, `access-control-allow-origin` restrito a `http://localhost:3000` com `credentials: true`, `x-request-id` e `x-ratelimit-limit: 100`.

### 2. Migration descartada e recriada

**Problema:** a migration `20260928181927_0_init` havia sido **aplicada** no banco em 28/09 — a documentação afirmava que `pnpm db:migrate` estava pendente, o que estava errado. Ela era anterior às correções de schema de 30/09 e criava as tabelas em PascalCase (`"User"`, `"Session"`…), com os typos `acessToken`/`indentifier`, campos já removidos (`scope`, `refreshTokenExpiresAt`), `name` como `NOT NULL` e **sem** `task`, `focus_session` e `timer_settings`.

**Correção:** pasta da migration removida, `prisma migrate reset --force` (as 4 tabelas estavam vazias — 0 linhas, já que o auth nem existe) e `prisma migrate dev --name init`, gerando `20261105234218_init` com as 7 tabelas em snake_case, cascade delete a partir de `user` e `ON DELETE SET NULL` em `focus_session.taskId`.

**Por quê:** uma migration nunca versionada no git, divergente do schema e aplicada só no banco local não tem valor histórico — mantê-la exigiria uma segunda migration só de renames.

### 3. Dependências do plano legado removidas

`bcrypt`, `jsonwebtoken`, `@types/bcrypt` e `@types/jsonwebtoken` saíram do `package.json`, alinhando com a decisão de 29/09 (Better Auth é a autoridade de credenciais). Editado à mão porque o `pnpm remove` falhou: o `node_modules` está linkado ao store do pnpm do snap do VS Code, e o `pnpm` do shell aponta para outro store. **O lockfile ficou dessincronizado — precisa de um `pnpm install` rodado do terminal do VS Code.**

### 4. Outras correções

| Arquivo | Correção |
|---|---|
| `src/app.ts` | Removida a rota de debug `POST /events` (nunca commitada, só existia no working tree) |
| `src/config/env.ts` | Separador do erro era `.`, produzindo `NODE_ENV.PORT.CLIENT_ORIGIN...`; virou `, ` e passou a incluir o motivo de cada issue |
| `.env.example` | Reescrito: saíram `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `API_URL`, `FRONTEND_URL`; entraram `PORT`, `CLIENT_ORIGIN` e o bloco `POSTGRES_*` |
| `.gitignore` | `.env.example` estava ignorado — nunca tinha sido versionado, o que anula o propósito do arquivo |
| `api.http` | Apontava para `/api/v1/user/create`, rota inexistente; virou `GET /health` + rotas do Better Auth comentadas |

### 5. Pegadinha de ambiente

O container `routines-api-db-1` existia desde setembro e estava apenas parado. Um `docker compose up -d` o **reutiliza** com a configuração antiga, sem o mapeamento de porta — por isso o Prisma falhava com `P1001: Can't reach database server`. Foi necessário `docker compose up -d --force-recreate` para aplicar o `compose.yaml` atual. Vale lembrar disso se o erro reaparecer.

---

## Convenção para novas entradas

Ao adicionar um novo registro neste log, seguir o formato:

```markdown
## AAAA-MM-DD — Título curto da decisão/correção

**Decisão/Problema:** ...
**Correção/Impacto:** ...
**Por quê:** ...
```

Manter em ordem cronológica (mais recente no topo seria mais prático de ler, mas o padrão deste arquivo é cronológico ascendente para preservar a linha do tempo do projeto).
