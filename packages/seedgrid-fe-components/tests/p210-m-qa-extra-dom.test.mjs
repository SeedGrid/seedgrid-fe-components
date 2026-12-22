import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import React from "react";
import { act } from "react";
import { setupDomHarness, flushDom, dispatchKeyboard, dispatchMouse, dispatchInput } from "./dom-harness.mjs";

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

// QA P210.M: bordas e matadores de mutantes dos testes p210-m-listbox-roving-dom.
const items = [
  { label: "A", value: "a" },
  { label: "B", value: "b" },
  { label: "C", value: "c", enabled: false },
  { label: "D", value: "d" }
];
async function withDom(element, fn) {
  const harness = setupDomHarness();
  try {
    const mounted = await harness.render(element);
    await flushDom();
    await fn(harness.document, { ...harness, ...mounted });
  } finally {
    harness.restore();
  }
}
const rerender = async (root, el) => { await act(async () => { root.render(el); }); await flushDom(); };
const options = (root) => Array.from(root.querySelectorAll('[role="option"]'));
const tabStops = (list) => options(list).filter((o) => o.getAttribute("tabindex") === "0");
const key = (el, k, init = {}) => dispatchKeyboard(el, "keydown", { key: k, ...init });
const OL = (props) => h(SgOrderList, { id: "ol", title: "Ordem", source: items, ...props });

test("mata mutante 'circula': nas pontas a seta nao da a volta", async () => {
  await withDom(OL({}), async (doc) => {
    const list = doc.querySelector('[role="listbox"]');
    options(list)[0].focus();
    await key(options(list)[0], "ArrowUp");
    assert.ok(doc.activeElement === options(list)[0], "ArrowUp no primeiro fica no primeiro");
    options(list)[3].focus();
    await key(options(list)[3], "ArrowDown");
    assert.ok(doc.activeElement === options(list)[3], "ArrowDown no ultimo fica no ultimo");
  });
  await withDom(h(SgPickList, { id: "pl", title: "P", source: items, target: [] }), async (doc) => {
    const src = options(doc.querySelectorAll('[role="listbox"]')[0]);
    src[0].focus();
    await key(src[0], "ArrowUp");
    assert.ok(doc.activeElement === src[0], "foco no item esperado");
    src[3].focus();
    await key(src[3], "ArrowDown");
    assert.ok(doc.activeElement === src[3], "foco no item esperado");
  });
});

test("mata mutante PickList single: selecao acompanha o foco", async () => {
  await withDom(h(SgPickList, { id: "pl", title: "P", source: items, target: [], selectionMode: "single" }), async (doc) => {
    const src = options(doc.querySelectorAll('[role="listbox"]')[0]);
    src[0].focus();
    await key(src[0], "ArrowDown");
    assert.equal(src[1].getAttribute("aria-selected"), "true");
    assert.equal(src[0].getAttribute("aria-selected"), "false");
    await key(src[1], "ArrowDown");
    assert.equal(src[3].getAttribute("aria-selected"), "true", "pulou o desabilitado e selecionou D");
    assert.equal(src.filter((o) => o.getAttribute("aria-selected") === "true").length, 1);
  });
});

test("mata mutante Ctrl+seta: o foco REAL fica no item movido (teste antigo era vacuo: body.textContent contem B)", async () => {
  await withDom(OL({}), async (doc) => {
    const list = doc.querySelector('[role="listbox"]');
    await dispatchMouse(options(list)[1], "click");
    options(list)[1].focus();
    await key(options(list)[1], "ArrowDown", { ctrlKey: true });
    await flushDom();
    const active = doc.activeElement;
    assert.equal(active.getAttribute("role"), "option", "foco esta num option, nao no body");
    assert.equal(active.textContent.trim().startsWith("B"), true);
    assert.equal(tabStops(list).length, 1);
    assert.ok(tabStops(list)[0] === active, "o Tab stop e o item movido");
    // segunda reordenacao seguida continua com o foco no item
    await key(active, "ArrowDown", { ctrlKey: true });
    await flushDom();
    assert.equal(doc.activeElement.getAttribute("role"), "option");
    assert.equal(doc.activeElement.textContent.trim().startsWith("B"), true);
  });
});

