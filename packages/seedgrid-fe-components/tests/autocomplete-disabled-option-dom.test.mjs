import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import React from "react";
import { act } from "react";
import { setupDomHarness, flushDom, dispatchMouse, dispatchKeyboard } from "./dom-harness.mjs";

// P243.F2.T6 (D8): opcao desabilitada fica na lista (aria-disabled, nome acessivel), sem
// aria-selected, e as setas a pulam; o aria-activedescendant nunca aponta para ela.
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

const FLAT = [
  { id: 1, label: "Praia" },
  { id: 2, label: "Prazo", enabled: false },
  { id: 3, label: "Prata" },
  { id: 4, label: "Prego", enabled: false }
];
const GROUPED = [
  { id: 1, label: "A1", group: "B" },
  { id: 2, label: "A2", group: "A", enabled: false },
  { id: 3, label: "A3", group: "A" },
  { id: 4, label: "B2", group: "B", enabled: false },
  { id: 5, label: "B3", group: "B" }
];

function Auto(props = {}) {
  const [value, setValue] = React.useState("");
  return React.createElement(SgAutocomplete, {
    id: "ac", label: "Campo", value, onChange: setValue, source: () => FLAT,
    minLengthForSearch: 1, delay: 0, cacheEnabled: false, showDropDownButton: true, ...props
  });
}
const getInput = (h) => h.document.querySelector("input#ac");
const options = (h) => Array.from(h.document.querySelectorAll('[role="option"]'));
async function open(h) {
  const buttons = getInput(h).closest("div.relative").querySelectorAll("button");
  const button = buttons[buttons.length - 1];
  await dispatchMouse(button, "mousedown");
  await dispatchMouse(button, "click");
  await flushDom();
  await flushDom();
}
async function key(input, k, init = {}) {
  const event = await dispatchKeyboard(input, "keydown", { key: k, ...init });
  await flushDom();
  return event;
}
const active = (h) => getInput(h).getAttribute("aria-activedescendant");

async function withHarness(props, fn) {
  const h = setupDomHarness();
  try {
    await h.render(React.createElement(Auto, props));
    await flushDom();
    await act(async () => getInput(h).focus());
    await open(h);
    await fn(h, getInput(h));
  } finally {
    h.restore();
  }
}

test("opcao desabilitada: aria-disabled, nome acessivel e sem aria-selected", async () => {
  await withHarness({}, async (h) => {
    const opts = options(h);
    assert.equal(opts.length, 4);
    for (const i of [1, 3]) {
      assert.equal(opts[i].getAttribute("aria-disabled"), "true");
      assert.equal(opts[i].getAttribute("aria-selected"), "false");
    }
    assert.equal(opts[1].textContent, "Prazo");
    assert.equal(opts[0].getAttribute("aria-selected"), "false");
  });
});

test("ArrowDown/ArrowUp pulam desabilitadas; activedescendant nunca aponta para elas", async () => {
  await withHarness({}, async (h, input) => {
    await key(input, "ArrowDown");
    assert.equal(active(h), "ac-option-0");
    await key(input, "ArrowDown");
    assert.equal(active(h), "ac-option-2", "pulou Prazo");
    await key(input, "ArrowDown");
    assert.equal(active(h), "ac-option-2", "ultima habilitada; Prego nao e alvo");
    await key(input, "ArrowUp");
    assert.equal(active(h), "ac-option-0", "pulou Prazo na volta");
    assert.equal(options(h)[2].getAttribute("aria-selected"), "false");
    assert.equal(options(h)[0].getAttribute("aria-selected"), "true");
  });
});

test("seta com a lista fechada abre na primeira/ultima habilitada", async () => {
  for (const [k, expected] of [["ArrowDown", "ac-option-0"], ["ArrowUp", "ac-option-2"]]) {
    const h = setupDomHarness();
    try {
      await h.render(React.createElement(Auto, { value: "p" }));
      await flushDom();
      await key(getInput(h), k);
      await flushDom();
      assert.equal(active(h), expected);
    } finally {
      h.restore();
    }
  }
});

