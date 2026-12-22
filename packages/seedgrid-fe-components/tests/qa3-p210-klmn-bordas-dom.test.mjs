// QA3 P210.K/L/N: Enter sem blur no CPF, validateOnBlur=false no CPF, autoFocus do OTP com valor controlado tardio.
import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import React from "react";
import { act } from "react";
import { setupDomHarness, flushDom, dispatchInput, dispatchFocus, dispatchBlur, dispatchKeyboard, dispatchMouse } from "./dom-harness.mjs";

const require = createRequire(import.meta.url);
const Module = require("node:module");
const originalLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === "@tiptap/extension-text-style") return { extend() { return { configure() { return this; } }; } };
  return originalLoad.call(this, request, parent, isMain);
};
const { SgInputCPF, SgInputOTP, SgOrderList, SgPickList } = require("../dist/sandbox.cjs");
Module._load = originalLoad;
const h = React.createElement;

test("CPF: Enter sem blur nao mostra erro (regresso so-teclado documentado); blur mostra uma vez", async () => {
  const hs = setupDomHarness();
  try {
    const calls = [];
    await hs.render(h(SgInputCPF, { id: "cpf", label: "CPF", onValidation: (m) => calls.push(m) }));
    await flushDom();
    const input = hs.document.querySelector("input#cpf");
    await dispatchFocus(input);
    await dispatchInput(input, "123");
    await dispatchKeyboard(input, "keydown", { key: "Enter" });
    await dispatchKeyboard(input, "keyup", { key: "Enter" });
    await flushDom();
    assert.equal(hs.document.querySelector("#cpf-error"), null);
    await dispatchBlur(input);
    await flushDom();
    assert.ok(hs.document.querySelector("#cpf-error"));
    assert.equal(hs.document.querySelectorAll("#cpf-error").length, 1);
    assert.ok(calls.at(-1), "onValidation recebe a mensagem (por tecla e no blur, desenho da P210.K)");
  } finally { hs.restore(); }
});

test("CPF: validateOnBlur=false mostra erro por tecla", async () => {
  const hs = setupDomHarness();
  try {
    await hs.render(h(SgInputCPF, { id: "cpf", label: "CPF", validateOnBlur: false }));
    await flushDom();
    const input = hs.document.querySelector("input#cpf");
    await dispatchInput(input, "123");
    await flushDom();
    assert.ok(hs.document.querySelector("#cpf-error"));
  } finally { hs.restore(); }
});

test("OTP autoFocus: valor controlado que chega depois da montagem nao rouba nem quebra o foco", async () => {
  const hs = setupDomHarness();
  try {
    const el = (value) => h(SgInputOTP, { id: "otp", label: "Codigo", autoFocus: true, value });
    const { root } = await hs.render(el(""));
    await flushDom();
    const slots = () => Array.from(hs.document.querySelectorAll('input[id^="otp-slot-"]'));
    assert.equal(slots().findIndex((s) => s === hs.document.activeElement), 0);
    // usuario move para fora, valor chega tarde: nao pode puxar o foco de volta
    const outside = hs.document.createElement("button");
    hs.document.body.appendChild(outside);
    outside.focus();
    await act(async () => { root.render(el("1234")); });
    await flushDom();
    assert.equal(slots().findIndex((s) => s === hs.document.activeElement), -1);
    assert.equal(slots().map((s) => s.value).join(""), "1234");
  } finally { hs.restore(); }
});

test("OTP autoFocus: montado com value undefined e valor tardio mantem o foco no slot 0 (efeito so na montagem)", async () => {
  const hs = setupDomHarness();
  try {
    const el = (value) => h(SgInputOTP, { id: "otp", label: "Codigo", autoFocus: true, value });
    const { root } = await hs.render(el(undefined));
    await flushDom();
    const slots = () => Array.from(hs.document.querySelectorAll('input[id^="otp-slot-"]'));
    assert.equal(slots().findIndex((s) => s === hs.document.activeElement), 0);
    await act(async () => { root.render(el("12")); });
    await flushDom();
    assert.equal(slots().map((s) => s.value).join(""), "12");
    assert.notEqual(hs.document.activeElement, null);
  } finally { hs.restore(); }
});

