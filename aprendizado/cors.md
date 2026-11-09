# Aprendizado: CORS na prática (e o que o teste mostrou)

Documento didático baseado no que aconteceu ao extrair a configuração de CORS para `src/config/cors.ts` na `routines-api`.

---

## 1. O que fizemos

Antes, o CORS estava escrito direto dentro do `src/app.ts`:

```ts
await app.register(cors, {
  origin: env.CLIENT_ORIGIN,
  credentials: true,
});
```

Extraímos para um arquivo próprio, seguindo a estrutura do `CLAUDE.md` (`src/config/cors.ts`):

```ts
import type { FastifyCorsOptions } from "@fastify/cors";
import { env } from "./env.js";

export const corsOptions: FastifyCorsOptions = {
  origin: env.CLIENT_ORIGIN,
  credentials: true,
};
```

E no `app.ts` ficou:

```ts
await app.register(cors, corsOptions);
```

É um **refactor puro**: o comportamento não mudou. A vantagem é organização, já que cada configuração de infraestrutura mora em `config/`, e o `app.ts` só compõe.

---

## 2. O que é CORS

**CORS** (*Cross-Origin Resource Sharing*) é um mecanismo de segurança **do navegador**.

### Origem

Uma *origem* é a combinação de **protocolo + domínio + porta**:

| URL | Origem |
|---|---|
| `http://localhost:3000/tasks` | `http://localhost:3000` |
| `http://localhost:3333/health` | `http://localhost:3333` |
| `https://routines.app` | `https://routines.app` |

No Routines, o front-end (Next.js) roda em `localhost:3000` e a API (Fastify) em `localhost:3333`. São **origens diferentes**, só porque a porta muda.

### Same-Origin Policy

Por padrão, o navegador impede que uma página de uma origem **leia** a resposta de outra origem. Isso protege você: sem essa regra, um site malicioso aberto em outra aba poderia fazer o navegador chamar seu banco ou e-mail e ler o resultado.

### O papel do CORS

CORS é a forma de o **servidor** dizer ao navegador: "essa outra origem tem permissão para ler minhas respostas". Isso é feito com cabeçalhos HTTP:

| Cabeçalho da resposta | Significado |
|---|---|
| `Access-Control-Allow-Origin` | Qual origem pode ler a resposta |
| `Access-Control-Allow-Credentials: true` | Pode enviar e receber cookies |

### Preflight

Para requisições "não simples" (ex.: `PUT`, `DELETE`, `Content-Type: application/json` com credenciais), o navegador pergunta antes, com um `OPTIONS`:

```
Navegador → OPTIONS /tasks   (Origin: http://localhost:3000)
Servidor  → 204              (Access-Control-Allow-Origin: http://localhost:3000)
Navegador → PUT /tasks/123   (a requisição de verdade)
```

---

## 3. Por que `credentials: true` é obrigatório aqui

O Better Auth guarda a sessão num **cookie `HttpOnly`**. Para o navegador enviar esse cookie numa chamada entre origens, duas coisas precisam acontecer:

1. **No front-end:** `fetch(url, { credentials: "include" })`
2. **No servidor:** `Access-Control-Allow-Credentials: true`

E há uma regra: com credenciais, o `Access-Control-Allow-Origin` **não pode ser `*`**. Precisa ser a origem exata. Por isso a API usa `origin: env.CLIENT_ORIGIN`, e por isso o `PLANO.md` diz "nunca usar CORS com `*` junto de cookies".

---

## 4. O que o teste mostrou

Rodamos três requisições simuladas com `app.inject`:

| Cenário | Status | `allow-origin` | `allow-credentials` |
|---|---|---|---|
| Origem `http://localhost:3000` (permitida) | 200 | `http://localhost:3000` | `true` |
| Origem `http://evil.com` (não permitida) | 200 | `http://localhost:3000` | `true` |
| Preflight `OPTIONS` | 204 | `http://localhost:3000` | `true` |

