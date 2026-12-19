import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import React from "react";
import { act } from "react";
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

const { SgMultiSelect, SgMultiSelectChips, SgCombobox } = require("../dist/sandbox.cjs");
Module._load = originalLoad;

// P243.F4.T7 (D11, D14):
// - A2: prop opcional `aria-describedby` no SgMultiSelect, combinada (sem repetir id, sem sobrescrever) com o id do erro.
// - A5: o botao de abrir lista do SgCombobox, SgMultiSelect e SgMultiSelectChips informa aria-expanded conforme a lista.
const OPTIONS = [
  { label: "Alfa", value: "a" },
  { label: "Gama", value: "g" }
];
const ITEMS = [
  { id: 1, label: "Um" },
  { id: 2, label: "Dois" }
];

async function withRender(Component, props, fn) {
  const harness = setupDomHarness();
  try {
    await harness.render(React.createElement(Component, { id: "ms", label: "Itens", ...props }));
    await flushDom();
    await fn(harness);
  } finally {
    harness.restore();
  }
}

const ids = (el) => (el.getAttribute("aria-describedby") ?? "").split(/\s+/).filter(Boolean);

test("SgMultiSelect: aria-describedby do consumidor chega ao campo (sem erro)", async () => {
  await withRender(SgMultiSelect, { options: OPTIONS, "aria-describedby": "dica ajuda" }, async (h) => {
    const input = h.document.querySelector("input#ms");
    assert.deepEqual(ids(input), ["dica", "ajuda"]);
  });
});

test("SgMultiSelect: sem a prop e sem erro, nao ha aria-describedby; com erro so o x-error", async () => {
  await withRender(SgMultiSelect, { options: OPTIONS }, async (h) => {
    assert.equal(h.document.querySelector("input#ms").getAttribute("aria-describedby"), null);
  });
  await withRender(SgMultiSelect, { options: OPTIONS, error: "E" }, async (h) => {
    assert.deepEqual(ids(h.document.querySelector("input#ms")), ["ms-error"]);
  });
});

test("SgMultiSelect: com erro, o do consumidor e o do componente ficam juntos, sem repetir id", async () => {
  await withRender(SgMultiSelect, { options: OPTIONS, error: "E", "aria-describedby": "dica" }, async (h) => {
    assert.deepEqual(ids(h.document.querySelector("input#ms")), ["dica", "ms-error"]);
  });
  await withRender(SgMultiSelect, { options: OPTIONS, error: "E", "aria-describedby": "ms-error dica" }, async (h) => {
    const list = ids(h.document.querySelector("input#ms"));
    assert.equal(new Set(list).size, list.length, "sem id repetido");
    assert.deepEqual([...list].sort(), ["dica", "ms-error"]);
  });
});

test("SgMultiSelect: o aria-describedby nao vaza para o contêiner/DOM fora do campo", async () => {
  await withRender(SgMultiSelect, { options: OPTIONS, "aria-describedby": "dica" }, async (h) => {
    const withAttr = Array.from(h.document.querySelectorAll("[aria-describedby]"));
    assert.deepEqual(withAttr.map((e) => e.id), ["ms"], "so o input carrega o atributo");
  });
});

const OPENERS = [
  ["SgCombobox", SgCombobox, { source: ITEMS }, "input#ms"],
  ["SgMultiSelect", SgMultiSelect, { options: OPTIONS }, "input#ms"],
  ["SgMultiSelectChips", SgMultiSelectChips, { options: OPTIONS }, "#ms"]
];

for (const [name, Component, extra, selector] of OPENERS) {
  test(`${name}: botao de abrir lista acompanha aria-expanded (false fechado, true aberto, false ao fechar)`, async () => {
    await withRender(Component, extra, async (h) => {
      const button = h.document.querySelector('button[aria-label="Open list"]');
      assert.ok(button, "botao de abrir lista");
      assert.equal(button.getAttribute("aria-expanded"), "false", "fechado");
      const field = h.document.querySelector(selector);
      await act(async () => field.focus());
      await dispatchKeyboard(field, "keydown", { key: "ArrowDown" });
      await flushDom();
      assert.equal(field.getAttribute("aria-expanded"), "true", "campo aberto");
      assert.equal(button.getAttribute("aria-expanded"), "true", "botao aberto");
      await dispatchKeyboard(field, "keydown", { key: "Escape" });
      await flushDom();
      assert.equal(button.getAttribute("aria-expanded"), "false", "botao fechado de novo");
    });
  });
}
