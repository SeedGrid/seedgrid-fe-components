import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import React from "react";
import { act } from "react";
import { setupDomHarness, flushDom, dispatchInput } from "./dom-harness.mjs";

// P134 - SgCameraCapture. Logica pura (vetores compartilhados com o Flutter) + comportamento no DOM com getUserMedia simulado.
const require = createRequire(import.meta.url);
const Module = require("node:module");
const originalLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === "@tiptap/extension-text-style") {
    return { extend() { return { configure() { return this; } }; } };
  }
  return originalLoad.call(this, request, parent, isMain);
};
const { SgCameraCapture, setComponentsI18n } = require("../dist/sandbox.cjs");
Module._load = originalLoad;
const L = require("../dist/inputs/cameraLogic.js");

const VECTORS = join(process.cwd(), "..", "..", "..", "seedgrid-fe-flutter", "packages", "seedgrid_components", "test", "widgets", "camera_vectors", "vectors.json");
const available = existsSync(VECTORS);
const V = available ? JSON.parse(readFileSync(VECTORS, "utf8")) : null;

test("vetores compartilhados: React produz exatamente o que foi gravado", { skip: !available }, () => {
  for (const c of V.resolution) assert.deepEqual(L.resolutionSize(c.resolution), c.out, JSON.stringify(c));
  for (const c of V.guide) assert.deepEqual(L.guideBox(c.guide, c.width, c.height), c.out, JSON.stringify(c));
  for (const c of V.errors) assert.equal(L.classifyCameraError(c.name), c.out, JSON.stringify(c));
  for (const c of V.facing) assert.equal(L.nextFacing(c.facing), c.out, JSON.stringify(c));
});

function fakeTrack(stops) {
  return { stop: () => stops.push(1) };
}

function installMedia(harness, impl) {
  Object.defineProperty(harness.window.navigator, "mediaDevices", { configurable: true, value: { getUserMedia: impl } });
  Object.defineProperty(globalThis, "navigator", { configurable: true, writable: true, value: harness.window.navigator });
  harness.window.HTMLMediaElement.prototype.play = () => Promise.resolve();
}

test("SgCameraCapture abre a camera pedida, mostra o guia e libera a trilha ao desmontar", async () => {
  const harness = setupDomHarness();
  try {
    const stops = [];
    const calls = [];
    installMedia(harness, (constraints) => {
      calls.push(constraints);
      return Promise.resolve({ getTracks: () => [fakeTrack(stops)] });
    });
    await harness.render(React.createElement(SgCameraCapture, { id: "cam", label: "Foto", guide: "oval", facing: "environment", resolution: "high" }));
    await flushDom();
    await flushDom();
    assert.equal(calls.length, 1);
    assert.deepEqual(calls[0].video.facingMode, { ideal: "environment" });
    assert.equal(calls[0].video.width.ideal, 1920);
    const capture = [...harness.document.querySelectorAll("button")].find((b) => b.getAttribute("aria-label") === "Tirar foto" || /foto|photo/i.test(b.getAttribute("aria-label") ?? ""));
    assert.ok(capture);
    assert.equal(capture.disabled, false);
    await act(async () => {
      harness.root?.unmount?.();
    });
    harness.restore();
    assert.ok(stops.length >= 1, "trilha liberada");
  } finally {
    try { harness.restore(); } catch { /* ja restaurado */ }
  }
});

test("SgCameraCapture mostra permissao negada e chama onError; tentar de novo reabre", async () => {
  const harness = setupDomHarness();
  try {
    let attempts = 0;
    installMedia(harness, () => {
      attempts += 1;
      const error = new Error("denied");
      error.name = "NotAllowedError";
      return Promise.reject(error);
    });
    const errors = [];
    await harness.render(React.createElement(SgCameraCapture, { id: "cam", onError: (code, message) => errors.push([code, message]) }));
    await flushDom();
    await flushDom();
    assert.equal(errors[0][0], "permission");
    const alert = harness.document.querySelector("[role=alert]");
    assert.ok(alert);
    const retry = alert.querySelector("button");
    await act(async () => {
      retry.dispatchEvent(new harness.window.MouseEvent("click", { bubbles: true }));
    });
    await flushDom();
    assert.equal(attempts, 2);
  } finally {
    harness.restore();
  }
});

test("SgCameraCapture sem mediaDevices vira noCamera", async () => {
  const harness = setupDomHarness();
  try {
    Object.defineProperty(globalThis, "navigator", { configurable: true, writable: true, value: harness.window.navigator });
    const errors = [];
    await harness.render(React.createElement(SgCameraCapture, { id: "cam", onError: (code) => errors.push(code) }));
    await flushDom();
    assert.deepEqual(errors, ["noCamera"]);
  } finally {
    harness.restore();
  }
});

