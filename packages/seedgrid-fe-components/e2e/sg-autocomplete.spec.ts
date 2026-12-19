import { test as base, expect, type Locator, type Page } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

// P243.F3.T2: testes de navegador do SgAutocomplete, um por exemplo do showcase em
// /components/sg-autocomplete. Cobre: abertura da lista com texto nas opcoes, console limpo
// (key unica, "Cannot update a component"), teclado (APG), openOnFocus, defaultValue,
// roles/aria e i18n (pt-BR completo + fumaca em en-US, es, fr, pt-PT).

const URL = "/components/sg-autocomplete";
const I18N_DIR = path.resolve(process.cwd(), "../../apps/showcase/src/i18n");

// ---------------------------------------------------------------- console limpo (fixture)
type Fixtures = { consoleProblems: string[] };

const test = base.extend<Fixtures>({
  consoleProblems: [
    async ({ page }, use) => {
      const problems: string[] = [];
      page.on("console", (msg) => {
        if (msg.type() === "error" || msg.type() === "warning") {
          problems.push(`console.${msg.type()}: ${msg.text()}`);
        }
      });
      page.on("pageerror", (err) => problems.push(`pageerror: ${err.message}`));
      await use(problems);
      // Falha o teste se o console sujou em qualquer momento (inclui aviso de key e setState em render).
      expect(problems, "console.error / console.warn / pageerror").toEqual([]);
    },
    { auto: true }
  ]
});

test.setTimeout(90_000);

// ---------------------------------------------------------------- helpers
async function openShowcase(page: Page) {
  await page.goto(URL);
  await expect(page.locator("#ac-basic")).toBeVisible();
}

// Centraliza o campo: o cabecalho fixo do showcase e o rotulo flutuante interceptam o clique perto da borda.
async function reveal(field: Locator) {
  await field.evaluate((el) => el.scrollIntoView({ block: "center" }));
}

const input = (page: Page, id: string): Locator => page.locator(`input#${id}`);
// A lista e um portal no body: so existe um listbox aberto por vez.
const listbox = (page: Page): Locator => page.getByRole("listbox");
const options = (page: Page): Locator => page.getByRole("option");

async function expectOpenWithText(page: Page, id: string) {
  await expect(input(page, id)).toHaveAttribute("aria-expanded", "true");
  await expect(listbox(page)).toBeVisible();
  await expect(options(page).first()).toBeVisible();
  // a lista pode re-renderizar (filtro apos o foco): confere de forma repetivel, sem corrida
  await expect
    .poll(async () => {
      const texts = await options(page).allTextContents();
      return texts.length > 0 && texts.every((text) => text.trim() !== "");
    }, { message: `opcao sem texto em ${id}` })
    .toBe(true);
}

async function expectClosed(page: Page, id: string) {
  await expect(input(page, id)).toHaveAttribute("aria-expanded", "false");
  await expect(listbox(page)).toHaveCount(0);
}

// O popup e o portal no body que contem o listbox (lista, estado carregando/vazio e rodape).
const popup = (page: Page): Locator => listbox(page).locator("xpath=ancestor::div[contains(@class,'shadow-lg')][1]");
// Regiao aria-live do componente (anuncia carregando/vazio).
const liveStatus = (page: Page, text: string | RegExp): Locator =>
  page.locator("span[role='status'][aria-live='polite']").filter({ hasText: text });

function readJson(file: string): Record<string, string> {
  return JSON.parse(fs.readFileSync(path.join(I18N_DIR, file), "utf8").replace(/^\uFEFF/, "")) as Record<string, string>;
}
// Textos do proprio componente (components.autocomplete.empty/loading), por idioma, lidos de src/i18n/<locale>.ts.
function componentTexts(locale: string): { empty: string; loading: string } {
  const src = fs.readFileSync(path.resolve(process.cwd(), `src/i18n/${locale}.ts`), "utf8");
  const pick = (key: string) => {
    const m = src.match(new RegExp(`"components\\.autocomplete\\.${key}":\\s*"((?:[^"\\\\]|\\\\.)*)"`));
    expect(m, `${key} em src/i18n/${locale}.ts`).toBeTruthy();
    return m![1];
  };
  return { empty: pick("empty"), loading: pick("loading") };
}

