import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import React from "react";
import { act } from "react";
import { setupDomHarness, flushDom } from "./dom-harness.mjs";

const require = createRequire(import.meta.url);
const Module = require("node:module");
const originalLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === "@tiptap/extension-text-style") {
    return { extend() { return { configure() { return this; } }; } };
  }
  return originalLoad.call(this, request, parent, isMain);
};
const COMPONENTS = require("../dist/sandbox.cjs");
Module._load = originalLoad;
const h = React.createElement;
const ids = (el, attr = "aria-describedby") => (el.getAttribute(attr) ?? "").split(/\s+/).filter(Boolean);
// Cada cenario usa um DOM novo: harness.render monta uma raiz nova a cada chamada.
async function withDom(element, fn) {
  const harness = setupDomHarness();
  try {
    await harness.render(element);
    await flushDom();
    await fn(harness.document, harness);
  } finally {
    harness.restore();
  }
}

// P210.F3.T1 (grupo g) - SgInputPhone e SgInputPostalCode anunciam o formato esperado (dica so para leitor de tela ligada por
// aria-describedby) e o SgInputPostalCode passa o placeholder do pais ao <input>.
const { SgInputPhone, SgInputPostalCode } = COMPONENTS;

test("SgInputPostalCode: placeholder do pais no input e dica de formato por aria-describedby", async () => {
  const cases = [["BR", "00000-000"], ["PT", "0000-000"], ["US", "00000"], ["AR", "A0000AAA"]];
  for (const [country, format] of cases) {
    const harness = setupDomHarness();
    try {
      await harness.render(h(SgInputPostalCode, { id: "cep", label: "CEP", country }));
      await flushDom();
      const input = harness.document.querySelector("input#cep");
      assert.equal(input.getAttribute("placeholder"), format, `placeholder ${country}`);
      const hint = harness.document.querySelector("#cep-format");
      assert.ok(hint, "dica de formato");
      assert.ok(hint.textContent.includes(format), "dica traz o formato");
      assert.ok(ids(input).includes("cep-format"));
    } finally {
      harness.restore();
    }
  }
});

test("SgInputPostalCode: placeholder do consumidor prevalece e o describedby dele e preservado", async () => {
  const harness = setupDomHarness();
  try {
    await harness.render(h(SgInputPostalCode, { id: "cep", label: "CEP", placeholder: "meu", inputProps: { "aria-describedby": "ajuda" } }));
    await flushDom();
    const input = harness.document.querySelector("input#cep");
    assert.equal(input.getAttribute("placeholder"), "meu");
    assert.deepEqual(ids(input), ["ajuda", "cep-format"]);
  } finally {
    harness.restore();
  }
});

test("SgInputPhone: dica de formato ligada ao input", async () => {
  await withDom(h(SgInputPhone, { id: "tel", label: "Telefone" }), (doc) => {
    assert.deepEqual(ids(doc.querySelector("input#tel")), ["tel-format"]);
    assert.ok(doc.querySelector("#tel-format").textContent.includes("(00) 00000-0000"));
  });
});

test("SgInputPhone: dica de formato combinada com o erro e com o describedby do consumidor", async () => {
  await withDom(h(SgInputPhone, { id: "tel", label: "Telefone", error: "Telefone ruim", inputProps: { "aria-describedby": "ajuda" } }), (doc) => {
    assert.deepEqual(ids(doc.querySelector("input#tel")), ["ajuda", "tel-format", "tel-error"]);
  });
});
