import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import React from "react";
import { setupDomHarness, flushDom } from "./dom-harness.mjs";

// P243.F1.T2 - hipotese R3: campo vazio com defaultValue. Causa (a confirmar pela saida): o SgAutocompleteBase
// sempre repassa inputProps.value = inputValue ("" quando nao ha value) ao SgInputText
// (src/inputs/SgAutocomplete.tsx:720), e o React ignora defaultValue em input controlado.
const require = createRequire(import.meta.url);
const Module = require("node:module");
const originalLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === "@tiptap/extension-text-style") {
    return { extend() { return { configure() { return this; } }; } };
  }
  return originalLoad.call(this, request, parent, isMain);
};
const { SgAutocomplete, SgInputText } = require("../dist/sandbox.cjs");
Module._load = originalLoad;

async function valueOf(element) {
  const harness = setupDomHarness();
  try {
    await harness.render(element);
    await flushDom();
    return harness.document.querySelector("input#campo").value;
  } finally {
    harness.restore();
  }
}

const base = { id: "campo", label: "Campo", source: () => [], minLengthForSearch: 1, delay: 0, cacheEnabled: false };

test("SgInputText sozinho respeita inputProps.defaultValue (controle)", async () => {
  assert.equal(await valueOf(React.createElement(SgInputText, { id: "campo", label: "Campo", inputProps: { defaultValue: "Inicial" } })), "Inicial");
});

test("SgAutocomplete so com defaultValue via inputProps mostra o valor", { todo: "R3 (P243): value=\"\" controlado de SgAutocomplete.tsx:720 vence o defaultValue" }, async () => {
  assert.equal(await valueOf(React.createElement(SgAutocomplete, { ...base, inputProps: { defaultValue: "Inicial" } })), "Inicial");
});

test("SgAutocomplete com value e defaultValue: value vence", async () => {
  assert.equal(await valueOf(React.createElement(SgAutocomplete, { ...base, value: "Controlado", onChange: () => {}, inputProps: { defaultValue: "Inicial" } })), "Controlado");
});
