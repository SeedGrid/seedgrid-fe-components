import { test, expect } from "@playwright/test";

test("showcase do SgAutocomplete abre com o título", async ({ page }) => {
  await page.goto("/components/sg-autocomplete");
  await expect(page.getByRole("heading", { name: "SgAutocomplete" }).first()).toBeVisible();
});
