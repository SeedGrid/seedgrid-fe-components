import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import React from "react";
import { setupDomHarness, flushDom } from "./dom-harness.mjs";

// Guardiao (P243.F4.T22): `required` em todo campo de texto chega ao DOM como aria-required="true" no input,
// com asterisco no rotulo, sem atributo `required` nativo (a validacao e do componente, nao do navegador).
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
Module._load = originalLoad;

// SgInputTextArea: o container de props e `textareaProps` e ele nao desenha asterisco (achado relatado em P243.F4.T22).
const fields = [
  "SgInputText", "SgInputEmail", "SgInputPhone", "SgInputTextArea", "SgInputCPF", "SgInputCNPJ", "SgInputCPFCNPJ",
  "SgInputPostalCode", "SgInputBirthDate", "SgInputDate", "SgInputDateTime", "SgInputPassword"
];

for (const name of fields) {
  const isTextArea = name === "SgInputTextArea";
  const passthrough = isTextArea ? "textareaProps" : "inputProps";
  const Component = S[name];
  async function mount(props, fn) {
    const harness = setupDomHarness();
    try {
      await harness.render(React.createElement(Component, { id: "x", label: "Campo", ...props }));
      await flushDom();
      const el = harness.document.querySelector("input#x, textarea#x");
      assert.ok(el, `${name}: campo renderizado`);
      await fn(harness, el);
    } finally {
      harness.restore();
    }
  }

  test(`${name}: required => aria-required="true", asterisco, sem required nativo`, async () => {
    await mount({ required: true }, async (harness, el) => {
      assert.equal(el.getAttribute("aria-required"), "true");
      assert.equal(el.hasAttribute("required"), false);
      if (!isTextArea) assert.ok(harness.document.body.textContent.includes("*"), "asterisco no rotulo");
    });
  });

  test(`${name}: required vence o aria-required do consumidor`, async () => {
    await mount({ required: true, [passthrough]: { "aria-required": "false" } }, async (_h, el) => {
      assert.equal(el.getAttribute("aria-required"), "true");
    });
  });

  test(`${name}: sem required nada muda e o aria-required do consumidor e preservado`, async () => {
    await mount({}, async (harness, el) => {
      assert.equal(el.hasAttribute("aria-required"), false);
      assert.equal(el.hasAttribute("required"), false);
      assert.equal(harness.document.body.textContent.includes("*"), false);
    });
    await mount({ required: false, [passthrough]: { "aria-required": "true" } }, async (_h, el) => {
      assert.equal(el.getAttribute("aria-required"), "true");
    });
  });
}
