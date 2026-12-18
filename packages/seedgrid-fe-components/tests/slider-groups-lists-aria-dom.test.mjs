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

// P210.F3.T1 (grupo g) - SgSlider, SgCheckboxGroup, SgRadioGroup, SgOrderList, SgPickList: detalhes de ARIA.
const { SgSlider, SgCheckboxGroup, SgRadioGroup, SgOrderList, SgPickList } = COMPONENTS;
const options = [{ label: "A", value: "a" }, { label: "B", value: "b" }];

test("SgSlider com erro: aria-describedby aponta para o texto de erro (role=alert)", async () => {
  const harness = setupDomHarness();
  try {
    await harness.render(h(SgSlider, { id: "s", ariaLabel: "Volume", error: "Muito alto" }));
    await flushDom();
    const input = harness.document.querySelector("input#s");
    assert.ok(ids(input).includes("s-error"));
    const error = harness.document.querySelector("#s-error");
    assert.equal(error.getAttribute("role"), "alert");
    assert.equal(input.getAttribute("aria-invalid"), "true");
  } finally {
    harness.restore();
  }
});

test("SgSlider sem erro: sem aria-describedby", async () => {
  await withDom(h(SgSlider, { id: "s", ariaLabel: "Volume" }), (doc) => {
    assert.equal(doc.querySelector("input#s").getAttribute("aria-describedby"), null);
  });
});

test("SgCheckboxGroup: role=group sem aria-readonly/aria-required (nao suportados) e erro ligado ao grupo", async () => {
  const harness = setupDomHarness();
  try {
    await harness.render(h(SgCheckboxGroup, { id: "cg", title: "Opcoes", source: options, readOnly: true, required: true, error: "Escolha" }));
    await flushDom();
    const group = harness.document.querySelector('[role="group"]');
    assert.equal(group.getAttribute("aria-readonly"), null);
    assert.equal(group.getAttribute("aria-required"), null);
    assert.ok(ids(group).includes("cg-error"));
    assert.equal(harness.document.querySelector("#cg-error").getAttribute("role"), "alert");
  } finally {
    harness.restore();
  }
});

test("SgRadioGroup: radiogroup mantem readonly/required e liga o erro (aria-invalid, aria-describedby)", async () => {
  const harness = setupDomHarness();
  try {
    await harness.render(h(SgRadioGroup, { id: "rg", title: "Opcoes", source: options, readOnly: true, required: true, error: "Escolha" }));
    await flushDom();
    const group = harness.document.querySelector('[role="radiogroup"]');
    assert.equal(group.getAttribute("aria-readonly"), "true");
    assert.equal(group.getAttribute("aria-required"), "true");
    assert.equal(group.getAttribute("aria-invalid"), "true");
    assert.ok(ids(group).includes("rg-error"));
    assert.equal(harness.document.querySelector("#rg-error").getAttribute("role"), "alert");
  } finally {
    harness.restore();
  }
});

// P210.M: os itens agora sao <li role="option"> filhos diretos do listbox (padrao APG, um Tab stop por lista);
// antes eram <li role="none"> com <button role="option">. Os <li> que sobram (mensagem vazia, area de soltar) seguem role="none".
test("SgOrderList: filhos do listbox sao option (ou none) e o listbox tem nome acessivel", async () => {
  await withDom(h(SgOrderList, { id: "ol", title: "Ordem", source: options }), (doc) => {
    const list = doc.querySelector('[role="listbox"]');
    assert.equal(list.getAttribute("aria-label"), "Ordem");
    const lis = list.querySelectorAll(":scope > li");
    assert.ok(lis.length > 0);
    for (const li of lis) assert.ok(["option", "none"].includes(li.getAttribute("role")));
    assert.equal(list.querySelectorAll(':scope > li[role="option"]').length, options.length);
    assert.equal(list.querySelectorAll("button").length, 0);
  });
});

test("SgPickList: filhos dos dois listbox sao option (ou none)", async () => {
  await withDom(h(SgPickList, { id: "pl", title: "Escolha", source: options, target: [] }), (doc) => {
    const lists = doc.querySelectorAll('[role="listbox"]');
    assert.equal(lists.length, 2);
    for (const l of lists) {
      const lis = l.querySelectorAll(":scope > li");
      assert.ok(lis.length > 0);
      for (const li of lis) assert.ok(["option", "none"].includes(li.getAttribute("role")));
    }
    assert.equal(lists[0].querySelectorAll(':scope > li[role="option"]').length, options.length);
  });
});
