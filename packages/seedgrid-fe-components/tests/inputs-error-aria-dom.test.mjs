import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import React from "react";
import { setupDomHarness, flushDom, dispatchInput, dispatchFocus, dispatchBlur } from "./dom-harness.mjs";

// P210.F2.T0 - erro de validacao acessivel no SgInputText base e nos herdeiros:
// input com aria-invalid e aria-describedby apontando para o texto de erro, que tem id estavel e role="alert".
const require = createRequire(import.meta.url);
const Module = require("node:module");
const originalLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === "@tiptap/extension-text-style") {
    return { extend() { return { configure() { return this; } }; } };
  }
  return originalLoad.call(this, request, parent, isMain);
};
const { SgInputText, SgInputCPF, SgInputEmail } = require("../dist/sandbox.cjs");
Module._load = originalLoad;

function assertAccessibleError(document, id, expectedText) {
  const input = document.querySelector(`input#${id}`);
  assert.ok(input, "input renderizado");
  assert.equal(input.getAttribute("aria-invalid"), "true", "aria-invalid no input");
  const errors = document.querySelectorAll(`#${id}-error`);
  assert.equal(errors.length, 1, "um unico texto de erro com o id estavel");
  const error = errors[0];
  assert.equal(error.getAttribute("role"), "alert", "texto de erro com role=alert");
  if (expectedText) assert.match(error.textContent, expectedText);
  const describedBy = (input.getAttribute("aria-describedby") ?? "").split(/\s+/).filter(Boolean);
  assert.ok(describedBy.includes(`${id}-error`), "aria-describedby aponta para o texto de erro");
  assert.equal(new Set(describedBy).size, describedBy.length, "aria-describedby sem id repetido");
  return { input, error, describedBy };
}

test("SgInputText sem erro: sem aria-invalid, sem aria-describedby e sem texto de erro", async () => {
  const harness = setupDomHarness();
  try {
    await harness.render(React.createElement(SgInputText, { id: "nome", label: "Nome" }));
    await flushDom();
    const input = harness.document.querySelector("input#nome");
    assert.equal(input.getAttribute("aria-invalid"), null);
    assert.equal(input.getAttribute("aria-describedby"), null);
    assert.equal(harness.document.querySelector("#nome-error"), null);
  } finally {
    harness.restore();
  }
});

test("SgInputText com error externo: aria-invalid, aria-describedby e role=alert", async () => {
  const harness = setupDomHarness();
  try {
    await harness.render(React.createElement(SgInputText, { id: "nome", label: "Nome", error: "Campo obrigatorio" }));
    await flushDom();
    assertAccessibleError(harness.document, "nome", /Campo obrigatorio/);
  } finally {
    harness.restore();
  }
});

test("SgInputText com erro da validacao interna: liga o input ao texto de erro", async () => {
  const harness = setupDomHarness();
  try {
    await harness.render(
      React.createElement(SgInputText, { id: "nome", label: "Nome", minLength: 5, minLengthMessage: "Curto demais", validateOnBlur: false })
    );
    await flushDom();
    await dispatchInput(harness.document.querySelector("input#nome"), "ab");
    await flushDom();
    assertAccessibleError(harness.document, "nome", /Curto demais/);
  } finally {
    harness.restore();
  }
});

test("SgInputText combina o aria-describedby do consumidor com o do erro, sem sobrescrever", async () => {
  const harness = setupDomHarness();
  try {
    await harness.render(
      React.createElement(SgInputText, {
        id: "nome",
        label: "Nome",
        error: "Invalido",
        inputProps: { "aria-describedby": "dica-nome" }
      })
    );
    await flushDom();
    const { describedBy } = assertAccessibleError(harness.document, "nome", /Invalido/);
    assert.deepEqual(describedBy, ["dica-nome", "nome-error"]);
  } finally {
    harness.restore();
  }
});

test("SgInputText sem erro preserva o aria-describedby do consumidor", async () => {
  const harness = setupDomHarness();
  try {
    await harness.render(
      React.createElement(SgInputText, { id: "nome", label: "Nome", inputProps: { "aria-describedby": "dica-nome" } })
    );
    await flushDom();
    const input = harness.document.querySelector("input#nome");
    assert.equal(input.getAttribute("aria-describedby"), "dica-nome");
    assert.equal(input.getAttribute("aria-invalid"), null);
  } finally {
    harness.restore();
  }
});

