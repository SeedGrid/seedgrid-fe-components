import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import React from "react";
import { setupDomHarness, flushDom, dispatchInput, dispatchFocus, dispatchBlur } from "./dom-harness.mjs";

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

test("SgAutocomplete so com defaultValue via inputProps mostra o valor", async () => {
  assert.equal(await valueOf(React.createElement(SgAutocomplete, { ...base, inputProps: { defaultValue: "Inicial" } })), "Inicial");
});

test("SgAutocomplete com value e defaultValue: value vence", async () => {
  assert.equal(await valueOf(React.createElement(SgAutocomplete, { ...base, value: "Controlado", onChange: () => {}, inputProps: { defaultValue: "Inicial" } })), "Controlado");
});

test("SgAutocomplete com Controller/RHF: valor do formulario vence o defaultValue", async () => {
  const { useForm } = require("react-hook-form");
  function Form() {
    const { control } = useForm({ defaultValues: { campo: "DoForm" } });
    return React.createElement(SgAutocomplete, { ...base, name: "campo", control, inputProps: { defaultValue: "Inicial" } });
  }
  assert.equal(await valueOf(React.createElement(Form)), "DoForm");
});

test("SgAutocomplete defaultValue + onChange: editar o campo funciona", async () => {
  const harness = setupDomHarness();
  const errors = [];
  const originalError = console.error;
  console.error = (...a) => { errors.push(a.map(String).join(" ")); };
  try {
    const seen = [];
    await harness.render(React.createElement(SgAutocomplete, { ...base, onChange: (v) => seen.push(v), inputProps: { defaultValue: "Inicial" } }));
    await flushDom();
    const input = harness.document.querySelector("input#campo");
    assert.equal(input.value, "Inicial");
    await dispatchInput(input, "Novo");
    await flushDom();
    assert.equal(harness.document.querySelector("input#campo").value, "Novo");
    assert.equal(errors.filter((e) => /both a value and defaultValue|both value and defaultValue/i.test(e)).length, 0);
  } finally {
    console.error = originalError;
    harness.restore();
  }
});

test("SgAutocomplete: value que muda depois do mount vence o defaultValue", async () => {
  const harness = setupDomHarness();
  try {
    const api = {};
    function Host() {
      const [v, setV] = React.useState(undefined);
      api.setV = setV;
      return React.createElement(SgAutocomplete, { ...base, value: v, onChange: () => {}, inputProps: { defaultValue: "Inicial" } });
    }
    await harness.render(React.createElement(Host));
    await flushDom();
    assert.equal(harness.document.querySelector("input#campo").value, "Inicial");
    const { act } = require("react");
    await act(async () => { api.setV("Depois"); });
    await flushDom();
    assert.equal(harness.document.querySelector("input#campo").value, "Depois");
  } finally {
    harness.restore();
  }
});

test("SgAutocomplete com RHF: reset() limpa o campo e o defaultValue nao volta", async () => {
  const { useForm } = require("react-hook-form");
  const harness = setupDomHarness();
  try {
    const api = {};
    function Form() {
      const { control, reset } = useForm({ defaultValues: { campo: "DoForm" } });
      api.reset = reset;
      return React.createElement(SgAutocomplete, { ...base, name: "campo", control, allowCustomValue: true, inputProps: { defaultValue: "Inicial" } });
    }
    await harness.render(React.createElement(Form));
    await flushDom();
    const input = harness.document.querySelector("input#campo");
    assert.equal(input.value, "DoForm");
    await dispatchInput(input, "Digitado");
    await flushDom();
    assert.equal(harness.document.querySelector("input#campo").value, "Digitado");
    await dispatchBlur(harness.document.querySelector("input#campo")); // reset vem de um botao: o campo ja perdeu o foco
    const { act } = require("react");
    await act(async () => { api.reset({ campo: "" }); });
    await flushDom();
    assert.equal(harness.document.querySelector("input#campo").value, "");
  } finally {
    harness.restore();
  }
});

test("SgAutocomplete defaultValue, sem edicao, !allowCustomValue: primeiro blur nao limpa o texto", async () => {
  const harness = setupDomHarness();
  try {
    const seen = [];
    await harness.render(React.createElement(SgAutocomplete, { ...base, onChange: (v) => seen.push(v), inputProps: { defaultValue: "Inicial" } }));
    await flushDom();
    const input = harness.document.querySelector("input#campo");
    await dispatchFocus(input);
    await dispatchBlur(input);
    await flushDom();
    assert.equal(harness.document.querySelector("input#campo").value, "Inicial");
    assert.deepEqual(seen, []);
  } finally {
    harness.restore();
  }
});

// P243.F2.T2 - QA: required (blur sem edicao) com e sem defaultValue, sem RHF.
async function blurWithoutEdit(inputProps, onChange) {
  const harness = setupDomHarness();
  try {
    await harness.render(React.createElement(SgAutocomplete, { ...base, required: true, requiredMessage: "Obrigatorio!", onChange, inputProps }));
    await flushDom();
    const input = harness.document.querySelector("input#campo");
    await dispatchFocus(input);
    await dispatchBlur(input);
    await flushDom();
    return { text: harness.document.body.textContent ?? "", value: harness.document.querySelector("input#campo").value };
  } finally {
    harness.restore();
  }
}

test("SgAutocomplete required sem defaultValue: blur sem edicao mostra o erro de obrigatorio", async () => {
  const r = await blurWithoutEdit(undefined, () => {});
  assert.match(r.text, /Obrigatorio!/);
  assert.equal(r.value, "");
});

test("SgAutocomplete required com defaultValue: blur sem edicao nao mostra erro, mantem o texto e nao dispara onChange com vazio", async () => {
  const seen = [];
  const r = await blurWithoutEdit({ defaultValue: "Inicial" }, (v) => seen.push(v));
  assert.doesNotMatch(r.text, /Obrigatorio!/);
  assert.equal(r.value, "Inicial");
  assert.deepEqual(seen, []);
});

test("SgAutocomplete defaultValue, sem allowCustomValue: editar e dar blur reverte para o defaultValue", async () => {
  const harness = setupDomHarness();
  try {
    await harness.render(React.createElement(SgAutocomplete, { ...base, onChange: () => {}, inputProps: { defaultValue: "Inicial" } }));
    await flushDom();
    const input = harness.document.querySelector("input#campo");
    await dispatchFocus(input);
    await dispatchInput(input, "Outro");
    await flushDom();
    assert.equal(harness.document.querySelector("input#campo").value, "Outro");
    await dispatchBlur(harness.document.querySelector("input#campo"));
    await flushDom();
    assert.equal(harness.document.querySelector("input#campo").value, "Inicial");
  } finally {
    harness.restore();
  }
});