test("SgCameraCapture com i18n em tempo de execucao abre a camera UMA vez (nao reabre a cada render)", async () => {
  const harness = setupDomHarness();
  try {
    setComponentsI18n({ locale: "pt-BR" });
    const calls = [];
    installMedia(harness, () => {
      calls.push(1);
      return Promise.resolve({ getTracks: () => [fakeTrack([])] });
    });
    await harness.render(React.createElement(SgCameraCapture, { id: "cam", label: "Foto" }));
    await flushDom();
    await flushDom();
    await flushDom();
    assert.equal(calls.length, 1);
  } finally {
    try { harness.restore(); } catch { /* ja restaurado */ }
  }
});

test("SgCameraCapture espelha a previa da camera frontal (e nao a traseira)", async () => {
  const harness = setupDomHarness();
  try {
    installMedia(harness, () => Promise.resolve({ getTracks: () => [fakeTrack([])] }));
    await harness.render(React.createElement(SgCameraCapture, { id: "cam-user", label: "Frontal", facing: "user" }));
    await harness.render(React.createElement(SgCameraCapture, { id: "cam-env", label: "Traseira", facing: "environment" }));
    await flushDom();
    const videos = [...harness.document.querySelectorAll("video")];
    assert.equal(videos.length, 2);
    assert.equal(videos[0].style.transform, "scaleX(-1)");
    assert.equal(videos[1].style.transform, "");
  } finally {
    try { harness.restore(); } catch { /* ja restaurado */ }
  }
});

test("clampZoom e zoomCrop: faixa 1x a 4x e recorte central", () => {
  assert.equal(L.clampZoom(0.5), 1);
  assert.equal(L.clampZoom(9), 4);
  assert.equal(L.clampZoom(Number.NaN), 1);
  assert.equal(L.clampZoom(3, 2), 2);
  assert.deepEqual(L.zoomCrop(1920, 1080, 1), { x: 0, y: 0, width: 1920, height: 1080 });
  assert.deepEqual(L.zoomCrop(1920, 1080, 2), { x: 480, y: 270, width: 960, height: 540 });
});

test("SgCameraCapture zoomable: pede resolucao alta, amplia a previa e recorta a foto", async () => {
  const harness = setupDomHarness();
  try {
    const calls = [];
    installMedia(harness, (constraints) => {
      calls.push(constraints);
      return Promise.resolve({ getTracks: () => [fakeTrack([])] });
    });
    const draws = [];
    const sizes = [];
    harness.window.HTMLCanvasElement.prototype.getContext = () => ({ drawImage: (...args) => draws.push(args.slice(1)) });
    harness.window.HTMLCanvasElement.prototype.toBlob = function toBlob(callback) {
      sizes.push([this.width, this.height]);
      callback({ type: "image/jpeg" });
    };
    const captured = [];
    await harness.render(React.createElement(SgCameraCapture, { id: "cam", zoomable: true, onCapture: (b) => captured.push(b) }));
    await flushDom();
    await flushDom();
    assert.equal(calls[0].video.width.ideal, 1920);
    const slider = harness.document.querySelector("input[type=range]");
    assert.ok(slider);
    assert.equal(slider.disabled, false);
    assert.ok(slider.getAttribute("aria-label"));
    const video = harness.document.querySelector("video");
    Object.defineProperty(video, "videoWidth", { value: 1920 });
    Object.defineProperty(video, "videoHeight", { value: 1080 });
    // Caixa da previa quadrada: do quadro 16:9 so o centro aparece, e e ele que vai para a foto.
    const frame = harness.document.getElementById("cam");
    Object.defineProperty(frame, "clientWidth", { value: 320 });
    Object.defineProperty(frame, "clientHeight", { value: 320 });
    await dispatchInput(slider, "2");
    assert.equal(video.style.transform, "scaleX(-1) scale(2)");
    assert.equal(slider.getAttribute("aria-valuetext"), "2,0x");
    const capture = [...harness.document.querySelectorAll("button")].find((b) => /foto|photo/i.test(b.getAttribute("aria-label") ?? ""));
    await act(async () => {
      capture.dispatchEvent(new harness.window.MouseEvent("click", { bubbles: true }));
    });
    assert.deepEqual(draws[0], [690, 270, 540, 540, 0, 0, 540, 540]);
    assert.deepEqual(sizes[0], [540, 540]);
    assert.equal(captured.length, 1);
  } finally {
    try { harness.restore(); } catch { /* ja restaurado */ }
  }
});

