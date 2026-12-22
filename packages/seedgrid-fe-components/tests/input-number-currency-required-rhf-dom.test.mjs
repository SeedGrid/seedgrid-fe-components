import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import React from "react";
import { setupDomHarness, flushDom } from "./dom-harness.mjs";

// P243.F4.T28 (D20), defeito achado na F4.T29: com RHF (register e control), `required` so vira regra do
// formulario quando `emptyValueIsNull`. Sem ele o vazio vale 0 (valido): required so marca (asterisco e
// aria-required), sem erro e sem bloquear o envio. Com `emptyValueIsNull`, vazio bloqueia e o 0 passa.
const require = createRequire(import.meta.url);
const Module = require("node:module");
const originalLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === "@tiptap/extension-text-style") {
    return { extend() { return { configure() { return this; } }; } };
  }
  return originalLoad.call(this, request, parent, isMain);
};
const S = require("../dist/sandbox.cjs");
const { useForm } = require("react-hook-form");
const { act } = require("react");
Module._load = originalLoad;

const h = React.createElement;
const fields = [
  ["SgInputNumber", { decimals: 2 }],
  ["SgInputCurrency", { currency: "BRL", locale: "pt-BR", showCurrencySymbol: false }]
];

async function mountForm(name, extra, mode, props, defaultValues, fn) {
  const api = { valid: 0 };
  function Form() {
    const form = useForm({ defaultValues });
    api.form = form;
    void form.formState.errors; // assina o formState para o proxy refletir os erros
    const link = mode === "control" ? { control: form.control } : { register: form.register, error: form.formState.errors.v?.message };
    return h(
      "form",
      { id: "f", onSubmit: form.handleSubmit(() => { api.valid += 1; }) },
      h(S[name], { id: "x", label: "Campo", ...extra, name: "v", ...link, ...props }),
      h("button", { type: "submit", id: "go" }, "ok")
    );
  }
  const harness = setupDomHarness();
  try {
    await harness.render(h(S.SgComponentsI18nProvider, { locale: "pt-BR" }, h(Form)));
    await flushDom();
    await fn(harness, api);
  } finally {
    harness.restore();
  }
}

const submit = async (harness) => {
  await act(async () => {
    harness.document.querySelector("#f").dispatchEvent(new globalThis.Event("submit", { bubbles: true, cancelable: true }));
  });
  await flushDom();
};
const errorOf = (harness) => harness.document.querySelector("#x-error")?.textContent ?? null;
const errorKeys = (api) => Object.keys(api.form.formState.errors);

for (const [name, extra] of fields) {
  for (const mode of ["register", "control"]) {
    const tag = `${name} (${mode})`;

    test(`${tag}: required SEM emptyValueIsNull, intocado e sem default, envia sem erro`, async () => {
      await mountForm(name, extra, mode, { required: true }, undefined, async (harness, api) => {
        const el = harness.document.querySelector("input#x");
        assert.equal(el.getAttribute("aria-required"), "true");
        await submit(harness);
        assert.equal(api.valid, 1, "handleSubmit chamou onValid");
        assert.deepEqual(errorKeys(api), []);
        assert.equal(errorOf(harness), null);
      });
    });

    test(`${tag}: required SEM emptyValueIsNull, setValue('')/setValue(null)/reset(null) + trigger sem erro`, async () => {
      await mountForm(name, extra, mode, { required: true, requiredMessage: "Obrig" }, { v: 5 }, async (harness, api) => {
        for (const step of [
          () => api.form.setValue("v", ""),
          () => api.form.setValue("v", null),
          () => api.form.reset({ v: null })
        ]) {
          await act(async () => { step(); await api.form.trigger("v"); });
          await flushDom();
          assert.deepEqual(errorKeys(api), [], "sem erro no formulario");
          assert.equal(errorOf(harness), null, "sem erro na tela");
        }
        await submit(harness);
        assert.equal(api.valid, 1);
      });
    });

    test(`${tag}: required COM emptyValueIsNull, vazio bloqueia (mensagem padrao e requiredMessage)`, async () => {
      await mountForm(name, extra, mode, { required: true, emptyValueIsNull: true }, { v: null }, async (harness, api) => {
        await submit(harness);
        assert.equal(api.valid, 0, "envio bloqueado");
        assert.deepEqual(errorKeys(api), ["v"]);
        assert.equal(errorOf(harness), "Campo obrigatório.");
      });
      await mountForm(name, extra, mode, { required: true, emptyValueIsNull: true, requiredMessage: "Informe" }, { v: null }, async (harness, api) => {
        await submit(harness);
        assert.equal(api.valid, 0);
        assert.equal(errorOf(harness), "Informe");
      });
    });

    test(`${tag}: required COM emptyValueIsNull, valor 0 passa`, async () => {
      await mountForm(name, extra, mode, { required: true, emptyValueIsNull: true }, { v: 0 }, async (harness, api) => {
        await submit(harness);
        assert.equal(api.valid, 1);
        assert.deepEqual(errorKeys(api), []);
        assert.equal(errorOf(harness), null);
      });
    });
  }
}
