import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import React from "react";
import { setupDomHarness, flushDom, dispatchInput, dispatchMouse } from "./dom-harness.mjs";

// P210.F3.T1 - SgInputPassword: resumo de forca/requisitos numa regiao role=status (aria-live polite) que so muda
// quando o nivel ou o conjunto de requisitos muda; barra de forca com role=meter; lista de requisitos ligada ao
// input por aria-describedby; erro acessivel herdado do SgInputText preservado.
const require = createRequire(import.meta.url);
const Module = require("node:module");
const originalLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === "@tiptap/extension-text-style") {
    return { extend() { return { configure() { return this; } }; } };
  }
  return originalLoad.call(this, request, parent, isMain);
};
const { SgInputPassword } = require("../dist/sandbox.cjs");
Module._load = originalLoad;

async function withPassword(props, fn) {
  const harness = setupDomHarness();
  try {
    await harness.render(React.createElement(SgInputPassword, { id: "pw", label: "Senha", ...props }));
    await flushDom();
    await fn(harness, harness.document.querySelector("input#pw"));
  } finally {
    harness.restore();
  }
}

const status = (h) => h.document.querySelector('[role="status"]');

test("SgInputPassword: regiao role=status aria-live=polite existe vazia desde o inicio", async () => {
  await withPassword({}, async (h) => {
    const region = status(h);
    assert.ok(region, "regiao de status presente antes de digitar (leitor de tela precisa dela no DOM antes da mudanca)");
    assert.equal(region.getAttribute("aria-live"), "polite");
    assert.equal(region.textContent, "", "vazia sem texto digitado");
  });
});

test("SgInputPassword: resumo anuncia nivel de forca e requisitos pendentes, sem listar todos", async () => {
  await withPassword({}, async (h, input) => {
    await dispatchInput(input, "abc");
    await flushDom();
    const text = status(h).textContent;
    assert.match(text, /Password strength: weak/);
    assert.match(text, /Pending requirements: \d+/);
    assert.ok(!/uppercase/i.test(text), "nao lista cada requisito (nao verboso)");
  });
});

test("SgInputPassword: o texto da regiao so muda quando o nivel ou o conjunto de requisitos muda", async () => {
  await withPassword({}, async (h, input) => {
    await dispatchInput(input, "Zq#9xk");
    await flushDom();
    const first = status(h).textContent;
    await dispatchInput(input, "Zq#9xj"); // mesma situacao: mesmo conjunto de pendencias
    await flushDom();
    assert.equal(status(h).textContent, first, "digitar sem mudar o conjunto nao muda o texto anunciado");
    await dispatchInput(input, "Zq#9xjK7!w"); // atende o minimo de caracteres
    await flushDom();
    assert.notEqual(status(h).textContent, first, "mudou o conjunto de requisitos: novo texto");
    assert.match(status(h).textContent, /All requirements met/);
  });
});

test("SgInputPassword: barra de forca com role=meter e valores", async () => {
  await withPassword({}, async (h, input) => {
    const meter = h.document.querySelector('[role="meter"]');
    assert.ok(meter, "role=meter");
    assert.ok((meter.getAttribute("aria-label") ?? "").length > 0);
    assert.equal(meter.getAttribute("aria-valuenow"), "0");
    await dispatchInput(input, "Zq#9xjK7!w");
    await flushDom();
    const now = Number(meter.getAttribute("aria-valuenow"));
    const max = Number(meter.getAttribute("aria-valuemax"));
    assert.ok(now > 0 && now <= max, "valuenow entre 1 e max");
    assert.match(meter.getAttribute("aria-valuetext"), /strong/);
  });
});

test("SgInputPassword: showStrengthBar=false nao renderiza o meter nem anuncia forca", async () => {
  await withPassword({ showStrengthBar: false }, async (h, input) => {
    await dispatchInput(input, "abc");
    await flushDom();
    assert.equal(h.document.querySelector('[role="meter"]'), null);
    assert.ok(!/strength/i.test(status(h).textContent));
    assert.match(status(h).textContent, /Pending requirements/);
  });
});

test("SgInputPassword: lista de requisitos tem id e entra no aria-describedby do input; erro acessivel preservado", async () => {
  await withPassword({}, async (h, input) => {
    await dispatchInput(input, "abc");
    input.dispatchEvent(new h.window.FocusEvent("focusout", { bubbles: true }));
    await flushDom();
    const list = h.document.querySelector("ul");
    assert.equal(list.id, "pw-requirements");
    const describedBy = (input.getAttribute("aria-describedby") ?? "").split(/\s+/);
    assert.ok(describedBy.includes("pw-requirements"));
    assert.ok(describedBy.includes("pw-error"), "erro herdado do SgInputText continua ligado");
    assert.equal(input.getAttribute("aria-invalid"), "true");
    assert.equal(h.document.getElementById("pw-error").getAttribute("role"), "alert");
  });
});

test("SgInputPassword: botao mostrar/ocultar troca o rotulo (sem aria-pressed, para nao duplicar a inversao)", async () => {
  await withPassword({}, async (h, input) => {
    const button = h.document.querySelector('button[aria-label="Show password"]');
    assert.ok(button);
    assert.equal(button.getAttribute("aria-pressed"), null, "rotulo que muda OU aria-pressed, nunca os dois");
    await dispatchMouse(button, "click");
    await flushDom();
    assert.equal(input.type, "text");
    assert.ok(h.document.querySelector('button[aria-label="Hide password"]'));
  });
});
