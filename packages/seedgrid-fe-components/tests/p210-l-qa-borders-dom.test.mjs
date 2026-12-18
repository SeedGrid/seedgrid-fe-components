// QA P210.L: bordas e mutantes que o teste do autor deixava sobreviver (erro exibido deixa de atualizar por tecla).
import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import React from "react";
import { setupDomHarness, flushDom, dispatchInput, dispatchFocus, dispatchBlur } from "./dom-harness.mjs";

const require = createRequire(import.meta.url);
const Module = require("node:module");
const originalLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === "@tiptap/extension-text-style") return { extend() { return { configure() { return this; } }; } };
  return originalLoad.call(this, request, parent, isMain);
};
const { SgInputCPFCNPJ, SgInputCNPJ, SgInputPhone, SgInputPostalCode, SgInputEmail } = require("../dist/sandbox.cjs");
Module._load = originalLoad;
const h = React.createElement;

const CASES = [
  { name: "SgInputCPFCNPJ", Comp: SgInputCPFCNPJ, id: "doc", bad: "1", valid: "529.982.247-25", pasted: "52998224725" },
  { name: "SgInputCNPJ", Comp: SgInputCNPJ, id: "cnpj", bad: "1", valid: "11.222.333/0001-81", pasted: "11222333000181" },
  { name: "SgInputPhone", Comp: SgInputPhone, id: "phone", bad: "1", valid: "(11) 91234-5678", pasted: "11912345678" },
  { name: "SgInputPostalCode", Comp: SgInputPostalCode, id: "cep", bad: "1", valid: "01001-000", pasted: "01001000" },
  { name: "SgInputEmail", Comp: SgInputEmail, id: "mail", bad: "a", valid: "ana@empresa.com.br", pasted: "ana@empresa.com.br" }
];

