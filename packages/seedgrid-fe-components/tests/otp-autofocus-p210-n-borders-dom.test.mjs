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
const { SgInputOTP } = require("../dist/sandbox.cjs");
Module._load = originalLoad;

// P210.N - bordas do autoFocus do SgInputOTP. Compara indices (nao nos DOM) para a falha ser legivel.
function slots(h) {
  return Array.from(h.document.querySelectorAll('input[id^="otp-slot-"]'));
}
function focusedIndex(h) {
  return slots(h).findIndex((s) => s === h.document.activeElement);
}
async function focusedFor(props) {
  const h = setupDomHarness();
  try {
    await h.render(React.createElement(SgInputOTP, { id: "otp", label: "Codigo", ...props }));
    await flushDom();
    return focusedIndex(h);
  } finally {
    h.restore();
  }
}

test("autoFocus: borda de valor inicial", async () => {
  assert.equal(await focusedFor({ autoFocus: true }), 0);
  assert.equal(await focusedFor({ autoFocus: true, defaultValue: "12" }), 2);
  assert.equal(await focusedFor({ autoFocus: true, defaultValue: "123456" }), 5);
  assert.equal(await focusedFor({ autoFocus: true, value: "1234" }), 4);
});

test("autoFocus: desabilitado/somente leitura/ausente nao foca", async () => {
  assert.equal(await focusedFor({ autoFocus: true, enabled: false }), -1);
  assert.equal(await focusedFor({ autoFocus: true, readOnly: true }), -1);
  assert.equal(await focusedFor({ autoFocus: true, inputProps: { disabled: true } }), -1);
  assert.equal(await focusedFor({ autoFocus: true, inputProps: { readOnly: true } }), -1);
  assert.equal(await focusedFor({}), -1);
  assert.equal(await focusedFor({ autoFocus: false }), -1);
});

test("autoFocus: inputProps.autoFocus sozinho foca (primeiro vazio); prop de topo false vence", async () => {
  assert.equal(await focusedFor({ inputProps: { autoFocus: true } }), 0);
  assert.equal(await focusedFor({ inputProps: { autoFocus: true }, defaultValue: "12" }), 2);
  assert.equal(await focusedFor({ autoFocus: false, inputProps: { autoFocus: true } }), -1);
  assert.equal(await focusedFor({ autoFocus: true, inputProps: { autoFocus: false } }), 0);
});

test("autoFocus: remontagem refoca; re-render nao rouba o foco", async () => {
  const h = setupDomHarness();
  try {
    const el = (extra) => React.createElement(SgInputOTP, { id: "otp", label: "Codigo", autoFocus: true, ...extra });
    const { root, container } = await h.render(el({}));
    await flushDom();
    assert.equal(focusedIndex(h), 0);
    // move o foco para fora e re-renderiza: nao deve voltar
    const outside = h.document.createElement("button");
    h.document.body.appendChild(outside);
    outside.focus();
    await act(async () => { root.render(el({ hintText: "x" })); });
    await flushDom();
    assert.equal(focusedIndex(h), -1);
    // remonta
    await act(async () => { root.unmount(); });
    const r2 = await h.render(el({ defaultValue: "123" }));
    await flushDom();
    assert.equal(focusedIndex(h), 3);
    void container; void r2;
  } finally {
    h.restore();
  }
});