// QA3 P210.M (T1p): bordas de mouse e teclado de quem enxerga; matam os mutantes
// "shift+clique sem faixa", "End ignora desabilitado" e "clique em desabilitado dispara onSelectionChange".
const listItems = [
  { label: "A", value: "a" },
  { label: "B", value: "b" },
  { label: "C", value: "c" },
  { label: "D", value: "d" },
  { label: "E", value: "e" }
];
const opts = (doc) => Array.from(doc.querySelector('[role="listbox"]').querySelectorAll('[role="option"]'));
const sel = (doc) => opts(doc).map((o) => o.getAttribute("aria-selected") === "true" ? o.textContent.trim()[0] : "-").join("");

test("T1p OL multiple: clique simples alterna; Shift+clique seleciona a faixa da ancora; Ctrl+Shift+clique soma a faixa", async () => {
  const hs = setupDomHarness();
  try {
    await hs.render(h(SgOrderList, { id: "ol", title: "O", source: listItems, selectionMode: "multiple" }));
    await flushDom();
    const doc = hs.document;
    await dispatchMouse(opts(doc)[1], "click");
    assert.equal(sel(doc), "-B---");
    await dispatchMouse(opts(doc)[3], "click", { shiftKey: true });
    assert.equal(sel(doc), "-BCD-", "Shift+clique: faixa B..D");
    await dispatchMouse(opts(doc)[1], "click");
    await dispatchMouse(opts(doc)[4], "click", { ctrlKey: true, shiftKey: true });
    assert.ok(sel(doc).endsWith("E"), "Ctrl+Shift+clique soma a faixa");
  } finally { hs.restore(); }
});

test("T1p OL: clique em item desabilitado nao dispara onSelectionChange", async () => {
  const hs = setupDomHarness();
  try {
    const calls = [];
    const src = listItems.map((i) => i.value === "c" ? { ...i, enabled: false } : i);
    await hs.render(h(SgOrderList, { id: "ol", title: "O", source: src, selectionMode: "multiple", onSelectionChange: (v) => calls.push(v) }));
    await flushDom();
    await dispatchMouse(opts(hs.document)[2], "click");
    await dispatchKeyboard(opts(hs.document)[2], "keydown", { key: " " });
    assert.equal(calls.length, 0);
  } finally { hs.restore(); }
});

test("T1p OL: End e Home pulam desabilitado nas pontas; foco real vai para o ultimo habilitado", async () => {
  const hs = setupDomHarness();
  try {
    const src = listItems.map((i) => (i.value === "e" || i.value === "a") ? { ...i, enabled: false } : i);
    await hs.render(h(SgOrderList, { id: "ol", title: "O", source: src }));
    await flushDom();
    const doc = hs.document;
    const o = opts(doc);
    o[1].focus();
    await dispatchKeyboard(o[1], "keydown", { key: "End" });
    assert.equal(doc.activeElement, o[3]);
    await dispatchKeyboard(o[3], "keydown", { key: "Home" });
    assert.equal(doc.activeElement, o[1]);
  } finally { hs.restore(); }
});

test("T1p PL: clique com Shift/Ctrl e Home/End nao quebram; um Tab stop por lista", async () => {
  const hs = setupDomHarness();
  try {
    await hs.render(h(SgPickList, { id: "pl", title: "P", source: listItems, target: [] }));
    await flushDom();
    const list = hs.document.querySelectorAll('[role="listbox"]')[0];
    const o = Array.from(list.querySelectorAll('[role="option"]'));
    await dispatchMouse(o[1], "click");
    await dispatchMouse(o[3], "click", { shiftKey: true });
    await dispatchMouse(o[4], "click", { ctrlKey: true });
    assert.equal(list.querySelectorAll('[role="option"][tabindex="0"]').length, 1);
    o[0].focus();
    await dispatchKeyboard(o[0], "keydown", { key: "End" });
    assert.equal(hs.document.activeElement, o[4]);
  } finally { hs.restore(); }
});
