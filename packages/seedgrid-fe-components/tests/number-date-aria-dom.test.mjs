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

// P210.F3.T1 (grupo g) - erro de validacao de SgInputNumber/SgInputDate/SgInputDateTime: aria-invalid no input,
// aria-describedby apontando para o texto de erro com id estavel e role=alert (Date/DateTime herdam do SgInputText).
const { SgInputNumber, SgInputDate, SgInputDateTime } = COMPONENTS;

async function check(Component, props, selector) {
  const harness = setupDomHarness();
  try {
    await harness.render(h(Component, props));
    await flushDom();
    const input = harness.document.querySelector(selector);
    assert.ok(input, "input renderizado");
    const error = harness.document.querySelector(`#${props.id}-error`);
    assert.ok(error, "texto de erro com id estavel");
    assert.equal(error.getAttribute("role"), "alert");
    assert.match(error.textContent, /Valor ruim/);
    assert.equal(input.getAttribute("aria-invalid"), "true");
    assert.ok(ids(input).includes(`${props.id}-error`), "aria-describedby aponta para o erro");
  } finally {
    harness.restore();
  }
}

test("SgInputNumber com erro: aria-invalid, aria-describedby e role=alert", async () => {
  await check(SgInputNumber, { id: "n", label: "Qtd", error: "Valor ruim" }, "input#n");
});

test("SgInputDate com erro: aria-invalid, aria-describedby e role=alert", async () => {
  await check(SgInputDate, { id: "d", label: "Data", error: "Valor ruim" }, "input#d");
});

test("SgInputDateTime com erro: aria-invalid, aria-describedby e role=alert", async () => {
  await check(SgInputDateTime, { id: "dt", label: "Quando", error: "Valor ruim" }, "input#dt");
});

test("SgInputNumber sem erro: sem aria-invalid nem aria-describedby", async () => {
  await withDom(h(SgInputNumber, { id: "n", label: "Qtd" }), (doc) => {
    const input = doc.querySelector("input#n");
    assert.equal(input.getAttribute("aria-invalid"), null);
    assert.equal(input.getAttribute("aria-describedby"), null);
  });
});

test("SgInputNumber combina o aria-describedby do consumidor com o do erro", async () => {
  await withDom(h(SgInputNumber, { id: "n", label: "Qtd", error: "Valor ruim", inputProps: { "aria-describedby": "dica" } }), (doc) => {
    assert.deepEqual(ids(doc.querySelector("input#n")), ["dica", "n-error"]);
  });
});
