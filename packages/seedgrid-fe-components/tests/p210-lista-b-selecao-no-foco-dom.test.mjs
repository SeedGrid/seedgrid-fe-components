import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import React from "react";
import { setupDomHarness, flushDom, dispatchKeyboard } from "./dom-harness.mjs";

const require = createRequire(import.meta.url);
const Module = require("node:module");
const originalLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === "@tiptap/extension-text-style") {
    return { extend() { return { configure() { return this; } }; } };
  }
  return originalLoad.call(this, request, parent, isMain);
};
const { SgOrderList, SgPickList } = require("../dist/sandbox.cjs");
Module._load = originalLoad;
const h = React.createElement;

// P210 (ressalva B da prova NVDA): quando a tecla tambem muda a selecao, o item de destino ja deve ter
// aria-selected correto NO INSTANTE do evento de foco; senao o leitor de tela fala o item sem "selecionado".
const items = [
  { label: "A", value: "a" },
  { label: "B", value: "b" },
  { label: "C", value: "c", enabled: false },
  { label: "D", value: "d" },
  { label: "E", value: "e" }
];

async function withDom(element, fn) {
  const harness = setupDomHarness();
  try {
    await harness.render(element);
    await flushDom();
    await fn(harness.document);
  } finally {
    harness.restore();
  }
}
const options = (root) => Array.from(root.querySelectorAll('[role="option"]'));
const key = (el, k, init = {}) => dispatchKeyboard(el, "keydown", { key: k, ...init });

// Registra aria-selected de cada item no momento em que ele recebe foco.
function watchFocus(list) {
  const seen = [];
  list.addEventListener("focusin", (event) => {
    seen.push({ text: event.target.textContent.trim().charAt(0), selected: event.target.getAttribute("aria-selected") });
  });
  return seen;
}

test("SgOrderList multiple: Shift+ArrowDown/Up - item novo ja esta aria-selected=true quando recebe foco", async () => {
  await withDom(h(SgOrderList, { id: "ol", title: "Ordem", source: items }), async (doc) => {
    const list = doc.querySelector('[role="listbox"]');
    options(list)[0].focus();
    const seen = watchFocus(list);
    await key(options(list)[0], "ArrowDown", { shiftKey: true });
    assert.deepEqual(seen.at(-1), { text: "B", selected: "true" }, "Shift+Baixo");
    await key(options(list)[1], "ArrowDown", { shiftKey: true });
    assert.deepEqual(seen.at(-1), { text: "D", selected: "true" }, "Shift+Baixo pulando desabilitado");
    await key(options(list)[3], "ArrowUp", { shiftKey: true });
    // voltando a B a selecao encolhe, mas B continua dentro do intervalo ancora..B
    assert.deepEqual(seen.at(-1), { text: "B", selected: "true" }, "Shift+Cima");
  });
});

test("SgOrderList single: ArrowDown/Up/Home/End - a selecao acompanha o foco ja no evento de foco", async () => {
  await withDom(h(SgOrderList, { id: "ol", title: "Ordem", source: items, selectionMode: "single" }), async (doc) => {
    const list = doc.querySelector('[role="listbox"]');
    options(list)[0].focus();
    const seen = watchFocus(list);
    await key(options(list)[0], "ArrowDown");
    assert.deepEqual(seen.at(-1), { text: "B", selected: "true" }, "Baixo");
    await key(options(list)[1], "ArrowUp");
    assert.deepEqual(seen.at(-1), { text: "A", selected: "true" }, "Cima");
    await key(options(list)[0], "End");
    assert.deepEqual(seen.at(-1), { text: "E", selected: "true" }, "End");
    await key(options(list)[4], "Home");
    assert.deepEqual(seen.at(-1), { text: "A", selected: "true" }, "Home");
  });
});

test("SgOrderList multiple: setas sem Shift movem so o foco (selecao nao muda, item novo nao selecionado)", async () => {
  await withDom(h(SgOrderList, { id: "ol", title: "Ordem", source: items }), async (doc) => {
    const list = doc.querySelector('[role="listbox"]');
    options(list)[0].focus();
    const seen = watchFocus(list);
    await key(options(list)[0], "ArrowDown");
    assert.deepEqual(seen.at(-1), { text: "B", selected: "false" });
    assert.equal(options(list).filter((o) => o.getAttribute("aria-selected") === "true").length, 0);
  });
});

test("SgPickList single: a selecao que acompanha o foco ja esta no item novo no evento de foco", async () => {
  await withDom(h(SgPickList, { id: "pl", title: "Escolha", source: items, target: [], selectionMode: "single" }), async (doc) => {
    const list = doc.querySelector('[role="listbox"]');
    options(list)[0].focus();
    const seen = watchFocus(list);
    await key(options(list)[0], "ArrowDown");
    assert.deepEqual(seen.at(-1), { text: "B", selected: "true" }, "Baixo");
    await key(options(list)[1], "ArrowDown");
    assert.deepEqual(seen.at(-1), { text: "D", selected: "true" }, "Baixo pulando desabilitado");
    await key(options(list)[3], "ArrowUp");
    assert.deepEqual(seen.at(-1), { text: "B", selected: "true" }, "Cima");
    await key(options(list)[1], "End");
    assert.deepEqual(seen.at(-1), { text: "E", selected: "true" }, "End");
  });
});

test("SgPickList multiple: setas movem so o foco; selecao nao muda", async () => {
  await withDom(h(SgPickList, { id: "pl", title: "Escolha", source: items, target: [] }), async (doc) => {
    const list = doc.querySelector('[role="listbox"]');
    options(list)[0].focus();
    const seen = watchFocus(list);
    await key(options(list)[0], "ArrowDown");
    assert.deepEqual(seen.at(-1), { text: "B", selected: "false" });
  });
});
