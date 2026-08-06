# Plano de implementação full stack — Routines

Atualizado em 05/08/2026. Este documento substitui o plano legado de JWT manual e deve ser lido junto do [roadmap canônico](../routines/docs/ROADMAP.md).

## Objetivo

Evoluir o Routines de uma aplicação local de Pomodoro para um produto com contas, dados sincronizados e uma API segura, sem perder os dados existentes do navegador.

## Como implementaremos

O trabalho acontece em blocos pequenos e verificáveis. Antes de editar, explicamos qual arquivo será alterado, o que ele passa a fazer e o motivo da mudança. Depois de cada bloco, explicamos cada trecho novo, validamos o resultado com os comandos adequados e só então seguimos para o próximo.

Não introduzimos código, dependências ou mudanças de infraestrutura fora do bloco combinado. Se uma decisão de produto, segurança ou arquitetura exigir escolha, ela é apresentada antes da implementação.

## Estado atual verificado

| Área | Estado |
|---|---|
| Front-end | Next.js 16 funcional; tarefas, timer, estatísticas e configurações persistem em `localStorage`. |
| API | Repositório separado com Fastify, Prisma e infraestrutura inicial de dependências; ainda não possui `src/`, schema Prisma ou migrations. |
| Banco local | `compose.yaml` e `.env.example` existem na API; Docker está disponível no WSL, mas o banco do Routines ainda não foi iniciado. |
| Autenticação | Ainda não implementada; Better Auth não está instalado. |

## Decisões vigentes

- Manter `routines` (Next.js) e `routines-api` (Fastify) como repositórios separados.
- Usar PostgreSQL 16 em Docker no desenvolvimento e PostgreSQL gerenciado em produção.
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

### Fase 0 — Decisões e documentação

- [x] Definir API Fastify separada.
- [x] Definir PostgreSQL em Docker local e gerenciado em produção.
- [x] Definir Better Auth + Prisma e migração gradual do `localStorage`.
- [x] Documentar contratos, ambiente, segurança e estratégia de testes.

### Fase 1 — Fundação da API

Bloqueio atual: habilitar a integração do Docker Desktop com esta distribuição WSL.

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

### Fase 4 — Sessões, estatísticas e configurações

1. Implementar `POST /sessions` com chave de idempotência para impedir métricas duplicadas.
2. Mover cálculo de stats para a API, com timezone do perfil definido.
3. Migrar `TimerSettings` e depois o histórico de sessões.
4. Remover fallbacks de domínio somente após estabilidade e confirmação do usuário.

O timer em andamento, preferências visuais, notificações e estado temporário de interface continuam locais.

### Fase 5 — Qualidade e deploy

1. Cobrir fluxos críticos com testes unitários, integração Fastify e E2E.
2. Criar CI com install congelado, lint, typecheck, testes e build em cada repositório.
3. Publicar API e PostgreSQL gerenciado, aplicar migrations de produção e configurar backups/monitoramento.
4. Validar cookies, CORS e sessão nos domínios HTTPS de produção antes da divulgação.

## Contrato inicial da API

| Rotas | Proteção |
|---|---|
| `GET /health` | pública |
| `GET|POST|PATCH|DELETE /tasks` | sessão + ownership |
| `GET|PUT /settings` | sessão |
| `GET|POST /sessions`, `GET /sessions/stats` | sessão + ownership quando houver task |
| `GET|POST /api/auth/*` | handler do Better Auth |

As respostas de domínio usam `{ data }`; erros usam `{ error: { code, message, details?, requestId } }`. A API nunca aceita `userId` vindo do cliente, registra segredos nos logs ou usa CORS com `*` junto de cookies.

## Referências internas

- [Roadmap](../routines/docs/ROADMAP.md)
- [Autenticação](../routines/docs/architecture/AUTHENTICATION.md)
- [Arquitetura da API](../routines/docs/architecture/BACKEND-ARCHITECTURE.md)
- [Modelo de dados](../routines/docs/architecture/database-erd.md)
- [Design da API](../routines/docs/api/API-DESIGN.md)
- [Migração de localStorage](../routines/docs/api/LOCAL-STORAGE-MIGRATION.md)
