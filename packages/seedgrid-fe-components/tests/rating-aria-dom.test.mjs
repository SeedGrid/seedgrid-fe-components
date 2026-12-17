import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import React from "react";
import { setupDomHarness, flushDom, dispatchKeyboard } from "./dom-harness.mjs";

// P210.F3.T1 - SgRating como slider (APG): um unico foco, setas/Home/End, valor anunciado.
const require = createRequire(import.meta.url);
const Module = require("node:module");
const originalLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === "@tiptap/extension-text-style") {
    return { extend() { return { configure() { return this; } }; } };
  }
  return originalLoad.call(this, request, parent, isMain);
};
const { SgRating } = require("../dist/sandbox.cjs");
Module._load = originalLoad;

async function mount(props) {
  const harness = setupDomHarness();
  const { container } = await harness.render(React.createElement(SgRating, { id: "nota", label: "Nota", ...props }));
  await flushDom();
  return { harness, container, slider: () => container.querySelector('[role="slider"]') };
}

test("rating: slider com valores, texto do valor e rotulo", async () => {
  const { harness, container, slider } = await mount({ value: 3 });
  try {
    const el = slider();
    assert.ok(el, "role=slider existe");
    assert.equal(el.getAttribute("tabindex"), "0");
    assert.equal(el.getAttribute("aria-valuemin"), "0");
    assert.equal(el.getAttribute("aria-valuemax"), "5");
    assert.equal(el.getAttribute("aria-valuenow"), "3");
    assert.equal(el.getAttribute("aria-valuetext"), "3 of 5");
    const label = container.querySelector("label");
    assert.equal(el.getAttribute("aria-labelledby"), label.id);
  } finally {
    harness.restore();
  }
});

test("rating: setas, Home e End mudam o valor e chamam onChange", async () => {
  const changes = [];
  const { harness, slider } = await mount({ value: 2, onChange: (v) => changes.push(v) });
  try {
    await dispatchKeyboard(slider(), "keydown", { key: "ArrowRight" });
    assert.equal(slider().getAttribute("aria-valuenow"), "3");
    await dispatchKeyboard(slider(), "keydown", { key: "ArrowUp" });
    await dispatchKeyboard(slider(), "keydown", { key: "ArrowLeft" });
    assert.equal(slider().getAttribute("aria-valuenow"), "3");
    await dispatchKeyboard(slider(), "keydown", { key: "End" });
    assert.equal(slider().getAttribute("aria-valuenow"), "5");
    await dispatchKeyboard(slider(), "keydown", { key: "ArrowRight" });
    assert.equal(slider().getAttribute("aria-valuenow"), "5");
    await dispatchKeyboard(slider(), "keydown", { key: "Home" });
    assert.equal(slider().getAttribute("aria-valuenow"), "0");
    assert.deepEqual(changes, [3, 4, 3, 5, 0]);
  } finally {
    harness.restore();
  }
});

test("rating: allowHalf anda de 0,5 em 0,5", async () => {
  const { harness, slider } = await mount({ value: 1, allowHalf: true });
  try {
    await dispatchKeyboard(slider(), "keydown", { key: "ArrowRight" });
    assert.equal(slider().getAttribute("aria-valuenow"), "1.5");
    assert.equal(slider().getAttribute("aria-valuetext"), "1.5 of 5");
  } finally {
    harness.restore();
  }
});

test("rating: readOnly e disabled nao mudam valor e anunciam o estado", async () => {
  const changes = [];
  const ro = await mount({ value: 2, readOnly: true, onChange: (v) => changes.push(v) });
  try {
    assert.equal(ro.slider().getAttribute("aria-readonly"), "true");
    await dispatchKeyboard(ro.slider(), "keydown", { key: "ArrowRight" });
    assert.equal(ro.slider().getAttribute("aria-valuenow"), "2");
  } finally {
    ro.harness.restore();
  }
  const dis = await mount({ value: 2, enabled: false, onChange: (v) => changes.push(v) });
  try {
    assert.equal(dis.slider().getAttribute("aria-disabled"), "true");
    assert.equal(dis.slider().getAttribute("tabindex"), null);
    await dispatchKeyboard(dis.slider(), "keydown", { key: "ArrowRight" });
    assert.equal(dis.slider().getAttribute("aria-valuenow"), "2");
  } finally {
    dis.harness.restore();
  }
  assert.deepEqual(changes, []);
});

