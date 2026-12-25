import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import React from "react";
import { act } from "react";
import { setupDomHarness, flushDom, dispatchInput, dispatchFocus, dispatchBlur } from "./dom-harness.mjs";

// P243.F4.T32: `<SgAutocomplete defaultValue="x" />` (prop direta, mesmo nome do Flutter) tem a mesma semantica de
// `inputProps.defaultValue`: texto inicial, tardio enquanto intocado, nunca sobrescreve o digitado, nunca dispara onChange.
// O `defaultValue` direto vence o de `inputProps`; `value` e `control` mandam.
const require = createRequire(import.meta.url);
const Module = require("node:module");
const originalLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === "@tiptap/extension-text-style") {
    return { extend() { return { configure() { return this; } }; } };
  }
  return originalLoad.call(this, request, parent, isMain);
};
const { SgAutocomplete } = require("../dist/sandbox.cjs");
Module._load = originalLoad;

const base = { id: "campo", label: "Campo", source: () => [], minLengthForSearch: 1, delay: 0, cacheEnabled: false };
const val = (h) => h.document.querySelector("input#campo").value;

async function withHost(initial, fn) {
  const harness = setupDomHarness();
  try {
    const api = {};
    function Host() {
      const [p, setP] = React.useState(initial);
      api.setP = setP;
      return React.createElement(SgAutocomplete, { ...base, ...p });
    }
    await harness.render(React.createElement(Host));
    await flushDom();
    await fn(harness, async (next) => { await act(async () => { api.setP(next); }); await flushDom(); });
  } finally {
    harness.restore();
  }
}

// O React emite o aviso "both value and defaultValue" uma vez por processo (cada arquivo de teste roda em processo
// proprio): por isso este teste vem PRIMEIRO. Ele fica vermelho se o `defaultValue` direto vazar para o <input>.
test("defaultValue direto nao vaza para o <input> (sem aviso 'both value and defaultValue')", async () => {
  const errors = [];
  const originalError = console.error;
  console.error = (...a) => { errors.push(a.map(String).join(" ")); };
  try {
    await withHost({ defaultValue: "Direto" }, async (h) => assert.equal(val(h), "Direto"));
    await withHost({ defaultValue: "Direto", inputProps: { defaultValue: "ViaInputProps" } }, async (h) => assert.equal(val(h), "Direto"));
  } finally {
    console.error = originalError;
  }
  assert.deepEqual(errors.filter((e) => /both a value and defaultValue|both value and defaultValue/i.test(e)), []);
});

test("defaultValue direto aparece no primeiro render", async () => {
  await withHost({ defaultValue: "Inicial" }, async (h) => assert.equal(val(h), "Inicial"));
});

test("defaultValue direto numerico vira texto", async () => {
  await withHost({ defaultValue: 42 }, async (h) => assert.equal(val(h), "42"));
});

test("defaultValue direto que chega tardio preenche o campo intocado, sem onChange", async () => {
  const seen = [];
  await withHost({ onChange: (v) => seen.push(v) }, async (h, set) => {
    assert.equal(val(h), "");
    await set({ onChange: (v) => seen.push(v), defaultValue: "Tardio" });
    assert.equal(val(h), "Tardio");
    assert.deepEqual(seen, []);
  });
});

test("defaultValue direto tardio nao sobrescreve o que o usuario digitou", async () => {
  await withHost({ allowCustomValue: true }, async (h, set) => {
    const input = h.document.querySelector("input#campo");
    await dispatchFocus(input);
    await dispatchInput(input, "Digitado");
    await flushDom();
    await set({ allowCustomValue: true, defaultValue: "Tardio" });
    assert.equal(val(h), "Digitado");
  });
});

test("defaultValue direto vence inputProps.defaultValue", async () => {
  await withHost({ defaultValue: "Direto", inputProps: { defaultValue: "ViaInputProps" } }, async (h) => assert.equal(val(h), "Direto"));
});

test("inputProps.defaultValue continua funcionando sozinho", async () => {
  await withHost({ inputProps: { defaultValue: "ViaInputProps" } }, async (h) => assert.equal(val(h), "ViaInputProps"));
});

test("defaultValue direto vale como valor aceito: primeiro onExit sem edicao nao limpa nem chama onChange", async () => {
  const seen = [];
  await withHost({ defaultValue: "Inicial", onChange: (v) => seen.push(v) }, async (h) => {
    const input = h.document.querySelector("input#campo");
    await dispatchFocus(input);
    await dispatchBlur(input);
    await flushDom();
    assert.equal(val(h), "Inicial");
    assert.deepEqual(seen, []);
  });
});

test("value controlado vence o defaultValue direto", async () => {
  await withHost({ value: "Controlado", onChange: () => {}, defaultValue: "Direto" }, async (h) => assert.equal(val(h), "Controlado"));
});

test("control/Controller: o valor do formulario vence o defaultValue direto", async () => {
  const { useForm } = require("react-hook-form");
  const harness = setupDomHarness();
  try {
    function Form() {
      const { control } = useForm({ defaultValues: { campo: "DoForm" } });
      return React.createElement(SgAutocomplete, { ...base, name: "campo", control, defaultValue: "Direto" });
    }
    await harness.render(React.createElement(Form));
    await flushDom();
    assert.equal(val(harness), "DoForm");
  } finally {
    harness.restore();
  }
});
