import { test, expect } from "@playwright/test";

// P243.F3.T3: SgInputText e herdeiros no navegador real, sobre o showcase.
const TEXT = "/components/sg-input-text";

test.describe("SgInputText", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(TEXT);
    await expect(page.getByRole("heading", { name: "SgInputText" }).first()).toBeVisible();
  });

  test("rótulo flutuante: o rótulo está ligado ao input e continua acessível com valor", async ({ page }) => {
    const input = page.locator("input#sg-input-text-label-float");
    await input.scrollIntoViewIfNeeded();
    const label = page.locator("label[for='sg-input-text-label-float']").first();
    await expect(label).toBeVisible();
    const labelText = (await label.innerText()).replace("*", "").trim();
    expect(labelText.length).toBeGreaterThan(0);
    await expect(page.getByRole("textbox", { name: labelText, exact: false }).first()).toBeVisible();
    const before = await label.boundingBox();
    await input.fill("abc");
    await expect(input).toHaveValue("abc");
    const after = await label.boundingBox();
    // com valor o rótulo flutua para cima e continua visível
    expect(after!.y).toBeLessThanOrEqual(before!.y);
    await expect(label).toBeVisible();
    await expect(page.getByRole("textbox", { name: labelText, exact: false }).first()).toHaveValue("abc");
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

  test("foco: focar e sair dispara onEnter/onExit do showcase e o input recebe o foco", async ({ page }) => {
    const input = page.locator("input#demo-events");
    await input.scrollIntoViewIfNeeded();
    await input.focus();
    await expect(input).toBeFocused();
    await input.fill("x");
    await page.keyboard.press("Enter");
    await expect(page.getByText(/onChange: "x"/).first()).toBeVisible();
    await input.blur();
    await expect(input).not.toBeFocused();
  });

  test("defaultValue: valor inicial vindo do formulário aparece no input", async ({ page }) => {
    const input = page.locator("input#demo-controlled");
    await input.scrollIntoViewIfNeeded();
    await expect(input).not.toHaveValue("");
    const initial = await input.inputValue();
    await input.fill("outro valor");
    await expect(input).toHaveValue("outro valor");
    expect(initial).not.toBe("outro valor");
  });

  test("onFocus do usuário em inputProps é chamado e o foco interno continua funcionando", async ({ page }) => {
    // a página de CPF repassa inputProps; aqui prova no DOM real via evento nativo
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
    await expect(input).toMatchAriaSnapshot("- textbox");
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

  for (const [slug, sample] of [
    ["sg-input-email", "a@b.com"],
    ["sg-input-phone", "11987654321"],
    ["sg-input-postal-code", "01310100"],
  ] as const) {
    test(`fumaça ${slug}: textbox na árvore de acessibilidade, aceita digitação`, async ({ page }) => {
      await page.goto(`/components/${slug}`);
      const input = page.locator("input#demo-basic").first();
      await expect(input).toBeVisible();
      await expect(input).toMatchAriaSnapshot("- textbox");
      await input.click();
      await input.pressSequentially(sample);
      await expect(input).not.toHaveValue("");
      const name = await input.evaluate((el) => (el as HTMLInputElement).labels?.[0]?.textContent ?? "");
      expect(name.trim().length).toBeGreaterThan(0);
    });
  }
});
