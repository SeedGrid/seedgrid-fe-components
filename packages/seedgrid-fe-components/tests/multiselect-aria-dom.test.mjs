import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import React from "react";
import { act } from "react";
import { setupDomHarness, flushDom, dispatchMouse, dispatchKeyboard } from "./dom-harness.mjs";

const require = createRequire(import.meta.url);
const Module = require("node:module");
const originalLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === "@tiptap/extension-text-style") {
    return { extend() { return { configure() { return this; } }; } };
  }
  return originalLoad.call(this, request, parent, isMain);
};

const { SgMultiSelect, SgMultiSelectChips } = require("../dist/sandbox.cjs");
Module._load = originalLoad;

// P210.F3.T1 - SgMultiSelect e SgMultiSelectChips (WAI-ARIA 1.2 combobox + listbox):
// aria-controls liga o campo ao popup, aria-activedescendant segue as setas, opcao desabilitada com aria-disabled.
const OPTIONS = [
  { label: "Alfa", value: "a" },
  { label: "Beta", value: "b", enabled: false },
  { label: "Gama", value: "g" }
];

const VARIANTS = [
  ["SgMultiSelect", SgMultiSelect, "input#ms"],
  ["SgMultiSelectChips", SgMultiSelectChips, "#ms"]
];

function opts(harness) {
  return Array.from(harness.document.querySelectorAll('[role="option"]'));
}

async function key(el, k) {
  await dispatchKeyboard(el, "keydown", { key: k });
  await flushDom();
}

for (const [name, Component, selector] of VARIANTS) {
  test(`${name}: fechado sem aria-controls; aberto liga ao listbox e as opcoes tem id e aria-disabled`, async () => {
    const harness = setupDomHarness();
    try {
      await harness.render(React.createElement(Component, { id: "ms", label: "Itens", options: OPTIONS }));
      await flushDom();
      const field = harness.document.querySelector(selector);
      assert.ok(field, "campo renderizado");
      assert.equal(field.getAttribute("role"), "combobox");
      assert.equal(field.getAttribute("aria-controls"), null, "fechado, sem aria-controls");
      assert.equal(field.getAttribute("aria-activedescendant"), null);

      await act(async () => field.focus());
      await key(field, "ArrowDown");
      assert.equal(field.getAttribute("aria-expanded"), "true");
      const listboxId = field.getAttribute("aria-controls");
      assert.ok(listboxId, "aria-controls presente quando aberto");
      const listbox = harness.document.getElementById(listboxId);
      assert.ok(listbox, "aria-controls aponta para um id existente");
      assert.equal(listbox.getAttribute("role"), "listbox");

      const list = opts(harness);
      assert.equal(list.length, 3);
      assert.ok(list.every((o) => o.id && listbox.contains(o)), "toda opcao tem id e esta no listbox");
      assert.equal(new Set(list.map((o) => o.id)).size, 3, "ids unicos");
      assert.equal(list[1].getAttribute("aria-disabled"), "true", "opcao desabilitada");
      assert.equal(list[0].getAttribute("aria-disabled"), null);
      assert.equal(list[2].getAttribute("aria-disabled"), null);
    } finally {
      harness.restore();
    }
  });

  test(`${name}: setas movem o aria-activedescendant e Esc o limpa`, async () => {
    const harness = setupDomHarness();
    try {
      await harness.render(React.createElement(Component, { id: "ms", label: "Itens", options: OPTIONS }));
      await flushDom();
      const field = harness.document.querySelector(selector);
      await act(async () => field.focus());
      await key(field, "ArrowDown");
      const list = opts(harness);
      assert.equal(field.getAttribute("aria-activedescendant"), list[0].id, "ao abrir, primeira opcao ativa");
      await key(field, "ArrowDown");
      assert.equal(field.getAttribute("aria-activedescendant"), list[1].id);
      await key(field, "ArrowDown");
      assert.equal(field.getAttribute("aria-activedescendant"), list[2].id);
      await key(field, "ArrowUp");
      assert.equal(field.getAttribute("aria-activedescendant"), list[1].id);

      await key(field, "Escape");
      assert.equal(field.getAttribute("aria-expanded"), "false");
      assert.equal(field.getAttribute("aria-activedescendant"), null);
      assert.equal(field.getAttribute("aria-controls"), null);
    } finally {
      harness.restore();
    }
  });
}

for (const [name, Component, selector] of VARIANTS) {
  test(`${name} searchable: a caixa de busca carrega aria-controls e aria-activedescendant; o campo nao`, async () => {
    const harness = setupDomHarness();
    try {
      await harness.render(React.createElement(Component, { id: "ms", label: "Itens", options: OPTIONS, searchable: true }));
      await flushDom();
      const field = harness.document.querySelector(selector);
      await act(async () => field.focus());
      await key(field, "ArrowDown");
      await flushDom();
      assert.equal(field.getAttribute("aria-expanded"), "true");
      assert.equal(field.getAttribute("aria-activedescendant"), null, "campo nao carrega activedescendant");
      const listbox = harness.document.querySelector('[role="listbox"]');
      assert.ok(listbox, "listbox aberto");
      const search = listbox.querySelector('input[type="text"]');
      assert.ok(search, "caixa de busca no popup");
      assert.equal(search.getAttribute("aria-controls"), listbox.id, "busca aponta para o listbox");
      const active = search.getAttribute("aria-activedescendant");
      assert.ok(active, "busca carrega activedescendant");
      assert.ok(opts(harness).some((o) => o.id === active), "activedescendant aponta para uma opcao");
    } finally {
      harness.restore();
    }
  });

  test(`${name}: onEnter preservado no foco (chamado uma vez ao focar o campo)`, async () => {
    const harness = setupDomHarness();
    try {
      let calls = 0;
      await harness.render(React.createElement(Component, { id: "ms", label: "Itens", options: OPTIONS, onEnter: () => { calls += 1; } }));
      await flushDom();
      const field = harness.document.querySelector(selector);
      assert.equal(calls, 0, "nao chamado antes do foco");
      await act(async () => field.focus());
      await flushDom();
      assert.equal(calls, 1, "chamado uma vez ao focar");
    } finally {
      harness.restore();
    }
  });

  test(`${name}: duas instancias na mesma pagina tem listbox e opcoes com ids unicos`, async () => {
    const harness = setupDomHarness();
    try {
      await harness.render(
        React.createElement(
          "div",
          null,
          React.createElement(Component, { id: "ms", label: "A", options: OPTIONS }),
          React.createElement(Component, { id: "ms2", label: "B", options: OPTIONS })
        )
      );
      await flushDom();
      const fields = [harness.document.querySelector(selector), harness.document.querySelector(selector.replace("ms", "ms2"))];
      assert.ok(fields[0] && fields[1]);
      const listboxIds = [];
      const optionIds = [];
      for (const field of fields) {
        await act(async () => field.focus());
        await key(field, "ArrowDown");
        await flushDom();
        const id = field.getAttribute("aria-controls");
        assert.ok(id, "aria-controls do campo aberto");
        listboxIds.push(id);
        const lb = harness.document.getElementById(id);
        optionIds.push(...Array.from(lb.querySelectorAll('[role="option"]')).map((o) => o.id));
        await key(field, "Escape");
      }
      assert.notEqual(listboxIds[0], listboxIds[1], "listbox ids distintos");
      assert.equal(optionIds.length, 6);
      assert.equal(new Set(optionIds).size, 6, "ids de opcao sem colisao entre instancias");
    } finally {
      harness.restore();
    }
  });
}
