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
const COMPONENTS = require("../dist/sandbox.cjs");
Module._load = originalLoad;
const h = React.createElement;
const ids = (el, attr = "aria-describedby") => (el.getAttribute(attr) ?? "").split(/\s+/).filter(Boolean);

// P210.F3.T1 (grupo g) - SgFileUpload/SgImageUpload: o estado "carregando" e anunciado (regiao role=status com aria-live) e a
// zona fica aria-busy; o SgImageUpload herda por composicao.
const { SgFileUpload } = COMPONENTS;

test("SgFileUpload: carregando vira aria-busy na zona e texto na regiao viva; some ao terminar", async () => {
  const harness = setupDomHarness();
  try {
    globalThis.File = harness.window.File;
    globalThis.FileReader = harness.window.FileReader;
    let release;
    const gate = new Promise((resolve) => { release = resolve; });
    await harness.render(h(SgFileUpload, { id: "f", label: "Anexo", extraCheck: () => gate.then(() => null) }));
    await flushDom();
    const status = harness.document.querySelector('[role="status"]');
    assert.ok(status, "regiao viva presente antes de carregar");
    assert.equal(status.getAttribute("aria-live"), "polite");
    assert.equal(status.textContent, "");
    const input = harness.document.querySelector("input#f");
    Object.defineProperty(input, "files", { configurable: true, value: [new harness.window.File([new Uint8Array([0x25, 0x50, 0x44, 0x46])], "a.pdf")] });
    await act(async () => { input.dispatchEvent(new harness.window.Event("change", { bubbles: true })); });
    await flushDom();
    const zone = harness.document.querySelector('[role="button"]');
    assert.equal(zone.getAttribute("aria-busy"), "true");
    assert.ok(harness.document.querySelector('[role="status"]').textContent.trim().length > 0, "texto carregando na regiao viva");
    release();
    await flushDom();
    await flushDom();
    assert.equal(harness.document.querySelector('[role="status"]').textContent, "");
  } finally {
    harness.restore();
  }
});
