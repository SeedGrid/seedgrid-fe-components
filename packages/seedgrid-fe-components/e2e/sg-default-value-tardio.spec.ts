import { test as base, expect, type Locator, type Page } from "@playwright/test";

// P243.F4.T11 (D15, D17): `defaultValue` que chega DEPOIS da montagem, em todos os inputs, no navegador real.
// Pagina-fixture: apps/showcase/src/app/e2e-fixtures/default-value-tardio/page.tsx (um controle por componente simula o pai
// entregando o default tardio). Por componente: (a) default imediato; (b1) tardio com campo vazio; (b2) A -> B com campo
// intocado (b3: ja montado com A); (c1/c2) depois de o usuario digitar/escolher/limpar o pai muda o default e NAO sobrescreve; (d) onChange nao
// dispara por causa do default; (e) reabrir/recarregar a tela preenche SEMPRE (3 vezes, e com atraso); (f) remontar (key nova).
// O SgTextEditor roda com o tiptap REAL (o jsdom nao cobre): default antes e depois de o editor existir; "Carregar HTML" e edicao.
// Fora do `pnpm test` e de qualquer workflow (D10): roda so local (`pnpm test:e2e e2e/sg-default-value-tardio.spec.ts`).

const URL = "/e2e-fixtures/default-value-tardio";

// Console limpo em todo teste (mesma fixture das outras specs).
const test = base.extend<{ consoleProblems: string[] }>({
  consoleProblems: [
    async ({ page }, use) => {
      const problems: string[] = [];
      page.on("console", (msg) => {
        if (msg.type() === "error" || msg.type() === "warning") problems.push(`console.${msg.type()}: ${msg.text()}`);
      });
      page.on("pageerror", (err) => problems.push(`pageerror: ${err.message}`));
      await use(problems);
      expect(problems, "console.error / console.warn / pageerror").toEqual([]);
    },
    { auto: true }
  ]
});
test.setTimeout(90_000);

type Touch = {
  name: string;
  run: (page: Page, key: string) => Promise<void>;
  /** false: o toque nao dispara o onChange do componente (ex.: Carregar HTML do editor chama onLoad). */
  emits?: boolean;
  /** true: so faz sentido com o campo ja preenchido (o X nao existe em campo vazio). */
  needsValue?: boolean;
};
type Case = {
  key: string;
  title: string;
  /** Texto exibido com o default A (imediato/tardio) e com o B. */
  A: string;
  B: string;
  /** Le o estado exibido pelo componente (o que o usuario ve). */
  read?: (page: Page, key: string) => Promise<string>;
  touches: Touch[];
};

const field = (page: Page, key: string): Locator => page.getByTestId(`field-${key}`);
const input = (page: Page, key: string): Locator => field(page, key).locator(`#f-${key}`);
const count = (page: Page, key: string): Locator => page.getByTestId(`${key}-count`);

async function open(page: Page, key: string, mode: "imediato" | "tardio" | "auto", extra = "") {
  await page.goto(`${URL}?mode=${mode}&only=${key}${extra}`);
  await expect(page.getByTestId("fixture")).toHaveAttribute("data-hydrated", "true");
  await expect(page.getByTestId(`row-${key}`)).toBeVisible();
}

const readInput = (page: Page, key: string) => input(page, key).inputValue();
const press = (page: Page, key: string, name: "arrive" | "change" | "clear" | "remount") =>
  page.getByTestId(`${key}-${name}`).click();

// Deixa o React aplicar (ou NAO aplicar) o default novo antes de uma checagem negativa.
async function settle(page: Page) {
  await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  await page.waitForTimeout(150);
}

const fill = (value: string): Touch["run"] => async (page, key) => {
  const el = input(page, key);
  await el.click();
  await el.fill(value);
};
const typed = (value: string): Touch => ({ name: `digita "${value}"`, run: fill(value) });
const clearX: Touch = {
  name: "limpa com o X",
  needsValue: true,
  run: async (page, key) => {
    const x = field(page, key).getByRole("button", { name: /Limpar|Clear/ });
    await x.click();
    await expect(input(page, key)).toHaveValue("");
  }
};

