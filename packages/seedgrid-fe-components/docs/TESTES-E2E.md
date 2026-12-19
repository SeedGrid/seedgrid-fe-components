# Testes de navegador (Playwright) do fe-components

Os testes e2e ficam em `e2e/` (`sg-autocomplete.spec.ts`, `sg-input-text.spec.ts`) e cobrem so o `SgInputText` e o `SgAutocomplete`. Eles **nao entram no `pnpm test`** e **nao rodam em nenhum workflow (CI/CD)**: sao caros e rodam local, sob demanda (por exemplo antes de mexer nesses dois componentes ou de publicar uma mudanca neles).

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
