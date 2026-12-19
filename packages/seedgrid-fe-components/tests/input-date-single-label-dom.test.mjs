import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import React from "react";
import { setupDomHarness, flushDom } from "./dom-harness.mjs";

// Guardiao (P243.F4.T8, D12): SgInputDate e SgInputDateTime tem UM so <label for> por input, com o nome acessivel
// correto (sem rotulo vazio). O rotulo visual continua na tela como span aria-hidden (nao e' um segundo <label>).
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

const COMPONENTS = [
  ["SgInputDate", S.SgInputDate],
  ["SgInputDateTime", S.SgInputDateTime]
];
const POSITIONS = [undefined, "float", "top", "left"];

async function mount(Component, props, fn) {
  const harness = setupDomHarness();
  try {
    await harness.render(React.createElement(Component, { id: "x", ...props }));
    await flushDom();
    const input = harness.document.querySelector("input#x");
    assert.ok(input, "input renderizado");
    await fn(harness, input);
  } finally {
    harness.restore();
  }
}

for (const [name, Component] of COMPONENTS) {
  for (const labelPosition of POSITIONS) {
    for (const prop of ["label", "labelText"]) {
      test(`${name} (${prop}, labelPosition=${labelPosition ?? "padrao"}): um so <label for> com o nome acessivel`, async () => {
        await mount(Component, { [prop]: "Nascimento", labelPosition }, async (harness, input) => {
          const doc = harness.document;
          const labels = Array.from(input.labels);
          assert.equal(labels.length, 1, "um so rotulo associado ao input");
          assert.equal(doc.querySelectorAll('label[for="x"]').length, 1, "um so <label for=x> no DOM");
          const label = labels[0];
          assert.equal(label.getAttribute("for"), "x");
          assert.equal(label.id, "x-label", "o rotulo unico mantem o id estavel x-label");
          assert.match(label.textContent, /^Nascimento\s*$/, "nome acessivel correto");
          // nenhum <label> vazio no DOM
          for (const l of doc.querySelectorAll("label")) assert.notEqual(l.textContent.trim(), "", "sem <label> vazio");
          // o rotulo visual segue na tela, so' que como span aria-hidden (nao e' rotulo associado)
          const visual = doc.querySelector("[data-sg-visual-label]");
          assert.ok(visual, "rotulo visual presente");
          assert.equal(visual.tagName, "SPAN");
          assert.equal(visual.getAttribute("aria-hidden"), "true");
          assert.equal(visual.textContent, "Nascimento");
        });
      });
    }
  }

  test(`${name}: obrigatorio continua com um so rotulo associado`, async () => {
    await mount(Component, { label: "Nascimento", required: true }, async (harness, input) => {
      assert.equal(Array.from(input.labels).length, 1);
      assert.match(input.labels[0].textContent, /^Nascimento\s*$/);
    });
  });
}