test("Home/End mantem o comportamento do P210 (sem destaque) e nunca apontam para desabilitada", async () => {
  await withHarness({}, async (h, input) => {
    await key(input, "ArrowDown");
    for (const k of ["Home", "End"]) {
      await key(input, k);
      assert.equal(active(h), null);
      await key(input, "ArrowDown");
      assert.equal(active(h), "ac-option-0");
    }
  });
});

test("hover em desabilitada nao a ativa", async () => {
  await withHarness({}, async (h) => {
    // React deriva onMouseEnter de mouseover com relatedTarget fora da arvore gerenciada.
    const outside = h.document.body;
    await dispatchMouse(options(h)[1], "mouseover", { relatedTarget: outside });
    await flushDom();
    assert.equal(active(h), null);
    assert.equal(options(h)[1].getAttribute("aria-selected"), "false");
    assert.ok(!options(h)[1].className.includes("bg-muted/60"), "desabilitada sem destaque");
    // Com uma habilitada ja ativa, hover na desabilitada deve manter o destaque nela. (isActive e o
    // activedescendant ja filtram desabilitada, entao so este cenario revela a guarda do onMouseEnter.)
    await dispatchMouse(options(h)[2], "mouseover", { relatedTarget: outside });
    await flushDom();
    assert.equal(active(h), "ac-option-2", "controle: hover em habilitada ativa");
    await dispatchMouse(options(h)[1], "mouseover", { relatedTarget: outside });
    await flushDom();
    assert.equal(active(h), "ac-option-2", "hover na desabilitada nao tirou o destaque da habilitada");
    assert.equal(options(h)[2].getAttribute("aria-selected"), "true");
  });
});

test("grouped: setas seguem a ordem exibida e pulam desabilitadas", async () => {
  await withHarness({ source: () => GROUPED, grouped: true }, async (h, input) => {
    const enabledShown = options(h).filter((o) => o.getAttribute("aria-disabled") === null).map((o) => o.textContent);
    assert.deepEqual([...enabledShown].sort(), ["A1", "A3", "B3"]);
    const seen = [];
    for (let i = 0; i < 5; i++) {
      await key(input, "ArrowDown");
      const t = h.document.getElementById(active(h)).textContent;
      if (seen[seen.length - 1] !== t) seen.push(t);
    }
    assert.deepEqual(seen, enabledShown);
    const up = [];
    for (let i = 0; i < 5; i++) {
      await key(input, "ArrowUp");
      const t = h.document.getElementById(active(h)).textContent;
      if (up[up.length - 1] !== t) up.push(t);
    }
    assert.deepEqual(up, [...enabledShown].reverse().slice(1));
  });
});

test("tudo desabilitado: nada ativo e Enter nao seleciona", async () => {
  const all = FLAT.map((i) => ({ ...i, enabled: false }));
  let selected = null;
  await withHarness({ source: () => all, onSelect: (i) => { selected = i; } }, async (h, input) => {
    await key(input, "ArrowDown");
    await key(input, "ArrowDown");
    await key(input, "ArrowUp");
    assert.equal(active(h), null);
    assert.ok(options(h).every((o) => o.getAttribute("aria-selected") === "false"));
    await key(input, "Enter");
    assert.equal(selected, null);
  });
});

test("Enter seleciona a habilitada ativa; clique em desabilitada nao seleciona", async () => {
  let selected = null;
  await withHarness({ onSelect: (i) => { selected = i; } }, async (h, input) => {
    await dispatchMouse(options(h)[1], "click");
    await flushDom();
    assert.equal(selected, null);
    await key(input, "ArrowDown");
    await key(input, "ArrowDown");
    await key(input, "Enter");
    assert.equal(selected?.label, "Prata");
  });
});
