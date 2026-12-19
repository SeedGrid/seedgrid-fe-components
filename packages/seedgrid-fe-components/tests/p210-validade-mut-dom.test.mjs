import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import React from "react";
import { act } from "react";
import { setupDomHarness, flushDom, dispatchInput, dispatchFocus, dispatchBlur } from "./dom-harness.mjs";

// P210 (validade), testes de mutacao: cada caso abaixo mata um mutante que sobreviveu aos testes de
// p210-validade-dom.test.mjs (setter programatico e re-render sao caminhos redundantes entre si, repasse de
// onInvalid do consumidor, tipo do erro "required" no react-hook-form, limpeza do listener de reset, ref repetido).

const require = createRequire(import.meta.url);
const Module = require("node:module");
const originalLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === "@tiptap/extension-text-style") return { extend() { return { configure() { return this; } }; } };
  return originalLoad.call(this, request, parent, isMain);
};
const lib = require("../dist/sandbox.cjs");
Module._load = originalLoad;
const { useForm } = require("react-hook-form");
const h = React.createElement;

const BAD = { SgInputCPF: "111.111.111-11", SgInputCNPJ: "11.111.111/1111-11", SgInputCPFCNPJ: "111.111.111-11", SgInputPhone: "123", SgInputPostalCode: "123", SgInputEmail: "abc" };
const GOOD = { SgInputCPF: "52998224725", SgInputCNPJ: "11222333000181", SgInputCPFCNPJ: "52998224725", SgInputPhone: "11987654321", SgInputPostalCode: "01310100", SgInputEmail: "ana@empresa.com.br" };
const NAMES = Object.keys(BAD);
const errOf = (d, id = "x") => d.querySelector(`#${id}-error`)?.textContent ?? null;

function Plain({ Comp, extra, onSubmitted }) {
  return h("form", { id: "f", onSubmit: (e) => { e.preventDefault(); onSubmitted?.(); } },
    h(Comp, { id: "x", label: "L", ...extra }),
    h("button", { type: "submit", id: "go" }, "salvar"));
}
const clickSave = async (hn) => { await act(async () => { hn.document.querySelector("#go").click(); }); await flushDom(); };