### A linha que parece estranha

Na segunda linha, a origem era `evil.com`, e o servidor **respondeu 200** com o cabeçalho apontando para `localhost:3000`. Parece falha de segurança, mas não é, e entender por quê é o ponto central deste documento.

Quando `origin` é uma string, o `@fastify/cors` **não compara** nada: sempre devolve a origem configurada. Quem faz a comparação é o **navegador**:

```
Página em http://evil.com faz fetch para a API
  → API responde 200 com  Access-Control-Allow-Origin: http://localhost:3000
  → Navegador compara: "a página é evil.com, o servidor só autorizou localhost:3000"
  → Não bate → o navegador BLOQUEIA o JavaScript de ler a resposta
```

---

## 5. O limite do CORS (a lição mais importante)

> **CORS protege o usuário dentro do navegador. Não protege o servidor.**

| Quem faz a requisição | CORS impede? |
|---|---|
| JavaScript numa página `evil.com` no navegador | ✅ Sim, não consegue ler a resposta |
| `curl`, Postman, script em Node, outro servidor | ❌ Não, ignoram CORS |

Ou seja, CORS **não é autenticação**. Qualquer cliente fora do navegador chega na rota. Por isso a proteção real de `/tasks`, `/sessions` e `/settings` vem de:

- **Sessão válida** (`auth.middleware.ts` com `auth.api.getSession`), retornando 401 sem sessão
- **Ownership**: o `userId` vem da sessão, nunca do corpo; recurso de outro usuário retorna 404
- **Rate limit**, já ativo no `app.ts`

CORS é uma camada a mais, não a principal.

### Um detalhe: a requisição "chega", mas a leitura é bloqueada

Mesmo bloqueada no navegador, a requisição **foi enviada e processada** pelo servidor. Para métodos que alteram dados (`POST`, `DELETE`), isso importa: o CORS impede de *ler* a resposta, não de *disparar* a ação. Por isso o cookie usa `sameSite=strict` (previsto no `CLAUDE.md`), que impede o navegador de anexar o cookie em requisições vindas de outros sites, bloqueando ataques de **CSRF**.

---

## 6. Alternativa que não adotamos

Dá para fazer o servidor **recusar** origens não permitidas, trocando a string por uma função:

```ts
origin: (origin, cb) => {
  if (!origin || origin === env.CLIENT_ORIGIN) cb(null, true);
  else cb(new Error("Origem não permitida"), false);
}
```

Mudaria o comportamento (respostas de erro para origens estranhas). Não foi feito porque não foi pedido, e a proteção do navegador mais a sessão já cobrem o caso. É uma opção para considerar na Fase 6, no endurecimento para produção.

---

## 7. Armadilhas comuns de CORS

- **Erro de CORS no console do navegador** quase sempre significa: origem do front-end diferente da configurada em `CLIENT_ORIGIN` (por exemplo `127.0.0.1:3000` em vez de `localhost:3000`, que são origens diferentes).
- **Cookie não é enviado:** faltou `credentials: "include"` no `fetch`, ou o servidor não tem `credentials: true`.
- **`*` com credenciais:** o navegador recusa.
- **Em produção**, `CLIENT_ORIGIN` precisa ser a URL HTTPS exata do front-end.
- CORS **não aparece** em testes via `curl` ou `app.inject`; só o navegador o aplica. Por isso o teste mostrou apenas os cabeçalhos, não o bloqueio.

---

## 8. Resumo

1. Extraímos o CORS para `src/config/cors.ts` sem mudar o comportamento.
2. CORS é uma regra do **navegador**, e o servidor só informa quem é permitido via cabeçalhos.
3. `credentials: true` mais origem exata são obrigatórios por causa do cookie de sessão do Better Auth.
4. A resposta com `localhost:3000` para uma origem `evil.com` é o comportamento esperado do plugin: quem barra é o navegador.
5. CORS não substitui autenticação. A segurança real das rotas vem de sessão, ownership e rate limit.
