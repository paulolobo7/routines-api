z# 📘 Guia de Estudos: Construindo um Backend Profissional
### Baseado no projeto Routines API (Fastify + TypeScript + Prisma + PostgreSQL + Better Auth)

---

## Como usar este documento

Este guia transforma o roadmap técnico do `routines-api` em um material de estudo estruturado como um livro. Cada capítulo corresponde a um conceito que aparece (ou deveria aparecer na sua cabeça) em algum ponto da construção do projeto. A ideia não é só "codar seguindo o roadmap", mas entender **por que** cada peça existe, quais problemas ela resolve, e quais são as alternativas.

Estrutura de cada capítulo:
- **O que é** — definição direta.
- **Por que existe neste projeto** — conexão com uma decisão real do roadmap.
- **Conceitos para estudar** — os termos/tópicos que você deve pesquisar e entender de verdade.
- **Perguntas para testar seu entendimento** — use para autoavaliação.

Os capítulos seguem a ordem das fases do roadmap (`docs/api-roadmap.md`), mas a Parte 0 cobre fundamentos que o roadmap assume que você já sabe.

---

## Sumário

**Parte 0 — Fundamentos antes de tudo**
1. Como a web funciona (cliente-servidor, HTTP, REST)
2. Node.js, TypeScript e o ecossistema JavaScript moderno

**Parte I — Fase 1: Fundação (Config, Docker, Prisma, Fastify)**
3. Containers e Docker
4. Bancos de dados relacionais e PostgreSQL
5. ORMs e Prisma
6. Fastify e arquitetura de servidores web
7. Validação de dados com Zod
8. Segurança básica de API (Helmet, CORS, Rate Limit)
9. Configuração via variáveis de ambiente (12-Factor App)

**Parte II — Fase 2: Autenticação (Better Auth)**
10. Autenticação vs. Autorização
11. Sessões, Cookies e Tokens (JWT vs. Session-based)
12. Hashing de senhas e criptografia básica
13. Better Auth na prática

**Parte III — Fase 3: CRUD e Sincronização (Tasks)**
14. Arquitetura em camadas (Controller → Service → Repository)
15. Modelagem de dados e relacionamentos
16. Design de APIs REST
17. Sincronização Frontend ↔ Backend

**Parte IV — Fase 4: Sessões de Foco e Estatísticas**
18. Idempotência
19. Agregação de dados e cálculo de métricas
20. Fuso horário em sistemas backend

**Parte V — Fase 5: Configurações do Usuário**
21. Relações 1-para-1 e estratégias de fallback
22. Migração de dados: client-side → server-side

**Parte VI — Fase 6: Documentação, Testes e Deploy**
23. Documentação de API (OpenAPI/Swagger)
24. Testes automatizados (unitário vs. integração)
25. CI/CD (Integração e Entrega Contínua)
26. Deploy e gerenciamento de processos em produção

**Apêndices**
- A. Glossário de termos usados no projeto
- B. Padrão de respostas da API (`{ data }` / `{ error }`)
- C. Checklist de segurança (mini-OWASP)
- D. Trilha de estudo sugerida (ordem de leitura)

---

# Parte 0 — Fundamentos antes de tudo

## Capítulo 1: Como a web funciona (cliente-servidor, HTTP, REST)

**O que é**
O modelo cliente-servidor é a base de qualquer API: um cliente (o front-end Next.js) envia uma requisição HTTP, o servidor (o `routines-api`) processa e devolve uma resposta.

**Por que existe neste projeto**
Todo o `routines-api` é uma API HTTP. Antes de entender Fastify ou Prisma, você precisa entender o protocolo que os sustenta.

**Conceitos para estudar**
- Modelo cliente-servidor
- Métodos HTTP (`GET`, `POST`, `PUT`, `PATCH`, `DELETE`) e sua semântica correta
- Códigos de status HTTP (2xx, 3xx, 4xx, 5xx) — especialmente `200`, `201`, `204`, `400`, `401`, `403`, `404`, `409`, `429`, `500`
- Headers HTTP (`Content-Type`, `Authorization`, `Cookie`, `Set-Cookie`)
- REST (Representational State Transfer) — recursos, verbos, statelessness
- JSON como formato de troca de dados

