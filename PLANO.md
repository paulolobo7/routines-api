# Plano de implementação full stack — Routines

Atualizado em 28/11/2026. Consulte as entregas e pendências por fase no [checklist](spec/task.md).

## Objetivo

Evoluir o Routines de uma aplicação local de Pomodoro para um produto com contas, dados sincronizados e uma API segura, sem perder os dados existentes do navegador.

## Como implementaremos

O trabalho acontece em blocos pequenos e verificáveis. Antes de editar, explicamos qual arquivo será alterado, o que ele passa a fazer e o motivo da mudança. Depois de cada bloco, explicamos cada trecho novo, validamos o resultado com os comandos adequados e só então seguimos para o próximo.

Não introduzimos código, dependências ou mudanças de infraestrutura fora do bloco combinado. Se uma decisão de produto, segurança ou arquitetura exigir escolha, ela é apresentada antes da implementação.

## Estado atual verificado

| Área | Estado |
|---|---|
| Front-end | Next.js 16 funcional; tarefas, timer, estatísticas e configurações persistem em `localStorage`. |
| API | Fastify e Prisma com rotas de perfil, tarefas, sessões, estatísticas e configurações. |
| Banco local | `compose.yaml` e `.env.example` existem na API; o CI aplica as migrations em PostgreSQL 16 descartável. |
| Autenticação | Better Auth implementado com sessões por cookie e testes de integração em Chromium. |

## Decisões vigentes

- Manter `routines` (Next.js) e `routines-api` (Fastify) como repositórios separados.
- Usar PostgreSQL 16 em Docker no desenvolvimento. A hospedagem da API e do banco de produção está em aberto.
- Usar Better Auth com adapter Prisma dentro da API Fastify.
- Usar e-mail/senha inicialmente, sessões por cookies `HttpOnly` e o cliente oficial no Next.js.
- A API valida sessão e ownership em toda rota de domínio; o front-end apenas melhora a navegação e a experiência.
- Continuar com `fetch` nativo, `credentials: 'include'` e CORS restritivo.
- Migrar dados do `localStorage` de maneira opcional, confirmada pelo usuário e reversível enquanto houver fallback.

Não implementar `bcrypt`, `jsonwebtoken`, access tokens, refresh tokens, secrets JWT ou uma tabela `RefreshToken` próprios. Better Auth é a autoridade de credenciais, sessão, logout e revogação. Verificação de e-mail e recuperação de senha ficam para depois da escolha de um provedor transacional; não bloqueiam cadastro e login iniciais.

## Arquitetura-alvo

```text
Browser
  └─ Next.js 16 (UI, timer local durante a contagem, authClient)
       └─ HTTPS com cookies e credentials: include
            └─ Fastify (API REST, regras de domínio e ownership)
                 ├─ Better Auth (sessões e credenciais)
                 └─ Prisma → PostgreSQL
```

Os modelos de autenticação (`user`, `session`, `account` e `verification`) vêm do schema do Better Auth. O domínio adiciona `Task`, `TimerSettings` e `FocusSession`, todos vinculados ao usuário. Datas ficam em UTC; a apresentação usa o timezone configurado do usuário.

## Roadmap por dependências

### Decisões iniciais

- [x] Definir API Fastify separada.
- [x] Definir PostgreSQL em Docker para desenvolvimento.
- [x] Definir Better Auth + Prisma e migração gradual do `localStorage`.
- [x] Documentar contratos, ambiente, segurança e estratégia de testes.

### Fase 1 — Fundação da API

1. Confirmar `docker compose` e subir o PostgreSQL com `compose.yaml`.
2. Instalar Better Auth e configurar `BETTER_AUTH_SECRET` e `BETTER_AUTH_URL`.
3. Criar o schema Prisma com o schema gerado do Better Auth e os modelos de domínio.
4. Gerar o Prisma Client e aplicar a primeira migration somente no banco local.
5. Criar a composição Fastify, validação de ambiente, CORS, Helmet, rate limit, logs e `GET /health`.
6. Adicionar lint, typecheck e testes básicos de inicialização/health check.

Aceite: build, migration e health check funcionam contra PostgreSQL local.

### Fase 2 — Autenticação

1. Montar Better Auth em `GET|POST /api/auth/*` na API Fastify.
2. Configurar `trustedOrigins`, CORS com a origem exata do front-end e cookies seguros para o ambiente.
3. Criar `authClient` e telas mínimas de cadastro, login e logout no Next.js.
4. Proteger uma rota de domínio com `auth.api.getSession`; sessão ausente retorna 401 e recurso de outro usuário retorna 404.
5. Testar cadastro, login, logout, sessão inválida, rate limit e não enumeração de contas.

Aceite: não há token ou credencial no `localStorage`; o usuário autenticado mantém sessão por cookie e não acessa recursos de outro usuário.

### Fase 3 — Piloto de tarefas

1. Implementar CRUD de tarefas com filtros por `userId` obtido da sessão, nunca do corpo da requisição.
2. Criar o cliente HTTP tipado no front-end e conectar somente tarefas primeiro.
3. Oferecer importação explícita de `routines:tasks`, com validação, prévia e operação idempotente.
4. Manter o fallback local até a confirmação de importação e testar dois usuários distintos.

Aceite: cada usuário lê e altera somente as próprias tarefas, sem perda dos dados locais existentes.

### Fase 4 — Sessões e estatísticas

1. Implementar `POST /sessions` com chave de idempotência para impedir métricas duplicadas.
2. Mover cálculo de stats para a API, com timezone do perfil definido.
3. Definir a estratégia de importação do histórico de sessões antes de migrar os dados locais.
4. Remover fallbacks de domínio somente após estabilidade e confirmação do usuário.

O timer em andamento, preferências visuais, notificações e estado temporário de interface continuam locais.

### Fase 5 — Configurações do temporizador

Persistir as durações e o fuso por usuário em `TimerSettings`. Integrar o front-end a `GET /settings` e `PUT /settings`, preservando as preferências locais na primeira sincronização.

### Fase 6 — Qualidade e deploy

1. Cobrir fluxos críticos com testes unitários, integração Fastify e E2E.
2. Criar CI com install congelado, lint, typecheck, testes e build em cada repositório.
3. Escolher a hospedagem e definir como aplicar migrations, restaurar backups e monitorar a API antes da publicação.
4. Validar cookies, CORS e sessão nos domínios HTTPS de produção antes da divulgação.

## Contrato inicial da API

| Rotas | Proteção |
|---|---|
| `GET /health` | pública |
| `GET /users/me` | sessão |
| `GET /tasks, POST /tasks, POST /tasks/sync, PUT /tasks/:id, DELETE /tasks/:id` | sessão + ownership |
| `GET|PUT /settings` | sessão |
| `POST /sessions`, `GET /sessions/stats` | sessão + ownership quando houver task |
| `GET|POST /api/auth/*` | handler do Better Auth |

As respostas de domínio usam `{ data }`; erros usam `{ error: { code, message, details?, requestId } }`. A API nunca aceita `userId` vindo do cliente, registra segredos nos logs ou usa CORS com `*` junto de cookies.

## Referências internas

- [Roadmap da API](docs/api-roadmap.md)
- [Contratos e modelo de dados](docs/api-technical-docs.md)
- [Schema Prisma](prisma/schema.prisma)
- [Especificação e critérios de aceite](spec/spec.md)
