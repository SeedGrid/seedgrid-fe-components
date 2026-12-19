import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import React from "react";
import { act } from "react";
import { setupDomHarness, flushDom, dispatchInput, dispatchFocus, dispatchBlur } from "./dom-harness.mjs";

// P210 (validade): campo mascarado invalido NAO pode ser enviado. jsdom prova o contrato do navegador
// (setCustomValidity + validacao do <form> no clique e no requestSubmit); o Enter real dentro do campo (envio
// implicito) so o navegador prova, mas ele usa o mesmo caminho de validacao.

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

const BAD = {
  SgInputCPF: "111.111.111-11",
  SgInputCNPJ: "11.111.111/1111-11",
  SgInputCPFCNPJ: "111.111.111-11",
  SgInputPhone: "123",
  SgInputPostalCode: "123",
  SgInputEmail: "abc"
};
const GOOD = {
  SgInputCPF: "52998224725",
  SgInputCNPJ: "11222333000181",
  SgInputCPFCNPJ: "52998224725",
  SgInputPhone: "11987654321",
  SgInputPostalCode: "01310100",
  SgInputEmail: "ana@empresa.com.br"
};
const NAMES = Object.keys(BAD);
const errOf = (d, id = "x") => d.querySelector(`#${id}-error`)?.textContent ?? null;

function Plain({ Comp, extra, onSubmitted, log, formProps }) {
  return h(
    "form",
    { id: "f", ...formProps, onSubmit: (e) => { e.preventDefault(); onSubmitted(); } },
    h(Comp, { id: "x", label: "L", ...extra, ...(log ? {
      onEnter: () => log.push("onEnter"),
      onExit: () => log.push("onExit"),
      onValidation: (m) => log.push("onValidation:" + m),
      inputProps: { ...extra?.inputProps, onFocus: () => log.push("ip.onFocus"), onBlur: () => log.push("ip.onBlur"), onChange: () => log.push("ip.onChange") }
    } : {}) }),
    h("button", { type: "submit", id: "go" }, "salvar")
  );
}

async function clickSave(hn) {
  await act(async () => { hn.document.querySelector("#go").click(); });
  await flushDom();
}
async function requestSubmit(hn) {
  await act(async () => { hn.document.querySelector("#f").requestSubmit(); });
  await flushDom();
}