test("borda: lista vazia (OL e PL) nao quebra e nao tem Tab stop", async () => {
  await withDom(OL({ source: [] }), (doc) => {
    const list = doc.querySelector('[role="listbox"]');
    assert.equal(options(list).length, 0);
    assert.equal(list.querySelectorAll("[tabindex='0']").length, 0);
  });
  await withDom(h(SgPickList, { id: "pl", title: "P", source: [], target: [] }), (doc) => {
    for (const l of doc.querySelectorAll('[role="listbox"]')) assert.equal(l.querySelectorAll("[tabindex='0']").length, 0);
  });
});

test("borda: um so item - Tab stop unico, setas/Home/End nao mudam nada nem quebram", async () => {
  await withDom(OL({ source: [{ label: "A", value: "a" }], selectionMode: "single" }), async (doc) => {
    const o = options(doc.querySelector('[role="listbox"]'))[0];
    assert.equal(o.getAttribute("tabindex"), "0");
    o.focus();
    for (const k of ["ArrowDown", "ArrowUp", "Home", "End"]) {
      await key(o, k);
      assert.ok(doc.activeElement === o, "foco no item esperado");
    }
  });
});

test("borda: todos desabilitados e lista desabilitada - nenhum Tab stop, teclado nao seleciona", async () => {
  const dis = items.map((i) => ({ ...i, enabled: false }));
  await withDom(OL({ source: dis }), async (doc) => {
    const list = doc.querySelector('[role="listbox"]');
    assert.equal(tabStops(list).length, 0);
    for (const o of options(list)) assert.equal(o.getAttribute("aria-disabled"), "true");
    options(list)[0].focus(); // tabindex=-1 ainda aceita foco por script/clique
    await key(options(list)[0], " ");
    await key(options(list)[0], "ArrowDown");
    await dispatchMouse(options(list)[0], "click");
    assert.equal(options(list).filter((o) => o.getAttribute("aria-selected") === "true").length, 0);
  });
  await withDom(OL({ enabled: false }), async (doc) => {
    const list = doc.querySelector('[role="listbox"]');
    options(list)[0].focus();
    await key(options(list)[0], "ArrowDown");
    await key(options(list)[0], " ");
    await dispatchMouse(options(list)[0], "click");
    assert.equal(options(list).filter((o) => o.getAttribute("aria-selected") === "true").length, 0);
  });
  await withDom(h(SgPickList, { id: "pl", title: "P", source: items, target: [], enabled: false }), async (doc) => {
    const src = options(doc.querySelectorAll('[role="listbox"]')[0]);
    assert.equal(tabStops(doc.querySelectorAll('[role="listbox"]')[0]).length, 0);
    src[0].focus();
    await key(src[0], " ");
    await key(src[0], "Enter");
    await dispatchMouse(src[0], "click");
    assert.equal(src.filter((o) => o.getAttribute("aria-selected") === "true").length, 0);
  });
});

test("borda: item desabilitado nao recebe selecao por Espaco/Enter/clique (OL e PL)", async () => {
  await withDom(OL({}), async (doc) => {
    const list = doc.querySelector('[role="listbox"]');
    const c = options(list)[2];
    c.focus();
    await key(c, " ");
    await dispatchMouse(c, "click");
    assert.equal(c.getAttribute("aria-selected"), "false");
  });
  await withDom(h(SgPickList, { id: "pl", title: "P", source: items, target: [] }), async (doc) => {
    const c = options(doc.querySelectorAll('[role="listbox"]')[0])[2];
    c.focus();
    await key(c, " ");
    await key(c, "Enter");
    await dispatchMouse(c, "click");
    assert.equal(c.getAttribute("aria-selected"), "false");
  });
});

test("borda: item focado e removido -> sempre exatamente 1 Tab stop (OL)", async () => {
  await withDom(OL({}), async (doc, { root }) => {
    const list = () => doc.querySelector('[role="listbox"]');
    options(list())[3].focus();
    await flushDom();
    assert.equal(tabStops(list())[0].textContent.trim().startsWith("D"), true);
    await rerender(root, OL({ source: items.filter((i) => i.value !== "d") }));
    assert.equal(tabStops(list()).length, 1, "fallback para um item habilitado");
    assert.equal(tabStops(list())[0].textContent.trim().startsWith("A"), true);
  });
});

