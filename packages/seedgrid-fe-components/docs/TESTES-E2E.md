# Testes de navegador (Playwright) do fe-components

Os testes e2e ficam em `e2e/` (`sg-autocomplete.spec.ts`, `sg-input-text.spec.ts`, `sg-default-value-tardio.spec.ts`) e cobrem o `SgInputText`, o `SgAutocomplete` e o `defaultValue` tardio de todos os inputs. Eles **nao entram no `pnpm test`** e **nao rodam em nenhum workflow (CI/CD)**: sao caros e rodam local, sob demanda (por exemplo antes de mexer nesses dois componentes ou de publicar uma mudanca neles).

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

Prova no navegador (Chromium; `E2E_ALL=1` inclui Firefox e WebKit) que o `defaultValue` (ou `defaultChecked`/`defaultValueHtml`) que chega **depois** da montagem preenche o campo, sem `onChange`, e que nao sobrescreve o que o usuario ja digitou (P243.F4.T10/T11, D15 e D17). Cobre `SgInputText` e os herdeiros (TextArea, Email, Password, TextSearch, CPF, CNPJ, CPFCNPJ, Phone, PostalCode, Date, BirthDate), DateTime, Number, Currency, OTP, Slider, StepperInput, Autocomplete, ToggleSwitch, FileUpload e o `SgTextEditor` com o tiptap real.

- **Fixture:** `apps/showcase/src/app/e2e-fixtures/default-value-tardio/page.tsx` (fora da navegacao; so o e2e usa). Cada componente tem botoes `<chave>-arrive` (chega o default A), `<chave>-change` (muda para B), `<chave>-clear`, `<chave>-remount` (key nova) e o contador `<chave>-count` de `onChange`. Query `?mode=imediato|tardio|auto`, `&delay=<ms>`, `&only=<chave>`.
- **Cenarios por componente:** imediato; tardio com campo vazio; A -> B com campo intocado; digitar/escolher/limpar (X) e depois o pai mudar o default (nao sobrescreve, nos dois pedidos: com A ja entregue e com o campo vazio); `onChange` nao dispara pelo default; reabrir (3 recargas, default entregue logo apos a montagem e 600 ms depois); remontar. No editor: default antes e depois de o tiptap existir e "Carregar HTML" conta como edicao. Todo teste falha se o console sujar (`console.error`/`warn`/`pageerror`).
- **Rodar:** `pnpm test:e2e e2e/sg-default-value-tardio.spec.ts --output=<pasta>`; uma spec por vez (porta 3245 fixa). O showcase consome o `dist/` do pacote: rode `pnpm run build` antes se mudou o `src/`.