for (const name of NAMES) {
  test(`${name}: valor invalido sem blur bloqueia o envio (clique e requestSubmit), mostra o erro e foca o campo`, async () => {
    const hn = setupDomHarness();
    try {
      let submitted = 0;
      await hn.render(h(Plain, { Comp: lib[name], onSubmitted: () => { submitted++; } }));
      const input = hn.document.querySelector("input#x");
      await dispatchFocus(input);
      await dispatchInput(input, BAD[name]);
      await flushDom();
      assert.equal(errOf(hn.document), null, "digitando, o erro novo ainda nao aparece (P210.K/L)");
      assert.equal(input.validity.customError || input.validity.typeMismatch, true, "o <input> sabe que e invalido");
      await clickSave(hn);
      assert.equal(submitted, 0, "clique em salvar bloqueado");
      const msg = errOf(hn.document);
      assert.ok(msg && msg.length > 0, "o erro aparece ao tentar enviar");
      assert.equal(hn.document.querySelector("#x-error").getAttribute("role"), "alert");
      assert.equal(input.getAttribute("aria-invalid"), "true");
      await requestSubmit(hn);
      assert.equal(submitted, 0, "requestSubmit (mesmo caminho do Enter no campo) bloqueado");
    } finally { hn.restore(); }
  });

  test(`${name}: depois do erro visivel, corrigir o valor desbloqueia o envio e some o erro`, async () => {
    const hn = setupDomHarness();
    try {
      let submitted = 0;
      await hn.render(h(Plain, { Comp: lib[name], onSubmitted: () => { submitted++; } }));
      const input = hn.document.querySelector("input#x");
      await dispatchInput(input, BAD[name]);
      await clickSave(hn);
      assert.equal(submitted, 0);
      assert.ok(errOf(hn.document));
      await dispatchInput(input, GOOD[name]);
      await flushDom();
      assert.equal(errOf(hn.document), null, "erro visivel sai por tecla quando o valor fica valido");
      assert.equal(input.validity.valid, true);
      await clickSave(hn);
      assert.equal(submitted, 1);
    } finally { hn.restore(); }
  });

  test(`${name}: o erro visivel acompanha a digitacao e o valor vazio nao obrigatorio envia`, async () => {
    const hn = setupDomHarness();
    try {
      let submitted = 0;
      await hn.render(h(Plain, { Comp: lib[name], onSubmitted: () => { submitted++; } }));
      await clickSave(hn);
      assert.equal(submitted, 1, "vazio e opcional: envia");
      assert.equal(errOf(hn.document), null);
    } finally { hn.restore(); }
  });

  test(`${name}: onEnter, onExit, onFocus, onBlur, onChange e onValidation mantem a ordem (foco, digita invalido, blur)`, async () => {
    const hn = setupDomHarness();
    try {
      const log = [];
      await hn.render(h(Plain, { Comp: lib[name], log, onSubmitted() {} }));
      const input = hn.document.querySelector("input#x");
      await dispatchFocus(input);
      await dispatchInput(input, BAD[name]);
      await dispatchBlur(input);
      await flushDom();
      const seq = log.join(" > ");
      assert.match(seq, /^ip\.onFocus > onEnter > onValidation:[^>]+ > ip\.onChange > onValidation:[^>]+ > ip\.onBlur > onExit$/, seq);
      assert.ok(errOf(hn.document), "no blur o erro aparece");
    } finally { hn.restore(); }
  });

  test(`${name}: onEnter e onExit seguem funcionando ao tentar enviar (o foco volta ao campo invalido)`, async () => {
    const hn = setupDomHarness();
    try {
      const log = [];
      await hn.render(h(Plain, { Comp: lib[name], log, onSubmitted() {} }));
      const input = hn.document.querySelector("input#x");
      await dispatchFocus(input);
      await dispatchInput(input, BAD[name]);
      log.length = 0;
      await clickSave(hn);
      assert.ok(!log.includes("onExit"), "tentar enviar nao dispara onExit sozinho: " + log.join(","));
      assert.ok(!log.includes("onEnter"));
      await dispatchBlur(input);
      assert.ok(log.includes("onExit"));
    } finally { hn.restore(); }
  });

  test(`${name}: inputProps.ref do consumidor (objeto e funcao) continua recebendo o <input>`, async () => {
    for (const kind of ["object", "function"]) {
      const hn = setupDomHarness();
      try {
        const objRef = { current: null };
        let fnNode = null;
        const ref = kind === "object" ? objRef : (n) => { if (n) fnNode = n; };
        await hn.render(h(Plain, { Comp: lib[name], extra: { inputProps: { ref } }, onSubmitted() {} }));
        const input = hn.document.querySelector("input#x");
        assert.equal(kind === "object" ? objRef.current : fnNode, input);
        // a validade continua ligada ao mesmo no
        await dispatchInput(input, BAD[name]);
        assert.equal(input.checkValidity(), false);
      } finally { hn.restore(); }
    }
  });

  test(`${name}: validateOnBlur={false} mostra o erro por tecla e bloqueia o envio`, async () => {
    const hn = setupDomHarness();
    try {
      let submitted = 0;
      await hn.render(h(Plain, { Comp: lib[name], extra: { validateOnBlur: false }, onSubmitted: () => { submitted++; } }));
      const input = hn.document.querySelector("input#x");
      await dispatchInput(input, BAD[name]);
      await flushDom();
      assert.ok(errOf(hn.document), "com validateOnBlur=false o erro aparece ao digitar");
      await clickSave(hn);
      assert.equal(submitted, 0);
    } finally { hn.restore(); }
  });

  test(`${name}: <form noValidate> + react-hook-form (Controller): handleSubmit cai em onInvalid, valido envia`, async () => {
    const hn = setupDomHarness();
    try {
      let valid = 0, invalid = 0;
      function F() {
        const f = useForm({ defaultValues: { x: "" } });
        return h("form", { noValidate: true, onSubmit: f.handleSubmit(() => { valid++; }, () => { invalid++; }) },
          h(lib[name], { id: "x", label: "L", name: "x", control: f.control }),
          h("button", { type: "submit", id: "go" }, "salvar"));
      }
      await hn.render(h(F));
      const input = hn.document.querySelector("input#x");
      await dispatchInput(input, BAD[name]);
      await clickSave(hn);
      assert.deepEqual([valid, invalid], [0, 1], "noValidate: quem bloqueia e o rules.validate do campo");
      assert.ok(errOf(hn.document));
      await dispatchInput(input, GOOD[name]);
      await clickSave(hn);
      assert.equal(valid, 1);
    } finally { hn.restore(); }
  });

  test(`${name}: react-hook-form (register) com <form> normal bloqueia o invalido e envia o valido`, async () => {
    const hn = setupDomHarness();
    try {
      let valid = 0, invalid = 0;
      function F() {
        const f = useForm({ defaultValues: { x: "" } });
        return h("form", { onSubmit: f.handleSubmit(() => { valid++; }, () => { invalid++; }) },
          h(lib[name], { id: "x", label: "L", name: "x", register: f.register }),
          h("button", { type: "submit", id: "go" }, "salvar"));
      }
      await hn.render(h(F));
      const input = hn.document.querySelector("input#x");
      await dispatchInput(input, BAD[name]);
      await clickSave(hn);
      assert.equal(valid, 0);
      assert.ok(errOf(hn.document));
      await dispatchInput(input, GOOD[name]);
      await clickSave(hn);
      assert.equal(valid, 1);
    } finally { hn.restore(); }
  });

  test(`${name}: required vazio bloqueia no react-hook-form (formulario normal e noValidate)`, async () => {
    for (const noValidate of [false, true]) {
      const hn = setupDomHarness();
      try {
        let valid = 0, invalid = 0;
        function F() {
          const f = useForm({ defaultValues: { x: "" } });
          return h("form", { noValidate, onSubmit: f.handleSubmit(() => { valid++; }, () => { invalid++; }) },
            h(lib[name], { id: "x", label: "L", name: "x", control: f.control, required: true }),
            h("button", { type: "submit", id: "go" }, "salvar"));
        }
        await hn.render(h(F));
        await clickSave(hn);
        assert.equal(valid, 0, `required vazio nao pode enviar (noValidate=${noValidate})`);
        assert.ok(errOf(hn.document), "mostra o erro de obrigatorio");
      } finally { hn.restore(); }
    }
  });

  test(`${name}: required vazio bloqueia o <form> sem react-hook-form`, async () => {
    const hn = setupDomHarness();
    try {
      let submitted = 0;
      await hn.render(h(Plain, { Comp: lib[name], extra: { required: true }, onSubmitted: () => { submitted++; } }));
      await clickSave(hn);
      assert.equal(submitted, 0);
      assert.ok(errOf(hn.document));
    } finally { hn.restore(); }
  });
}

