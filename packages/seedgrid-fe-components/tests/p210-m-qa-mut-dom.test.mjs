import assert from "node:assert/strict";
import test from "node:test";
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
const { SgOrderList } = require("../dist/sandbox.cjs");
Module._load = originalLoad;
const h = React.createElement;

// P210.M QA: mata os mutantes pointerdown, focusin, nao-cancelar-anterior e nao-limpar-no-unmount.
const items = [{ label: "A", value: "a" }, { label: "B", value: "b" }, { label: "D", value: "d" }];
const options = (root) => Array.from(root.querySelectorAll('[role="option"]'));
const key = (el, k, init = {}) => dispatchKeyboard(el, "keydown", { key: k, ...init });

function makeParent() {
  const ctl = { apply: null, pending: null };
  function Parent() {
    const [value, setValue] = React.useState(items);
    ctl.apply = () => { if (ctl.pending) setValue(ctl.pending); };
    return h("div", null,
      h("input", { id: "other", "aria-label": "outro" }),
      h("div", { id: "plain" }, "area nao focavel"),
      h(SgOrderList, { id: "ol", title: "O", source: items, value, onChange: (n) => { ctl.pending = n; } }));
  }
  return { ctl, Parent };
}
async function withDom(element, fn) {
  const harness = setupDomHarness();
  try {
    const r = await harness.render(element);
    await flushDom();
    await fn(harness.document, harness, r);
  } finally {
    harness.restore();
  }
}
async function ctrlDown(doc) {
  const list = doc.querySelector('[role="listbox"]');
  await dispatchMouse(options(list)[0], "click");
  options(list)[0].focus();
  await key(options(list)[0], "ArrowDown", { ctrlKey: true });
}

test("pointerdown (sem mousedown) em area nao focavel encerra a pendencia", async () => {
  const { ctl, Parent } = makeParent();
  await withDom(h(Parent), async (doc, harness) => {
    await ctrlDown(doc);
    const Ev = harness.window.PointerEvent ?? harness.window.MouseEvent;
    await act(async () => { doc.getElementById("plain").dispatchEvent(new Ev("pointerdown", { bubbles: true })); });
    doc.activeElement?.blur?.();
    await act(async () => { ctl.apply(); });
    await flushDom();
    assert.ok(doc.activeElement === doc.body, "foco nao foi devolvido apos pointerdown");
  });
});

test("focusin fora da lista encerra a pendencia (mesmo que o foco depois saia)", async () => {
  const { ctl, Parent } = makeParent();
  await withDom(h(Parent), async (doc) => {
    await ctrlDown(doc);
    doc.getElementById("other").focus();
    doc.getElementById("other").blur();
    assert.ok(doc.activeElement === doc.body);
    await act(async () => { ctl.apply(); });
    await flushDom();
    assert.ok(doc.activeElement === doc.body, "foco nao foi devolvido apos focusin externo");
  });
});

test("segundo Ctrl+seta cancela o timer do primeiro: o timer antigo nao zera a pendencia nova (relogio real, ~2,3s)", async () => {
  const { ctl, Parent } = makeParent();
  await withDom(h(Parent), async (doc) => {
    const sleep = (ms) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
    await ctrlDown(doc);
    await sleep(1500);
    const list = doc.querySelector('[role="listbox"]');
    await key(options(list)[0], "ArrowDown", { ctrlKey: true });
    await sleep(700); // t=2200: o timer do 1o (2000) ja venceu; o do 2o (3500) nao
    doc.activeElement?.blur?.();
    await act(async () => { ctl.apply(); });
    await flushDom();
    assert.equal(doc.activeElement?.getAttribute?.("role"), "option", "pendencia do 2o Ctrl+seta ainda valia");
  });
});

test("desmontar a lista com pendencia remove os ouvidores do documento", async () => {
  const { Parent } = makeParent();
  await withDom(h(Parent), async (doc, harness, r) => {
    const net = {};
    const add = doc.addEventListener.bind(doc);
    const rem = doc.removeEventListener.bind(doc);
    const watched = new Set(["pointerdown", "mousedown", "focusin"]);
    doc.addEventListener = (t, fn, o) => { if (watched.has(t)) net[t] = (net[t] ?? 0) + 1; return add(t, fn, o); };
    doc.removeEventListener = (t, fn, o) => { if (watched.has(t)) net[t] = (net[t] ?? 0) - 1; return rem(t, fn, o); };
    await ctrlDown(doc);
    assert.ok(Object.values(net).some((n) => n > 0), "pendencia registrou ouvidores");
    await act(async () => { r.root.unmount(); });
    for (const t of watched) assert.equal(net[t] ?? 0, 0, `ouvidor ${t} vazou apos unmount`);
  });
});
