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
  if (request === "@tiptap/extension-text-style") {
    return { extend() { return { configure() { return this; } }; } };
  }
  return originalLoad.call(this, request, parent, isMain);
};
const { SgOrderList, SgPickList } = require("../dist/sandbox.cjs");
Module._load = originalLoad;
const h = React.createElement;

// P210.M - variantes candidatas (teste com NVDA): listbox APG com UM Tab stop (roving tabindex) e anuncio do OTP.
const items = [
  { label: "A", value: "a" },
  { label: "B", value: "b" },
  { label: "C", value: "c", enabled: false },
  { label: "D", value: "d" }
];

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
const tabStops = (list) => options(list).filter((o) => o.getAttribute("tabindex") === "0");
const key = (el, k, init = {}) => dispatchKeyboard(el, "keydown", { key: k, ...init });

test("SgOrderList: um unico tabindex=0 por listbox, itens sao li role=option sem botoes", async () => {
  await withDom(h(SgOrderList, { id: "ol", title: "Ordem", source: items }), (doc) => {
    const list = doc.querySelector('[role="listbox"]');
    assert.equal(list.querySelectorAll("button").length, 0);
    assert.equal(list.querySelectorAll("[tabindex]:not([tabindex='-1'])").length, 1);
    assert.equal(tabStops(list).length, 1);
    assert.equal(options(list)[0].getAttribute("tabindex"), "0");
    assert.equal(options(list)[2].getAttribute("aria-disabled"), "true");
    assert.equal(list.getAttribute("aria-multiselectable"), "true");
  });
});

test("SgOrderList: setas movem o foco (pulando desabilitado), Home/End, e o Tab stop acompanha o foco", async () => {
  await withDom(h(SgOrderList, { id: "ol", title: "Ordem", source: items }), async (doc) => {
    const list = doc.querySelector('[role="listbox"]');
    options(list)[0].focus();
    await key(options(list)[0], "ArrowDown");
    assert.ok(doc.activeElement === options(list)[1], "foco no item esperado");
    await key(options(list)[1], "ArrowDown");
    assert.ok(doc.activeElement === options(list)[3], "pula o item desabilitado");
    assert.ok(tabStops(list)[0] === options(list)[3], "Tab stop acompanha o foco");
    await key(options(list)[3], "ArrowUp");
    assert.ok(doc.activeElement === options(list)[1], "foco no item esperado");
    await key(options(list)[1], "End");
    assert.ok(doc.activeElement === options(list)[3], "foco no item esperado");
    await key(options(list)[3], "Home");
    assert.ok(doc.activeElement === options(list)[0], "foco no item esperado");
    // multiple: setas nao alteram a selecao
    assert.equal(options(list).filter((o) => o.getAttribute("aria-selected") === "true").length, 0);
  });
});

test("SgOrderList multiple: Espaco alterna, Shift+seta estende; single: a selecao acompanha o foco", async () => {
  await withDom(h(SgOrderList, { id: "ol", title: "Ordem", source: items }), async (doc) => {
    const list = doc.querySelector('[role="listbox"]');
    options(list)[0].focus();
    await key(options(list)[0], " ");
    assert.equal(options(list)[0].getAttribute("aria-selected"), "true");
    await key(options(list)[0], "ArrowDown", { shiftKey: true });
    assert.equal(options(list)[1].getAttribute("aria-selected"), "true");
    assert.equal(options(list)[0].getAttribute("aria-selected"), "true");
  });
  await withDom(h(SgOrderList, { id: "ol", title: "Ordem", source: items, selectionMode: "single" }), async (doc) => {
    const list = doc.querySelector('[role="listbox"]');
    assert.equal(list.getAttribute("aria-multiselectable"), null);
    options(list)[0].focus();
    await key(options(list)[0], "ArrowDown");
    assert.equal(options(list)[1].getAttribute("aria-selected"), "true");
    assert.equal(options(list)[0].getAttribute("aria-selected"), "false");
  });
});

