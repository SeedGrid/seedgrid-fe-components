import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import React from "react";
import { act } from "react";
import { setupDomHarness, flushDom } from "./dom-harness.mjs";

// P243.F1.T1 - SgAutocomplete com itens "soltos" (string, number, objeto com id/value/key/label e
// label/name/description/title) sem mapItem. Regras de referencia: defaultMapItem do SgCombobox.tsx:48 e
// sgDefaultMapItem do Flutter. Defeito R1 corrigido (toItem usa o defaultMapItem interno).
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

function Auto(props) {
  const [value, setValue] = React.useState("");
  return React.createElement(SgAutocomplete, {
    id: "campo",
    label: "Campo",
    value,
    onChange: setValue,
    minLengthForSearch: 0,
    delay: 0,
    cacheEnabled: false,
    openOnFocus: true,
    ...props
  });
}

async function openAndRead(items) {
  const harness = setupDomHarness();
  const errors = [];
  const originalError = console.error;
  console.error = (...args) => { errors.push(args.map(String).join(" ")); };
  try {
    await harness.render(React.createElement(Auto, { source: () => items }));
    await flushDom();
    const input = harness.document.querySelector("input#campo");
    await act(async () => input.focus());
    await flushDom();
    await flushDom();
    const texts = Array.from(harness.document.querySelectorAll('[role="option"]')).map((o) => o.textContent.trim());
    const keyWarnings = errors.filter((e) => /unique "key"|key prop/i.test(e));
    return { texts, keyWarnings };
  } finally {
    console.error = originalError;
    harness.restore();
  }
}

// O React avisa de key uma vez por processo; por isso o aviso fica no primeiro caso e o texto em outro.
test("strings soltas: sem aviso de key do React", async () => {
  const { keyWarnings } = await openAndRead(["Alpha", "Beta"]);
  assert.deepEqual(keyWarnings, [], "aviso de key do React");
});

test("strings soltas: opcoes com o texto Alpha/Beta", async () => {
  const { texts } = await openAndRead(["Alpha", "Beta"]);
  assert.deepEqual(texts, ["Alpha", "Beta"]);
});

test("numbers soltos: opcoes com o texto 1/2", async () => {
  const { texts } = await openAndRead([1, 2]);
  assert.deepEqual(texts, ["1", "2"]);
});

test("objeto {id,label}", async () => {
  const { texts } = await openAndRead([{ id: 1, label: "Um" }, { id: 2, label: "Dois" }]);
  assert.deepEqual(texts, ["Um", "Dois"]);
});

test("objeto {value,name}: id <- value, label <- name", async () => {
  const { texts } = await openAndRead([{ value: "a", name: "Nome A" }, { value: "b", name: "Nome B" }]);
  assert.deepEqual(texts, ["Nome A", "Nome B"]);
});

test("objeto {key,description}: id <- key, label <- description", async () => {
  const { texts } = await openAndRead([{ key: "k1", description: "Desc 1" }, { key: "k2", description: "Desc 2" }]);
  assert.deepEqual(texts, ["Desc 1", "Desc 2"]);
});

test("objeto {key,title}: label <- title", async () => {
  const { texts } = await openAndRead([{ key: "k1", title: "Titulo 1" }, { key: "k2", title: "Titulo 2" }]);
  assert.deepEqual(texts, ["Titulo 1", "Titulo 2"]);
});

test("objeto so com label: id <- label (texto ja aparece; o id faltante nao e observado aqui)", async () => {
  const { texts } = await openAndRead([{ label: "So label" }, { label: "Outro" }]);
  assert.deepEqual(texts, ["So label", "Outro"]);
});

// P243.F2.T5 - objeto que ja e item (id + label string) passa inalterado (icon/description preservados).
test("objeto {id,label,icon} chega ao renderItem com icon", async () => {
  const seen = [];
  const harness = setupDomHarness();
  try {
    await harness.render(React.createElement(Auto, {
      source: () => [{ id: 1, label: "Um", icon: "I1" }, { id: 2, label: "Dois", icon: "I2" }],
      renderItem: (item) => { seen.push(item.icon); return `${item.label}-${item.icon}`; }
    }));
    await flushDom();
    const input = harness.document.querySelector("input#campo");
    await act(async () => input.focus());
    await flushDom();
    await flushDom();
    const texts = Array.from(harness.document.querySelectorAll('[role="option"]')).map((o) => o.textContent.trim());
    assert.deepEqual(texts, ["Um-I1", "Dois-I2"]);
    assert.ok(seen.includes("I1") && seen.includes("I2"));
  } finally {
    harness.restore();
  }
});

test("objeto {id,label,description} chega ao onSelect e ao renderValue com description", async () => {
  const selected = [];
  const rendered = [];
  const harness = setupDomHarness();
  try {
    await harness.render(React.createElement(Auto, {
      source: () => [{ id: "a", label: "Alfa", description: "Desc A" }],
      onSelect: (item) => selected.push(item.description),
      renderValue: (item) => { rendered.push(item?.description); return item ? `v:${item.description}` : null; }
    }));
    await flushDom();
    const input = harness.document.querySelector("input#campo");
    await act(async () => input.focus());
    await flushDom();
    await flushDom();
    const opt = harness.document.querySelector('[role="option"]');
    await act(async () => { opt.dispatchEvent(new harness.window.MouseEvent("mousedown", { bubbles: true })); opt.click(); });
    await flushDom();
    assert.deepEqual(selected, ["Desc A"]);
    assert.ok(rendered.includes("Desc A"), `renderValue viu: ${JSON.stringify(rendered)}`);
  } finally {
    harness.restore();
  }
});
