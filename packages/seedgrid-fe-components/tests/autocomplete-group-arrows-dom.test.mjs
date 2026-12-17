import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import React from "react";
import { act } from "react";
import { setupDomHarness, flushDom, dispatchMouse, dispatchKeyboard } from "./dom-harness.mjs";

// P210.F3.T1 - SgAutocomplete com `grouped`: ArrowUp/ArrowDown seguem a ordem exibida
// (agrupada por titulo), nao a ordem do array de dados. Itens desabilitados continuam
// ALCANCAVEIS pelas setas (aria-disabled; Enter nao os seleciona); so a abertura por teclado
// (primeiro/ultimo) os pula.
// Casos 1 a 3 (agrupado) falham no codigo antigo; o caso 4 (sem grupo) e GUARDA DE REGRESSAO
// e passa tambem no codigo antigo.
const require = createRequire(import.meta.url);
const Module = require("node:module");
const originalLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === "@tiptap/extension-text-style") {
    return { extend() { return { configure() { return this; } }; } };
  }
  return originalLoad.call(this, request, parent, isMain);
};
const { SgAutocomplete } = require("../dist/sandbox.cjs");
Module._load = originalLoad;

// Ordem do array: Afghanistan(A), Brazil(B), Albania(A), Argentina(A, desabilitado), Bolivia(B)
// Ordem exibida:  Afghanistan, Albania, Argentina(off) | Brazil, Bolivia
const MIXED = [
  { id: 1, label: "Afghanistan", group: "A" },
  { id: 2, label: "Brazil", group: "B" },
  { id: 3, label: "Albania", group: "A" },
  { id: 4, label: "Argentina", group: "A", enabled: false },
  { id: 5, label: "Bolivia", group: "B" }
];

function Auto(props = {}) {
  const [value, setValue] = React.useState("");
  return React.createElement(SgAutocomplete, {
    id: "pais", label: "Pais", value, onChange: setValue,
    source: () => MIXED, minLengthForSearch: 0, delay: 0, cacheEnabled: false,
    showDropDownButton: true, ...props
  });
}

const input = (h) => h.document.querySelector("input#pais");
async function open(h) {
  const wrapper = input(h).closest("div.relative");
  const buttons = wrapper.querySelectorAll("button");
  const button = buttons[buttons.length - 1];
  await dispatchMouse(button, "mousedown");
  await dispatchMouse(button, "click");
  await flushDom();
  await flushDom();
}
async function key(h, k) {
  await dispatchKeyboard(input(h), "keydown", { key: k });
  await flushDom();
}
const activeLabel = (h) => {
  const id = input(h).getAttribute("aria-activedescendant");
  return id ? h.document.getElementById(id)?.textContent : null;
};

async function withOpen(props, fn) {
  const h = setupDomHarness();
  try {
    await h.render(React.createElement(Auto, props));
    await flushDom();
    await act(async () => input(h).focus());
    await open(h);
    await fn(h);
  } finally {
    h.restore();
  }
}

test("agrupado: ArrowDown segue a ordem exibida (Afghanistan -> Albania, nao Brazil) e alcanca o desabilitado", async () => {
  await withOpen({ grouped: true }, async (h) => {
    await key(h, "ArrowDown");
    assert.equal(activeLabel(h), "Afghanistan");
    await key(h, "ArrowDown");
    assert.equal(activeLabel(h), "Albania");
    await key(h, "ArrowDown");
    assert.equal(activeLabel(h), "Argentina", "desabilitado continua alcancavel (aria-disabled)");
    await key(h, "ArrowDown");
    assert.equal(activeLabel(h), "Brazil", "depois do ultimo do grupo A vem o grupo B");
    await key(h, "ArrowDown");
    assert.equal(activeLabel(h), "Bolivia");
    await key(h, "ArrowDown");
    assert.equal(activeLabel(h), "Bolivia", "no fim nao circula");
  });
});

test("agrupado: ArrowUp segue a ordem exibida de baixo para cima", async () => {
  await withOpen({ grouped: true }, async (h) => {
    await key(h, "ArrowUp"); // abre ja aberta: destaca o primeiro habilitado
    assert.equal(activeLabel(h), "Afghanistan");
    for (let i = 0; i < 6; i++) await key(h, "ArrowDown");
    assert.equal(activeLabel(h), "Bolivia");
    await key(h, "ArrowUp");
    assert.equal(activeLabel(h), "Brazil");
    await key(h, "ArrowUp");
    assert.equal(activeLabel(h), "Argentina");
    await key(h, "ArrowUp");
    assert.equal(activeLabel(h), "Albania");
    await key(h, "ArrowUp");
    assert.equal(activeLabel(h), "Afghanistan");
    await key(h, "ArrowUp");
    assert.equal(activeLabel(h), "Afghanistan", "no inicio nao circula");
  });
});

test("agrupado: Home/End seguem movendo o cursor do texto (tiram o destaque)", async () => {
  for (const k of ["Home", "End"]) {
    await withOpen({ grouped: true }, async (h) => {
      await key(h, "ArrowDown");
      await key(h, "ArrowDown");
      assert.equal(activeLabel(h), "Albania");
      await key(h, k);
      assert.equal(activeLabel(h), null, k);
    });
  }
});

test("sem grupo (GUARDA DE REGRESSAO, passa tambem no codigo antigo): segue a ordem do array e alcanca o desabilitado", async () => {
  await withOpen({}, async (h) => {
    const seen = [];
    for (let i = 0; i < 5; i++) {
      await key(h, "ArrowDown");
      seen.push(activeLabel(h));
    }
    assert.deepEqual(seen, ["Afghanistan", "Brazil", "Albania", "Argentina", "Bolivia"]);
  });
});
