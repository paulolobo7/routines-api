# Guia de Setup Local e Instalação Bare-Metal: Routines API

Este guia prático fornece o passo a passo completo para configurar o ambiente de desenvolvimento do **routines-api** diretamente em seu sistema operacional local (bare-metal) **sem utilizar Docker**, incluindo a instalação manual do PostgreSQL 16, criação de bases de dados locais e comandos do gerenciador de pacotes para iniciar o servidor de desenvolvimento.

---

## 📦 1. Pacotes e Dependências Necessárias

Navegue até o diretório do seu repositório `routines-api` e instale as dependências listadas abaixo utilizando o **pnpm** (gerenciador de pacotes do projeto):

### Comandos de Instalação das Dependências

Instale os pacotes de produção (dependencies):
```bash
pnpm add fastify @fastify/cors @fastify/cookie @fastify/helmet @fastify/rate-limit @fastify/swagger @fastify/swagger-ui zod prisma @prisma/client better-auth pg
```

Instale os pacotes de desenvolvimento (devDependencies):
```bash
pnpm add -D typescript @types/node @types/pg tsx dotenv
```

---

## 🛢️ 2. Instalação e Configuração do PostgreSQL (Bare-Metal)

Siga as instruções abaixo de acordo com o sistema operacional instalado em sua máquina local para instalar e rodar o PostgreSQL v16:

### 🍎 Opção A: macOS (via Homebrew)

1.  **Instalar o PostgreSQL v16:**
    ```bash
    brew install postgresql@16
    ```
2.  **Iniciar o Serviço localmente:**
    ```bash
    brew services start postgresql@16
    ```
3.  **Acessar a CLI administrativa do Postgres:**
    ```bash
    psql postgres
    ```

---

### 🐧 Opção B: Linux (Ubuntu / Debian / WSL)

1.  **Atualizar repositórios e instalar pacotes:**
    ```bash
    sudo apt update
    sudo apt install postgresql-16 postgresql-contrib-16 -y
    ```
2.  **Iniciar o Serviço localmente:**
    ```bash
    sudo service postgresql start
    ```
3.  **Acessar a CLI administrativa (usando o usuário nativo do sistema `postgres`):**
    ```bash
    sudo -u postgres psql
    ```

---

### 🪟 Opção C: Windows

1.  Baixe o instalador oficial do PostgreSQL v16 para Windows no site oficial da [EnterpriseDB](https://www.enterprisedb.com/downloads/postgres-postgresql-downloads).
2.  Siga o assistente de instalação padrão. **Importante:** Defina e anote uma senha mestra para o usuário administrativo padrão `postgres`.
3.  Adicione o caminho dos executáveis do Postgres (geralmente `C:\Program Files\PostgreSQL\16\bin`) às **Variáveis de Ambiente do Sistema (PATH)**.
4.  Abra o **Command Prompt (cmd)** ou o **PowerShell** como Administrador e acesse a CLI administrativa:
    ```cmd
    psql -U postgres
    ```

---

## 🔑 3. Criação do Usuário e Banco de Dados (psql)

Uma vez conectado à CLI administrativa (`psql`) em qualquer um dos sistemas acima, execute as seguintes queries SQL para criar um usuário dedicado e a base de dados do projeto:

```sql
-- 1. Criar um usuário dedicado com senha forte
CREATE USER routines WITH PASSWORD 'sua_senha_local_segura';

-- 2. Criar a base de dados definindo o usuário proprietário
CREATE DATABASE "routines-api" OWNER routines;

-- 3. Conceder todas as permissões ao usuário criado na base
GRANT ALL PRIVILEGES ON DATABASE "routines-api" TO routines;

-- 4. Sair da CLI administrativa
\q
```

---

## ⚙️ 4. Configuração das Variáveis de Ambiente (.env)

Crie o arquivo `.env` na raiz do repositório `routines-api` e configure as chaves correspondentes com os acessos locais bare-metal definidos anteriormente:

```env
# Configurações de Ambiente
NODE_ENV="development"
PORT=3333

# Origem permitida do Front-end (Next.js)
CLIENT_ORIGIN="http://localhost:3000"

# String de Conexão com o PostgreSQL Local (Bare-Metal)
# Formato: postgresql://[USUARIO]:[SENHA]@[HOST]:[PORTA]/[BANCO]?schema=[ESQUEMA]
DATABASE_URL="postgresql://routines:sua_senha_local_segura@localhost:5432/routines-api?schema=public"

# Configurações Obrigatórias do Better Auth
# Gere uma chave forte de 32 caracteres usando: openssl rand -hex 32 no terminal
BETTER_AUTH_SECRET="f3922c1db8b12f4625b18cf971cfd48cb9ea9b8bf184bc22e8fb7a346e297805"
BETTER_AUTH_URL="http://localhost:3333"
```

---

## 🚀 5. Inicialização do Banco e Execução do Servidor

Com as dependências instaladas e o PostgreSQL ativo localmente, siga os comandos finais para inicializar o esquema relacional e colocar a API em execução:

```bash
# 1. Aplicar os modelos declarados no schema do Prisma e executar as Migrations locais
pnpm db:migrate

# 2. Gerar as definições tipadas do Prisma Client em sua versão mais recente
pnpm db:generate

# 3. (Opcional) Abrir o painel visual do Prisma Studio para inspecionar os dados locais
pnpm db:studio

# 4. Iniciar o servidor de desenvolvimento com o tsx (recarregamento automático)
pnpm dev
```

A API estará rodando localmente em **`http://localhost:3333`** e pronta para processar requisições. Você pode testar abrindo **`http://localhost:3333/health`** no navegador.

## Documentação interativa

Com a API em desenvolvimento na porta padrão, abra `http://localhost:3333/docs/` para consultar as rotas de domínio. O contrato OpenAPI em JSON está em `/docs/json`. Para testar rotas privadas no Swagger UI, use uma sessão autenticada no mesmo host. A documentação é habilitada nos ambientes de desenvolvimento e teste.
