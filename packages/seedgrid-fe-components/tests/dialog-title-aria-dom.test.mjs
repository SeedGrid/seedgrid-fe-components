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

// P210.F3.T1 (grupo g) - SgDialog/SgConfirmationDialog: title ReactNode (nao string) nomeia o dialogo por aria-labelledby
// apontando para o titulo renderizado, em vez do texto generico.
const { SgDialog, SgConfirmationDialog } = COMPONENTS;

function dialogOf(harness) {
  return harness.document.querySelector('[role="dialog"]');
}

test("SgDialog com title ReactNode: aria-labelledby aponta para o titulo renderizado", async () => {
  const harness = setupDomHarness();
  try {
    await harness.render(h(SgDialog, { open: true, title: h("span", null, "Excluir ", h("b", null, "pedido")) }, "corpo"));
    await flushDom();
    const dialog = dialogOf(harness);
    assert.ok(dialog);
    const labelledBy = dialog.getAttribute("aria-labelledby");
    assert.ok(labelledBy, "aria-labelledby presente");
    assert.equal(dialog.getAttribute("aria-label"), null, "sem texto generico");
    assert.match(harness.document.getElementById(labelledBy).textContent, /Excluir pedido/);
  } finally {
    harness.restore();
  }
});

test("SgDialog com title string: mantem aria-label", async () => {
  await withDom(h(SgDialog, { open: true, title: "Simples" }, "corpo"), (doc) => {
    assert.equal(doc.querySelector('[role="dialog"]').getAttribute("aria-label"), "Simples");
    assert.equal(doc.querySelector('[role="dialog"]').getAttribute("aria-labelledby"), null);
  });
});

test("SgDialog com ariaLabel explicito: prevalece sobre o title ReactNode", async () => {
  await withDom(h(SgDialog, { open: true, title: h("span", null, "X"), ariaLabel: "Explicito" }, "corpo"), (doc) => {
    assert.equal(doc.querySelector('[role="dialog"]').getAttribute("aria-label"), "Explicito");
    assert.equal(doc.querySelector('[role="dialog"]').getAttribute("aria-labelledby"), null);
  });
});

test("SgDialog sem title: cai no texto generico", async () => {
  await withDom(h(SgDialog, { open: true }, "corpo"), (doc) => {
    assert.ok(doc.querySelector('[role="dialog"]').getAttribute("aria-label"));
    assert.equal(doc.querySelector('[role="dialog"]').getAttribute("aria-labelledby"), null);
  });
});

test("SgConfirmationDialog com title ReactNode: nome acessivel pelo titulo", async () => {
  const harness = setupDomHarness();
  try {
    await harness.render(h(SgConfirmationDialog, { open: true, title: h("em", null, "Tem certeza?"), message: "msg" }));
    await flushDom();
    const dialog = dialogOf(harness);
    assert.ok(dialog);
    const labelledBy = dialog.getAttribute("aria-labelledby");
    assert.ok(labelledBy);
    assert.match(harness.document.getElementById(labelledBy).textContent, /Tem certeza\?/);
  } finally {
    harness.restore();
  }
});