**Perguntas para testar seu entendimento**
- Por que `PUT /tasks/:id` e não `POST /tasks/:id/update`?
- Qual a diferença semântica entre `401 Unauthorized` e `403 Forbidden`? Onde cada um aparece no roadmap?

---

## Capítulo 2: Node.js, TypeScript e o ecossistema JavaScript moderno

**O que é**
Node.js é o runtime que executa JavaScript fora do navegador, usado para construir o servidor. TypeScript adiciona tipagem estática sobre o JavaScript.

**Por que existe neste projeto**
O `routines-api` roda em Node.js com TypeScript em modo `strict`. Isso significa que erros de tipo são pegos antes de rodar o código, não em produção.

**Conceitos para estudar**
- Event loop e I/O não-bloqueante (por que Node é bom para APIs)
- `package.json`, gerenciadores de pacote (`pnpm` vs `npm` vs `yarn`) e `lockfiles`
- Módulos ESM (`"type": "module"`) vs. CommonJS
- TypeScript: tipos, interfaces, `strict mode`, inferência de tipos
- Compilação (`tsc`) vs. execução direta em dev (`tsx`)
- Semantic Versioning (`^`, `~` no `package.json`)

**Perguntas para testar seu entendimento**
- O que muda no comportamento do TypeScript quando `strict: true` está ativado?
- Por que o projeto usa `tsx watch` em dev mas `tsc` + `node dist/server.js` em produção?

---

# Parte I — Fase 1: Fundação

## Capítulo 3: Containers e Docker

**O que é**
Docker empacota uma aplicação (ou banco de dados) junto com tudo que ela precisa para rodar, isolado do sistema operacional do host.

**Por que existe neste projeto**
O PostgreSQL do projeto roda **somente via Docker** (regra explícita do `CLAUDE.md`: "não instalar PostgreSQL localmente"). Isso garante que todo desenvolvedor tenha o mesmo ambiente de banco, sem depender de instalação manual.

**Conceitos para estudar**
- Diferença entre container e máquina virtual
- Imagens vs. containers
- `docker-compose.yml` — orquestração de múltiplos serviços
- Volumes (persistência de dados fora do ciclo de vida do container)
- Networking entre containers (por que o `DATABASE_URL` usa `localhost` do host, mas os containers se enxergam por nome de serviço)
- Diferença entre `docker-compose.yml` (dev) e `docker-compose.prod.yml` (produção)

**Perguntas para testar seu entendimento**
- Se você apagar o container do Postgres, os dados somem? Por quê (ou por que não)?
- Por que produção normalmente usa uma imagem Docker diferente (multi-stage build) da de desenvolvimento?

---

## Capítulo 4: Bancos de dados relacionais e PostgreSQL

**O que é**
PostgreSQL é um banco de dados relacional: dados organizados em tabelas com linhas e colunas, com relações entre tabelas garantidas por chaves estrangeiras.

**Por que existe neste projeto**
Todas as entidades (`User`, `Task`, `Session`, `TimerSettings`) têm relações claras entre si (ex: uma `Task` pertence a um `User`). Um banco relacional modela isso naturalmente com integridade referencial.

**Conceitos para estudar**
- Tabelas, colunas, tipos de dados, chaves primárias (PK) e estrangeiras (FK)
- Índices e `UNIQUE constraints`
- Relacionamentos: 1-para-1, 1-para-N, N-para-N
- `CASCADE DELETE` — o que acontece com as `Tasks` quando um `User` é apagado
- ACID (Atomicidade, Consistência, Isolamento, Durabilidade)
- Migrations — como evoluir o schema do banco sem perder dados
- UUID vs. IDs auto-incrementais (por que este projeto usa UUID em tudo)

**Perguntas para testar seu entendimento**
- Por que o roadmap exige `Cascade Delete` nas tarefas quando a conta do usuário é apagada?
- Qual a vantagem de UUID sobre um ID numérico sequencial em uma API pública?

---

## Capítulo 5: ORMs e Prisma

