# Testes de navegador (Playwright) do fe-components

Os testes e2e ficam em `e2e/` (`sg-autocomplete.spec.ts`, `sg-input-text.spec.ts`, `sg-default-value-tardio.spec.ts`) e cobrem o `SgInputText`, o `SgAutocomplete` e o `defaultValue` tardio de todos os inputs (tres specs). Eles **nao entram no `pnpm test`** e **nao rodam em nenhum workflow (CI/CD)**: sao caros e rodam local, sob demanda (por exemplo antes de mexer nesses componentes ou de publicar uma mudanca neles).

## Como rodar

Na pasta `packages/seedgrid-fe-components`:

```
pnpm test:e2e                          # Chromium, todas as specs
pnpm test:e2e e2e/sg-autocomplete.spec.ts --output=<pasta-de-resultados>
E2E_ALL=1 pnpm test:e2e                # inclui Firefox e WebKit (baixe os navegadores antes: pnpm exec playwright install)
```

- O Playwright sobe o showcase sozinho (`next dev --port 3245`, `apps/showcase`) e reaproveita um servidor ja ligado nessa porta fora do CI. A porta **3245 e fixa**.
- **Nao rode duas specs em paralelo** (nem duas execucoes ao mesmo tempo): elas colidem na porta 3245 e na pasta `test-results` (ENOENT, EADDRINUSE). Rode uma por vez ou use `--output` diferente e espere a anterior terminar.
- O `next dev` compila sob demanda: a primeira execucao e lenta (cada spec leva minutos) e o servidor pode cair por carga; se cair, rode de novo.
- Relatorio HTML em `playwright-report/` (nao abre sozinho); `playwright-report/` e `test-results/` estao no `.gitignore`.

## `defaultValue` tardio (`sg-default-value-tardio.spec.ts`)

Prova no navegador real (Chromium; `E2E_ALL=1` inclui Firefox e WebKit) a regra do P243.F4 (D15 e D17): o `defaultValue` (ou `defaultChecked`/`defaultValueHtml`) preenche o campo **sempre**, chegue ele na montagem ou **depois** dela; nao sobrescreve o que o usuario ja mudou; nunca dispara `onChange`; e fica desligado quando `value`/`register`/`control` mandam.

**Campos cobertos:** `SgInputText` e os herdeiros (TextArea, Email, Password, TextSearch, CPF, CNPJ, CPFCNPJ, Phone, PostalCode, Date, BirthDate), DateTime, Number, Currency, OTP, Slider, StepperInput, Autocomplete, ToggleSwitch, FileUpload e o `SgTextEditor` com o tiptap real (o jsdom nao cobre).

**Fixture (`apps/showcase/src/app/e2e-fixtures/default-value-tardio/`):** `page.tsx` (server component, `force-dynamic`) devolve **404 em producao** (`notFound()` quando `NODE_ENV=production` e `E2E_FIXTURES` diferente de `1`); `Fixture.tsx` e a tela. Fora da navegacao e sem exemplo publico. Cada componente tem os botoes `<chave>-arrive` (chega o default A), `<chave>-change` (muda para B), `<chave>-clear` (volta a sem default), `<chave>-remount` (key nova) e o contador `<chave>-count` de `onChange`. Query:

| Chave | Efeito |
|---|---|
| `mode=imediato\|tardio\|auto` | A ja na 1a render; sem default ate o botao `arrive`; sem default na 1a render e A entregue por um efeito logo apos a montagem |
| `delay=<ms>` | atraso do modo `auto` |
| `swap=1` | troca A e B de todos os componentes (discriminante, ver abaixo) |
| `initial=empty` | o pai ja passa a chave na 1a render, mas VAZIA (`""`, `false`, `[]`), como o formulario que inicia vazio e carrega o valor depois |
| `only=<chaves>` | mostra so esses componentes |

**Cenarios (por componente, nas tres variantes: base, `swap=1`, `initial=empty`):**

- `a` imediato; `b1` tardio com o campo vazio; `b2` A -> B com o campo intocado; `b3` montado com A e o pai muda para B; `g` **ordem** com campo intocado: chega A, muda B, o default **some** (campo limpa), volta A. Em todos o `onChange` fica em 0.
- So na variante base: `c1` chegou A, o usuario digita/escolhe/limpa (X) e o pai muda/remove/devolve o default: nao sobrescreve; `c2` o usuario digita **antes** do default tardio: o default nao sobrescreve (na variante `initial=empty` so este `c2`); `e` reabrir 3 vezes com o default logo apos a montagem; `e2` default 600 ms depois; `f` remontar.
- Editor (`SgTextEditor`): default antes e depois de o tiptap existir; "Carregar HTML" conta como edicao; tres historias ordenadas (digita antes do default; intocado acompanha chega/muda/some/volta; chegou A, o usuario edita, o campo tocado ignora).
- **Guarda de console:** todo teste falha em `console.error`, `console.warn` ou `pageerror` (React inclusive). Ignora so: o aviso de cookie do GA `_ga_4DSCTMD8MV` (pre-existente no Firefox), os avisos de HMR/Fast Refresh do `next dev` e o aviso do Firefox "localhost classified as a bounce tracker" (ruido do navegador em `localhost`, nao do componente). O script do GA e respondido vazio pela propria spec, sem rede.
- **Discriminante:** o interruptor tem "vazio" = `false`, entao o teste tardio so distingue "chegou" de "ignorou" com o valor certo; por isso a variante `swap=1`. Prova por mutacao (em copia descartavel do `dist/`, restaurada depois): (1) `useLateDefault` sem o `apply` derruba os cenarios do interruptor (`b1`/`b2`/`b3`/`g`/`c1`/`e`/`e2`/`f`, nas tres variantes); (2) `SgInputText` que congela o `defaultValue` da 1a render (o defeito "so aceita default imediato") derruba `b1`/`b2`/`b3`/`g` de `SgInputText` e dos herdeiros (CPF testado). Nos campos de texto o navegador ja atualiza sozinho o valor de um `<input>` nunca editado, por isso so a mutacao no componente os discrimina.

**Rodar** (uma execucao por vez; porta 3245 fixa; o showcase consome o `dist/` do pacote e das libs: rode `pnpm exec turbo build --filter='showcase^...'` na raiz depois de mexer no `src/` ou trocar de branch):

```
pnpm exec playwright test e2e/sg-default-value-tardio.spec.ts --output=<pasta>
E2E_ALL=1 pnpm exec playwright test e2e/sg-default-value-tardio.spec.ts --output=<pasta>   # + firefox e webkit
```

O que a guarda ignora esta no bullet "Guarda de console". A fixture e **so local**: nao entra no `pnpm test` nem em workflow (D10).

**Limites do e2e:**
- `b1`/`b2` nao discriminam `SgInputText` e `SgInputDate`: o navegador segue o atributo `defaultValue` de um `<input>` nao editado. Quem discrimina nesses campos sao `c1`/`c2` (e a mutacao no componente).
- "Desligado quando `value`/`register`/`control` mandam" nao e coberto por este e2e: e coberto pelos testes de DOM (jsdom) do pacote.