test("SgOrderList: clique seleciona e Ctrl+Seta continua reordenando, mantendo o foco no item movido", async () => {
  let latest = null;
  await withDom(h(SgOrderList, { id: "ol", title: "Ordem", source: items, onChange: (v) => { latest = v; } }), async (doc) => {
    const list = doc.querySelector('[role="listbox"]');
    await dispatchMouse(options(list)[1], "click");
    assert.equal(options(list)[1].getAttribute("aria-selected"), "true");
    options(list)[1].focus();
    await key(options(list)[1], "ArrowDown", { ctrlKey: true });
    await flushDom();
    // C esta desabilitado e nao entra no movimento: B passa por cima de D? A ordem final e decidida por moveSelectionDown.
    assert.ok(latest, "onChange chamado");
    const movedIndex = latest.findIndex((i) => i.value === "b");
    assert.ok(movedIndex > 1);
    assert.equal(doc.activeElement.getAttribute("role"), "option", "foco REAL num option");
    assert.equal(doc.activeElement.textContent.trim().startsWith("B"), true, "foco segue o item movido");
    assert.equal(tabStops(list).length, 1);
  });
});

test("SgOrderList desabilitado: nenhum Tab stop", async () => {
  await withDom(h(SgOrderList, { id: "ol", title: "Ordem", source: items, enabled: false }), (doc) => {
    const list = doc.querySelector('[role="listbox"]');
    assert.equal(tabStops(list).length, 0);
    // falha na base (itens eram <button disabled> sem aria-disabled): agora sao li option com aria-disabled
    assert.ok(options(list).every((o) => o.tagName === "LI" && o.getAttribute("aria-disabled") === "true"));
  });
});

test("SgPickList: um Tab stop por listbox (origem e destino) e setas movem o foco", async () => {
  await withDom(h(SgPickList, { id: "pl", title: "Escolha", source: items, target: [{ label: "X", value: "x" }, { label: "Y", value: "y" }] }), async (doc) => {
    const lists = doc.querySelectorAll('[role="listbox"]');
    assert.equal(lists.length, 2);
    for (const l of lists) {
      assert.equal(l.querySelectorAll("button").length, 0);
      assert.equal(tabStops(l).length, 1);
    }
    const src = options(lists[0]);
    src[0].focus();
    await key(src[0], "ArrowDown");
    assert.ok(doc.activeElement === src[1], "foco no item esperado");
    await key(src[1], "ArrowDown");
    assert.ok(doc.activeElement === src[3], "pula desabilitado");
    await key(src[3], "Home");
    assert.ok(doc.activeElement === src[0], "foco no item esperado");
    await key(src[0], "Enter");
    assert.equal(src[0].getAttribute("aria-selected"), "true");
    const tgt = options(lists[1]);
    tgt[0].focus();
    await key(tgt[0], "End");
    assert.ok(doc.activeElement === tgt[1], "foco no item esperado");
  });
});

test("SgPickList: clique ainda seleciona e os botoes de transferencia seguem funcionando", async () => {
  let evt = null;
  await withDom(h(SgPickList, { id: "pl", title: "Escolha", source: items, target: [], onChange: (e) => { evt = e; } }), async (doc) => {
    const lists = doc.querySelectorAll('[role="listbox"]');
    await dispatchMouse(options(lists[0])[1], "click");
    assert.equal(options(lists[0])[1].getAttribute("aria-selected"), "true");
    const move = Array.from(doc.querySelectorAll("button")).find((b) => b.textContent === ">");
    await dispatchMouse(move, "click");
    assert.equal(evt.type, "moveToTarget");
    assert.deepEqual(evt.target.map((i) => i.value), ["b"]);
  });
});

test("SgOrderList single: onSelectionChange dispara a cada seta (selecao acompanha o foco)", async () => {
  const calls = [];
  await withDom(h(SgOrderList, { id: "ol", title: "Ordem", source: items, selectionMode: "single", onSelectionChange: (v) => calls.push(v) }), async (doc) => {
    const list = doc.querySelector('[role="listbox"]');
    options(list)[0].focus();
    await key(options(list)[0], "ArrowDown");
    await key(options(list)[1], "ArrowDown");
    assert.deepEqual(calls, [["b"], ["d"]]);
  });
});

