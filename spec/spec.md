# spec.md — Routines (full stack)

Atualizado em 2026-11-05. Consolida `routines-api/CLAUDE.md`, `PLANO.md` e `docs/*` com o estado real do código.
Em conflito entre documentos, vale esta spec (os conflitos conhecidos estão na seção 7).

## 1. Objetivo

Evoluir o Routines (Pomodoro + tarefas + estatísticas) de app 100% `localStorage` para um produto com contas, dados sincronizados e API segura, sem perder os dados locais existentes.

## 2. Repositórios

| Repo | Stack | Estado |
|---|---|---|
| `routines/` | Next.js 16, React 19, TS, Tailwind 4, shadcn/Radix, Recharts | UI completa e funcional, tudo em `localStorage`. Sem auth, sem cliente HTTP. |
| `routines-api/` | Node 24, Fastify 5, TS strict, Prisma 7 + `@prisma/adapter-pg`, PostgreSQL 16 (Docker), Zod 4, Better Auth | Só fundação: app Fastify com helmet/cors/rate-limit/`/health`, `env.ts`, schema Prisma completo. Sem módulos de domínio, sem auth montado. |

## 3. Decisões vigentes

- Repositórios separados.
- Better Auth (adapter Prisma), e-mail/senha, sessão em cookie `HttpOnly`/`secure`/`sameSite`. **Sem** JWT/bcrypt/refresh token próprios.
- Rotas de auth geradas pelo Better Auth em `/api/auth/*`; não há módulo `modules/auth`.
- Camadas: controller → service → repository (única que usa Prisma); Zod só em middleware/schema.
- Respostas: `{ data }` e `{ error: { code, message, details?, requestId } }`. Erros de auth genéricos.
- `userId` sempre vem da sessão, nunca do corpo. Recurso de outro usuário → 404; sem sessão → 401.
- IDs UUID, datas UTC, cascade delete a partir de `User` (`FocusSession.task` usa `SetNull`).
- Banco só via Docker. Front usa `fetch` nativo com `credentials: 'include'`.
- Migração do `localStorage` é opcional, confirmada pelo usuário, idempotente, e nunca apaga dados locais de imediato (flag `routines:migrated`, retenção ≥ 30 dias).
- Continuam locais: timer em andamento, tema, notificações, estado de UI.

## 4. Modelo de dados

Já em `prisma/schema.prisma` (validado): `User`, `Session`, `Account`, `Verification`, `Task`, `FocusSession`, `TimerSettings`, com `@@map` em snake_case.

Pendências do modelo:
- `FocusSession.clientSessionId` (UUID, `@@unique([userId, clientSessionId])`) para idempotência.
- `@@index([userId, completedAt, type])` em `FocusSession`.
- Timezone do usuário (campo em `TimerSettings` ou header `X-User-Timezone`) — decidir.
- `FocusSession.type` é `String`; avaliar enum Prisma.

## 5. Contrato da API

| Rota | Proteção | Notas |
|---|---|---|
| `GET /health` | pública | existe |
| `GET\|POST /api/auth/*` | Better Auth | rate limit mais restrito |
| `GET /users/me` | sessão | |
| `GET /tasks`, `POST /tasks`, `PUT /tasks/:id`, `DELETE /tasks/:id` | sessão + ownership | `PATCH` citado no PLANO — decidir `PUT` vs `PATCH` |
| `POST /tasks/sync` | sessão | importação em lote idempotente do `localStorage` |
| `POST /sessions` | sessão (+ownership da task) | exige `clientSessionId`; `focus` com `taskId` incrementa `timeSpentMinutes` e `pomodorosCompleted` |
| `GET /sessions/stats` | sessão | `focusTimeToday`, `sessionsToday`, `focusSessionsToday`, `streak`, `averagePerDay`, `last7Days[{day,minutes}]`, calculados no timezone do usuário |
| `GET /settings`, `PUT /settings` | sessão | defaults 25/5/15; faixa 1–180 min |
| `GET /docs` | pública (dev) | Swagger, Fase 6 |

## 6. Segurança

Helmet, rate limit (100/min geral, mais restrito em auth), CORS só para `CLIENT_ORIGIN` com `credentials: true` (nunca `*`), env validado com Zod no boot, nada de segredo/token/senha em log, `BETTER_AUTH_SECRET` ≥ 32 bytes.

## 7. Estado real vs. documentação (revisão de 2026-11-05)

**Feito e verificado no código**
- Fastify base com helmet, cors, rate-limit, header `x-request-id`, `GET /health`; `server.ts` em `0.0.0.0`. Testado em execução: `200 {"data":{"status":"ok"}}`, CORS restrito a `http://localhost:3000` com `credentials: true`.
- `src/config/env.ts` (NODE_ENV, PORT, CLIENT_ORIGIN, DATABASE_URL, BETTER_AUTH_SECRET, BETTER_AUTH_URL).
- `compose.yaml` com Postgres 16 + healthcheck; `prisma.config.ts`; schema completo.
- Banco migrado (`20261105234218_init`): 7 tabelas em snake_case, cascade delete a partir de `user`, `ON DELETE SET NULL` em `focus_session.taskId`. Prisma Client em `src/generated/prisma`. `tsc --noEmit` limpo.
- Front: timer, tarefas, stats, settings, atalhos, tema, notificações, responsivo (último commit: ajustes de layout mobile).

