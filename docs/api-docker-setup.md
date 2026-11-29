# Setup de Desenvolvimento com Docker (routines-api)

Este documento descreve como configurar e rodar o ambiente de desenvolvimento do **routines-api** utilizando **Docker**. 

Como o seu projeto utiliza **Fastify, TypeScript e Prisma ORM**, o uso do Docker elimina a necessidade de instalar instâncias locais de banco de dados diretamente no sistema operacional e garante consistência total entre o ambiente dos desenvolvedores [305, 312].

Apresentamos abaixo as **duas abordagens de desenvolvimento** possíveis. Escolha a que melhor se adapta ao seu fluxo de trabalho diário:

---

## 🏗️ Sumário
1. [Abordagem A: Banco no Docker & API Local (Híbrido) — Altamente Recomendada](#1-abordagem-a-banco-no-docker--api-local-hibrido--altamente-recomendada)
2. [Abordagem B: Ambiente 100% Containerizado (Banco & API no Docker)](#2-abordagem-b-ambiente-100-containerizado-banco--api-no-docker)
3. [Comandos Úteis de Diagnóstico e Manutenção](#3-comandos-uteis-de-diagnostico-e-manutencao)
4. [Lidando com o Prisma Studio no Docker](#4-lidando-com-o-prisma-studio-no-docker)

---

## 1. Abordagem A: Banco no Docker & API Local (Híbrido) — Altamente Recomendada

Nesta abordagem, o seu banco de dados **PostgreSQL 16** roda isolado dentro de um container Docker, enquanto a aplicação **Fastify** roda diretamente na sua máquina física (bare-metal) [305, 312]. 

### Por que escolher esta abordagem?
* **DX (Developer Experience) Superior:** O hot-reload do `tsx watch` e a compilação do TypeScript rodam sem qualquer latência ou gargalo de sincronização de arquivos de disco virtuais.
* **Prisma Nativo:** Você executa comandos do Prisma ORM (`pnpm db:migrate`, `pnpm db:generate`, `pnpm db:studio`) na velocidade nativa do seu processador [313, 318].

### Passo 1: O arquivo `compose.yaml`
No diretório raiz do projeto `routines-api`, configure ou edite o arquivo `compose.yaml` com a seguinte estrutura canônica [304, 315]:

```yaml
services:
  db:
    image: postgres:16-alpine
    container_name: routines-postgres-dev
    restart: unless-stopped
    environment:
      POSTGRES_DB: ${POSTGRES_DB:-routines}
      POSTGRES_USER: ${POSTGRES_USER:-routines}
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD:-change-me-local-only}
    ports:
      - "${POSTGRES_PORT:-5432}:5432"
    volumes:
      - routines_postgres_data:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U $$POSTGRES_USER -d $$POSTGRES_DB"]
      interval: 5s
      timeout: 5s
      retries: 12
      start_period: 5s

volumes:
  routines_postgres_data:
```

### Passo 2: Variáveis de Ambiente (`.env`)
Como o banco de dados está rodando no Docker na porta padrão, sua máquina local (Host) conseguirá alcançá-lo via `localhost` [315]. Configure o arquivo `.env` na raiz do seu back-end [304, 313, 333]:

```env
NODE_ENV=development
PORT=3001
CLIENT_ORIGIN=http://localhost:3000

# Better Auth Configs
BETTER_AUTH_SECRET=um_segredo_muito_longo_e_seguro_com_mais_de_32_caracteres
BETTER_AUTH_URL=http://localhost:3001

# DATABASE_URL aponta para localhost por estar rodando bare-metal conectando ao Docker
DATABASE_URL="postgresql://routines:change-me-local-only@localhost:5432/routines?schema=public"
```

### Passo 3: Inicialização e Execução
Abra o terminal na raiz do projeto e execute a sequência abaixo para iniciar o banco e a API:

```bash
# 1. Inicie apenas o container do banco de dados (em background)
docker compose up -d db

# 2. Verifique se o banco de dados subiu e passou no healthcheck
docker compose ps

# 3. Rode as migrações locais do Prisma para estruturar o banco
pnpm db:migrate

# 4. Inicie o servidor da API Fastify local em modo de desenvolvimento
pnpm dev
```

---

## 2. Abordagem B: Ambiente 100% Containerizado (Banco & API no Docker)

Nesta abordagem, **tanto o banco de dados quanto o servidor da API Fastify** rodam em containers separados, comunicando-se dentro de uma rede virtual isolada criada pelo Docker [312, 315].

### Por que escolher esta abordagem?
* **Isolamento de Stack:** Você não precisa sequer ter o Node.js ou o pnpm instalados localmente na sua máquina física.
* **Consistência Absoluta:** O runtime (Node.js 24) e o sistema operacional do container de desenvolvimento são exatamente iguais aos que serão gerados em produção [305].

### Passo 1: Criar o `Dockerfile.dev`
Crie um arquivo chamado `Dockerfile.dev` na raiz do projeto `routines-api` para construir o ambiente do servidor Fastify:

```dockerfile
FROM node:24-alpine

# Instalar o pnpm globalmente
RUN npm install -g pnpm@10.33.0

WORKDIR /app

# Copiar arquivos de dependências primeiro para aproveitar o cache de camadas
COPY package.json pnpm-lock.yaml* ./

# Instalar dependências de desenvolvimento sem gerar artefatos desnecessários
RUN pnpm install

# Copiar os schemas do Prisma para que possamos gerar o cliente
COPY prisma ./prisma

# Gerar o Prisma Client com suporte ao ambiente do Docker
RUN pnpm db:generate

# Copiar o restante dos arquivos do projeto
COPY . .

# Expor a porta que a API Fastify escutará
EXPOSE 3001

# Comando para subir o servidor com live-reload
CMD ["pnpm", "dev"]
```

### Passo 2: Atualizar o `compose.yaml`
Substitua o conteúdo do seu `compose.yaml` para acoplar ambos os serviços (`db` e `api`) de forma orquestrada:

```yaml
services:
  db:
    image: postgres:16-alpine
    container_name: routines-postgres-dev
    restart: unless-stopped
    environment:
      POSTGRES_DB: ${POSTGRES_DB:-routines}
      POSTGRES_USER: ${POSTGRES_USER:-routines}
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD:-change-me-local-only}
    ports:
      - "${POSTGRES_PORT:-5432}:5432"
    volumes:
      - routines_postgres_data:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U $$POSTGRES_USER -d $$POSTGRES_DB"]
      interval: 5s
      timeout: 5s
      retries: 12
      start_period: 5s

  api:
    build:
      context: .
      dockerfile: Dockerfile.dev
    container_name: routines-api-dev
    restart: unless-stopped
    ports:
      - "3001:3001"
    environment:
      NODE_ENV: development
      PORT: 3001
      CLIENT_ORIGIN: http://localhost:3000
      # ATENÇÃO: Aqui o host do banco de dados é "db" (o nome do serviço do container) e não "localhost"
      DATABASE_URL: "postgresql://routines:change-me-local-only@db:5432/routines?schema=public"
      BETTER_AUTH_SECRET: um_segredo_muito_longo_e_seguro_com_mais_de_32_caracteres
      BETTER_AUTH_URL: http://localhost:3001
    volumes:
      # Monta o seu diretório local para permitir o hot-reload instantâneo
      - .:/app
      # Protege a pasta node_modules de dentro do container para não ser sobrescrita pela pasta local da máquina física
      - /app/node_modules
    depends_on:
      db:
        condition: service_healthy

volumes:
  routines_postgres_data:
```

### Passo 3: Inicialização e Execução (100% Docker)
Neste cenário, todas as operações são feitas através do utilitário do Docker. Execute os seguintes comandos para subir a infraestrutura completa:

```bash
# 1. Suba todo o ambiente (Banco e API). O Docker aguardará o banco estar saudável antes de subir a API!
docker compose up --build

# 2. Em um novo terminal, aplique as migrações pendentes rodando diretamente de dentro do container da API
docker compose exec api pnpm db:migrate
```

---

## 3. Comandos Úteis de Diagnóstico e Manutenção

Operando sob o ambiente Docker, os comandos tradicionais sofrem pequenas adaptações para interagir diretamente com as instâncias virtuais. Seguem os principais comandos:

### 📊 Monitoramento de Logs
Acompanhe os logs em tempo real das requisições Fastify ou logs internos do PostgreSQL:
```bash
# Ver logs de todos os containers ativos
docker compose logs -f

# Ver apenas os logs de requisições da API
docker compose logs -f api

# Ver apenas as conexões que estão chegando no banco de dados
docker compose logs -f db
```

### 🧹 Reinicialização Limpa (Reset de Banco)
Se você bagunçou os dados de teste e deseja iniciar o banco de dados do zero absoluto:
```bash
# 1. Pare e remova os containers e os volumes persistentes criados
docker compose down -v

# 2. Suba novamente os containers (um novo volume de dados será criado limpo)
docker compose up -d db

# 3. Reaplique o schema e as migrações
pnpm db:migrate  # (Se estiver rodando a API bare-metal)
# ou
docker compose exec api pnpm db:migrate  # (Se estiver na abordagem 100% Docker)
```

---

## 4. Lidando com o Prisma Studio no Docker

O **Prisma Studio** é uma interface visual web excelente para debugar e monitorar tabelas de banco [313, 318]. Ao rodar o banco no Docker, existem dois comportamentos possíveis:

### Se você usa a Abordagem A (API Local)
Basta executar o comando normalmente no seu terminal local [318]:
```bash
pnpm db:studio
```
Isso abrirá automaticamente no seu navegador o endereço `http://localhost:5555`.

### Se você usa a Abordagem B (API no Docker)
Para rodar o Prisma Studio de dentro do container da API e conseguir acessá-lo na máquina host, você precisa mapear a porta `5555` exposta pelo comando do Prisma.

1. No arquivo `compose.yaml`, adicione o mapeamento de porta sob o serviço `api`:
   ```yaml
   ports:
     - "3001:3001"
     - "5555:5555" # Adicione esta porta para o Prisma Studio
   ```

2. Execute o Prisma Studio instruindo o container a expor a porta para a rede do host:
   ```bash
   docker compose exec api pnpm db:studio --port 5555 --hostname 0.0.0.0
   ```
   Agora você pode acessar `http://localhost:5555` no navegador do seu sistema bare-metal!

---
*Generated by Gemini Notebook as a reference architecture document.*

## Empacotamento da API

Na raiz do repositório, execute `docker compose -f docker-compose.prod.yml up -d --build api` com `DATABASE_URL`, `CLIENT_ORIGIN`, `BETTER_AUTH_URL` e `BETTER_AUTH_SECRET` definidos no ambiente ou no arquivo de variáveis do Compose. O PostgreSQL deve estar acessível de dentro dos contêineres. Use as URLs públicas HTTPS da API e do front-end no ambiente de produção.

O serviço `migrate` aplica as migrations e a API inicia após sua conclusão. O processo Node roda como usuário sem privilégios. O proxy HTTPS no host pode encaminhar tráfego para `127.0.0.1:3333`. A variável `API_HOST_PORT` permite ajustar essa porta.

### Ensaio de restauração

O job `API / verify` usa o PostgreSQL 16 descartável do CI para ensaiar a restauração. Ele insere uma conta e uma tarefa de teste, gera um arquivo com `pg_dump -Fc`, cria um segundo banco e usa `pg_restore --single-transaction --exit-on-error`. O job confere a tarefa associada à conta e executa `prisma migrate status` no banco restaurado. O arquivo temporário fica no contêiner do job. A frequência dos backups de produção, o armazenamento e a retenção dependem da hospedagem escolhida.