test("borda: troca total de dados - 1 Tab stop, no primeiro habilitado; item selecionado vira o Tab stop", async () => {
  await withDom(OL({}), async (doc, { root }) => {
    const list = () => doc.querySelector('[role="listbox"]');
    await rerender(root, OL({ source: [{ label: "X", value: "x", enabled: false }, { label: "Y", value: "y" }, { label: "Z", value: "z" }] }));
    assert.equal(tabStops(list()).length, 1);
    assert.equal(tabStops(list())[0].textContent.trim().startsWith("Y"), true, "pula o desabilitado");
    await dispatchMouse(options(list())[2], "click");
    assert.equal(tabStops(list()).length, 1);
    assert.equal(tabStops(list())[0].textContent.trim().startsWith("Z"), true, "selecionado sem foco previo vira o Tab stop");
  });
});

test("borda: clique no meio e depois seta parte do item clicado; multiple nao altera selecao; Shift+seta estende da ancora", async () => {
  await withDom(OL({}), async (doc) => {
    const list = doc.querySelector('[role="listbox"]');
    await dispatchMouse(options(list)[3], "click"); // D
    options(list)[3].focus();
    await key(options(list)[3], "ArrowUp");
    assert.ok(doc.activeElement === options(list)[1], "de D sobe para B (pula C desabilitado)");
    assert.deepEqual(options(list).map((o) => o.getAttribute("aria-selected")), ["false", "false", "false", "true"]);
    await key(options(list)[1], "ArrowUp", { shiftKey: true });
    assert.deepEqual(options(list).map((o) => o.getAttribute("aria-selected")), ["true", "true", "false", "true"], "Shift+seta de B para A: faixa ancora(D)..A sem o desabilitado");
  });
});

test("borda PL: filtro - Tab stop unico dentro do filtrado; setas so percorrem os filtrados", async () => {
  await withDom(h(SgPickList, { id: "pl", title: "P", source: items, target: [], showSourceFilter: true }), async (doc) => {
    const l = doc.querySelectorAll('[role="listbox"]')[0];
    const input = doc.querySelector("input");
    await dispatchInput(input, "D");
    await flushDom();
    assert.equal(options(l).length, 1);
    assert.equal(tabStops(l).length, 1);
    options(l)[0].focus();
    await key(options(l)[0], "ArrowUp");
    assert.ok(doc.activeElement === options(l)[0], "foco no item esperado");
    await dispatchInput(input, "");
    await flushDom();
    assert.equal(options(l).length, 4);
    assert.equal(tabStops(l).length, 1);
    await dispatchInput(input, "zzz");
    await flushDom();
    assert.equal(options(l).length, 0);
    assert.equal(l.querySelectorAll("[tabindex='0']").length, 0);
  });
});

test("borda PL: transferir todos e duplo clique mantem 1 Tab stop por lista", async () => {
  await withDom(h(SgPickList, { id: "pl", title: "P", source: items, target: [{ label: "X", value: "x" }] }), async (doc) => {
    const lists = () => doc.querySelectorAll('[role="listbox"]');
    const btn = (t) => Array.from(doc.querySelectorAll("button")).find((b) => b.textContent === t);
    // duplo clique em B (detail=2) move para o destino
    options(lists()[0])[1].focus();
    await dispatchMouse(options(lists()[0])[1], "click", { detail: 2 });
    await flushDom();
    assert.equal(options(lists()[1]).length, 2);
    for (const l of lists()) assert.ok(tabStops(l).length <= 1);
    assert.equal(tabStops(lists()[1]).length, 1);
    await dispatchMouse(btn(">>"), "click");
    await flushDom();
    // sobra so o desabilitado C na origem: origem sem Tab stop (inacessivel por Tab, aceitavel), destino com 1
    assert.equal(options(lists()[0]).length, 1);
    assert.equal(tabStops(lists()[0]).length, 0);
    assert.equal(tabStops(lists()[1]).length, 1);
    await dispatchMouse(btn("<<"), "click");
    await flushDom();
    assert.equal(tabStops(lists()[0]).length, 1);
    assert.equal(tabStops(lists()[1]).length, 0, "destino vazio");
  });
});