const CASES: Case[] = [
  { key: "text", title: "SgInputText", A: "Alfa", B: "Beta", touches: [typed("Gama"), clearX] },
  { key: "textarea", title: "SgInputTextArea", A: "Alfa", B: "Beta", touches: [typed("Gama")] },
  { key: "email", title: "SgInputEmail", A: "a@x.com", B: "b@x.com", touches: [typed("c@x.com"), clearX] },
  { key: "password", title: "SgInputPassword", A: "senha1", B: "senha2", touches: [typed("senha3"), clearX] },
  { key: "textsearch", title: "SgInputTextSearch", A: "busca1", B: "busca2", touches: [typed("busca3"), clearX] },
  { key: "cpf", title: "SgInputCPF", A: "529.982.247-25", B: "111.444.777-35", touches: [typed("12345678909"), clearX] },
  { key: "cnpj", title: "SgInputCNPJ", A: "11.222.333/0001-81", B: "11.444.777/0001-61", touches: [typed("12345678000195"), clearX] },
  { key: "cpfcnpj", title: "SgInputCPFCNPJ", A: "529.982.247-25", B: "111.444.777-35", touches: [typed("12345678909"), clearX] },
  { key: "phone", title: "SgInputPhone", A: "(11) 98765-4321", B: "(21) 98765-4321", touches: [typed("31999998888"), clearX] },
  { key: "postalcode", title: "SgInputPostalCode", A: "01001-000", B: "20040-020", touches: [typed("30130010"), clearX] },
  { key: "date", title: "SgInputDate", A: "2024-05-10", B: "2025-06-11", touches: [typed("2026-07-12")] },
  { key: "birthdate", title: "SgInputBirthDate", A: "1990-05-10", B: "1991-06-11", touches: [typed("1992-07-12")] },
  { key: "datetime", title: "SgInputDateTime", A: "2024-05-10T08:30", B: "2025-06-11T09:45", touches: [typed("2026-07-12T10:00")] },
  {
    key: "number", title: "SgInputNumber", A: "90,00", B: "45,00",
    touches: [{ name: "digita 7 (teclado)", run: async (page, key) => { await input(page, key).click(); await page.keyboard.press("7"); } }]
  },
  {
    key: "currency", title: "SgInputCurrency", A: "90,00", B: "45,00",
    touches: [{ name: "digita 7 (teclado)", run: async (page, key) => { await input(page, key).click(); await page.keyboard.press("7"); } }]
  },
  {
    key: "otp", title: "SgInputOTP", A: "1234", B: "5678",
    read: async (page) => {
      const slots = field(page, "otp").locator("input[id^='f-otp-slot-']");
      return (await slots.evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value))).join("");
    },
    touches: [{ name: "digita 9 no 1o campo", run: async (page) => { await page.locator("#f-otp-slot-0").fill("9"); } }]
  },
  { key: "slider", title: "SgSlider", A: "20", B: "70", touches: [typed("55")] },
  { key: "stepper", title: "SgStepperInput", A: "20", B: "70", touches: [typed("55")] },
  {
    key: "autocomplete", title: "SgAutocomplete", A: "Alfa", B: "Beta",
    touches: [
      typed("Gamma"),
      {
        name: "escolhe a opcao Gama",
        run: async (page, key) => {
          const el = input(page, key);
          await el.click();
          await el.fill("Gam");
          await page.getByRole("option", { name: "Gama" }).click();
          await expect(el).toHaveValue("Gama");
        }
      },
      clearX
    ]
  },
  {
    key: "toggle", title: "SgToggleSwitch (defaultChecked)", A: "true", B: "false",
    read: async (page, key) => String(await input(page, key).isChecked()),
    touches: [{ name: "clica no interruptor", run: async (page, key) => { await input(page, key).click({ force: true }); } }]
  },
  {
    key: "fileupload", title: "SgFileUpload", A: "a.pdf", B: "b.pdf",
    read: async (page, key) => {
      const text = (await field(page, key).locator("[data-sg^='sg-file-item-']").allTextContents()).join("|");
      return (text.match(/[\w.-]+\.pdf/g) ?? []).join("|");
    },
    touches: [{
      name: "anexa digitado.pdf",
      run: async (page, key) => {
        await field(page, key).locator("input[type=file]").setInputFiles({ name: "digitado.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\n") });
        await expect(field(page, key).locator("[data-sg^='sg-file-item-']")).toContainText("digitado.pdf");
      }
    }]
  },
  {
    key: "texteditor", title: "SgTextEditor (tiptap real)", A: "Alfa", B: "Beta",
    read: async (page, key) => ((await field(page, key).locator(".ProseMirror").textContent()) ?? "").trim(),
    touches: [
      { name: "digita no editor", run: async (page, key) => { await field(page, key).locator(".ProseMirror").click(); await page.keyboard.type("digitado"); } },
      {
        name: "Carregar HTML (conta como edicao)",
        emits: false,
        run: async (page, key) => {
          await field(page, key).locator("input[type=file]").setInputFiles({
            name: "carregado.html",
            mimeType: "text/html",
            buffer: Buffer.from("<html><head></head><body><p>Carregado</p></body></html>")
          });
          await expect(field(page, key).locator(".ProseMirror")).toContainText("Carregado");
        }
      }
    ]
  }
];