// ---------------------------------------------------------------- exemplos do showcase
type Example = {
  id: string;
  // como abre: digitar um texto, ou so focar (openOnFocus)
  open: { type: string } | { focus: true };
  // enter limpa o campo (clearOnSelect)?
  clearsOnSelect?: boolean;
};

const EXAMPLES: Example[] = [
  { id: "ac-basic", open: { type: "a" } },
  { id: "ac-custom", open: { type: "al" } },
  { id: "ac-grouped", open: { type: "al" } },
  { id: "ac-grouped-arrows", open: { type: "al" } },
  { id: "ac-dropdown", open: { focus: true } },
  { id: "ac-footer", open: { type: "al" } },
  { id: "ac-min", open: { type: "bra" } },
  { id: "ac-same-prefix", open: { type: "Pra" } },
  { id: "ac-open-on-focus", open: { focus: true } },
  { id: "ac-radius", open: { type: "a" } },
  { id: "ac-async", open: { type: "cu" } },
  { id: "ac-free", open: { type: "al" } },
  { id: "ac-add", open: { type: "it" }, clearsOnSelect: true },
  { id: "ac-limit", open: { type: "ri" } },
  { id: "ac-default-value", open: { type: "cu" } },
  { id: "fruit", open: { type: "an" } }
  // ac-playground (17a instancia, na secao Playground): fica FORA desta lista de proposito. Ele nao existe no DOM da
  // pagina: o SgPlayground o monta num iframe sandbox (about:blank) que, no servidor de teste, permanece vazio
  // (sem #ac-playground em 15 s). O mesmo SgAutocomplete e coberto pelas 16 instancias reais acima; o teste
  // "playground" abaixo so confere a secao e o iframe, sem fingir cobertura do campo.
];

async function openExample(page: Page, example: Example) {
  const field = input(page, example.id);
  await reveal(field);
  if ("focus" in example.open) {
    await field.focus();
  } else {
    await field.fill(example.open.type);
  }
}

// ---------------------------------------------------------------- (a)(b)(c)(f) por exemplo
for (const example of EXAMPLES) {
  test.describe(`exemplo ${example.id}`, () => {
    test("abre a lista com opcoes de texto nao vazio e roles corretos", async ({ page }) => {
      await openShowcase(page);
      await openExample(page, example);
      await expectOpenWithText(page, example.id);

      // (f) combobox -> listbox -> option
      await expect(input(page, example.id)).toHaveAttribute("role", "combobox");
      await expect(input(page, example.id)).toHaveAttribute("aria-autocomplete", "list");
      const listboxId = await listbox(page).getAttribute("id");
      expect(listboxId).toBeTruthy();
      await expect(input(page, example.id)).toHaveAttribute("aria-controls", listboxId!);
      // o listbox tem nome acessivel
      await expect(listbox(page)).toHaveAccessibleName(/\S/);
      // ids das opcoes sao unicos (aviso de key e id duplicado andam juntos)
      const ids = await options(page).evaluateAll((els) => els.map((el) => el.id));
      expect(new Set(ids).size).toBe(ids.length);
      for (const id of ids) expect(id).not.toBe("");
    });

    test("teclado: seta move o aria-activedescendant, Enter escolhe e fecha, Esc fecha", async ({ page }) => {
      await openShowcase(page);
      await openExample(page, example);
      await expectOpenWithText(page, example.id);

      const field = input(page, example.id);
      const firstOption = options(page).first();
      const firstId = await firstOption.getAttribute("id");
      const firstText = ((await firstOption.textContent()) ?? "").trim();
      await expect(firstOption).not.toHaveAttribute("aria-disabled", "true");

      // seta para baixo destaca a primeira opcao habilitada
      await field.press("ArrowDown");
      await expect(field).toHaveAttribute("aria-activedescendant", firstId!);
      await expect(firstOption).toHaveAttribute("aria-selected", "true");

      // Enter escolhe e fecha
      await field.press("Enter");
      await expectClosed(page, example.id);
      if (example.clearsOnSelect) {
        await expect(field).toHaveValue("");
      } else {
        const value = await field.inputValue();
        expect(value.trim()).not.toBe("");
        // o campo recebe o texto da opcao (renderItem do ac-custom prefixa o codigo do pais)
        expect(firstText.includes(value) || value.includes(firstText)).toBe(true);
      }

      // Esc fecha uma lista reaberta
      await openExample(page, example);
      if ("focus" in example.open) {
        // ja esta focado: reabre com seta para baixo
        await field.press("ArrowDown");
      }
      await expectOpenWithText(page, example.id);
      await field.press("Escape");
      await expectClosed(page, example.id);
    });
  });
}

