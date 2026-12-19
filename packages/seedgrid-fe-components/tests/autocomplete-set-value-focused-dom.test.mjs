import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import React from "react";
import { act } from "react";
import { setupDomHarness, flushDom, dispatchInput, dispatchFocus, dispatchBlur } from "./dom-harness.mjs";

// P243.F2.T8 - value externo (form.setValue) com o campo focado. O guard `isFocusedRef` do commit 69dd5a5
// existe para o eco do proprio onChange (o pai devolve o que o usuario digitou) nao sobrescrever o texto; ele
// nao pode engolir um valor que veio de fora. Cenario de referencia: vetor g-campo-focado-setvalue.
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
const { useForm } = require("react-hook-form");

const base = { id: "campo", label: "Campo", source: () => [], minLengthForSearch: 1, delay: 0, cacheEnabled: false };

async function withForm(run) {
  const harness = setupDomHarness();
  try {
    const handle = {};
    function Form() {
      const form = useForm({ defaultValues: { f: "Alfa" } });
      handle.form = form;
      return React.createElement(SgAutocomplete, { ...base, name: "f", control: form.control });
    }
    await harness.render(React.createElement(Form));
    await flushDom();
    const input = () => harness.document.querySelector("input#campo");
    await run({ harness, handle, input });
  } finally {
    harness.restore();
  }
}

async function setValue(handle, v) {
  await act(async () => { handle.form.setValue("f", v); });
  await flushDom();
}

test("setValue com o campo focado atualiza o texto e o form fica coerente", async () => {
  await withForm(async ({ handle, input }) => {
    await dispatchFocus(input());
    await flushDom();
    await setValue(handle, "Gama");
    assert.equal(input().value, "Gama");
    assert.equal(handle.form.getValues("f"), "Gama");
  });
});

test("setValue focado e depois blur: texto e form seguem 'Gama' (igual ao Flutter)", async () => {
  await withForm(async ({ handle, input }) => {
    await dispatchFocus(input());
    await flushDom();
    await setValue(handle, "Gama");
    await dispatchBlur(input());
    await flushDom();
    assert.equal(input().value, "Gama");
    assert.equal(handle.form.getValues("f"), "Gama");
  });
});

test("setValue sem foco continua funcionando (controle)", async () => {
  await withForm(async ({ handle, input }) => {
    await setValue(handle, "Gama");
    assert.equal(input().value, "Gama");
    assert.equal(handle.form.getValues("f"), "Gama");
  });
});

test("setValue igual ao texto atual, focado: nada muda e onChange nao dispara", async () => {
  const harness = setupDomHarness();
  try {
    const seen = [];
    await harness.render(React.createElement(SgAutocomplete, { ...base, value: "Alfa", onChange: (v) => seen.push(v) }));
    await flushDom();
    const input = harness.document.querySelector("input#campo");
    await dispatchFocus(input);
    await flushDom();
    await harness.render(React.createElement(SgAutocomplete, { ...base, value: "Alfa", onChange: (v) => seen.push(v) }));
    await flushDom();
    assert.equal(harness.document.querySelector("input#campo").value, "Alfa");
    assert.deepEqual(seen, []);
  } finally {
    harness.restore();
  }
});

test("digitar focado com pai controlado nao e sobrescrito pelo eco (inclusive eco atrasado)", async () => {
  for (const lag of [false, true]) {
    const harness = setupDomHarness();
    try {
      function Parent() {
        const [v, setV] = React.useState("");
        const prev = React.useRef("");
        const shown = lag ? prev.current : v;
        return React.createElement(SgAutocomplete, {
          ...base,
          allowCustomValue: true,
          value: shown,
          onChange: (next) => { prev.current = v; setV(next); },
        });
      }
      await harness.render(React.createElement(Parent));
      await flushDom();
      const input = () => harness.document.querySelector("input#campo");
      await dispatchFocus(input());
      await flushDom();
      for (const t of ["a", "ab", "abc"]) {
        await dispatchInput(input(), t);
        await flushDom();
        assert.equal(input().value, t, `lag=${lag}: apos digitar '${t}'`);
      }
    } finally {
      harness.restore();
    }
  }
});

test("setValue focado depois de digitar vence o texto digitado (valor externo)", async () => {
  await withForm(async ({ handle, input }) => {
    await dispatchFocus(input());
    await flushDom();
    await dispatchInput(input(), "Alfx");
    await flushDom();
    await setValue(handle, "Gama");
    assert.equal(input().value, "Gama");
    await dispatchBlur(input());
    await flushDom();
    assert.equal(input().value, "Gama");
    assert.equal(handle.form.getValues("f"), "Gama");
  });
});