test("SgCameraCapture zoomable respeita a resolucao pedida e sem zoomable nao mostra o controle", async () => {
  const harness = setupDomHarness();
  try {
    const calls = [];
    installMedia(harness, (constraints) => {
      calls.push(constraints);
      return Promise.resolve({ getTracks: () => [fakeTrack([])] });
    });
    const first = await harness.render(React.createElement(SgCameraCapture, { id: "a", zoomable: true, resolution: "low" }));
    await flushDom();
    assert.equal(calls[0].video.width.ideal, 640);
    assert.equal(harness.document.querySelectorAll("input[type=range]").length, 1);
    await act(async () => first.root.unmount());
    await harness.render(React.createElement(SgCameraCapture, { id: "b" }));
    await flushDom();
    assert.equal(calls[1].video.width.ideal, 1280);
    assert.equal(harness.document.querySelectorAll("input[type=range]").length, 0);
  } finally {
    try { harness.restore(); } catch { /* ja restaurado */ }
  }
});

test("SgCameraCapture zoomable: pinca com dois dedos amplia ate 4x", async () => {
  const harness = setupDomHarness();
  try {
    installMedia(harness, () => Promise.resolve({ getTracks: () => [fakeTrack([])] }));
    await harness.render(React.createElement(SgCameraCapture, { id: "cam", zoomable: true, facing: "environment" }));
    await flushDom();
    await flushDom();
    const frame = harness.document.getElementById("cam");
    const video = frame.querySelector("video");
    const pointer = async (type, pointerId, clientX) => {
      const event = new harness.window.MouseEvent(type, { bubbles: true, clientX, clientY: 0 });
      Object.defineProperties(event, { pointerId: { value: pointerId }, pointerType: { value: "touch" } });
      await act(async () => {
        frame.dispatchEvent(event);
      });
    };
    await pointer("pointerdown", 1, 100);
    await pointer("pointerdown", 2, 200);
    await pointer("pointermove", 2, 300);
    assert.equal(video.style.transform, "scale(2)");
    await pointer("pointermove", 2, 900);
    assert.equal(video.style.transform, "scale(4)");
  } finally {
    try { harness.restore(); } catch { /* ja restaurado */ }
  }
});

test("zoomCrop com a caixa da previa recorta so o que a pessoa ve", () => {
  // Celular em pe (1080x1920) numa caixa deitada 4:3: a previa mostra 1080x810; em 4x, 270x203.
  assert.deepEqual(L.zoomCrop(1080, 1920, 4, 320, 240), { x: 405, y: 858, width: 270, height: 203 });
  // Quadro deitado numa caixa quadrada: corta as laterais.
  assert.deepEqual(L.zoomCrop(1920, 1080, 2, 320, 320), { x: 690, y: 270, width: 540, height: 540 });
});

test("varias cameras: so a primeira liga; Ligar camera passa a vez e ao sair a proxima liga sozinha", async () => {
  const harness = setupDomHarness();
  try {
    const events = [];
    let opened = 0;
    installMedia(harness, () => {
      const n = ++opened;
      events.push(`abre ${n}`);
      return Promise.resolve({ getTracks: () => [{ stop: () => events.push(`para ${n}`) }] });
    });
    const page = (ids) => React.createElement("div", null, ids.map((id) => React.createElement(SgCameraCapture, { key: id, id })));
    const { root, container } = await harness.render(page(["a", "b"]));
    await flushDom();
    const activate = (id) =>
      [...container.querySelector(`#${id}`).querySelectorAll("button")].find((x) => /ligar/i.test(x.textContent));
    assert.deepEqual(events, ["abre 1"]);
    assert.equal(activate("a"), undefined);
    assert.ok(activate("b"));
    await act(async () => {
      activate("b").dispatchEvent(new harness.window.MouseEvent("click", { bubbles: true }));
    });
    await flushDom();
    // A anterior para antes de a nova abrir.
    assert.deepEqual(events, ["abre 1", "para 1", "abre 2"]);
    assert.ok(activate("a"));
    assert.equal(activate("b"), undefined);
    await act(async () => root.render(page(["a"])));
    await flushDom();
    assert.deepEqual(events, ["abre 1", "para 1", "abre 2", "para 2", "abre 3"]);
    assert.equal(activate("a"), undefined);
  } finally {
    try { harness.restore(); } catch { /* ja restaurado */ }
  }
});
