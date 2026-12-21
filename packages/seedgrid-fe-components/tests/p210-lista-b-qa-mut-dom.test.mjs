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

// P210 QA (lista B): mutantes da ordem selecao-antes-do-foco. Complementa p210-lista-b-selecao-no-foco-dom.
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
const selectedOf = (list) => options(list).filter((o) => o.getAttribute("aria-selected") === "true").map((o) => o.textContent.trim().charAt(0));
function watchFocus(list) {
  const seen = [];
  list.addEventListener("focusin", (event) => {
    seen.push({ text: event.target.textContent.trim().charAt(0), selected: event.target.getAttribute("aria-selected") });
  });
  return seen;
}

test("OrderList single: onSelectionChange 1x por tecla, na sequencia, e a selecao e emitida antes do foco", async () => {
  const calls = [];
  const order = [];
  await withDom(h(SgOrderList, { id: "ol", title: "O", source: items, selectionMode: "single", onSelectionChange: (v) => { calls.push(v); order.push("sel"); } }), async (doc) => {
    const list = doc.querySelector('[role="listbox"]');
    list.addEventListener("focusin", () => order.push("focus"));
    options(list)[0].focus();
    order.length = 0;
    await key(options(list)[0], "ArrowDown");
    assert.deepEqual(calls, [["b"]]);
    assert.deepEqual(order, ["sel", "focus"]);
    await key(options(list)[1], "ArrowDown");
    assert.deepEqual(calls, [["b"], ["d"]]);
    await key(options(list)[3], "End");
    await key(options(list)[4], "Home");
    assert.deepEqual(calls, [["b"], ["d"], ["e"], ["a"]]);
  });
});

test("OrderList multiple: Shift+Seta 1x por tecla na sequencia; seta/Home/End sem Shift nao selecionam; Shift+End/Home 1x", async () => {
  const calls = [];
  await withDom(h(SgOrderList, { id: "ol", title: "O", source: items, onSelectionChange: (v) => calls.push(v) }), async (doc) => {
    const list = doc.querySelector('[role="listbox"]');
    options(list)[0].focus();
    await key(options(list)[0], "ArrowDown");
    await key(options(list)[1], "End");
    await key(options(list)[4], "Home");
    await key(options(list)[0], "ArrowUp"); // limite sem alvo
    assert.deepEqual(calls, [], "sem Shift nao seleciona nem emite");
    assert.deepEqual(selectedOf(list), []);
    await key(options(list)[0], "ArrowDown", { shiftKey: true });
    await key(options(list)[1], "ArrowDown", { shiftKey: true });
    assert.deepEqual(calls, [["a", "b"], ["a", "b", "d"]]);
    await key(options(list)[3], "End", { shiftKey: true });
    assert.equal(calls.length, 3);
    assert.deepEqual(calls[2], ["a", "b", "d", "e"]);
  });
});

test("OrderList multiple: Shift+Seta no limite (primeiro/ultimo) nao emite, nao muda selecao e nao move foco", async () => {
  const calls = [];
  await withDom(h(SgOrderList, { id: "ol", title: "O", source: items, onSelectionChange: (v) => calls.push(v) }), async (doc) => {
    const list = doc.querySelector('[role="listbox"]');
    options(list)[0].focus();
    await key(options(list)[0], "ArrowUp", { shiftKey: true });
    assert.equal(doc.activeElement, options(list)[0]);
    options(list)[4].focus();
    await key(options(list)[4], "ArrowDown", { shiftKey: true });
    assert.equal(doc.activeElement, options(list)[4]);
    assert.deepEqual(calls, []);
    assert.deepEqual(selectedOf(list), []);
  });
});

test("OrderList single: limite sem alvo nao emite; desabilitado e readOnly nao selecionam", async () => {
  const calls = [];
  await withDom(h(SgOrderList, { id: "ol", title: "O", source: items, selectionMode: "single", onSelectionChange: (v) => calls.push(v) }), async (doc) => {
    const list = doc.querySelector('[role="listbox"]');
    options(list)[0].focus();
    await key(options(list)[0], "ArrowUp");
    await key(options(list)[0], "Home");
    assert.deepEqual(calls, []);
  });
  for (const extra of [{ enabled: false }, { readOnly: true }]) {
    for (const mode of ["single", "multiple"]) {
      const c = [];
      await withDom(h(SgOrderList, { id: "ol", title: "O", source: items, selectionMode: mode, onSelectionChange: (v) => c.push(v), ...extra }), async (doc) => {
        const list = doc.querySelector('[role="listbox"]');
        const o = options(list);
        await key(o[0], "ArrowDown", { shiftKey: mode === "multiple" });
        await key(o[0], "End", { shiftKey: mode === "multiple" });
        assert.deepEqual(c, [], JSON.stringify(extra) + mode);
        assert.deepEqual(selectedOf(list), []);
        if (extra.enabled === false) assert.notEqual(doc.activeElement?.getAttribute("role"), "option", "desabilitado nao foca");
      });
    }
  }
});

test("OrderList readOnly: seta ainda move o foco (sem selecionar)", async () => {
  await withDom(h(SgOrderList, { id: "ol", title: "O", source: items, selectionMode: "single", readOnly: true }), async (doc) => {
    const list = doc.querySelector('[role="listbox"]');
    options(list)[0].focus();
    await key(options(list)[0], "ArrowDown");
    assert.equal(doc.activeElement, options(list)[1]);
    assert.deepEqual(selectedOf(list), []);
  });
});

