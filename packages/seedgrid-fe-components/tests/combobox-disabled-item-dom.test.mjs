import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import React from "react";
import { act } from "react";
import { setupDomHarness, flushDom, dispatchKeyboard } from "./dom-harness.mjs";

// P210.F3.T1 (grupo j) - mapeamento PADRAO do SgCombobox: item com `disabled: true` (ou `enabled: false`)
// vira item desabilitado (aria-disabled, nao selecionavel por clique nem Enter).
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

const ITEMS = [
  { id: 1, label: "Argentina" },
  { id: 2, label: "Brasil", disabled: true },
  { id: 3, label: "Chile", enabled: false },
  { id: 4, label: "Dinamarca", disabled: false },
  { id: 5, label: "Equador", enabled: true }
];
const options = (h) => Array.from(h.document.querySelectorAll('[role="option"]'));
async function key(el, k) {
  await dispatchKeyboard(el, "keydown", { key: k });
  await flushDom();
}
async function withCombo(props, fn) {
  const h = setupDomHarness();
  try {
    await h.render(React.createElement(S.SgCombobox, { id: "pais", label: "Pais", source: ITEMS, ...props }));
    await flushDom();
    const el = h.document.querySelector("input#pais");
    await act(async () => el.focus());
    await key(el, "ArrowDown");
    await fn(h, el);
  } finally {
    h.restore();
  }
}

test("mapeamento padrao: disabled:true e enabled:false ficam aria-disabled; os demais nao", async () => {
  await withCombo({}, (h) => {
    const flags = options(h).map((o) => o.getAttribute("aria-disabled"));
    assert.deepEqual(flags, [null, "true", "true", null, null]);
  });
});

test("mapeamento padrao: Enter no item desabilitado nao seleciona; clique tambem nao", async () => {
  const changes = [];
  await withCombo({ onValueChange: (v) => changes.push(v) }, async (h, el) => {
    await key(el, "ArrowDown");
    assert.equal(el.getAttribute("aria-activedescendant"), "pais-option-1", "desabilitado continua alcancavel");
    await key(el, "Enter");
    assert.deepEqual(changes, []);
    await act(async () => { options(h)[1].dispatchEvent(new h.window.MouseEvent("click", { bubbles: true })); });
    await flushDom();
    assert.deepEqual(changes, []);
    await act(async () => { options(h)[3].dispatchEvent(new h.window.MouseEvent("click", { bubbles: true })); });
    await flushDom();
    assert.deepEqual(changes, [4]);
  });
});