const readOf = (c: Case, page: Page) => (c.read ?? readInput)(page, c.key);
const expectRead = (c: Case, page: Page, expected: string, timeout = 5_000) =>
  expect.poll(() => readOf(c, page), { timeout, message: `${c.title}: leitura do campo` }).toBe(expected);

// Sequencia de defaults que o pai entrega depois do toque: B, "sem default", A. Cada um e distinto do anterior, para que
// qualquer reaplicacao apareca (no interruptor, o ultimo valor desfaz o clique do usuario).
async function lateChanges(page: Page, key: string) {
  await press(page, key, "change");
  await settle(page);
  await press(page, key, "clear");
  await settle(page);
  await press(page, key, "arrive");
  await settle(page);
}

for (const c of CASES) {
  test.describe(c.title, () => {
    test("a: defaultValue imediato aparece", async ({ page }) => {
      await open(page, c.key, "imediato");
      await expectRead(c, page, c.A);
      await expect(count(page, c.key)).toHaveText("0");
    });

    test("b1: defaultValue tardio com o campo vazio aparece, sem onChange", async ({ page }) => {
      await open(page, c.key, "tardio");
      expect(await readOf(c, page), "antes de chegar o default o campo nao mostra A").not.toBe(c.A);
      await press(page, c.key, "arrive");
      await expectRead(c, page, c.A);
      await expect(count(page, c.key)).toHaveText("0");
    });

    test("b2: defaultValue que muda (A -> B) com o campo intocado aparece, sem onChange", async ({ page }) => {
      await open(page, c.key, "tardio");
      await press(page, c.key, "arrive");
      await expectRead(c, page, c.A);
      await press(page, c.key, "change");
      await expectRead(c, page, c.B);
      await expect(count(page, c.key)).toHaveText("0");
    });

    test("b3: montado COM o default A, o pai muda para B com o campo intocado: aparece", async ({ page }) => {
      await open(page, c.key, "imediato");
      await expectRead(c, page, c.A);
      await press(page, c.key, "change");
      await expectRead(c, page, c.B);
      await expect(count(page, c.key)).toHaveText("0");
    });

    for (const touch of c.touches) {
      test(`c1: chegou A, usuario ${touch.name}, o pai muda o default: NAO sobrescreve`, async ({ page }) => {
        await open(page, c.key, "tardio");
        await press(page, c.key, "arrive");
        await expectRead(c, page, c.A);
        await touch.run(page, c.key);
        const touched = await readOf(c, page);
        expect(touched, "o toque do usuario tem de mudar o campo").not.toBe(c.A);
        if (touch.emits !== false) await expect(count(page, c.key), "o toque do usuario dispara onChange").not.toHaveText("0");
        await lateChanges(page, c.key);
        expect(await readOf(c, page)).toBe(touched);
      });

      if (!touch.needsValue) test(`c2: campo vazio, usuario ${touch.name}, depois chega o default: NAO sobrescreve`, async ({ page }) => {
        await open(page, c.key, "tardio");
        await touch.run(page, c.key);
        const touched = await readOf(c, page);
        const countAfterTouch = await count(page, c.key).textContent();
        await press(page, c.key, "arrive");
        await settle(page);
        expect(await readOf(c, page), "chegou A depois do toque").toBe(touched);
        await lateChanges(page, c.key);
        expect(await readOf(c, page)).toBe(touched);
        await expect(count(page, c.key), "o default tardio nao dispara onChange").toHaveText(countAfterTouch ?? "");
      });
    }

    test("e: reabrir a tela preenche SEMPRE (3 recargas, default entregue logo apos a montagem)", async ({ page }) => {
      await open(page, c.key, "auto");
      for (let i = 1; i <= 3; i++) {
        await expectRead(c, page, c.A);
        await expect(count(page, c.key)).toHaveText("0");
        if (i < 3) {
          await page.reload();
          await expect(page.getByTestId("fixture")).toHaveAttribute("data-hydrated", "true");
        }
      }
    });

    test("e2: reabrir com o default chegando 600 ms depois da montagem", async ({ page }) => {
      await open(page, c.key, "auto", "&delay=600");
      await expectRead(c, page, c.A);
      await expect(count(page, c.key)).toHaveText("0");
    });

    test("f: remontar (key nova) com o default ja entregue preenche", async ({ page }) => {
      await open(page, c.key, "tardio");
      await press(page, c.key, "arrive");
      await expectRead(c, page, c.A);
      await press(page, c.key, "remount");
      await expectRead(c, page, c.A);
      await press(page, c.key, "change");
      await expectRead(c, page, c.B);
    });
  });
}

