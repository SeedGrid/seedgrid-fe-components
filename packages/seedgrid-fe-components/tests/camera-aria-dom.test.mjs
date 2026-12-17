import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import React from "react";
import { act } from "react";
import { setupDomHarness, flushDom, dispatchMouse, dispatchKeyboard } from "./dom-harness.mjs";

const require = createRequire(import.meta.url);
const Module = require("node:module");
const originalLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === "@tiptap/extension-text-style") {
    return { extend() { return { configure() { return this; } }; } };
  }
  return originalLoad.call(this, request, parent, isMain);
};

const { SgCameraCapture } = require("../dist/sandbox.cjs");
Module._load = originalLoad;

// P210.F3.T1 - SgCameraCapture: regiao de status (aria-live polite) anuncia "iniciando" -> "pronta" -> "foto tirada".
function installMedia(harness, impl) {
  Object.defineProperty(harness.window.navigator, "mediaDevices", { configurable: true, value: { getUserMedia: impl } });
  Object.defineProperty(globalThis, "navigator", { configurable: true, writable: true, value: harness.window.navigator });
  harness.window.HTMLMediaElement.prototype.play = () => Promise.resolve();
  harness.window.HTMLCanvasElement.prototype.getContext = () => ({ drawImage() {} });
  harness.window.HTMLCanvasElement.prototype.toBlob = (cb) => cb(new harness.window.Blob(["x"], { type: "image/jpeg" }));
}

function status(harness) {
  const node = harness.document.querySelector('[role="status"][aria-live="polite"]');
  assert.ok(node, "regiao de status presente");
  return node.textContent ?? "";
}

test("anuncia camera iniciando, pronta e foto tirada", async () => {
  const harness = setupDomHarness();
  try {
    let resolveStream;
    installMedia(harness, () => new Promise((resolve) => { resolveStream = () => resolve({ getTracks: () => [{ stop() {} }] }); }));
    const captured = [];
    await harness.render(React.createElement(SgCameraCapture, { id: "cam", label: "Foto", onCapture: (b) => captured.push(b) }));
    await flushDom();
    assert.match(status(harness), /Iniciando|Starting|Iniciando|A iniciar|Démarrage/i, "iniciando");
    await act(async () => resolveStream());
    await flushDom();
    const ready = status(harness);
    assert.ok(ready.length > 0 && !/Iniciando|Starting|A iniciar/i.test(ready), "pronta: " + ready);
    const button = [...harness.document.querySelectorAll("button")].find((b) => b.disabled === false && /foto|photo/i.test(b.getAttribute("aria-label") ?? ""));
    assert.ok(button, "botao de capturar habilitado");
    await act(async () => { button.dispatchEvent(new harness.window.MouseEvent("click", { bubbles: true })); });
    await flushDom();
    assert.equal(captured.length, 1, "onCapture chamado");
    const after = status(harness);
    assert.ok(after.length > 0 && after !== ready, "mensagem de foto tirada difere de pronta: " + after);
  } finally {
    harness.restore();
  }
});

test("erro de permissao: status vazio (o role=alert cuida do aviso)", async () => {
  const harness = setupDomHarness();
  try {
    installMedia(harness, () => {
      const error = new Error("denied");
      error.name = "NotAllowedError";
      return Promise.reject(error);
    });
    await harness.render(React.createElement(SgCameraCapture, { id: "cam" }));
    await flushDom();
    await flushDom();
    assert.equal(status(harness), "");
    assert.ok(harness.document.querySelector("[role=alert]"));
  } finally {
    harness.restore();
  }
});