**O que é**
Um ORM (Object-Relational Mapper) traduz entre objetos/tipos da linguagem de programação e tabelas do banco de dados, evitando escrever SQL puro na maior parte do tempo.

**Por que existe neste projeto**
O `prisma/schema.prisma` é a fonte única de verdade da estrutura do banco. O Prisma gera um client TypeScript totalmente tipado (`src/generated/prisma`) usado pelos `*.repository.ts` — nenhuma outra camada do projeto pode tocar o Prisma diretamente (regra do `CLAUDE.md`).

**Conceitos para estudar**
- Schema-first design (`schema.prisma` como fonte de verdade)
- `generator` e `datasource` no Prisma
- Migrations (`prisma migrate dev`) vs. `db push`
- Prisma Client — queries tipadas (`findMany`, `create`, `update`, `delete`)
- `@relation`, `@default`, `@unique`, `@@map` — anotações do schema
- Adapters (`@prisma/adapter-pg`) — como o Prisma se conecta ao driver do Postgres
- Repository Pattern — por que isolar o acesso a dados em uma camada só

**Perguntas para testar seu entendimento**
- O que acontece, passo a passo, quando você roda `pnpm db:migrate`?
- Por que a regra do projeto proíbe o `Service` de chamar o Prisma diretamente, delegando isso ao `Repository`?

---

## Capítulo 6: Fastify e arquitetura de servidores web

**O que é**
Fastify é um framework web para Node.js focado em performance e um sistema de plugins.

**Por que existe neste projeto**
`src/app.ts` registra plugins (`cors`, `helmet`, `rate-limit`) e `src/server.ts` sobe o servidor. É a espinha dorsal que recebe toda requisição HTTP.

**Conceitos para estudar**
- Arquitetura de plugins (encapsulamento no Fastify)
- Rotas, handlers, hooks de ciclo de vida (`onRequest`, `preHandler`)
- Middlewares vs. hooks
- Por que ouvir em `0.0.0.0` e não em `localhost` (compatibilidade com containers/redes)
- Health checks (`GET /health`) — para que servem em produção (load balancers, orquestradores como Kubernetes)
- Fastify vs. Express — diferenças de filosofia (schema-based validation nativo, performance)

**Perguntas para testar seu entendimento**
- Por que o roadmap trata `GET /health` como "endpoint público e leve"? O que aconteceria se ele dependesse do banco de dados?
- Qual a diferença entre registrar algo como plugin vs. como rota direta no Fastify?

---

## Capítulo 7: Validação de dados com Zod

**O que é**
Zod é uma biblioteca de validação e parsing de schemas em TypeScript, com inferência de tipos automática.

**Por que existe neste projeto**
Zod valida as variáveis de ambiente (`src/config/env.ts`) e vai validar todo payload de entrada das rotas (`tasks.schema.ts`, etc.). A regra do projeto é clara: Zod só é chamado no middleware/camada de validação, nunca dentro do `service`.

**Conceitos para estudar**
- Runtime validation vs. compile-time typing (por que TypeScript sozinho não basta)
- `safeParse` vs. `parse`
- Inferência de tipos a partir de schemas (`z.infer<typeof schema>`)
- Fail-fast: por que a API deve recusar subir se faltar uma env var crítica

**Perguntas para testar seu entendimento**
- Por que TypeScript não impede que um payload malicioso chegue no seu `service`?
- O que `z.coerce.number()` faz e por que ele é necessário para `PORT` vindo do `.env` (que é sempre string)?

---

## Capítulo 8: Segurança básica de API (Helmet, CORS, Rate Limit)

**O que é**
Três camadas de proteção HTTP: cabeçalhos de segurança (Helmet), controle de origem (CORS) e limitação de requisições (Rate Limit).

**Por que existe neste projeto**
`src/app.ts` registra `@fastify/helmet`, `@fastify/cors` (restrito à origem exata do front-end) e `@fastify/rate-limit` (100 req/min) como parte da fundação, antes mesmo de haver autenticação.