// ---------------------------------------------------------------- casos especificos
test.describe("ac-same-prefix: opcao desabilitada Prazo", () => {
  test("as setas pulam Prazo, que nunca vira activedescendant nem selecionado", async ({ page }) => {
    await openShowcase(page);
    const field = input(page, "ac-same-prefix");
    await reveal(field);
    await field.fill("Pra");
    await expect(options(page)).toHaveCount(8);

    const prazo = page.getByRole("option", { name: "Prazo" });
    await expect(prazo).toHaveAttribute("aria-disabled", "true");
    const prazoId = (await prazo.getAttribute("id"))!;

    // aria snapshot: a opcao desabilitada continua na lista, marcada como disabled
    await expect(listbox(page)).toMatchAriaSnapshot(`
      - listbox:
        - option "Praia"
        - option "Prado"
        - option "Prata"
        - option "Prato"
        - option "Prazo" [disabled]
        - option "Prancha"
        - option "Pragmático"
        - option "Pranto"
    `);

    // Praia -> Prado -> Prata -> Prato -> (pula Prazo) -> Prancha -> Pragmático -> Pranto
    const expected = ["Praia", "Prado", "Prata", "Prato", "Prancha", "Pragmático", "Pranto"];
    for (const label of expected) {
      await field.press("ArrowDown");
      const active = await field.getAttribute("aria-activedescendant");
      expect(active, `activedescendant em ${label}`).not.toBe(prazoId);
      await expect(page.getByRole("option", { name: label, exact: true })).toHaveAttribute("aria-selected", "true");
      await expect(prazo).toHaveAttribute("aria-selected", "false");
      await expect(field).toHaveAttribute("aria-activedescendant", (await page.getByRole("option", { name: label, exact: true }).getAttribute("id"))!);
    }

    // sem circular: no fim, seta para baixo continua em Pranto
    await field.press("ArrowDown");
    await expect(page.getByRole("option", { name: "Pranto", exact: true })).toHaveAttribute("aria-selected", "true");

    // de volta para cima: pula Prazo de novo (Prancha <- Prato)
    for (const label of ["Pragmático", "Prancha", "Prato"]) {
      await field.press("ArrowUp");
      await expect(page.getByRole("option", { name: label, exact: true })).toHaveAttribute("aria-selected", "true");
      await expect(prazo).toHaveAttribute("aria-selected", "false");
    }

    // Enter escolhe Prato, nao Prazo
    await field.press("Enter");
    await expect(field).toHaveValue("Prato");
    await expectClosed(page, "ac-same-prefix");
  });

  test("clicar em Prazo (desabilitada) nao a seleciona", async ({ page }) => {
    await openShowcase(page);
    const field = input(page, "ac-same-prefix");
    await reveal(field);
    await field.fill("Pra");
    const prazo = page.getByRole("option", { name: "Prazo" });
    await expect(prazo).toBeVisible();
    await prazo.click({ force: true });
    // nada foi escolhido: o campo guarda o texto digitado, a lista segue aberta, Prazo segue sem aria-selected
    await expect(field).toHaveValue("Pra");
    await expect(field).toHaveAttribute("aria-expanded", "true");
    await expect(prazo).toHaveAttribute("aria-selected", "false");
    await expect(prazo).toHaveAttribute("aria-disabled", "true");
    // e Enter sem destaque nao escolhe Prazo
    await field.press("Enter");
    await expect(field).not.toHaveValue("Prazo");
  });
});

