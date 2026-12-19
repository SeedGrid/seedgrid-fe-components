import { test as base, expect } from "@playwright/test";

// P243.F3.T3: SgInputText e herdeiros no navegador real, sobre o showcase.
const TEXT = "/components/sg-input-text";

// Console limpo em todo teste: falha em console.error, console.warn e pageerror (mesma fixture da sg-autocomplete.spec.ts).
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

test.describe("SgInputText", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(TEXT);
    await expect(page.getByRole("heading", { name: "SgInputText" }).first()).toBeVisible();
  });

  test("rótulo flutuante: vazio fica dentro do campo, com valor sobe e continua ligado ao input", async ({ page }) => {
    const input = page.locator("input#sg-input-text-label-float");
    await input.scrollIntoViewIfNeeded();
    const label = page.locator("label[for='sg-input-text-label-float']").first();
    await expect(label).toBeVisible();
    await expect(label).toHaveText(/Flutuante/);
    await expect(page.getByRole("textbox", { name: "Flutuante" })).toBeVisible();
    const empty = await label.boundingBox();
    await input.fill("abc");
    await expect(input).toHaveValue("abc");
    await expect(label).toBeVisible();
    await expect.poll(async () => (await label.boundingBox())!.y).toBeLessThan(empty!.y);
    // sem foco (blur) o rótulo segue acima: isola valor de foco
    await input.blur();
    await expect(input).not.toBeFocused();
    await expect.poll(async () => (await label.boundingBox())!.y).toBeLessThan(empty!.y);
    await expect(page.getByRole("textbox", { name: "Flutuante" })).toHaveValue("abc");
  });

  test("erro acessível: erro externo liga aria-invalid e aria-describedby a uma mensagem visível", async ({ page }) => {
    const input = page.locator("input#demo-error");
    await input.scrollIntoViewIfNeeded();
    await expect(input).toHaveAttribute("aria-invalid", "true");
    const describedBy = await input.getAttribute("aria-describedby");
    expect(describedBy).toBeTruthy();
    for (const id of describedBy!.split(/\s+/)) {
      const msg = page.locator(`[id="${id}"]`);
      await expect(msg).toHaveCount(1);
    }
    const errorId = describedBy!.split(/\s+/).find((id) => id.endsWith("-error"));
    expect(errorId).toBe("demo-error-error");
    await expect(page.locator(`[id="${errorId}"]`)).toBeVisible();
    await expect(page.locator(`[id="${errorId}"]`)).not.toHaveText("");
  });

  test("erro acessível: campo obrigatório vazio fica inválido ao sair e válido ao digitar", async ({ page }) => {
    const input = page.locator("input#demo-events");
    await input.scrollIntoViewIfNeeded();
    await expect(input).not.toHaveAttribute("aria-invalid", "true");
    await input.focus();
    await input.blur();
    await expect(input).toHaveAttribute("aria-invalid", "true");
    const id = (await input.getAttribute("aria-describedby"))!.split(/\s+/).find((i) => i.endsWith("-error"))!;
    await expect(page.locator(`[id="${id}"]`)).toBeVisible();
    await input.fill("ok");
    await input.blur();
    await expect(input).not.toHaveAttribute("aria-invalid", "true");
  });

  test("foco: focar e sair registra onEnter/onExit no log e fill registra onChange (fill + blur, sem Enter)", async ({ page }) => {
    const input = page.locator("input#demo-events");
    await input.scrollIntoViewIfNeeded();
    const container = input.locator("xpath=ancestor::div[contains(concat(' ',normalize-space(@class),' '),' w-80 ')][1]");
    await input.focus();
    await expect(input).toBeFocused();
    await expect(container.getByText("onEnter (focus)").first()).toBeVisible();
    await input.fill("x");
    await expect(container.getByText(/onChange: "x"/).first()).toBeVisible();
    await input.blur();
    await expect(input).not.toBeFocused();
    await expect(container.getByText("onExit (blur)").first()).toBeVisible();
  });

  test("defaultValue: valor inicial vindo do formulário aparece no input", async ({ page }) => {
    const input = page.locator("input#demo-controlled");
    await input.scrollIntoViewIfNeeded();
    await expect(input).toHaveValue("Texto inicial");
    await input.fill("outro valor");
    await expect(input).toHaveValue("outro valor");
  });

  test("foco nativo chega ao input; o onFocus do usuário via inputProps é coberto em tests/autocomplete-open-on-focus-dom.test.mjs:79 e :94", async ({ page }) => {
    await page.evaluate(() => {
      const el = document.getElementById("demo-basic") as HTMLInputElement | null;
      (window as unknown as { __focused: number }).__focused = 0;
      el?.addEventListener("focus", () => ((window as unknown as { __focused: number }).__focused += 1));
    });
    await page.locator("input#demo-basic").focus();
    await expect(page.locator("input#demo-basic")).toBeFocused();
    expect(await page.evaluate(() => (window as unknown as { __focused: number }).__focused)).toBe(1);
  });

  test("árvore de acessibilidade do campo com erro", async ({ page }) => {
    const input = page.locator("input#demo-error");
    await input.scrollIntoViewIfNeeded();
    await expect(input).toMatchAriaSnapshot('- textbox "Com erro externo" [invalid]');
  });
});

test.describe("herdeiros: máscara e árvore de acessibilidade", () => {
  test("SgInputCPF aplica máscara ao digitar e expõe textbox nomeado", async ({ page }) => {
    await page.goto("/components/sg-input-cpf");
    const input = page.locator("input#demo-basic");
    await expect(input).toBeVisible();
    await input.click();
    await input.pressSequentially("12345678909");
    await expect(input).toHaveValue("123.456.789-09");
    await expect(input).not.toHaveAttribute("aria-invalid", "true");
    await input.fill("");
    await input.pressSequentially("111");
    await expect(input).toHaveValue("111");
    await expect(page.getByRole("textbox", { name: /CPF/i }).first()).toBeVisible();
  });

  test("SgInputCPF inválido fica aria-invalid com mensagem ligada", async ({ page }) => {
    await page.goto("/components/sg-input-cpf");
    const input = page.locator("input#demo-basic");
    await input.click();
    await input.pressSequentially("11111111111");
    await input.blur();
    await expect(input).toHaveAttribute("aria-invalid", "true");
    const ids = (await input.getAttribute("aria-describedby"))!.split(/\s+/);
    const err = ids.find((i) => i.endsWith("-error"))!;
    await expect(page.locator(`[id="${err}"]`)).toBeVisible();
  });

  for (const [slug, sample, name] of [
    ["sg-input-email", "a@b.com", "Email"],
    ["sg-input-phone", "11987654321", "Telefone"],
    ["sg-input-postal-code", "01310100", "CEP (Brasil)"],
  ] as const) {
    test(`fumaça ${slug}: textbox na árvore de acessibilidade, aceita digitação`, async ({ page }) => {
      await page.goto(`/components/${slug}`);
      const input = page.locator("input#demo-basic").first();
      await expect(input).toBeVisible();
      await expect(input).toMatchAriaSnapshot(`- textbox "${name}"`);
      await input.click();
      await input.pressSequentially(sample);
      await expect(input).not.toHaveValue("");
    });
  }
});
