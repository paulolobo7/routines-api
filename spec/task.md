# task.md — Routines

Derivado de `spec.md`. Legenda: `[x]` feito e verificado no código · `[ ]` pendente · 🔒 depende de decisão em aberto.
Repo: **API** = `routines-api`, **WEB** = `routines`.

## ▶ Onde paramos
**Atualizado em 2026-11-28.** A fase de fundação inclui o teste automatizado de `GET /health`. A CI executa a suíte de integração da API em cada PR. Os checklists abaixo registram as entregas e pendências por fase.

---

## Fase 1 — Fundação (API)

### 1.0 Correções de divergência
- [x] API: reescrever `.env.example` (removidos `JWT_*`, `API_URL`, `FRONTEND_URL`; adicionados `NODE_ENV`, `PORT`, `CLIENT_ORIGIN`, `POSTGRES_*`)
- [x] API: remover rota de debug `POST /events` de `src/app.ts` *(nunca commitada — só existia no working tree)*
- [x] API: corrigir `join(".")` → `join(", ")` em `src/config/env.ts` *(+ motivo de cada issue na mensagem)*
- [x] API: remover `bcrypt`, `jsonwebtoken` e `@types/*` do `package.json` *(à mão; lockfile pendente)*
- [x] API: atualizar `api.http` (virou `GET /health` + rotas do Better Auth comentadas)
- [x] API: migration conferida e recriada → `20261105234218_init` *(a antiga tinha sido aplicada em 28/09, antes das correções de schema)*
- [x] API: `.env.example` retirado do `.gitignore` para passar a ser versionado
- [x] API: corrigir o carregamento do `.env` → `dev: tsx watch --env-file=.env src/server.ts` *(a API não subia)*
- [x] Schema Prisma completo e validado

### 1.1 Estrutura e infraestrutura
- [x] `compose.yaml` Postgres 16 com healthcheck
- [x] `prisma.config.ts`
- [x] `src/config/env.ts`
- [x] `src/app.ts`: helmet, cors, rate-limit, `x-request-id`, `GET /health`
- [x] `src/server.ts` em `0.0.0.0`
- [x] Subir Postgres (`docker compose up -d --force-recreate`) e rodar `db:migrate` + `db:generate`
- [x] Validar `GET /health` → `200 {"data":{"status":"ok"}}` com helmet, CORS restrito e rate-limit ativos
- [x] `tsc --noEmit` passando
- [x] Criar `src/modules/{users,tasks,sessions,settings}`, `src/shared/{middlewares,errors,utils}` *(`src/modules/auth/` removida: o Better Auth gera as próprias rotas)*
- [x] `src/config/database.ts` (PrismaClient com adapter-pg) *(validado com consulta real; lembrar de `pnpm db:generate` após migrations)*
- [x] `src/config/cors.ts` (extraído do `app.ts`, comportamento idêntico)
- [x] `AppError` + `errorHandler` (formato `{ error: { code, message, details?, requestId } }`) *(AppError, ZodError, 4xx do Fastify, 500 genérico e 404 testados; resposta 429 da autenticação coberta por teste automatizado)*
- [x] Scripts `lint` e `typecheck`; ESLint 10 + typescript-eslint configurados
- [x] `pnpm install` (lockfile ressincronizado)
- [x] Teste automatizado de `GET /health` via `app.inject` e `node:test`: acesso público, status 200, resposta JSON e `x-request-id`.