test.describe("openOnFocus", () => {
  test("focar o ac-open-on-focus abre a lista com o catalogo", async ({ page }) => {
    await openShowcase(page);
    const field = input(page, "ac-open-on-focus");
    await expectClosed(page, "ac-open-on-focus");
    await field.focus();
    await expectOpenWithText(page, "ac-open-on-focus");
    expect(await options(page).count()).toBeGreaterThan(1);
  });

  test("sair do campo (Tab) fecha a lista", async ({ page }) => {
    await openShowcase(page);
    const field = input(page, "ac-open-on-focus");
    await field.focus();
    await expectOpenWithText(page, "ac-open-on-focus");
    await field.press("Tab");
    await expect(listbox(page)).toHaveCount(0);
  });

  test("sem openOnFocus (ac-basic) focar nao abre", async ({ page }) => {
    await openShowcase(page);
    await input(page, "ac-basic").focus();
    await expectClosed(page, "ac-basic");
  });
});

test.describe("defaultValue (ac-default-value)", () => {
  test("nasce com Curitiba e o primeiro blur sem edicao nao apaga", async ({ page }) => {
    await openShowcase(page);
    const field = input(page, "ac-default-value");
    await expect(field).toHaveValue("Curitiba");

    await field.focus();
    await field.blur();
    await expect(field).toHaveValue("Curitiba");

    // outro ciclo de foco/blur tambem preserva
    await field.focus();
    await page.locator("body").click({ position: { x: 5, y: 5 } });
    await expect(field).toHaveValue("Curitiba");
  });

  test("editar substitui o valor inicial e a busca usa o texto novo", async ({ page }) => {
    await openShowcase(page);
    const field = input(page, "ac-default-value");
    await reveal(field);
    await field.fill("Cu");
    await expect(page.getByRole("option", { name: "Cuiabá" })).toBeVisible();
    await field.press("ArrowDown");
    await field.press("ArrowDown");
    await field.press("Enter");
    await expect(field).toHaveValue("Cuiabá");
  });
});