test("Tab/Shift+Tab: keydown nao e interceptado e so ha um Tab stop (saida da lista por Tab). Travessia real de foco NAO PROVADA no jsdom", async () => {
  await withDom(h(SgOrderList, { id: "ol", title: "Ordem", source: items }), async (doc) => {
    const list = doc.querySelector('[role="listbox"]');
    options(list)[0].focus();
    const tab = await key(options(list)[0], "Tab");
    const shiftTab = await key(options(list)[0], "Tab", { shiftKey: true });
    assert.equal(tab.defaultPrevented, false);
    assert.equal(shiftTab.defaultPrevented, false);
    assert.equal(tabStops(list).length, 1);
  });
});

test("SgPickList: duplo clique move o item e o clique simples em item desabilitado nao seleciona nem move", async () => {
  let evt = null;
  await withDom(h(SgPickList, { id: "pl", title: "P", source: items, target: [], onChange: (e) => { evt = e; } }), async (doc) => {
    const lists = () => doc.querySelectorAll('[role="listbox"]');
    await dispatchMouse(options(lists()[0])[2], "click", { detail: 2 });
    assert.equal(evt, null, "duplo clique em desabilitado nao move");
    await dispatchMouse(options(lists()[0])[1], "click", { detail: 2 });
    assert.equal(evt.type, "moveToTarget");
    assert.deepEqual(evt.target.map((i) => i.value), ["b"]);
  });
});

test("SgPickList: foco num item transferido some do DOM e cai no body (comportamento ja existente, NAO tratado); 1 Tab stop por lista permanece", async () => {
  await withDom(h(SgPickList, { id: "pl", title: "P", source: items, target: [{ label: "X", value: "x" }] }), async (doc) => {
    const lists = () => doc.querySelectorAll('[role="listbox"]');
    await key(options(lists()[0])[1], " ");
    options(lists()[0])[1].focus();
    const move = Array.from(doc.querySelectorAll("button")).find((b) => b.textContent === ">");
    await dispatchMouse(move, "click");
    await flushDom();
    assert.ok(doc.activeElement === doc.body, "foco perdido no body apos transferir (pendencia registrada)");
    for (const l of lists()) assert.equal(tabStops(l).length, 1);
  });
});

test("SgOrderList: arrastar e soltar reordena (eventos dragstart/dragover/drop sinteticos)", async () => {
  let latest = null;
  await withDom(h(SgOrderList, { id: "ol", title: "Ordem", source: items, onChange: (v) => { latest = v; } }), async (doc) => {
    const list = doc.querySelector('[role="listbox"]');
    const fire = async (el, type) => {
      const ev = new globalThis.Event(type, { bubbles: true, cancelable: true });
      Object.defineProperty(ev, "dataTransfer", { value: { setData() {}, effectAllowed: "", dropEffect: "" } });
      await act(async () => { el.dispatchEvent(ev); });
    };
    const [a, , , d] = options(list);
    await fire(a, "dragstart");
    await fire(d, "dragover");
    await fire(d, "drop");
    assert.ok(latest, "onChange chamado pelo drop");
    assert.equal(latest[latest.length - 1].value === "a" || latest[2].value === "a", true);
    assert.equal(tabStops(list).length, 1);
  });
});

test("SgOrderList controlado com pai que atualiza em outro tick: Ctrl+seta mantem o foco no item movido", async () => {
  function Parent() {
    const [value, setValue] = React.useState(items);
    return h(SgOrderList, { id: "ol", title: "Ordem", source: items, value, onChange: (next) => { setTimeout(() => setValue(next), 30); } });
  }
  await withDom(h(Parent), async (doc) => {
    const list = doc.querySelector('[role="listbox"]');
    await dispatchMouse(options(list)[0], "click");
    options(list)[0].focus();
    await key(options(list)[0], "ArrowDown", { ctrlKey: true });
    await act(async () => { await new Promise((r) => setTimeout(r, 120)); });
    await flushDom();
    const active = doc.activeElement;
    assert.equal(active.getAttribute("role"), "option", "foco restaurado num option mesmo com atualizacao tardia do pai");
    assert.equal(active.textContent.trim().startsWith("A"), true);
    assert.equal(options(list)[1].textContent.trim().startsWith("A"), true, "A desceu uma posicao");
    assert.equal(tabStops(list).length, 1);
  });
});
