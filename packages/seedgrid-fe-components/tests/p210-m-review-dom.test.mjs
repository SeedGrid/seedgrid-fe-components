import assert from "node:assert/strict";
import test, { mock } from "node:test";
import { createRequire } from "node:module";
import React from "react";
import { act } from "react";
import { setupDomHarness, flushDom, dispatchKeyboard, dispatchMouse } from "./dom-harness.mjs";

const require = createRequire(import.meta.url);
const Module = require("node:module");
const originalLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === "@tiptap/extension-text-style") return { extend() { return { configure() { return this; } }; } };
  return originalLoad.call(this, request, parent, isMain);
};
const { SgOrderList, SgPickList } = require("../dist/sandbox.cjs");
Module._load = originalLoad;
const h = React.createElement;

// P210.M (revisao): select-none nos itens (antes eram <button>, texto nao selecionavel) e fim da pendencia de foco
// quando o usuario clica/foca outra coisa.
const items = [{ label: "A", value: "a" }, { label: "B", value: "b" }, { label: "D", value: "d" }];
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
const options = (root) => Array.from(root.querySelectorAll('[role="option"]'));
const key = (el, k, init = {}) => dispatchKeyboard(el, "keydown", { key: k, ...init });
const wait = (ms) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });

test("itens de SgOrderList e SgPickList tem select-none (texto nao selecionavel como nos antigos botoes)", async () => {
  await withDom(h(SgOrderList, { id: "ol", title: "O", source: items }), (doc) => {
    for (const o of options(doc)) assert.ok(o.classList.contains("select-none"), "OrderList");
  });
  await withDom(h(SgPickList, { id: "pl", title: "P", source: items, target: [{ label: "X", value: "x" }] }), (doc) => {
    const all = options(doc);
    assert.equal(all.length, 4);
    for (const o of all) assert.ok(o.classList.contains("select-none"), "PickList");
  });
});

// Pai controlado que so aplica a mudanca quando o teste manda (apply()).
function makeParent(extra) {
  const ctl = { apply: null, pending: null };
  function Parent() {
    const [value, setValue] = React.useState(items);
    ctl.apply = () => { if (ctl.pending) setValue(ctl.pending); };
    return h("div", null,
      h("input", { id: "other", "aria-label": "outro" }),
      h("div", { id: "plain", tabIndex: undefined }, "area nao focavel"),
      h(SgOrderList, { id: "ol", title: "O", source: items, value, ...extra, onChange: (n) => { ctl.pending = n; } }));
  }
  return { ctl, Parent };
}
async function ctrlDown(doc) {
  const list = doc.querySelector('[role="listbox"]');
  await dispatchMouse(options(list)[0], "click");
  options(list)[0].focus();
  await key(options(list)[0], "ArrowDown", { ctrlKey: true });
}

test("campo de texto focado depois do Ctrl+seta NAO perde o foco quando o pai re-renderiza", async () => {
  const { ctl, Parent } = makeParent();
  await withDom(h(Parent), async (doc) => {
    await ctrlDown(doc);
    doc.getElementById("other").focus();
    await act(async () => { ctl.apply(); });
    await flushDom();
    assert.ok(doc.activeElement === doc.getElementById("other"), "o foco ficou no campo de texto");
  });
});

test("mousedown em area nao focavel encerra a pendencia: re-render do pai nao devolve o foco ao item", async () => {
  const { ctl, Parent } = makeParent();
  await withDom(h(Parent), async (doc) => {
    await ctrlDown(doc);
    await dispatchMouse(doc.getElementById("plain"), "mousedown");
    doc.activeElement?.blur?.();
    await act(async () => { ctl.apply(); });
    await flushDom();
    assert.ok(doc.activeElement === doc.body, "foco nao foi devolvido");
  });
});

test("sem interacao do usuario o foco ainda volta ao item movido (pai tardio)", async () => {
  const { ctl, Parent } = makeParent();
  await withDom(h(Parent), async (doc) => {
    await ctrlDown(doc);
    await wait(20);
    await act(async () => { ctl.apply(); });
    await flushDom();
    assert.equal(doc.activeElement.getAttribute("role"), "option");
    assert.equal(doc.activeElement.textContent.trim().startsWith("A"), true);
  });
});

test("dois Ctrl+seta seguidos: o segundo mantem a pendencia ate o pai aplicar", async () => {
  const { ctl, Parent } = makeParent();
  await withDom(h(Parent), async (doc) => {
    await ctrlDown(doc);
    const list = doc.querySelector('[role="listbox"]');
    await key(options(list)[0], "ArrowDown", { ctrlKey: true });
    await wait(20);
    await act(async () => { ctl.apply(); });
    await flushDom();
    assert.equal(doc.activeElement.getAttribute("role"), "option");
    assert.equal(doc.activeElement.textContent.trim().startsWith("A"), true);
  });
});

test("expiracao de 2s da pendencia (relogio falso): pai que atualiza depois de 2s nao recebe o foco de volta", async () => {
  const { ctl, Parent } = makeParent();
  await withDom(h(Parent), async (doc) => {
    await ctrlDown(doc);
    mock.timers.enable({ apis: ["setTimeout"] });
    try {
      // o timer de 2s ja foi criado com o relogio real; recria com o falso: segundo Ctrl+seta substitui a pendencia
      const list = doc.querySelector('[role="listbox"]');
      await key(options(list)[0], "ArrowDown", { ctrlKey: true });
      mock.timers.tick(2100);
    } finally {
      mock.timers.reset();
    }
    doc.activeElement?.blur?.();
    await act(async () => { ctl.apply(); });
    await flushDom();
    assert.ok(doc.activeElement === doc.body, "pendencia expirou; foco nao devolvido");
  });
});