for (const { name, Comp, id, bad, valid, pasted } of CASES) {
  const q = (d) => d.querySelector(`#${id}-error`);
  const run = async (props, fn) => {
    const harness = setupDomHarness();
    try {
      await harness.render(h(Comp, { id, label: "Campo", ...props }));
      await flushDom();
      await fn(harness, harness.document.querySelector(`input#${id}`));
    } finally { harness.restore(); }
  };

  test(`${name}: erro exibido troca de mensagem a cada tecla (mata mutante sem 'internalError !== null')`, async () => {
    // validation customizada devolve mensagem que depende do tamanho: A (1 char) -> B (2 chars) -> C (3 chars)
    await run({ validation: (v) => `msg-${String(v).replace(/[^0-9a-z]/gi, "").length}` }, async (harness, input) => {
      await dispatchFocus(input);
      await dispatchInput(input, bad);
      await flushDom();
      assert.ok(q(harness.document) === null, "nada na digitacao");
      await dispatchBlur(input);
      await flushDom();
      assert.match(q(harness.document).textContent, /msg-1/);
      await dispatchFocus(input);
      await dispatchInput(input, bad + "1");
      await flushDom();
      assert.match(q(harness.document).textContent, /msg-2/, "mensagem exibida acompanha a tecla");
      assert.equal(harness.document.querySelectorAll("[role=alert]").length, 1);
    });
  });

  test(`${name}: colar valor valido direto nao exibe erro e onValidation=null`, async () => {
    const seen = [];
    await run({ onValidation: (m) => seen.push(m) }, async (harness, input) => {
      await dispatchFocus(input);
      await dispatchInput(input, pasted);
      await flushDom();
      await dispatchBlur(input);
      await flushDom();
      assert.ok(q(harness.document) === null);
      assert.equal(input.getAttribute("aria-invalid"), null);
      assert.equal(seen.at(-1), null);
    });
  });

  test(`${name}: apagar tudo com erro exibido (nao obrigatorio) faz o erro sumir`, async () => {
    await run({}, async (harness, input) => {
      await dispatchInput(input, bad);
      await dispatchBlur(input);
      await flushDom();
      assert.ok(q(harness.document));
      await dispatchInput(input, "");
      await flushDom();
      assert.ok(q(harness.document) === null);
    });
  });

  test(`${name}: required vazio: sem alerta ao focar/digitar, alerta ao sair; apagar com erro exibido mantem obrigatorio`, async () => {
    await run({ required: true, requiredMessage: "Obrigatorio" }, async (harness, input) => {
      await dispatchFocus(input);
      await flushDom();
      assert.ok(q(harness.document) === null);
      await dispatchBlur(input);
      await flushDom();
      assert.match(q(harness.document)?.textContent ?? "", /Obrigatorio/);
      await dispatchFocus(input);
      await dispatchInput(input, bad);
      await flushDom();
      assert.ok(q(harness.document) !== null, "erro ja exibido continua visivel e atualiza por tecla");
      await dispatchBlur(input);
      await flushDom();
      assert.ok(q(harness.document));
      await dispatchInput(input, "");
      await flushDom();
      assert.match(q(harness.document)?.textContent ?? "", /Obrigatorio/, "apagar com erro exibido troca para obrigatorio na hora");
    });
  });

  test(`${name}: sem interacao, blur de campo vazio nao obrigatorio nao gera erro`, async () => {
    await run({}, async (harness, input) => {
      await dispatchFocus(input);
      await dispatchBlur(input);
      await flushDom();
      assert.ok(q(harness.document) === null);
    });
  });

  test(`${name}: validateOnBlur=false troca de mensagem a cada tecla (comportamento antigo)`, async () => {
    await run({ validateOnBlur: false, validation: (v) => { const n = String(v).replace(/[^0-9a-z]/gi, "").length; return n < 3 ? `msg-${n}` : null; } }, async (harness, input) => {
      await dispatchInput(input, bad);
      await flushDom();
      assert.match(q(harness.document).textContent, /msg-1/);
      await dispatchInput(input, bad + "1");
      await flushDom();
      assert.match(q(harness.document).textContent, /msg-2/);
      await dispatchInput(input, valid);
      await flushDom();
      assert.ok(q(harness.document) === null);
    });
  });

  test(`${name}: valor controlado alterado por codigo nao quebra nem duplica alerta`, async () => {
    const harness = setupDomHarness();
    try {
      await harness.render(h(Comp, { id, label: "Campo", value: bad, onChange: () => {} }));
      await flushDom();
      const input = harness.document.querySelector(`input#${id}`);
      await dispatchFocus(input);
      await dispatchBlur(input);
      await flushDom();
      const first = q(harness.document) !== null;
      await harness.render(h(Comp, { id, label: "Campo", value: valid, onChange: () => {} }));
      await flushDom();
      assert.ok(harness.document.querySelectorAll("[role=alert]").length <= 1);
      console.log(`# obs ${name}: controlado invalido+blur => erro=${first}; apos value valido => erro=${q(harness.document) !== null}`);
    } finally { harness.restore(); }
  });
}

// incompleto -> invalido muda a mensagem (mensagens nativas distintas)
test("SgInputCNPJ: erro exibido passa de 'tamanho' para 'invalido' ao completar 14 digitos errados", async () => {
  const harness = setupDomHarness();
  try {
    await harness.render(h(SgInputCNPJ, { id: "cnpj", label: "C", lengthMessage: "TAM", invalidMessage: "INV" }));
    await flushDom();
    const input = harness.document.querySelector("input#cnpj");
    await dispatchInput(input, "1");
    await dispatchBlur(input);
    await flushDom();
    assert.match(harness.document.querySelector("#cnpj-error").textContent, /TAM/);
    await dispatchInput(input, "11.111.111/0001-11");
    await flushDom();
    assert.match(harness.document.querySelector("#cnpj-error").textContent, /INV/);
  } finally { harness.restore(); }
});

test("SgInputEmail: erro exibido passa de 'invalido' para 'temporario' ao digitar dominio descartavel", async () => {
  const harness = setupDomHarness();
  try {
    await harness.render(h(SgInputEmail, { id: "mail", label: "E", invalidMessage: "INV", blockedEmailDomains: ["mailinator.com"] }));
    await flushDom();
    const input = harness.document.querySelector("input#mail");
    await dispatchInput(input, "a");
    await dispatchBlur(input);
    await flushDom();
    assert.match(harness.document.querySelector("#mail-error").textContent, /INV/);
    await dispatchInput(input, "a@mailinator.com");
    await flushDom();
    const txt = harness.document.querySelector("#mail-error")?.textContent ?? "";
    assert.ok(txt && !/INV/.test(txt), `mensagem deve trocar (obtido: ${txt})`);
  } finally { harness.restore(); }
});