for (const name of NAMES) {
  test(`${name}: valor atribuido por codigo, sem re-render, atualiza a validade na hora`, async () => {
    const hn = setupDomHarness();
    try {
      await hn.render(h(Plain, { Comp: lib[name] }));
      const input = hn.document.querySelector("input#x");
      input.value = BAD[name];
      assert.equal(input.checkValidity(), false, "invalido atribuido por codigo bloqueia");
      input.value = GOOD[name];
      assert.equal(input.checkValidity(), true, "valido atribuido por codigo libera");
      input.value = "";
      assert.equal(input.checkValidity(), true, "vazio e opcional");
    } finally { hn.restore(); }
  });

  test(`${name}: re-render com outra regra (validation) atualiza a validade sem mudar o valor`, async () => {
    const hn = setupDomHarness();
    try {
      const { root } = await hn.render(h(Plain, { Comp: lib[name] }));
      const input = hn.document.querySelector("input#x");
      await dispatchInput(input, GOOD[name]);
      assert.equal(input.checkValidity(), true);
      await act(async () => { root.render(h(Plain, { Comp: lib[name], extra: { validation: () => "regra nova" } })); });
      assert.equal(input.checkValidity(), false, "a regra nova passa a bloquear");
      assert.equal(input.validationMessage, "regra nova");
      await act(async () => { root.render(h(Plain, { Comp: lib[name] })); });
      assert.equal(input.checkValidity(), true, "sem a regra volta a liberar");
    } finally { hn.restore(); }
  });

  test(`${name}: onInvalid do consumidor continua sendo chamado quando o envio e bloqueado`, async () => {
    const hn = setupDomHarness();
    try {
      let calls = 0, submitted = 0;
      await hn.render(h(Plain, { Comp: lib[name], extra: { inputProps: { onInvalid: () => { calls++; } } }, onSubmitted: () => { submitted++; } }));
      const input = hn.document.querySelector("input#x");
      await dispatchInput(input, BAD[name]);
      await clickSave(hn);
      assert.equal(submitted, 0);
      assert.ok(calls >= 1, "o onInvalid do consumidor roda junto com o do campo");
    } finally { hn.restore(); }
  });

  test(`${name}: required vazio no react-hook-form falha com o tipo "required" (register e Controller)`, async () => {
    for (const mode of ["register", "control"]) {
      const hn = setupDomHarness();
      try {
        let type = null, message = null, valid = 0;
        function F() {
          const f = useForm({ defaultValues: { x: "" } });
          return h("form", { noValidate: true, onSubmit: f.handleSubmit(() => { valid++; }, (errors) => { type = errors.x?.type ?? null; message = errors.x?.message ?? null; }) },
            h(lib[name], mode === "register" ? { id: "x", label: "L", name: "x", register: f.register, required: true } : { id: "x", label: "L", name: "x", control: f.control, required: true }),
            h("button", { type: "submit", id: "go" }, "salvar"));
        }
        await hn.render(h(F));
        await clickSave(hn);
        assert.equal(valid, 0);
        assert.equal(type, "required", `${mode}: o erro de obrigatorio tem o tipo required (vem do validate do campo)`);
        assert.ok(typeof message === "string" && message.length > 0, `${mode}: o erro required traz a mensagem de obrigatorio`);
      } finally { hn.restore(); }
    }
  });

  test(`${name}: ao desmontar remove o listener de reset do <form>`, async () => {
    const hn = setupDomHarness();
    try {
      const { root } = await hn.render(h(Plain, { Comp: lib[name] }));
      const form = hn.document.querySelector("#f");
      let removed = 0;
      const orig = form.removeEventListener;
      form.removeEventListener = function (type, ...rest) { if (type === "reset") removed++; return orig.call(this, type, ...rest); };
      await act(async () => { root.unmount(); });
      assert.ok(removed >= 1, "o listener de reset foi removido");
    } finally { hn.restore(); }
  });

  test(`${name}: StrictMode (ref repetido) nao duplica o recalculo da validade`, async () => {
    const count = async (strict) => {
      const hn = setupDomHarness();
      try {
        let calls = 0;
        const tree = h(Plain, { Comp: lib[name], extra: { validation: () => { calls++; return null; } } });
        await hn.render(strict ? h(React.StrictMode, null, tree) : tree);
        const input = hn.document.querySelector("input#x");
        input.value = GOOD[name]; // so passa pela validation depois de preenchido
        const before = calls;
        input.value = GOOD[name] + "";
        return calls - before;
      } finally { hn.restore(); }
    };
    const normal = await count(false);
    const strict = await count(true);
    assert.ok(normal >= 1, "a atribuicao recalcula a validade");
    assert.equal(strict, normal, "StrictMode nao empilha o interceptador de value");
  });
}