test.describe("texto solto e limites", () => {
  test("ac-async: mostra o estado carregando (texto e status) e depois as cidades como texto", async ({ page }) => {
    await openShowcase(page);
    const loadingText = readJson("pt-BR.json")["showcase.component.autocomplete.labels.loadingCities"];
    const field = input(page, "ac-async");
    await reveal(field);
    await field.fill("cu");
    // a fonte demora 600 ms: antes das cidades, o popup mostra o texto de carregando e a regiao aria-live o anuncia
    await expect(popup(page)).toContainText(loadingText);
    await expect(liveStatus(page, loadingText)).toHaveCount(1);
    await expect(options(page)).toHaveCount(0);
    // depois: so as cidades, e o carregando some
    await expect(options(page)).toHaveText(["Curitiba", "Cuiabá"]);
    await expect(popup(page)).not.toContainText(loadingText);
    await expect(liveStatus(page, loadingText)).toHaveCount(0);
  });

  test("ac-free: valor livre sobrevive ao Enter e ao blur", async ({ page }) => {
    await openShowcase(page);
    const field = input(page, "ac-free");
    await reveal(field);
    await field.fill("Zeta");
    await field.press("Enter");
    await field.blur();
    await expect(field).toHaveValue("Zeta");
  });

  test("ac-add: clearOnSelect limpa o campo e as opcoes mostram Item A..C", async ({ page }) => {
    await openShowcase(page);
    const field = input(page, "ac-add");
    await reveal(field);
    await field.fill("item");
    await expect(options(page)).toHaveText(["Item A", "Item B", "Item C"]);
    await field.press("ArrowDown");
    await field.press("ArrowDown");
    await field.press("Enter");
    await expect(field).toHaveValue("");
  });

  test("ac-limit: maxResult=2 mostra so 2 opcoes", async ({ page }) => {
    await openShowcase(page);
    const field = input(page, "ac-limit");
    await reveal(field);
    await field.fill("rio");
    await expect(options(page)).toHaveCount(2);
    await expect(listbox(page)).toMatchAriaSnapshot(`
      - listbox:
        - option "Rio Branco"
        - option "Rio Claro"
    `);
  });

  test("ac-min: abaixo de 3 letras nao busca, com 3 abre", async ({ page }) => {
    await openShowcase(page);
    const field = input(page, "ac-min");
    await reveal(field);
    await field.fill("br");
    // espera o estado (campo preenchido, sem lista aberta) antes de afirmar que nao ha opcoes
    await expect(field).toHaveValue("br");
    await expect.poll(async () => options(page).count(), { timeout: 3000 }).toBe(0);
    await expect(field).toHaveAttribute("aria-expanded", "false");
    await field.fill("bra");
    await expectOpenWithText(page, "ac-min");
    await expect(options(page)).toHaveText(["Brazil"]);
  });

  test("ac-footer: o rodape do componente aparece no popup, com a consulta e sem a lista vazia", async ({ page }) => {
    await openShowcase(page);
    const messages = readJson("pt-BR.json");
    const field = input(page, "ac-footer");
    await reveal(field);
    await field.fill("an");
    await expectOpenWithText(page, "ac-footer");
    // o rodape e o botao DENTRO do popup que contem o listbox (renderFooter(query, hasResults))
    const withResults = messages["showcase.component.autocomplete.actions.addQuery"].replace("{query}", "an");
    await expect(popup(page).getByRole("button", { name: withResults, exact: true })).toBeVisible();
    // o botao nao esta dentro do listbox (listbox so tem option/group)
    await expect(listbox(page).getByRole("button")).toHaveCount(0);
    // sem resultado o rodape muda para o texto "novo"
    await field.fill("zzzzzz");
    await expect(options(page)).toHaveCount(0);
    await expect(popup(page).getByRole("button", { name: messages["showcase.component.autocomplete.actions.addNew"], exact: true })).toBeVisible();
  });

  test("ac-grouped: grupos com role=group e nome acessivel", async ({ page }) => {
    await openShowcase(page);
    const field = input(page, "ac-grouped");
    await reveal(field);
    await field.fill("al");
    await expectOpenWithText(page, "ac-grouped");
    const groups = listbox(page).getByRole("group");
    expect(await groups.count()).toBeGreaterThan(1);
    await expect(groups.first()).toHaveAccessibleName(/\S/);
  });

  test("ac-grouped-arrows: as setas seguem a ordem exibida (por grupo)", async ({ page }) => {
    await openShowcase(page);
    const field = input(page, "ac-grouped-arrows");
    await reveal(field);
    await field.fill("");
    await field.press("ArrowDown");
    await expectOpenWithText(page, "ac-grouped-arrows");
    // grupo A (Afghanistan, Albania) antes do B (Brazil, Bolivia), mesmo com o array intercalado
    await expect(options(page)).toHaveText(["Afghanistan", "Albania", "Brazil", "Bolivia"]);
    const seen: string[] = [];
    const activeText = async () => {
      const activeId = (await field.getAttribute("aria-activedescendant"))!;
      return ((await page.locator(`[id="${activeId}"]`).textContent()) ?? "").trim();
    };
    // a seta que abriu a lista ja destacou a primeira opcao exibida
    seen.push(await activeText());
    for (let i = 0; i < 3; i += 1) {
      await field.press("ArrowDown");
      seen.push(await activeText());
    }
    expect(seen).toEqual(["Afghanistan", "Albania", "Brazil", "Bolivia"]);
  });

  test("ac-dropdown e ac-radius: botao de abrir lista funciona", async ({ page }) => {
    await openShowcase(page);
    for (const id of ["ac-dropdown", "ac-radius"]) {
      const wrapper = input(page, id).locator("xpath=ancestor::div[contains(@class,'relative')][1]");
      const button = wrapper.getByRole("button").last();
      await button.click();
      await expectOpenWithText(page, id);
      await input(page, id).press("Escape");
      await expectClosed(page, id);
    }
  });

  test("fruit: formulario obrigatorio envia o item escolhido", async ({ page }) => {
    await openShowcase(page);
    const field = input(page, "fruit");
    await reveal(field);
    await field.fill("ban");
    await expect(page.getByRole("option", { name: "Banana" })).toBeVisible();
    await field.press("ArrowDown");
    await field.press("Enter");
    await expect(field).toHaveValue("Banana");
    const form = field.locator("xpath=ancestor::form");
    await form.locator("button[type=submit]").click();
    await expect(form.locator("p")).toContainText("Banana");
  });
});