test("OrderList: itens aria-disabled continuam pulados (single e Shift) e fora da selecao", async () => {
  await withDom(h(SgOrderList, { id: "ol", title: "O", source: items, selectionMode: "single" }), async (doc) => {
    const list = doc.querySelector('[role="listbox"]');
    options(list)[1].focus();
    const seen = watchFocus(list);
    await key(options(list)[1], "ArrowDown");
    assert.deepEqual(seen.map((s) => s.text), ["D"]);
    assert.deepEqual(selectedOf(list), ["D"]);
    await key(options(list)[3], "ArrowUp");
    assert.deepEqual(seen.at(-1), { text: "B", selected: "true" });
  });
  const calls = [];
  await withDom(h(SgOrderList, { id: "ol", title: "O", source: items, onSelectionChange: (v) => calls.push(v) }), async (doc) => {
    const list = doc.querySelector('[role="listbox"]');
    options(list)[1].focus();
    await key(options(list)[1], "ArrowDown", { shiftKey: true });
    assert.deepEqual(calls.at(-1), ["b", "d"], "C desabilitado fora da selecao");
  });
});

test("OrderList: 1 item e lista vazia nao quebram nem emitem", async () => {
  const calls = [];
  await withDom(h(SgOrderList, { id: "ol", title: "O", source: [{ label: "A", value: "a" }], selectionMode: "single", onSelectionChange: (v) => calls.push(v) }), async (doc) => {
    const list = doc.querySelector('[role="listbox"]');
    options(list)[0].focus();
    for (const k of ["ArrowDown", "ArrowUp", "Home", "End"]) await key(options(list)[0], k);
    assert.deepEqual(calls, []);
    assert.equal(doc.activeElement, options(list)[0]);
  });
  await withDom(h(SgOrderList, { id: "ol", title: "O", source: [], onSelectionChange: (v) => calls.push(v) }), async (doc) => {
    assert.equal(options(doc.querySelector('[role="listbox"]') ?? doc).length, 0);
    assert.deepEqual(calls, []);
  });
});

test("PickList single: selecao antes do foco, onSelectionChange 1x por tecla, na sequencia", async () => {
  const calls = [];
  const order = [];
  const props = { id: "pl", title: "P", source: items, target: [], selectionMode: "single", onSourceSelectionChange: (v) => { calls.push(v); order.push("sel"); } };
  await withDom(h(SgPickList, props), async (doc) => {
    const list = doc.querySelector('[role="listbox"]');
    list.addEventListener("focusin", () => order.push("focus"));
    options(list)[0].focus();
    order.length = 0;
    await key(options(list)[0], "ArrowDown");
    assert.deepEqual(order, ["sel", "focus"]);
    await key(options(list)[1], "ArrowDown");
    await key(options(list)[3], "End");
    await key(options(list)[4], "Home");
    assert.deepEqual(calls, [["b"], ["d"], ["e"], ["a"]]);
  });
});

test("PickList multiple: setas/Home/End nao selecionam nem emitem; single limite nao emite", async () => {
  const calls = [];
  await withDom(h(SgPickList, { id: "pl", title: "P", source: items, target: [], onSourceSelectionChange: (v) => calls.push(v) }), async (doc) => {
    const list = doc.querySelector('[role="listbox"]');
    options(list)[0].focus();
    await key(options(list)[0], "ArrowDown", { shiftKey: true });
    await key(options(list)[1], "End");
    await key(options(list)[4], "Home");
    assert.deepEqual(calls, []);
    assert.deepEqual(selectedOf(list), []);
  });
  const c2 = [];
  await withDom(h(SgPickList, { id: "pl", title: "P", source: items, target: [], selectionMode: "single", onSourceSelectionChange: (v) => c2.push(v) }), async (doc) => {
    const list = doc.querySelector('[role="listbox"]');
    options(list)[0].focus();
    await key(options(list)[0], "ArrowUp");
    await key(options(list)[0], "Home");
    assert.deepEqual(c2, []);
  });
});

test("PickList single: desabilitado/readOnly nao selecionam; readOnly ainda foca; aria-disabled pulado; 1 item; vazia", async () => {
  for (const extra of [{ enabled: false }, { readOnly: true }]) {
    const c = [];
    await withDom(h(SgPickList, { id: "pl", title: "P", source: items, target: [], selectionMode: "single", onSourceSelectionChange: (v) => c.push(v), ...extra }), async (doc) => {
      const list = doc.querySelector('[role="listbox"]');
      const o = options(list);
      o[0].focus();
      await key(o[0], "ArrowDown");
      await key(o[0], "End");
      assert.deepEqual(c, [], JSON.stringify(extra));
      assert.deepEqual(selectedOf(list), []);
      if (extra.readOnly) assert.equal(doc.activeElement, o[4], "readOnly ainda navega");
    });
  }
  await withDom(h(SgPickList, { id: "pl", title: "P", source: items, target: [], selectionMode: "single" }), async (doc) => {
    const list = doc.querySelector('[role="listbox"]');
    options(list)[1].focus();
    const seen = watchFocus(list);
    await key(options(list)[1], "ArrowDown");
    assert.deepEqual(seen.map((s) => s.text), ["D"]);
    assert.deepEqual(selectedOf(list), ["D"]);
  });
  const c1 = [];
  await withDom(h(SgPickList, { id: "pl", title: "P", source: [{ label: "A", value: "a" }], target: [], selectionMode: "single", onSourceSelectionChange: (v) => c1.push(v) }), async (doc) => {
    const list = doc.querySelector('[role="listbox"]');
    options(list)[0].focus();
    for (const k of ["ArrowDown", "ArrowUp", "Home", "End"]) await key(options(list)[0], k);
    assert.deepEqual(c1, []);
  });
  await withDom(h(SgPickList, { id: "pl", title: "P", source: [], target: [], selectionMode: "single" }), async (doc) => {
    assert.equal(options(doc).length, 0);
  });
});