## Fase 2 — Autenticação
- [x] `src/shared/utils/auth.ts` (Better Auth + adapter Prisma, `trustedOrigins`, cookies seguros)
- [x] Montar `GET|POST /api/auth/*` no Fastify *(cadastro, login, get-session e logout validados com curl)*
- [x] Rate limit mais restrito em `/api/auth/*` *(10/min)*
- [x] `auth.middleware.ts` (`requireAuth`, preHandler) com `auth.api.getSession` *(401 sem sessão; validado com app.inject)*
- [x] `GET /users/me` *(validado com app.inject)*
- [x] WEB: instalar `better-auth` client, criar `authClient`
- [x] WEB: páginas `/register`, `/login` e botão de logout
- [ ] WEB: proteção de navegação
- [x] Validar cookie em Chromium com `credentials: 'include'` e CORS exato
- [x] Teste de integração de cadastro, login, logout e rejeição de sessão encerrada
- [x] Login por e-mail: erro público idêntico para senha incorreta e e-mail sem cadastro

## Fase 3 — Tasks
- [x] `tasks.schema.ts` (Zod)
- [x] `tasks.repository.ts`, `tasks.service.ts`, `tasks.controller.ts`
- [x] Rotas `GET/POST /tasks`, `PUT /tasks/:id`, `DELETE /tasks/:id` *(PUT parcial por enquanto; decisão PUT vs PATCH 🔒 ainda aberta)*
- [x] Ownership: outro usuário → 404 *(validado com 2 usuários)*
- [x] `POST /tasks/sync` (importação idempotente, via `clientId` + unique `(userId, clientId)`; migration `task_client_id`)
- [x] WEB: cliente HTTP tipado (`src/lib/api.ts`)
- [ ] WEB: `task-list.tsx` consumindo a API (loading, erro, toasts)
- [ ] WEB: modal de importação do `localStorage` com prévia + flag `routines:migrated`
- [x] Teste de integração de CRUD, isolamento entre dois usuários e reenvio da importação

## Fase 4 — Sessions & Stats
- [x] Schema: `clientSessionId` + `@@unique([userId, clientSessionId])` + `@@index([userId, completedAt, type])` + nova migration
- [x] Fuso salvo em TimerSettings.timezone (UTC por padrão).
- [x] `POST /sessions` idempotente; `focus`+`taskId` incrementa task
- [x] `GET /sessions/stats` (today, sessões, streak, média, last7Days) no timezone do usuário
- [x] WEB: gerar `clientSessionId` ao iniciar o ciclo (`useTimer`)
- [ ] WEB: `useStats` consumindo `/sessions/stats` com cache/fallback
- [x] Testes de idempotência, concorrência e fuso (America/Sao_Paulo)

## Fase 5 — Settings
- [x] `GET /settings` (defaults se vazio), `PUT /settings` (1–180)
- [ ] WEB: `useSettings` sincronizado; sync silencioso do `localStorage` no 1º login

## Fase 6 — Qualidade & Deploy
- [x] Swagger (`@fastify/swagger` + UI) a partir dos schemas Zod, `GET /docs`
- [x] API: testes unitários dos serviços com Vitest e integração via Fastify `inject`
- [ ] WEB: testes E2E dos fluxos do front-end
- [x] CI da API: install congelado, lint, typecheck, testes e build
- [x] CI do front-end
- [x] `Dockerfile` multi-stage + `docker-compose.prod.yml`
- [ ] Deploy 🔒 (PaaS+Postgres gerenciado vs bare-metal), migrations de produção, backups, monitoramento
- [ ] Validar cookies/CORS/sessão em HTTPS de produção

## Documentação e higiene
- [x] Atualizar `CLAUDE.md` (checkpoint reescrito com o estado real + pegadinha do Docker)
- [x] Atualizar `docs/api-roadmap.md` (tabela de status consertada, itens de migration marcados) e `docs/api-session-log.md` (entrada de 05/11)
- [x] Alinhar a Fase 6 do roadmap com o PLANO.md (deploy bare-metal/pm2 vs Postgres gerenciado)
- [x] Reconciliar `PLANO.md` (5 vs 6 fases; links para `routines/docs/*` inexistentes — criar ou remover)
- [ ] WEB: commitar/descartar `page.tsx` modificado e `pnpm-workspace.yaml`; atualizar README após integração