test.describe("playground (17a instancia)", () => {
  test("a secao do playground existe com o iframe sandbox; o campo dele nao esta no DOM da pagina", async ({ page }) => {
    await openShowcase(page);
    await expect(page.locator("iframe")).toHaveCount(1);
    await expect(page.locator("#ac-playground")).toHaveCount(0);
  });
});

// ---------------------------------------------------------------- (f) arvore de acessibilidade
test.describe("acessibilidade", () => {
  test("campo fechado e aberto expoem combobox/listbox/option coerentes", async ({ page }) => {
    await openShowcase(page);
    const combo = page.getByRole("combobox").first();
    await expect(combo).toBeVisible();
    await expect(combo).toHaveAttribute("aria-expanded", "false");
    await expect(combo).not.toHaveAttribute("aria-controls", /.+/);
    await expect(combo).not.toHaveAttribute("aria-activedescendant", /.+/);

    const field = input(page, "ac-basic");
    await reveal(field);
    await field.fill("bra");
    await expect(field).toHaveAttribute("aria-expanded", "true");
    await expect(listbox(page)).toMatchAriaSnapshot(`
      - listbox "País":
        - option "Brazil"
    `);
  });

  test("regiao de status (aria-live) existe e e polite", async ({ page }) => {
    await openShowcase(page);
    // cada SgAutocomplete tem a sua regiao: uma por instancia (16), todas polite e vazias com a lista fechada
    const regions = page.locator("span.sr-only[role='status']");
    await expect(regions).toHaveCount(16);
    for (const region of await regions.all()) {
      await expect(region).toHaveAttribute("aria-live", "polite");
      await expect(region).toHaveText("");
    }
  });
});

// ---------------------------------------------------------------- diagnostico isolado por causa (defeitos da F2)
// Teste SEM a fixture de console limpo (usa o `test` base): coleta so as mensagens das causas corrigidas na F2 e as
// afirma por causa, para o vermelho sobre o codigo antigo nao vir de ruido de ambiente (500, source map, HMR).
const rawTest = base;
rawTest.describe("diagnostico por causa (F2)", () => {
  rawTest.setTimeout(120_000);

  // abre cada exemplo (como nos testes por exemplo) e devolve o que coletou
  async function sweep(page: Page, only: RegExp) {
    const found: string[] = [];
    page.on("console", (msg) => {
      if ((msg.type() === "error" || msg.type() === "warning") && only.test(msg.text())) {
        found.push(`${msg.type()}: ${msg.text().slice(0, 160)}`);
      }
    });
    const emptyOptions: string[] = [];
    await openShowcase(page);
    for (const example of EXAMPLES) {
      await openExample(page, example);
      await expect(options(page).first()).toBeAttached();
      const texts = await options(page).allTextContents();
      texts.forEach((text, index) => {
        if (text.trim() === "") emptyOptions.push(`${example.id}#${index}`);
      });
      await input(page, example.id).press("Escape");
    }
    return { found, emptyOptions };
  }

  rawTest("causa 1: toda opcao de todo exemplo tem texto (item solto sem label)", async ({ page }) => {
    const { emptyOptions } = await sweep(page, /^$never/);
    expect(emptyOptions, "opcoes sem texto (exemplo#indice)").toEqual([]);
  });

  rawTest('causa 2: sem aviso de "key" unica em lista', async ({ page }) => {
    const { found } = await sweep(page, /key/i);
    expect(found, "avisos de key").toEqual([]);
  });

  rawTest('causa 3: sem "Cannot update a component while rendering a different component"', async ({ page }) => {
    const { found } = await sweep(page, /Cannot update a component/);
    expect(found, "avisos Cannot update").toEqual([]);
  });

  rawTest("causa 4: sem aviso de value e defaultValue juntos (defaultValue do SgAutocomplete)", async ({ page }) => {
    const { found } = await sweep(page, /both value and defaultValue/);
    expect(found, "avisos value+defaultValue").toEqual([]);
  });
});

// ---------------------------------------------------------------- (g) i18n
type LocaleCase = { locale: string; file: string };
const LOCALES: LocaleCase[] = [
  { locale: "pt-BR", file: "pt-BR.json" },
  { locale: "en-US", file: "en-US.json" },
  { locale: "es", file: "es.json" },
  { locale: "fr", file: "fr.json" },
  { locale: "pt-PT", file: "pt-PT.json" }
];