**Conceitos para estudar**
- CORS — same-origin policy, preflight requests (`OPTIONS`), `credentials: true`
- Headers de segurança comuns (`X-Content-Type-Options`, `Content-Security-Policy`, `Strict-Transport-Security`)
- Rate limiting — proteção contra força bruta e abuso
- Por que CORS restrito a uma origem específica é diferente de `origin: '*'`

**Perguntas para testar seu entendimento**
- Por que `credentials: true` no CORS é obrigatório para o Better Auth funcionar com cookies?
- O que é uma requisição *preflight* e quando o navegador dispara uma?

---

## Capítulo 9: Configuração via variáveis de ambiente (12-Factor App)

**O que é**
Padrão de manter configuração (secrets, URLs, flags) fora do código-fonte, injetada via variáveis de ambiente.

**Por que existe neste projeto**
`.env` guarda segredos locais; `.env.example` documenta quais variáveis existem sem expor valores reais; `env.ts` valida tudo com Zod antes da API subir.

**Conceitos para estudar**
- Metodologia [The Twelve-Factor App](https://12factor.net/) (pelo menos o fator "Config")
- Por que `.env` nunca deve ir para o Git (`.gitignore`)
- Diferença entre `.env` (real, local) e `.env.example` (template público)
- Ambientes (`development`, `test`, `production`) e como o comportamento da API muda entre eles

**Perguntas para testar seu entendimento**
- O que aconteceria se um secret de produção fosse commitado acidentalmente no Git? Qual o procedimento de remediação?

---

# Parte II — Fase 2: Autenticação (Better Auth)

## Capítulo 10: Autenticação vs. Autorização

**O que é**
Autenticação responde "quem é você?"; autorização responde "o que você pode fazer?".

**Por que existe neste projeto**
O `auth.middleware.ts` autentica (extrai a sessão válida). Dentro do `tasks.service.ts`, a regra "usuário só manipula suas próprias tarefas" é autorização.

**Conceitos para estudar**
- AuthN (authentication) vs. AuthZ (authorization)
- Onde cada uma acontece na arquitetura em camadas do projeto
- Princípio do menor privilégio

**Perguntas para testar seu entendimento**
- Um usuário autenticado tentando deletar a tarefa de outro usuário: isso é uma falha de autenticação ou de autorização?

---

## Capítulo 11: Sessões, Cookies e Tokens (JWT vs. Session-based)

**O que é**
Duas estratégias concorrentes para manter um usuário "logado" entre requisições: sessões guardadas no servidor (referenciadas por um cookie) vs. tokens autocontidos (JWT) guardados no cliente.

**Por que existe neste projeto**
O roadmap documenta explicitamente uma mudança de plano: de "geração manual de JWTs complexos" para **Better Auth com cookies `HttpOnly`**. Entender o *porquê* dessa troca é o coração deste capítulo.

**Conceitos para estudar**
- Como funciona uma sessão: `Session` no banco, `token` no cookie, lookup a cada requisição
- Como funciona um JWT: payload assinado, stateless, sem consulta ao banco
- Trade-offs: revogação instantânea (fácil em sessão, difícil em JWT puro) vs. escalabilidade stateless (fácil em JWT)
- Cookies: `HttpOnly` (inacessível via JavaScript, mitiga XSS), `Secure` (só HTTPS), `SameSite` (mitiga CSRF)
- CSRF (Cross-Site Request Forgery) e como `SameSite=Strict` ajuda a mitigar
- XSS (Cross-Site Scripting) e por que `HttpOnly` importa mesmo se houver uma vulnerabilidade de XSS

**Perguntas para testar seu entendimento**
- Por que um token guardado em `localStorage` é mais vulnerável a XSS do que um cookie `HttpOnly`?
- Se o servidor precisar derrubar a sessão de um usuário imediatamente (ex: conta comprometida), isso é trivial com sessão no banco. Por que seria mais difícil com JWT puro?

---

## Capítulo 12: Hashing de senhas e criptografia básica

**O que é**
Transformar uma senha em uma string irreversível (hash) antes de guardá-la, para que nem o próprio time do projeto consiga ver a senha original.

**Por que existe neste projeto**
O Better Auth gerencia isso internamente no model `Account` (campo `password`), mas você precisa entender o que está acontecendo por baixo.

**Conceitos para estudar**
- Hashing vs. criptografia (por que senha usa hash, não encriptação reversível)
- Salt — por que duas senhas iguais geram hashes diferentes
- bcrypt/scrypt/argon2 — funções de hash lentas *de propósito* (resistência a força bruta)
- Por que nunca logar ou expor senha/hash em lugar nenhum (regra explícita do `CLAUDE.md`)
- Mensagens de erro genéricas em login (nunca revelar se o e-mail existe)

**Perguntas para testar seu entendimento**
- Por que uma função de hash "rápida" (como MD5 ou SHA-256 sozinho) é uma escolha ruim para senhas?
- O que é um *ataque de enumeração de usuários* e como a mensagem de erro genérica se defende dele?

---

## Capítulo 13: Better Auth na prática

**O que é**
Uma biblioteca de autenticação completa para TypeScript que abstrai sessão, cookies, hashing e providers (email/senha, OAuth), integrando-se ao Prisma via adapter.

**Por que existe neste projeto**
Better Auth substitui a implementação manual de JWT do plano original. Ele exige 4 models canônicos no `schema.prisma`: `User`, `Session`, `Account`, `Verification`.

**Conceitos para estudar**
- Adapter Pattern — como o Better Auth se conecta a "qualquer" ORM/banco via um adapter
- Por que `Session` (login) precisa de um nome diferente de `FocusSession` (Pomodoro) no mesmo schema
- Geração de ID: por que, por padrão, o Better Auth gera seus próprios IDs, e como isso interage com `@default(uuid())` do Prisma (`advanced.database.generateId`)
- `trustedOrigins` — por que a API precisa saber explicitamente de onde aceitar requisições de auth
- Rotas montadas automaticamente sob um prefixo (`/api/auth/*`)
- `auth.api.getSession(request)` — validação de sessão em cada requisição autenticada

**Perguntas para testar seu entendimento**
- Quais são os 4 models mínimos exigidos pelo Better Auth e qual a responsabilidade de cada um?
- Por que o campo `password` fica no model `Account` e não no model `User`?

---

# Parte III — Fase 3: CRUD e Sincronização (Tasks)

## Capítulo 14: Arquitetura em camadas (Controller → Service → Repository)

**O que é**
Um padrão de organização de código onde cada camada tem uma responsabilidade única e não pula etapas.

**Por que existe neste projeto**
É a regra mais rígida do `CLAUDE.md`: Controller nunca tem lógica de negócio; Service nunca acessa o Prisma direto; Repository nunca tem lógica de negócio; Schema (Zod) nunca é chamado dentro do service.

**Conceitos para estudar**
- Separation of Concerns (separação de responsabilidades)
- Single Responsibility Principle (o "S" do SOLID)
- Por que essa separação facilita testes (você pode testar o `service` sem um banco de dados real, usando um repository fake)
- Dependency direction — quem depende de quem nessa arquitetura

**Perguntas para testar seu entendimento**
- Se você precisar trocar Prisma por outro ORM no futuro, quantas camadas do projeto, idealmente, deveriam mudar?
- Por que colocar a regra "usuário só manipula suas próprias tarefas" no `service` e não no `controller`?

---

## Capítulo 15: Modelagem de dados e relacionamentos

**O que é**
O processo de desenhar as entidades do domínio (Task, Session, TimerSettings) e como elas se relacionam antes de escrever qualquer query.

**Por que existe neste projeto**
Cada fase do roadmap começa com "Declarar o modelo X no `schema.prisma`" antes de qualquer código de rota.

**Conceitos para estudar**
- Domain modeling — pensar no domínio do negócio antes do banco
- Campos de auditoria (`createdAt`, `updatedAt`) — por que praticamente toda tabela deveria ter
- Cascade delete revisitado no contexto de múltiplas entidades filhas de `User`
- Convenções de nomenclatura consistentes

**Perguntas para testar seu entendimento**
- Desenhe (no papel) o diagrama de entidade-relacionamento completo do projeto (User, Task, Session, TimerSettings) antes de olhar o schema.

---

## Capítulo 16: Design de APIs REST

**O que é**
Convenções sobre como nomear rotas, estruturar payloads e usar verbos HTTP de forma consistente e previsível.

**Por que existe neste projeto**
As rotas de `tasks` seguem um padrão claro: `GET /tasks`, `POST /tasks`, `PUT /tasks/:id`, `DELETE /tasks/:id` — e toda resposta segue o envelope `{ data: ... }` / `{ error: { code, message } }`.

**Conceitos para estudar**
- Recursos e coleções na URL (`/tasks` vs `/tasks/:id`)
- Idempotência dos verbos HTTP (`GET`, `PUT`, `DELETE` são idempotentes; `POST` não é — conecta com o Capítulo 18)
- Envelopes de resposta consistentes e por que ajudam o front-end
- Códigos de erro de domínio (`TASK_NOT_FOUND`) vs. códigos HTTP genéricos

**Perguntas para testar seu entendimento**
- Por que `PUT /tasks/:id` é considerado idempotente mesmo que ele "atualize" um recurso?

---

## Capítulo 17: Sincronização Frontend ↔ Backend

**O que é**
O processo de trocar uma fonte de dados local (ex: `localStorage`) por uma API real, mantendo a experiência do usuário fluida.

**Por que existe neste projeto**
O roadmap pede a substituição do hook `useStorage` por uma integração real, além de uma tela de importação opcional de dados antigos do `localStorage`.

**Conceitos para estudar**
- Client HTTP tipado (contrato compartilhado entre front e back)
- Estados de UI: loading, error, empty, success
- Otimistic updates vs. esperar resposta do servidor
- Migração de dados idempotente (rodar a importação duas vezes não deve duplicar tarefas)

**Perguntas para testar seu entendimento**
- Como você garantiria, no back-end, que rodar a importação de tarefas do `localStorage` duas vezes não crie tarefas duplicadas?

---

# Parte IV — Fase 4: Sessões de Foco e Estatísticas

## Capítulo 18: Idempotência

**O que é**
Uma operação é idempotente quando executá-la várias vezes produz o mesmo resultado que executá-la uma vez.

**Por que existe neste projeto**
`clientSessionId` é gerado no front-end para que múltiplos cliques ou falhas de rede não gerem sessões de foco duplicadas no back-end.

**Conceitos para estudar**
- Idempotency keys — padrão usado por APIs de pagamento (Stripe, por exemplo) para o mesmo problema
- Diferença entre idempotência e "sem efeitos colaterais"
- Como implementar deduplicação no banco (constraint `UNIQUE` no `clientSessionId`)

**Perguntas para testar seu entendimento**
- Por que `POST /sessions` — que por natureza HTTP não é idempotente — precisa de um mecanismo extra para se comportar como se fosse?

---

## Capítulo 19: Agregação de dados e cálculo de métricas

**O que é**
Transformar registros brutos (cada ciclo de foco individual) em métricas resumidas (tempo total hoje, streak, média diária).

**Por que existe neste projeto**
`GET /sessions/stats` centraliza no back-end um cálculo que antes vivia espalhado no front-end.

**Conceitos para estudar**
- Agregações em SQL (`SUM`, `COUNT`, `GROUP BY`, `AVG`)
- Cálculo de streaks (sequências de dias consecutivos) — um problema clássico de lógica sobre datas
- Por que centralizar cálculo no back-end evita divergência entre dispositivos
- Cache/fallback no cliente para evitar recomputar/refetch a cada abertura de tela

**Perguntas para testar seu entendimento**
- Como você calcularia, em SQL ou em código, uma sequência de dias consecutivos com pelo menos uma sessão de foco?

---

## Capítulo 20: Fuso horário em sistemas backend

**O que é**
O desafio de calcular "hoje" ou "streak diário" de forma consistente quando o servidor, o banco e o usuário podem estar em fusos horários diferentes.

**Por que existe neste projeto**
O roadmap exige que o cálculo de streak considere "o fuso horário configurado pelo usuário" — um detalhe fácil de esquecer e que quebra silenciosamente perto da meia-noite.

**Conceitos para estudar**
- UTC como padrão de armazenamento (regra do `CLAUDE.md`: "Datas em UTC")
- Conversão de UTC para o fuso horário local apenas na hora de exibir/agrupar
- Bibliotecas de data/hora e armadilhas comuns (horário de verão, offsets)

**Perguntas para testar seu entendimento**
- Um usuário em UTC-3 completa uma sessão de foco às 23h30 local. Em que dia (UTC) isso é salvo, e como isso afeta o cálculo do streak se você não converter corretamente?

---

# Parte V — Fase 5: Configurações do Usuário

## Capítulo 21: Relações 1-para-1 e estratégias de fallback

**O que é**
Um relacionamento onde cada `User` tem exatamente um `TimerSettings` associado — e o que fazer quando esse registro ainda não existe.

**Por que existe neste projeto**
`GET /settings` precisa devolver valores padrão (`focusDuration: 25`, etc.) mesmo que o usuário nunca tenha configurado nada.

**Conceitos para estudar**
- Relação 1-para-1 no Prisma (`@unique` na foreign key)
- Padrão "valor padrão + fallback" vs. criar o registro no banco no momento do cadastro
- Validação de ranges (`min`/`max` no Zod) para inputs numéricos do usuário

**Perguntas para testar seu entendimento**
- Quais são as vantagens e desvantagens de criar o `TimerSettings` automaticamente no cadastro do usuário vs. só criar na primeira vez que ele salva uma configuração?

---

## Capítulo 22: Migração de dados: client-side → server-side

**O que é**
Levar dados que hoje vivem só no navegador do usuário (`localStorage`) para o banco de dados do servidor, de forma transparente.

**Por que existe neste projeto**
No primeiro login, as configurações do `localStorage` devem ser sincronizadas "silenciosamente" para o back-end.

**Conceitos para estudar**
- Estratégias de merge de dados (o que prevalece: o que está no servidor ou no dispositivo?)
- Migrações "silenciosas" vs. que pedem confirmação do usuário
- Idempotência revisitada nesse contexto

**Perguntas para testar seu entendimento**
- Se o usuário já tinha configurações diferentes em dois dispositivos antes do backend existir, qual estratégia de merge você escolheria e por quê?

---

# Parte VI — Fase 6: Documentação, Testes e Deploy

## Capítulo 23: Documentação de API (OpenAPI/Swagger)

**O que é**
Um padrão (OpenAPI/Swagger) para descrever formalmente os endpoints de uma API, gerando documentação interativa.

**Por que existe neste projeto**
`@fastify/swagger` + `@fastify/swagger-ui` geram `GET /docs` automaticamente a partir dos mesmos schemas Zod usados para validação — uma única fonte de verdade.

**Conceitos para estudar**
- Especificação OpenAPI (antigo Swagger)
- Geração de documentação a partir de código (schema-first) vs. escrita manual
- Contract-first API design

**Perguntas para testar seu entendimento**
- Qual o risco de manter documentação de API escrita manualmente, separada do código real das rotas?

---

## Capítulo 24: Testes automatizados (unitário vs. integração)

**O que é**
Código que verifica automaticamente se outro código se comporta como esperado, sem intervenção manual.

**Por que existe neste projeto**
O roadmap pede testes de integração para o fluxo de autenticação e verificação de concorrência/idempotência no registro de sessões.

**Conceitos para estudar**
- Pirâmide de testes: unitário, integração, end-to-end
- Testes unitários testam uma unidade isolada (ex: um `service` com repository mockado)
- Testes de integração testam o fluxo real (ex: bater na API de verdade com Supertest contra um banco de teste)
- Vitest/Jest como test runners; Supertest para simular requisições HTTP
- Testes de concorrência — como simular duas requisições simultâneas para validar idempotência

**Perguntas para testar seu entendimento**
- Por que testar o fluxo de autenticação exige um teste de integração e não apenas um teste unitário do `auth.service`?

---

## Capítulo 25: CI/CD (Integração e Entrega Contínua)

**O que é**
Automação que roda testes e builds a cada mudança de código (CI) e automatiza o processo de colocar essa mudança em produção (CD).

**Por que existe neste projeto**
O roadmap pede "scripts automatizados de Build de TypeScript e aplicação de migrações em servidores remotos".

**Conceitos para estudar**
- Pipelines (ex: GitHub Actions) — etapas de lint, teste, build, deploy
- Por que rodar migrações de banco como parte do pipeline, e os riscos disso
- Ambientes de staging vs. produção

**Perguntas para testar seu entendimento**
- O que pode dar errado se uma migração de banco for aplicada automaticamente em produção sem revisão humana?

---

## Capítulo 26: Deploy e gerenciamento de processos em produção

**O que é**
Colocar a aplicação para rodar de forma estável e resiliente em um servidor real, fora do ambiente de desenvolvimento.

**Por que existe neste projeto**
O roadmap menciona deploy "bare-metal" com gerenciador de processos como `pm2`, em vez de uma plataforma gerenciada (PaaS).

**Conceitos para estudar**
- Diferença entre deploy bare-metal/VPS vs. PaaS (Railway, Render, Vercel) vs. serverless
- Gerenciadores de processo (`pm2`) — restart automático, logs, cluster mode
- Build de produção (`tsc` gerando `dist/`) vs. rodar TypeScript direto
- Zero-downtime deploy (conceito, não precisa implementar agora)

**Perguntas para testar seu entendimento**
- Por que rodar `node dist/server.js` diretamente em produção, sem um gerenciador de processos, é arriscado se o processo cair?

---

# Apêndices

## A. Glossário rápido

| Termo | Definição curta |
|---|---|
| ORM | Camada que traduz objetos do código para tabelas do banco |
| Migration | Script versionado que altera a estrutura do banco |
| Middleware | Código que roda entre a requisição chegar e o handler final |
| Idempotência | Repetir a operação N vezes tem o mesmo efeito que 1 vez |
| CORS | Mecanismo do navegador que controla quem pode chamar sua API |
| JWT | Token assinado e autocontido, sem necessidade de consulta ao servidor |
| HttpOnly | Flag de cookie que o impede de ser lido via JavaScript |
| UUID | Identificador único universal, não sequencial |
| Rate limiting | Limitar quantas requisições um cliente pode fazer em um período |

## B. Padrão de respostas da API deste projeto

```json
// Sucesso
{ "data": { } }
{ "data": [ ] }

// Erro
{ "error": { "code": "TASK_NOT_FOUND", "message": "Tarefa não encontrada" } }
```

## C. Checklist de segurança (mini-OWASP aplicado a este projeto)

- [ ] Nunca logar senha, token ou dado sensível
- [ ] Validar toda entrada externa com Zod antes de tocar o banco (evita injeção)
- [ ] Usar Prisma (parametrizado) em vez de SQL concatenado manualmente (evita SQL Injection)
- [ ] Cookies de sessão com `HttpOnly` + `Secure` + `SameSite=Strict`
- [ ] CORS restrito à origem exata do front-end
- [ ] Rate limit em rotas sensíveis (login, registro)
- [ ] Mensagens de erro de autenticação genéricas (não revelar se e-mail existe)
- [ ] Variáveis de ambiente validadas na inicialização — a API não sobe com config incompleta

## D. Trilha de estudo sugerida (ordem de leitura)

1. Parte 0 completa (fundamentos) — mesmo que você já saiba parte disso, revise.
2. Capítulos 3 a 9 (Fase 1) enquanto você configura o ambiente local.
3. Capítulos 10 a 13 (Fase 2) — pare e realmente entenda sessão vs. JWT antes de codar Better Auth.
4. Capítulos 14 a 17 (Fase 3) — este é o momento de internalizar a arquitetura em camadas, porque ela se repete em todas as fases seguintes.
5. Capítulos 18 a 22 (Fases 4 e 5) — mais lógica de negócio do que conceitos novos de infraestrutura.
6. Capítulos 23 a 26 (Fase 6) — deixe para o final, faz mais sentido depois que a API inteira existe.

Sugestão de uso no NotebookLM: peça para ele gerar um resumo em áudio por Parte (não o livro inteiro de uma vez), e use as "Perguntas para testar seu entendimento" de cada capítulo como prompts para um quiz antes de avançar para a próxima fase real do roadmap.