// Consulta assincrona (CNPJ publico em CNPJ e CPF/CNPJ, ViaCEP no CEP): a mesma regra nos tres campos.
const ASYNC = [
  { name: "SgInputCNPJ", value: "11222333000181", props: (fetcher) => ({ validateWithPublicaCnpj: true, publicaCnpjFetch: fetcher, publicaCnpjErrorMessage: "NAO ACHOU" }), notFound: null, found: { razao: "X" } },
  { name: "SgInputCPFCNPJ", value: "11222333000181", props: (fetcher) => ({ validateWithPublicaCnpj: true, publicaCnpjFetch: fetcher, publicaCnpjErrorMessage: "NAO ACHOU" }), notFound: null, found: { razao: "X" } },
  { name: "SgInputPostalCode", value: "01310100", props: (fetcher) => ({ validateWithViaCep: true, viaCepFetch: fetcher, viaCepErrorMessage: "NAO ACHOU" }), notFound: { erro: true }, found: { logradouro: "Av" } }
];
for (const c of ASYNC) {
  test(`${c.name}: consulta pendente nao bloqueia; nao encontrado bloqueia mesmo sem sair do campo; editar libera`, async () => {
    const hn = setupDomHarness();
    try {
      let submitted = 0, resolveFetch;
      const fetcher = () => new Promise((r) => { resolveFetch = r; });
      await hn.render(h(Plain, { Comp: lib[c.name], extra: c.props(fetcher), onSubmitted: () => { submitted++; } }));
      const input = hn.document.querySelector("input#x");
      await dispatchInput(input, c.value); // digitou, nao saiu do campo: a consulta dispara sem exibir erro
      await flushDom();
      assert.equal(input.validity.valid, true, "consulta pendente nao bloqueia");
      await clickSave(hn);
      assert.equal(submitted, 1, "enviar com a consulta pendente passa (fail-open)");
      await act(async () => { resolveFetch(c.notFound); });
      await flushDom();
      assert.equal(input.validity.valid, false, "nao encontrado bloqueia sem precisar de blur");
      assert.equal(input.validationMessage, "NAO ACHOU");
      await clickSave(hn);
      assert.equal(submitted, 1, "nao encontrado nao envia");
      assert.equal(errOf(hn.document), "NAO ACHOU", "o clique em salvar mostra o erro");
      await dispatchInput(input, "");
      await dispatchInput(input, c.value.slice(0, 5));
      await flushDom();
      assert.equal(input.validity.valid, false, "valor incompleto continua invalido (pelo formato)");
    } finally { hn.restore(); }
  });

  test(`${c.name}: consulta que acha o documento nao bloqueia, com e sem sair do campo`, async () => {
    for (const blur of [false, true]) {
      const hn = setupDomHarness();
      try {
        let submitted = 0, resolveFetch;
        const fetcher = () => new Promise((r) => { resolveFetch = r; });
        await hn.render(h(Plain, { Comp: lib[c.name], extra: c.props(fetcher), onSubmitted: () => { submitted++; } }));
        const input = hn.document.querySelector("input#x");
        await dispatchFocus(input);
        await dispatchInput(input, c.value);
        if (blur) await dispatchBlur(input);
        await flushDom();
        await act(async () => { resolveFetch(c.found); });
        await flushDom();
        assert.equal(input.validity.valid, true);
        await clickSave(hn);
        assert.equal(submitted, 1, `encontrado envia (blur=${blur})`);
      } finally { hn.restore(); }
    }
  });
}

test("SgInputEmail: dominio descartavel (blockedEmailDomains) bloqueia o envio; blockFakeMail={false} libera", async () => {
  for (const [blockFakeMail, expected] of [[undefined, 0], [false, 1]]) {
    const hn = setupDomHarness();
    try {
      let submitted = 0;
      await hn.render(h(Plain, { Comp: lib.SgInputEmail, extra: { blockedEmailDomains: ["bloqueado.test"], blockFakeMail }, onSubmitted: () => { submitted++; } }));
      const input = hn.document.querySelector("input#x");
      await dispatchInput(input, "ana@bloqueado.test");
      await clickSave(hn);
      assert.equal(submitted, expected, `blockFakeMail=${blockFakeMail}`);
    } finally { hn.restore(); }
  }
});

test("SgInputEmail e SgInputPhone: required continua marcando o rotulo (asterisco)", async () => {
  for (const name of ["SgInputEmail", "SgInputPhone"]) {
    const hn = setupDomHarness();
    try {
      await hn.render(h(Plain, { Comp: lib[name], extra: { required: true } }));
      assert.ok(hn.document.querySelector("label")?.textContent.includes("*"), `${name}: asterisco de obrigatorio`);
    } finally { hn.restore(); }
  }
});