test("rating: aria-required e aria-invalid so quando required / erro", async () => {
  const plain = await mount({ value: 2 });
  try {
    assert.equal(plain.slider().getAttribute("aria-required"), null);
    assert.equal(plain.slider().getAttribute("aria-invalid"), null);
  } finally {
    plain.harness.restore();
  }
  const bad = await mount({ value: 2, required: true, error: "Obrigatorio" });
  try {
    assert.equal(bad.slider().getAttribute("aria-required"), "true");
    assert.equal(bad.slider().getAttribute("aria-invalid"), "true");
  } finally {
    bad.harness.restore();
  }
});

test("rating: botao cancelar fica fora do slider", async () => {
  const changes = [];
  const { harness, container, slider } = await mount({ value: 3, cancel: true, onChange: (v) => changes.push(v) });
  try {
    const buttons = [...container.querySelectorAll("button")];
    const cancelBtn = buttons.find((b) => !slider().contains(b));
    assert.ok(cancelBtn, "existe botao fora do slider");
    assert.equal(slider().contains(cancelBtn), false);
    assert.equal(slider().querySelector("button[title]"), null, "nenhum botao de cancelar dentro do slider");
  } finally {
    harness.restore();
  }
});

test("rating: allowHalf respeita os limites (End = maximo, nao passa dele, 0,5 em 0,5)", async () => {
  const changes = [];
  const { harness, slider } = await mount({ value: 4.5, allowHalf: true, onChange: (v) => changes.push(v) });
  try {
    await dispatchKeyboard(slider(), "keydown", { key: "ArrowRight" });
    assert.equal(slider().getAttribute("aria-valuenow"), "5");
    await dispatchKeyboard(slider(), "keydown", { key: "ArrowRight" });
    assert.equal(slider().getAttribute("aria-valuenow"), "5", "nao passa do maximo");
    await dispatchKeyboard(slider(), "keydown", { key: "ArrowLeft" });
    assert.equal(slider().getAttribute("aria-valuenow"), "4.5");
    await dispatchKeyboard(slider(), "keydown", { key: "Home" });
    assert.equal(slider().getAttribute("aria-valuenow"), "0");
    await dispatchKeyboard(slider(), "keydown", { key: "ArrowLeft" });
    assert.equal(slider().getAttribute("aria-valuenow"), "0", "nao passa do minimo");
    await dispatchKeyboard(slider(), "keydown", { key: "ArrowRight" });
    assert.equal(slider().getAttribute("aria-valuenow"), "0.5");
    await dispatchKeyboard(slider(), "keydown", { key: "End" });
    assert.equal(slider().getAttribute("aria-valuenow"), "5");
    assert.deepEqual(changes, [5, 4.5, 0, 0.5, 5]);
  } finally {
    harness.restore();
  }
});

test("rating: onChange nao dispara quando o valor nao muda (extremos)", async () => {
  const changes = [];
  const { harness, slider } = await mount({ value: 5, onChange: (v) => changes.push(v) });
  try {
    await dispatchKeyboard(slider(), "keydown", { key: "ArrowRight" });
    await dispatchKeyboard(slider(), "keydown", { key: "End" });
    assert.deepEqual(changes, [], "no maximo, nada muda");
  } finally {
    harness.restore();
  }
  const zero = await mount({ value: 0, onChange: (v) => changes.push(v) });
  try {
    await dispatchKeyboard(zero.slider(), "keydown", { key: "ArrowLeft" });
    await dispatchKeyboard(zero.slider(), "keydown", { key: "Home" });
    assert.deepEqual(changes, [], "em 0, nada muda");
  } finally {
    zero.harness.restore();
  }
});