function loadMessages(file: string): Record<string, string> {
  const en = JSON.parse(fs.readFileSync(path.join(I18N_DIR, "en-US.json"), "utf8").replace(/^\uFEFF/, "")) as Record<string, string>;
  const own = JSON.parse(fs.readFileSync(path.join(I18N_DIR, file), "utf8").replace(/^\uFEFF/, "")) as Record<string, string>;
  return { ...en, ...own };
}

const SECTION_KEYS = [
  "basic", "custom", "grouped", "groupedArrows", "dropdown", "footer", "minLength", "samePrefix",
  "openOnFocus", "radius", "async", "freeValue", "maxResult", "defaultValue", "form", "playground"
];

async function chooseLocale(page: Page, locale: string) {
  await page.goto(URL);
  await expect(page.locator("#ac-basic")).toBeVisible();
  // o nome acessivel do botao e "<locale> (<nome do idioma atual>)"
  await page.getByRole("button", { name: new RegExp(`^${locale} \\(`) }).click();
  // o idioma fica salvo; recarrega a pagina no idioma escolhido
  await page.reload();
  await expect(page.locator("#ac-basic")).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", locale);
}

for (const { locale, file } of LOCALES) {
  const full = locale === "pt-BR";
  test.describe(`idioma ${locale}${full ? " (completo)" : " (fumaca)"}`, () => {
    test("titulos traduzidos, rotulos traduzidos e abre um exemplo", async ({ page }) => {
      const messages = loadMessages(file);
      await chooseLocale(page, locale);

      const keys = full ? SECTION_KEYS : ["basic", "samePrefix"];
      for (const key of keys) {
        const title = messages[`showcase.component.autocomplete.sections.${key}.title`];
        expect(title, `chave ${key} existe em ${file}`).toBeTruthy();
        await expect(page.getByRole("heading", { level: 2, name: title, exact: true }).first()).toBeAttached();
      }

      // nenhum id de i18n cru vazou na pagina
      const body = (await page.locator("main, body").first().innerText()) ?? "";
      expect(body).not.toContain("showcase.component.autocomplete.");
      expect(body).not.toContain("components.autocomplete.");

      // rotulo do campo traduzido
      const word = messages["showcase.component.autocomplete.labels.word"];
      await expect(page.locator("label[for='ac-same-prefix']")).toHaveText(new RegExp(`^${word}`));
      const country = messages["showcase.component.autocomplete.labels.country"];
      await expect(page.locator("label[for='ac-basic']")).toHaveText(new RegExp(`^${country}`));

      // abre um exemplo e as opcoes tem texto
      const field = input(page, "ac-basic");
      await field.fill("bra");
      await expectOpenWithText(page, "ac-basic");
    });

    test("textos do componente (vazio) e do exemplo (carregando) vem do idioma", async ({ page }) => {
      const messages = loadMessages(file);
      const { empty } = componentTexts(locale);
      const loadingCities = messages["showcase.component.autocomplete.labels.loadingCities"];
      expect(empty).not.toBe("");
      expect(loadingCities).toBeTruthy();
      await chooseLocale(page, locale);

      // vazio: texto do componente no idioma, no popup e na regiao aria-live
      const basic = input(page, "ac-basic");
      await reveal(basic);
      await basic.fill("zzzzzz");
      await expect(basic).toHaveAttribute("aria-expanded", "true");
      await expect(options(page)).toHaveCount(0);
      await expect(popup(page)).toContainText(empty);
      await expect(liveStatus(page, empty)).toHaveCount(1);
      await basic.fill("");
      await basic.press("Escape");

      // carregando: texto passado pelo exemplo ac-async (i18n do showcase), no idioma
      const cities = input(page, "ac-async");
      await reveal(cities);
      await cities.fill("cu");
      await expect(popup(page)).toContainText(loadingCities);
      await expect(liveStatus(page, loadingCities)).toHaveCount(1);
      await expect(options(page).first()).toBeVisible();
      await expect(popup(page)).not.toContainText(loadingCities);
    });
  });
}