**Divergências — resolvidas em 05/11/2026**
1. ✅ `.env.example` reescrito (saíram as chaves JWT e `API_URL`/`FRONTEND_URL`; entraram `PORT`, `CLIENT_ORIGIN`, `POSTGRES_*`) e retirado do `.gitignore`, onde estava desde o início — nunca havia sido versionado.
2. ✅ Migration recriada como `20261105234218_init`, com as 7 tabelas em snake_case. **A antiga havia sido aplicada no banco em 28/09** (ao contrário do que o roadmap dizia), antes das correções de schema de 30/09.
3. ✅ `bcrypt`, `jsonwebtoken` e `@types/*` removidos do `package.json`. ⚠️ Lockfile dessincronizado — exige `pnpm install` do terminal do VS Code (o `node_modules` está linkado ao store do pnpm do snap).
4. ✅ Rota de debug `POST /events` removida do `src/app.ts` (nunca havia sido commitada).
5. ✅ `env.ts` agora usa `", "` e inclui o motivo de cada issue.
7. ✅ `api.http` virou `GET /health` + rotas do Better Auth comentadas.
13. ✅ **Novo achado (bloqueante):** nada carregava o `.env` — `tsx` não lê o arquivo sozinho e o único `import "dotenv/config"` está no `prisma.config.ts`, que só roda na CLI do Prisma. A API não subia. Corrigido com `--env-file=.env` no script `dev` (flag nativo do Node 24). Validado: `GET /health` → `200 {"data":{"status":"ok"}}`.
14. ✅ **Novo achado (ambiente):** o container do Postgres existia desde setembro e `docker compose up -d` o reutiliza com a config antiga, sem mapeamento de porta → `P1001: Can't reach database server`. Exige `--force-recreate`.

6. ✅ Criados em 09/11/2026: `src/config/database.ts`, `src/config/cors.ts`, `src/shared/errors/{AppError,errorHandler}.ts`, pastas `src/modules/{users,tasks,sessions,settings}` e `src/shared/{middlewares,errors,utils}`; ESLint + scripts `lint`/`typecheck`. `src/modules/auth/` foi removida (contra a decisão vigente).

**Divergências ainda abertas**
Nenhuma da lista original de código da Fase 1. Restam as de documentação (itens 8 a 12).
8. `PLANO.md` descreve a API "sem `src/`, schema ou Better Auth" e referencia `../routines/docs/ROADMAP.md` etc., que não existem. Tem 5 fases; CLAUDE.md e roadmap têm 6 (Settings separada, deploy na 6).
9. `roadmap.md` tem a nota de 30/09 inserida no meio da tabela de status, quebrando a tabela; Fase 6 menciona deploy bare-metal/pm2 enquanto o PLANO fala em Postgres gerenciado.
10. CLAUDE.md diz Fase 1 ~90% e lista etapas já feitas como "próximas" (env.ts, schema, server.ts).
11. Front: `pnpm-workspace.yaml` não rastreado e `page.tsx` modificado sem commit; README ainda diz "Persistência local" (correto hoje, mudará).
12. API sem scripts de `lint`/`typecheck`/`test`; sem ESLint configurado.

## 8. Fases (alinhadas ao CLAUDE.md, 6 fases)

- **Fase 1 — Fundação** ✅ concluída em 09/11/2026 (código). Adiado: teste automatizado de `/health` (Vitest, Fase 6).
- **Fase 2 — Auth**: Better Auth em `/api/auth/*`, `auth.middleware.ts`, `authClient` + telas `/login` `/register` + logout no Next.
- **Fase 3 — Tasks**: CRUD + cliente HTTP tipado + importação opcional.
- **Fase 4 — Sessions & Stats**: `POST /sessions` idempotente, stats com timezone, índice.
- **Fase 5 — Settings**: `GET/PUT /settings`, sync silencioso inicial.
- **Fase 6 — Qualidade & deploy**: Swagger, testes (Vitest + injeção Fastify), CI, deploy, backups.

## 9. Critérios de aceite globais

- Build, typecheck e lint passam em ambos os repos.
- Nenhum token/credencial no `localStorage`; sessão só por cookie.
- Usuário A nunca lê/altera dados do usuário B (teste com dois usuários).
- Reenvio do mesmo `clientSessionId` não duplica métricas.
- Streak e gráfico de 7 dias corretos em `America/Sao_Paulo`.
- Dados locais preservados até confirmação explícita; migração reversível.

## 10. Regras de trabalho (do CLAUDE.md)

Código só quando o dev pedir; não sair da stack/estrutura sem aprovação; explicar o porquê; avisar pré-requisitos; não inventar endpoints ou campos não documentados.

## 11. Questões em aberto

- Timezone: campo em `TimerSettings` ou header por requisição?
- `PUT` ou `PATCH` para tasks?
- Provedor de e-mail transacional (verificação/recuperação de senha) — fora do MVP.
- Deploy alvo: PaaS + Postgres gerenciado (PLANO) ou bare-metal/pm2 (roadmap)?
- Migrar o histórico de sessões do `localStorage` (Fase 4) ou só tarefas e settings?