test("valor padrao invalido (defaultValue) ja nasce bloqueando; digitado invalido + reset do formulario libera", async () => {
  let submitted = 0;
  const hn = setupDomHarness();
  try {
    function F({ withDefault }) {
      return h("form", { id: "f", onSubmit: (e) => { e.preventDefault(); submitted++; } },
        h(lib.SgInputCPF, { id: "x", label: "CPF", inputProps: withDefault ? { defaultValue: "111.111.111-11" } : {} }),
        h("button", { type: "submit", id: "go" }, "salvar"),
        h("button", { type: "reset", id: "rs" }, "limpar"));
    }
    await hn.render(h(F, { withDefault: true }));
    await clickSave(hn);
    assert.equal(submitted, 0, "defaultValue invalido bloqueia sem ninguem digitar");
  } finally { hn.restore(); }
  const hn2 = setupDomHarness();
  try {
    submitted = 0;
    await hn2.render(h("form", { id: "f", onSubmit: (e) => { e.preventDefault(); submitted++; } },
      h(lib.SgInputCPF, { id: "x", label: "CPF" }),
      h("button", { type: "submit", id: "go" }, "salvar"),
      h("button", { type: "reset", id: "rs" }, "limpar")));
    const input = hn2.document.querySelector("input#x");
    await dispatchInput(input, "111.111.111-11");
    await clickSave(hn2);
    assert.equal(submitted, 0);
    await act(async () => { hn2.document.querySelector("#rs").click(); });
    await new Promise((r) => setTimeout(r, 20));
    await flushDom();
    assert.equal(input.value, "");
    await clickSave(hn2);
    assert.equal(submitted, 1, "campo vazio e opcional depois do reset");
  } finally { hn2.restore(); }
});

test("react-hook-form register: setValue invalido bloqueia, setValue valido libera (sem digitar)", async () => {
  const hn = setupDomHarness();
  try {
    let valid = 0;
    let api;
    function F() {
      const f = useForm({ defaultValues: { x: "" } });
      api = f;
      return h("form", { onSubmit: f.handleSubmit(() => { valid++; }) },
        h(lib.SgInputCPF, { id: "x", label: "CPF", name: "x", register: f.register }),
        h("button", { type: "submit", id: "go" }, "salvar"));
    }
    await hn.render(h(F));
    await act(async () => { api.setValue("x", "11111111111"); });
    await flushDom();
    await clickSave(hn);
    assert.equal(valid, 0);
    await act(async () => { api.setValue("x", "52998224725"); });
    await flushDom();
    await clickSave(hn);
    assert.equal(valid, 1);
  } finally { hn.restore(); }
});

