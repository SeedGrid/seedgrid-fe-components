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
const { SgDatatable } = require("../dist/sandbox.cjs");
Module._load = originalLoad;

const ROWS = [
  { id: 1, name: "Carlos" },
  { id: 2, name: "Ana" },
  { id: 3, name: "Bruno" }
];
const COLUMNS = [
  { field: "id", header: "Id", cardHidden: true },
  { field: "name", header: "Nome", cardTitle: true }
];

async function mount(props) {
  const harness = setupDomHarness();
  const { container } = await harness.render(
    React.createElement(SgDatatable, { value: ROWS, columns: COLUMNS, dataKey: "id", mobileMode: "cards", ...props })
  );
  await flushDom();
  return { harness, container };
}

test("cards com selecao: listbox/option, aria-selected explicito e roving tabindex", async () => {
  const { harness, container } = await mount({ selectionMode: "multiple" });
  try {
    const list = container.querySelector("[data-sg-datatable-cards] ul");
    assert.equal(list.getAttribute("role"), "listbox");
    assert.equal(list.getAttribute("aria-multiselectable"), "true");
    const cards = [...container.querySelectorAll("li[data-sg-card]")];
    assert.ok(cards.every((c) => c.getAttribute("role") === "option"));
    assert.ok(cards.every((c) => c.getAttribute("aria-selected") === "false"));
    assert.deepEqual(cards.map((c) => c.getAttribute("tabindex")), ["0", "-1", "-1"]);
  } finally {
    harness.restore();
  }
});

test("cards com selecao unica: sem aria-multiselectable", async () => {
  const { harness, container } = await mount({ selectionMode: "single" });
  try {
    const list = container.querySelector("[data-sg-datatable-cards] ul");
    assert.equal(list.getAttribute("role"), "listbox");
    assert.equal(list.getAttribute("aria-multiselectable"), null);
  } finally {
    harness.restore();
  }
});

test("cards sem selecao continuam list/listitem, sem tabindex", async () => {
  const { harness, container } = await mount({});
  try {
    assert.equal(container.querySelector("[data-sg-datatable-cards] ul").getAttribute("role"), "list");
    const first = container.querySelector("li[data-sg-card]");
    assert.equal(first.getAttribute("role"), null);
    assert.equal(first.getAttribute("tabindex"), null);
    assert.equal(first.getAttribute("aria-selected"), null);
  } finally {
    harness.restore();
  }
});

test("cards: setas, Home/End movem o foco; Enter e Espaco selecionam", async () => {
  const events = [];
  const { harness, container } = await mount({ selectionMode: "multiple", onSelectionChange: (s) => events.push(s) });
  try {
    const cards = () => [...container.querySelectorAll("li[data-sg-card]")];
    // Nunca passar elemento DOM a assert.equal: ao falhar o Node gera diff do objeto inteiro e trava.
    const focusedIndex = () => cards().indexOf(harness.document.activeElement);
    cards()[0].focus();
    assert.equal(focusedIndex(), 0, "card 0 deve aceitar foco (tabindex)");
    await dispatchKeyboard(cards()[0], "keydown", { key: "ArrowDown" });
    assert.equal(focusedIndex(), 1, "foco deveria estar no card 1");
    assert.deepEqual(cards().map((c) => c.getAttribute("tabindex")), ["-1", "0", "-1"]);
    await dispatchKeyboard(cards()[1], "keydown", { key: "End" });
    assert.equal(focusedIndex(), 2, "foco deveria estar no card 2");
    await dispatchKeyboard(cards()[2], "keydown", { key: "ArrowUp" });
    assert.equal(focusedIndex(), 1, "foco deveria estar no card 1");
    await dispatchKeyboard(cards()[1], "keydown", { key: "Home" });
    assert.equal(focusedIndex(), 0, "foco deveria estar no card 0");
    await dispatchKeyboard(cards()[0], "keydown", { key: "Enter" });
    assert.deepEqual(events.at(-1).map((r) => r.id), [1]);
    assert.equal(cards()[0].getAttribute("aria-selected"), "true");
    await dispatchKeyboard(cards()[0], "keydown", { key: " " });
    assert.equal(cards()[0].getAttribute("aria-selected"), "false");
  } finally {
    harness.restore();
  }
});

test("cards: carregando e vazio ficam em regiao role=status (aria-live polite)", async () => {
  const empty = await mount({ value: [], emptyMessage: "Nada aqui" });
  try {
    const status = empty.container.querySelector('[data-sg-datatable-cards] [role="status"]');
    assert.ok(status);
    assert.equal(status.getAttribute("aria-live"), "polite");
    assert.ok(status.querySelector('[data-sg-card-state="empty"]'));
  } finally {
    empty.harness.restore();
  }
  const loading = await mount({ loading: true });
  try {
    const status = loading.container.querySelector('[data-sg-datatable-cards] [role="status"]');
    assert.ok(status.querySelector('[data-sg-card-state="loading"]'));
  } finally {
    loading.harness.restore();
  }
});