test("SgInputText: corrigir o valor tira aria-invalid e o texto de erro", async () => {
  const harness = setupDomHarness();
  try {
    await harness.render(
      React.createElement(SgInputText, { id: "nome", label: "Nome", minLength: 3, validateOnBlur: false })
    );
    await flushDom();
    const input = harness.document.querySelector("input#nome");
    await dispatchInput(input, "a");
    await flushDom();
    assertAccessibleError(harness.document, "nome");
    await dispatchInput(input, "abcd");
    await flushDom();
    assert.equal(input.getAttribute("aria-invalid"), null);
    assert.equal(input.getAttribute("aria-describedby"), null);
    assert.equal(harness.document.querySelector("#nome-error"), null);
  } finally {
    harness.restore();
  }
});

test("SgInputCPF herda o erro acessivel do SgInputText", async () => {
  const harness = setupDomHarness();
  try {
    await harness.render(React.createElement(SgInputCPF, { id: "cpf", label: "CPF", lengthMessage: "CPF incompleto" }));
    await flushDom();
    const cpf = harness.document.querySelector("input#cpf");
    await dispatchFocus(cpf);
    await dispatchInput(cpf, "123");
    // P210.K: o erro novo do CPF aparece ao sair do campo (blur), nao a cada tecla.
    await dispatchBlur(cpf);
    await flushDom();
    assertAccessibleError(harness.document, "cpf", /CPF incompleto/);
  } finally {
    harness.restore();
  }
});

test("SgInputEmail herda o erro acessivel do SgInputText", async () => {
  const harness = setupDomHarness();
  try {
    await harness.render(React.createElement(SgInputEmail, { id: "email", label: "E-mail", invalidMessage: "E-mail invalido" }));
    await flushDom();
    const email = harness.document.querySelector("input#email");
    await dispatchInput(email, "abc");
    // P210.L: o erro novo do e-mail aparece ao sair do campo (blur), nao a cada tecla.
    await dispatchBlur(email);
    await flushDom();
    assertAccessibleError(harness.document, "email", /E-mail invalido/);
  } finally {
    harness.restore();
  }
});

test("demais herdeiros (CNPJ, CPFCNPJ, Phone, PostalCode) ligam o erro ao input sem duplicar atributos", async () => {
  const { SgInputCNPJ, SgInputCPFCNPJ, SgInputPhone, SgInputPostalCode } = require("../dist/sandbox.cjs");
  const cases = [
    [SgInputCNPJ, "cnpj", "123"],
    [SgInputCPFCNPJ, "doc", "123"],
    [SgInputPhone, "fone", "12"],
    [SgInputPostalCode, "cep", "12"]
  ];
  for (const [Component, id, value] of cases) {
    const harness = setupDomHarness();
    try {
      await harness.render(React.createElement(Component, { id, label: id }));
      await flushDom();
      const input = harness.document.querySelector(`input#${id}`);
      await dispatchInput(input, value);
      input.dispatchEvent(new harness.window.FocusEvent("focusout", { bubbles: true }));
      await flushDom();
      assertAccessibleError(harness.document, id);
    } finally {
      harness.restore();
    }
  }
});

test("SgInputTextSearch e SgAutocomplete com error ligam o erro ao input", async () => {
  const { SgInputTextSearch, SgAutocomplete } = require("../dist/sandbox.cjs");
  const cases = [
    [SgInputTextSearch, { id: "busca", label: "Busca", error: "Erro busca", onChange: () => {} }],
    [SgAutocomplete, { id: "auto", label: "Auto", error: "Erro auto", value: "", onChange: () => {}, source: () => [] }]
  ];
  for (const [Component, props] of cases) {
    const harness = setupDomHarness();
    try {
      await harness.render(React.createElement(Component, props));
      await flushDom();
      assertAccessibleError(harness.document, props.id, new RegExp(props.error));
    } finally {
      harness.restore();
    }
  }
});
