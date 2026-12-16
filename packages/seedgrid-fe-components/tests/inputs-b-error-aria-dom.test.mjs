import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import React, { act } from "react";
import { setupDomHarness, flushDom } from "./dom-harness.mjs";

// P210.F3.T1 (grupo b) - erro de validacao acessivel em SgInputTextArea, SgInputCurrency e SgStepperInput:
// aria-invalid no campo, aria-describedby ligando ao texto de erro (id estavel `${id}-error`, role="alert").
const require = createRequire(import.meta.url);
const Module = require("node:module");
const originalLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === "@tiptap/extension-text-style") {
    return { extend() { return { configure() { return this; } }; } };
  }
  return originalLoad.call(this, request, parent, isMain);
};
const { SgInputTextArea, SgInputCurrency, SgStepperInput } = require("../dist/sandbox.cjs");
Module._load = originalLoad;

const cases = [
  ["SgInputTextArea", SgInputTextArea, "textarea", "ta", { label: "Texto" }, "textareaProps"],
  ["SgInputCurrency", SgInputCurrency, "input", "preco", { label: "Preco", currency: "BRL" }, "inputProps"],
  ["SgStepperInput", SgStepperInput, "input", "qtd", { ariaLabel: "Quantidade" }, "inputProps"]
];

async function rerender(root, element) {
  await act(async () => {
    root.render(element);
  });
}

function ids(el) {
  return (el.getAttribute("aria-describedby") ?? "").split(/\s+/).filter(Boolean);
}

for (const [name, Component, tag, id, base, propsKey] of cases) {
  const make = (extra = {}) => React.createElement(Component, { id, ...base, ...extra });

  test(`${name} sem erro: sem aria-invalid, sem aria-describedby, sem texto de erro`, async () => {
    const h = setupDomHarness();
    try {
      await h.render(make());
      await flushDom();
      const el = h.document.querySelector(`${tag}#${id}`);
      assert.equal(el.getAttribute("aria-invalid"), null);
      assert.equal(el.getAttribute("aria-describedby"), null);
      assert.equal(h.document.querySelector(`#${id}-error`), null);
    } finally {
      h.restore();
    }
  });

  test(`${name} com erro: aria-invalid, aria-describedby e role=alert com id estavel`, async () => {
    const h = setupDomHarness();
    try {
      await h.render(make({ error: "Valor invalido" }));
      await flushDom();
      const el = h.document.querySelector(`${tag}#${id}`);
      assert.equal(el.getAttribute("aria-invalid"), "true");
      const errors = h.document.querySelectorAll(`#${id}-error`);
      assert.equal(errors.length, 1);
      assert.equal(errors[0].getAttribute("role"), "alert");
      assert.match(errors[0].textContent, /Valor invalido/);
      assert.deepEqual(ids(el), [`${id}-error`]);
    } finally {
      h.restore();
    }
  });

  test(`${name}: mensagem trocando de texto nao recria o no do alerta`, async () => {
    const h = setupDomHarness();
    try {
      const { root } = await h.render(make({ error: "Erro A" }));
      await flushDom();
      const first = h.document.querySelector(`#${id}-error`);
      await rerender(root, make({ error: "Erro B" }));
      await flushDom();
      const second = h.document.querySelector(`#${id}-error`);
      assert.equal(second, first, "mesmo no DOM");
      assert.match(second.textContent, /Erro B/);
      await rerender(root, make());
      await flushDom();
      assert.equal(h.document.querySelector(`#${id}-error`), null);
      assert.equal(h.document.querySelector(`${tag}#${id}`).getAttribute("aria-invalid"), null);
    } finally {
      h.restore();
    }
  });

  test(`${name} combina o aria-describedby do consumidor com o do erro`, async () => {
    const h = setupDomHarness();
    try {
      const { root } = await h.render(make({ error: "Invalido", [propsKey]: { "aria-describedby": "dica" } }));
      await flushDom();
      assert.deepEqual(ids(h.document.querySelector(`${tag}#${id}`)), ["dica", `${id}-error`]);
      await rerender(root, make({ [propsKey]: { "aria-describedby": "dica" } }));
      await flushDom();
      assert.deepEqual(ids(h.document.querySelector(`${tag}#${id}`)), ["dica"]);
    } finally {
      h.restore();
    }
  });
}

test("SgInputTextArea com erro interno (required) liga o campo ao texto de erro", async () => {
  const h = setupDomHarness();
  try {
    await h.render(React.createElement(SgInputTextArea, { id: "ta", label: "Texto", minLength: 5, minLengthMessage: "Curto", validateOnBlur: false }));
    await flushDom();
    const area = h.document.querySelector("textarea#ta");
    const setter = Object.getOwnPropertyDescriptor(h.window.HTMLTextAreaElement.prototype, "value").set;
    await act(async () => {
      area.focus();
      area.dispatchEvent(new globalThis.KeyboardEvent("keydown", { bubbles: true, cancelable: true }));
      const previous = area.value;
      setter.call(area, "ab");
      area._valueTracker?.setValue?.(previous);
      area.dispatchEvent(new globalThis.InputEvent("input", { bubbles: true, cancelable: true, data: "ab" }));
      area.dispatchEvent(new globalThis.Event("change", { bubbles: true, cancelable: true }));
      area.dispatchEvent(new globalThis.KeyboardEvent("keyup", { bubbles: true, cancelable: true }));
    });
    await flushDom();
    const el = h.document.querySelector("textarea#ta");
    assert.equal(el.getAttribute("aria-invalid"), "true");
    assert.equal(h.document.querySelector("#ta-error").getAttribute("role"), "alert");
    assert.deepEqual(ids(el), ["ta-error"]);
  } finally {
    h.restore();
  }
});
