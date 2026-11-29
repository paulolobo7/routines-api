# Executar a Routines API localmente

Use Node.js 24, pnpm 10.33.0 e Docker com Compose. Os comandos abaixo partem da raiz de `routines-api`. O Node executa a API no host e o Compose fornece o PostgreSQL 16.

## Preparar o ambiente

Instale as versões registradas no lockfile. Na primeira configuração, copie o exemplo de ambiente e gere um segredo para o Better Auth.

```bash
pnpm install --frozen-lockfile
cp -n .env.example .env
openssl rand -hex 32
```

No arquivo `.env`, use o valor gerado em `BETTER_AUTH_SECRET` e escolha a senha local de `POSTGRES_PASSWORD`. Ajuste `DATABASE_URL` para o mesmo usuário, senha, porta e nome de banco de `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_PORT` e `POSTGRES_DB`. Codifique caracteres reservados da senha ao montar a URL. Para as portas padrão, mantenha `CLIENT_ORIGIN=http://localhost:3000` e `BETTER_AUTH_URL=http://localhost:3333`.

## Subir o banco e iniciar a API

```bash
docker compose up -d --wait db
pnpm exec prisma migrate deploy
pnpm db:generate
pnpm dev
```

O comando `migrate deploy` aplica as migrations versionadas. Ao desenvolver uma alteração no schema, use `pnpm db:migrate` no banco de desenvolvimento e rode `pnpm db:generate` novamente.

## Conferir a instalação

Em outro terminal, consulte a rota pública de saúde.

```bash
curl --fail http://localhost:3333/health
```

A resposta esperada é `{"data":{"status":"ok"}}`. Para conferir a conexão com o banco e as migrations, execute `pnpm exec prisma migrate status`. Com a API em desenvolvimento, abra `http://localhost:3333/docs/` para acessar o Swagger UI. O contrato OpenAPI está em `/docs/json`.

Use `Ctrl+C` para parar a API e `docker compose stop db` para parar o PostgreSQL. O volume mantém os dados para a próxima execução. O [guia Docker](api-docker-setup.md) descreve também o empacotamento da API.