// SgTextEditor com o tiptap real: o ponto que o jsdom nao cobre (o editor so existe depois da montagem).
test.describe("SgTextEditor: default antes e depois de o editor existir", () => {
  test("o default chega antes de o editor existir (logo apos a montagem, 3 recargas)", async ({ page }) => {
    await page.goto(`${URL}?mode=auto&only=texteditor`);
    for (let i = 1; i <= 3; i++) {
      await expect(field(page, "texteditor").locator(".ProseMirror")).toContainText("Alfa");
      if (i < 3) await page.reload();
    }
  });

  test("o default chega depois de o editor existir e muda de novo", async ({ page }) => {
    await open(page, "texteditor", "tardio");
    const editor = field(page, "texteditor").locator(".ProseMirror");
    await expect(editor).toBeVisible();
    expect(((await editor.textContent()) ?? "").trim()).toBe("");
    await press(page, "texteditor", "arrive");
    await expect(editor).toHaveText("Alfa");
    await press(page, "texteditor", "change");
    await expect(editor).toHaveText("Beta");
    await expect(count(page, "texteditor")).toHaveText("0");
  });

  test("Carregar HTML conta como edicao: o default tardio nao o sobrescreve", async ({ page }) => {
    await open(page, "texteditor", "tardio");
    await expect(field(page, "texteditor").locator(".ProseMirror")).toBeVisible();
    await field(page, "texteditor").locator("input[type=file]").setInputFiles({
      name: "carregado.html",
      mimeType: "text/html",
      buffer: Buffer.from("<html><head></head><body><p>Carregado</p></body></html>")
    });
    await expect(field(page, "texteditor").locator(".ProseMirror")).toHaveText("Carregado");
    await press(page, "texteditor", "arrive");
    await settle(page);
    await expect(field(page, "texteditor").locator(".ProseMirror")).toHaveText("Carregado");
  });
});
