import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import React from "react";
import { setupDomHarness, flushDom, dispatchBlur, dispatchFocus } from "./dom-harness.mjs";

// Guardiao (P243.F4.T18): `required` em SgInputDate/SgInputDateTime chega ao DOM (asterisco visual + aria-required),
// sem required nativo e sem texto novo no nome acessivel.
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

for (const [name, Component] of [["SgInputDate", S.SgInputDate], ["SgInputDateTime", S.SgInputDateTime]]) {
  async function mount(props, fn) {
    const harness = setupDomHarness();
    try {
      await harness.render(React.createElement(Component, { id: "x", label: "Nascimento", ...props }));
      await flushDom();
      const input = harness.document.querySelector("input#x");
      assert.ok(input);
      await fn(harness, input);
    } finally {
      harness.restore();
    }
  }

  test(`${name}: required expoe aria-required, asterisco no rotulo visual e nome acessivel intacto`, async () => {
    await mount({ required: true }, async (harness, input) => {
      assert.equal(input.getAttribute("aria-required"), "true");
      assert.equal(input.hasAttribute("required"), false, "sem required nativo (validacao do navegador)");
      const visual = harness.document.querySelector("[data-sg-visual-label]");
      assert.ok(visual.textContent.includes("*"), "asterisco no rotulo visual");
      assert.equal(visual.getAttribute("aria-hidden"), "true");
      assert.equal(input.labels[0].textContent, "Nascimento", "nome acessivel exato, sem asterisco");
      assert.equal(input.labels.length, 1);
    });
  });

  test(`${name}: required vence o aria-required do consumidor (precedencia)`, async () => {
    await mount({ required: true, inputProps: { "aria-required": "false" } }, async (_harness, input) => {
      assert.equal(input.getAttribute("aria-required"), "true");
    });
  });

  test(`${name}: sem required nada muda`, async () => {
    await mount({}, async (harness, input) => {
      assert.equal(input.hasAttribute("aria-required"), false);
      assert.equal(harness.document.querySelector("[data-sg-visual-label]").textContent, "Nascimento");
    });
  });

  test(`${name}: sair do campo vazio com required continua mostrando o erro`, async () => {
    await mount({ required: true, requiredMessage: "Obrigatorio!" }, async (harness, input) => {
      await dispatchFocus(input);
      await dispatchBlur(input);
      await flushDom();
      assert.ok(harness.document.body.textContent.includes("Obrigatorio!"));
    });
  });
}
