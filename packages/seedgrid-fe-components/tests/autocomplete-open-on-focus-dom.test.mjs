import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import React from "react";
import { act } from "react";
import { setupDomHarness, flushDom } from "./dom-harness.mjs";

// P210.F3.T2 - openOnFocus do SgAutocomplete: o SgInputText deve respeitar o onFocus recebido via inputProps
// (antes o onFocus={handleFocus} depois do spread sobrescrevia o do chamador e a lista nunca abria ao focar).
const require = createRequire(import.meta.url);
const Module = require("node:module");
const originalLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === "@tiptap/extension-text-style") {
    return { extend() { return { configure() { return this; } }; } };
  }
  return originalLoad.call(this, request, parent, isMain);
};
const { SgAutocomplete, SgInputText } = require("../dist/sandbox.cjs");
Module._load = originalLoad;

const ITEMS = [
  { id: 1, label: "Argentina" },
  { id: 2, label: "Brasil" }
];

function Auto(props = {}) {
  const [value, setValue] = React.useState("");
  return React.createElement(SgAutocomplete, {
    id: "pais",
    label: "Pais",
    value,
    onChange: setValue,
    source: () => ITEMS,
    minLengthForSearch: 1,
    delay: 0,
    cacheEnabled: false,
    ...props
  });
}

async function focusInput(harness) {
  const input = harness.document.querySelector("input#pais");
  assert.ok(input, "input renderizado");
  await act(async () => input.focus());
  await flushDom();
  await flushDom();
  return input;
}

const options = (harness) => Array.from(harness.document.querySelectorAll('[role="option"]'));

test("com openOnFocus, focar o campo abre a lista", async () => {
  const harness = setupDomHarness();
  try {
    await harness.render(React.createElement(Auto, { openOnFocus: true }));
    await flushDom();
    const input = await focusInput(harness);
    assert.equal(input.getAttribute("aria-expanded"), "true");
    assert.equal(options(harness).length, ITEMS.length);
  } finally {
    harness.restore();
  }
});

test("sem openOnFocus, focar o campo nao abre a lista", async () => {
  const harness = setupDomHarness();
  try {
    await harness.render(React.createElement(Auto));
    await flushDom();
    const input = await focusInput(harness);
    assert.equal(input.getAttribute("aria-expanded"), "false");
    assert.equal(options(harness).length, 0);
  } finally {
    harness.restore();
  }
});

test("o onFocus do chamador (inputProps) tambem e chamado, com e sem openOnFocus", async () => {
  for (const openOnFocus of [true, false]) {
    const harness = setupDomHarness();
    try {
      let calls = 0;
      await harness.render(React.createElement(Auto, { openOnFocus, inputProps: { onFocus: () => { calls += 1; } } }));
      await flushDom();
      await focusInput(harness);
      assert.equal(calls, 1, `onFocus do chamador chamado uma vez (openOnFocus=${openOnFocus})`);
    } finally {
      harness.restore();
    }
  }
});

test("SgInputText: onFocus de inputProps e props.onEnter e onBlur de inputProps sao chamados junto com onEnter/onExit", async () => {
  const harness = setupDomHarness();
  try {
    const log = [];
    await harness.render(React.createElement(SgInputText, {
      id: "nome",
      label: "Nome",
      onEnter: () => log.push("enter"),
      onExit: () => log.push("exit"),
      inputProps: {
        onFocus: () => log.push("focus"),
        onBlur: () => log.push("blur")
      }
    }));
    await flushDom();
    const input = harness.document.querySelector("input#nome");
    await act(async () => input.focus());
    await act(async () => input.blur());
    await flushDom();
    assert.deepEqual(log, ["focus", "enter", "blur", "exit"]);
  } finally {
    harness.restore();
  }
});

// P243.F1.T5 - cenario do seedgrid-report: source assincrona, mapItem {key,label}, showDropDownButton,
// minLengthForSearch=0, allowCustomValue, onSelect e onChange. Ao reverter a chamada de
// resolvedInputProps.onFocus (SgInputText.tsx, handleFocus) o campo nao abre ao focar e este teste fica vermelho.
test("cenario do report: source assincrona + mapItem {key,label} + openOnFocus abre ao focar e seleciona", async () => {
  const harness = setupDomHarness();
  try {
    const changes = [];
    const selected = [];
    const RAW = [{ key: "r1", label: "Relatorio Um" }, { key: "r2", label: "Relatorio Dois" }];
    function Report() {
      const [value, setValue] = React.useState("");
      return React.createElement(SgAutocomplete, {
        id: "pais",
        label: "Relatorio",
        value,
        onChange: (v) => { changes.push(v); setValue(v); },
        source: async () => RAW,
        mapItem: (raw) => ({ id: raw.key, label: raw.label }),
        showDropDownButton: true,
        minLengthForSearch: 0,
        delay: 0,
        cacheEnabled: false,
        allowCustomValue: true,
        openOnFocus: true,
        onSelect: (item) => selected.push(item.id)
      });
    }
    await harness.render(React.createElement(Report));
    await flushDom();
    const input = await focusInput(harness);
    assert.equal(input.getAttribute("aria-expanded"), "true", "abre ao focar");
    assert.deepEqual(options(harness).map((o) => o.textContent.trim()), ["Relatorio Um", "Relatorio Dois"]);
    await act(async () => options(harness)[1].click());
    await flushDom();
    assert.deepEqual(selected, ["r2"]);
    assert.equal(changes.at(-1), "Relatorio Dois");
    assert.equal(input.value, "Relatorio Dois");
  } finally {
    harness.restore();
  }
});
