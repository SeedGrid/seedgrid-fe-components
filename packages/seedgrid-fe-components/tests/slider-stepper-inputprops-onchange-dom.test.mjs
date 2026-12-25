import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import React from "react";
import { act } from "react";
import { setupDomHarness, flushDom, dispatchInput, dispatchBlur, dispatchFocus } from "./dom-harness.mjs";

const require = createRequire(import.meta.url);
const Module = require("node:module");
const originalLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === "@tiptap/extension-text-style") {
    return { extend() { return { configure() { return this; } }; } };
  }
  return originalLoad.call(this, request, parent, isMain);
};
const { SgSlider, SgStepperInput } = require("../dist/sandbox.cjs");
Module._load = originalLoad;
const h = React.createElement;

// P243.F4.T19: inputProps.onChange/onBlur do consumidor compoe com o handler interno (nao o substitui).
for (const [name, Comp] of [["SgSlider", SgSlider], ["SgStepperInput", SgStepperInput]]) {
  test(`${name}: inputProps.onChange compoe (interno primeiro, depois o do consumidor)`, async () => {
    const harness = setupDomHarness();
    try {
      const calls = [];
      await harness.render(h(Comp, {
        id: "c", ariaLabel: "x", minValue: 0, maxValue: 100, defaultValue: 10,
        onChange: (v) => calls.push(`componente:${v}`),
        inputProps: { onChange: (e) => calls.push(`consumidor:${e.currentTarget.value}`) }
      }));
      await flushDom();
      const input = harness.document.querySelector("input#c");
      await dispatchInput(input, "42");
      await flushDom();
      assert.deepEqual(calls, ["componente:42", "consumidor:42"]);
      assert.equal(harness.document.querySelector("input#c").value, "42");
    } finally {
      harness.restore();
    }
  });

  test(`${name}: inputProps.onBlur do consumidor ainda roda`, async () => {
    const harness = setupDomHarness();
    try {
      let blurred = 0;
      await harness.render(h(Comp, { id: "c", ariaLabel: "x", defaultValue: 10, inputProps: { onBlur: () => { blurred++; } } }));
      await flushDom();
      const input = harness.document.querySelector("input#c");
      await dispatchFocus(input);
      await dispatchBlur(input);
      assert.equal(blurred, 1);
    } finally {
      harness.restore();
    }
  });

  test(`${name}: sem inputProps o componente continua atualizando e chamando onChange`, async () => {
    const harness = setupDomHarness();
    try {
      const calls = [];
      await harness.render(h(Comp, { id: "c", ariaLabel: "x", minValue: 0, maxValue: 100, defaultValue: 10, onChange: (v) => calls.push(v) }));
      await flushDom();
      await dispatchInput(harness.document.querySelector("input#c"), "7");
      await flushDom();
      assert.deepEqual(calls, [7]);
      assert.equal(harness.document.querySelector("input#c").value, "7");
    } finally {
      harness.restore();
    }
  });

  test(`${name}: com inputProps.onChange, o toque (useLateDefault) segue marcado: defaultValue tardio nao sobrescreve`, async () => {
    const harness = setupDomHarness();
    try {
      const mk = (dv) => h(Comp, { id: "c", ariaLabel: "x", minValue: 0, maxValue: 100, defaultValue: dv, followDefault: true, inputProps: { onChange: () => {} } });
      const { root } = await harness.render(mk(10));
      await flushDom();
      await dispatchInput(harness.document.querySelector("input#c"), "42");
      await flushDom();
      await act(async () => { root.render(mk(80)); });
      await flushDom();
      assert.equal(harness.document.querySelector("input#c").value, "42");
    } finally {
      harness.restore();
    }
  });
}