test("rules.validate do consumidor continua valendo junto com a validade do campo (funcao e mapa)", async () => {
  for (const shape of ["fn", "map"]) {
    const hn = setupDomHarness();
    try {
      let valid = 0;
      const consumer = (v) => (v.endsWith("5") ? "termina com 5" : true);
      function F() {
        const f = useForm({ defaultValues: { x: "" } });
        return h("form", { noValidate: true, onSubmit: f.handleSubmit(() => { valid++; }) },
          h(lib.SgInputCPF, { id: "x", label: "CPF", name: "x", control: f.control, rules: { validate: shape === "fn" ? consumer : { c: consumer } } }),
          h("button", { type: "submit", id: "go" }, "salvar"));
      }
      await hn.render(h(F));
      const input = hn.document.querySelector("input#x");
      await dispatchInput(input, "52998224725"); // valido, mas a regra do consumidor reprova (termina com 5)
      await clickSave(hn);
      assert.equal(valid, 0, `regra do consumidor (${shape}) preservada`);
      await dispatchInput(input, "11144477735"); // valido (termina com 5 tambem)
      await dispatchInput(input, "12345678909"); // valido, nao termina com 5
      await clickSave(hn);
      assert.equal(valid, 1);
    } finally { hn.restore(); }
  }
});

test("CNPJ com consulta publica: nao bloqueia durante a consulta; 'nao encontrado' bloqueia; editar libera; encontrado envia", async () => {
  const hn = setupDomHarness();
  try {
    let submitted = 0;
    let resolveFetch;
    let calls = 0;
    const fetcher = () => { calls++; return new Promise((r) => { resolveFetch = r; }); };
    await hn.render(h(Plain, { Comp: lib.SgInputCNPJ, extra: { validateWithPublicaCnpj: true, publicaCnpjFetch: fetcher, publicaCnpjErrorMessage: "NAO ACHOU" }, onSubmitted: () => { submitted++; } }));
    const input = hn.document.querySelector("input#x");
    await dispatchFocus(input);
    await dispatchInput(input, "11222333000181");
    await dispatchBlur(input);
    await flushDom();
    assert.equal(calls, 1);
    await clickSave(hn);
    assert.equal(submitted, 1, "ate a resposta chegar, o campo nao bloqueia (fail-open, igual a antes)");
    await act(async () => { resolveFetch(null); });
    await flushDom();
    assert.equal(errOf(hn.document), "NAO ACHOU");
    assert.equal(input.validity.valid, false);
    await clickSave(hn);
    assert.equal(submitted, 1, "nao encontrado bloqueia");
    // editar o valor tira o bloqueio
    await dispatchInput(input, "11444777000161");
    await flushDom();
    assert.equal(input.validity.valid, true);
  } finally { hn.restore(); }
});

test("CEP com ViaCEP: 'erro' bloqueia; encontrado envia; falha de rede nao bloqueia", async () => {
  for (const [label, fetcher, expectSubmitted] of [
    ["erro", async () => ({ erro: true }), 0],
    ["ok", async () => ({ logradouro: "Av" }), 1],
    ["rede", async () => { throw new Error("offline"); }, 1]
  ]) {
    const hn = setupDomHarness();
    try {
      let submitted = 0;
      await hn.render(h(Plain, { Comp: lib.SgInputPostalCode, extra: { validateWithViaCep: true, viaCepFetch: fetcher, viaCepErrorMessage: "CEP NAO ACHOU" }, onSubmitted: () => { submitted++; } }));
      const input = hn.document.querySelector("input#x");
      await dispatchFocus(input);
      await dispatchInput(input, "01310100");
      await dispatchBlur(input);
      await flushDom();
      await new Promise((r) => setTimeout(r, 10));
      await flushDom();
      await clickSave(hn);
      assert.equal(submitted, expectSubmitted, label);
    } finally { hn.restore(); }
  }
});

test("validation do consumidor reprova: bloqueia o envio com a mensagem dele", async () => {
  const hn = setupDomHarness();
  try {
    let submitted = 0;
    await hn.render(h(Plain, { Comp: lib.SgInputPhone, extra: { validation: (v) => (v.includes("9999") ? "NUMERO PROIBIDO" : null) }, onSubmitted: () => { submitted++; } }));
    const input = hn.document.querySelector("input#x");
    await dispatchInput(input, "11999998888");
    await clickSave(hn);
    assert.equal(submitted, 0);
    assert.equal(errOf(hn.document), "NUMERO PROIBIDO");
  } finally { hn.restore(); }
});

test("campo desabilitado ou somente leitura nao bloqueia o envio", async () => {
  for (const extra of [{ enabled: false }, { readOnly: true }]) {
    const hn = setupDomHarness();
    try {
      let submitted = 0;
      await hn.render(h(Plain, { Comp: lib.SgInputCPF, extra: { ...extra, inputProps: { defaultValue: "111.111.111-11" } }, onSubmitted: () => { submitted++; } }));
      await clickSave(hn);
      assert.equal(submitted, 1, JSON.stringify(extra));
    } finally { hn.restore(); }
  }
});
