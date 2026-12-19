import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import React from "react";
import { act } from "react";
import { setupDomHarness, flushDom, dispatchInput } from "./dom-harness.mjs";

// P210 (validade), 2a rodada de QA: mata os mutantes que sobreviveram aos testes de campo inativo/required dentro
// do validate (isInactive com excecao, criteriaMode "all", valor undefined, ordem das regras, rules do consumidor
// preservadas, contrato do simbolo SG_FIELD_OWNS_REQUIRED).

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
const NAMES = Object.keys(BAD);
const clickSave = async (hn) => {
  await act(async () => { hn.document.querySelector("#go").click(); });
  await flushDom();
};

function Form({ Comp, mode, extra, counts, formOptions, undefinedDefault }) {
  const f = useForm({ ...(undefinedDefault ? {} : { defaultValues: { x: "" } }), ...(formOptions ?? {}) });
  const field = h(Comp, { id: "x", label: "L", name: "x", ...(mode === "register" ? { register: f.register } : { control: f.control }), ...extra });
  return h("form", {
    noValidate: true,
    onSubmit: f.handleSubmit(() => { counts.valid++; }, (errors) => { counts.invalid++; counts.error = errors.x ? { type: errors.x.type, message: errors.x.message, types: errors.x.types } : null; })
  }, field, h("button", { type: "submit", id: "go" }, "salvar"));
}
async function submit(Comp, mode, extra, opts = {}) {
  const hn = setupDomHarness();
  const counts = { valid: 0, invalid: 0, error: null };
  try {
    await hn.render(h(Form, { Comp, mode, extra, counts, ...opts }));
    if (opts.before) await opts.before(hn);
    await clickSave(hn);
  } finally { hn.restore(); }
  return counts;
}

for (const name of NAMES) {
  for (const mode of ["register", "control"]) {
    test(`${name} ${mode}: required vazio com validate do consumidor devolve o erro type "required" (ordem das regras)`, async () => {
      const c = await submit(lib[name], mode, { required: true, rules: { validate: () => "ERRO_CONSUMIDOR" } });
      assert.deepEqual([c.valid, c.invalid], [0, 1]);
      assert.equal(c.error.type, "required");
    });

    test(`${name} ${mode}: criteriaMode "all" em required vazio: so a regra required (a validade do campo nao duplica)`, async () => {
      const c = await submit(lib[name], mode, { required: true, requiredMessage: "MSG_REQ" }, { formOptions: { criteriaMode: "all" } });
      assert.deepEqual([c.valid, c.invalid], [0, 1]);
      assert.deepEqual(Object.keys(c.error.types).sort(), ["required"]);
      assert.equal(c.error.message, "MSG_REQ");
    });

    test(`${name} ${mode}: valor undefined (sem defaultValues) com required cai em "required"`, async () => {
      const c = await submit(lib[name], mode, { required: true }, { undefinedDefault: true });
      assert.deepEqual([c.valid, c.invalid], [0, 1]);
      assert.equal(c.error.type, "required");
    });

    test(`${name} ${mode}: sem required, a validation do consumidor igual a requiredMessage ainda bloqueia`, async () => {
      const c = await submit(lib[name], mode, { requiredMessage: "IGUAL", validation: () => "IGUAL" }, { formOptions: { defaultValues: { x: BAD[name] } } });
      assert.deepEqual([c.valid, c.invalid], [0, 1]);
      assert.equal(c.error.message, "IGUAL");
    });

    test(`${name} ${mode}: rules do consumidor (minLength, rules.required) continuam valendo junto com a validade do campo`, async () => {
      const a = await submit(lib[name], mode, { rules: { minLength: { value: 40, message: "MIN" } } }, { formOptions: { defaultValues: { x: BAD[name] } } });
      assert.deepEqual([a.valid, a.invalid], [0, 1]);
      assert.equal(a.error.type, "minLength");
      const b = await submit(lib[name], mode, { rules: { required: "RULE_REQ" } });
      assert.deepEqual([b.valid, b.invalid], [0, 1]);
      assert.deepEqual([b.error.type, b.error.message], ["required", "RULE_REQ"]);
    });

    test(`${name} ${mode}: matches() que lanca excecao nao torna o campo inativo (habilitado invalido bloqueia)`, async () => {
      const c = await submit(lib[name], mode, { required: true }, {
        formOptions: { defaultValues: { x: BAD[name] } },
        before: async (hn) => { hn.document.querySelector("input#x").matches = () => { throw new Error("sem suporte"); }; await act(async () => { await dispatchInput(hn.document.querySelector("input#x"), BAD[name]); }); }
      });
      assert.deepEqual([c.valid, c.invalid], [0, 1]);
    });

    test(`${name} ${mode}: so readOnly no DOM (inputProps.readOnly) e so disabled no DOM (inputProps.disabled) nao bloqueiam`, async () => {
      for (const inputProps of [{ readOnly: true }, { disabled: true }]) {
        const c = await submit(lib[name], mode, { required: true, inputProps }, { formOptions: { defaultValues: { x: BAD[name] } } });
        assert.deepEqual([c.valid, c.invalid], [1, 0], JSON.stringify(inputProps));
      }
    });
  }
}

test("contrato do simbolo: SgInputText com rules marcadas por Symbol.for('seedgrid.fieldOwnsRequired') nao acrescenta o required do RHF", async () => {
  for (const mode of ["register", "control"]) {
    const rules = {};
    Object.defineProperty(rules, Symbol.for("seedgrid.fieldOwnsRequired"), { value: true });
    const marked = await submit(lib.SgInputText, mode, { required: true, rules });
    assert.deepEqual([marked.valid, marked.invalid], [1, 0], `${mode}: marcado`);
    const plain = await submit(lib.SgInputText, mode, { required: true, rules: {} });
    assert.deepEqual([plain.valid, plain.invalid], [0, 1], `${mode}: sem marca bloqueia o vazio`);
    assert.equal(plain.error.type, "required");
  }
});

// `rules.validate` do consumidor em forma de mapa com uma chave chamada `required` nao desliga o `required` do campo:
// withFieldRules monta `{ ...consumer, ...extra, sgField: own }`, entao o `required` do campo vence. O vazio continua
// bloqueando o envio, como na main.
for (const name of NAMES) {
  for (const mode of ["register", "control"]) {
    test(`${name} ${mode}: validate (mapa) do consumidor com chave "required" nao desliga o required do campo`, async () => {
      const c = await submit(lib[name], mode, { required: true, rules: { validate: { required: () => true } } });
      assert.deepEqual([c.valid, c.invalid], [0, 1]);
      assert.equal(c.error.type, "required");
    });
  }
}

// Comportamento FIXADO (decisao de produto pendente com o dono): o `validate` e o `rules.required` do consumidor
// continuam valendo mesmo com o campo inativo (so a validade e o required do proprio campo respeitam a inatividade).
for (const name of NAMES) {
  for (const mode of ["register", "control"]) {
    test(`${name} ${mode}: rules.required do consumidor continua bloqueando o vazio com o campo desabilitado`, async () => {
      const c = await submit(lib[name], mode, { enabled: false, rules: { required: "obrigatorio do consumidor" } });
      assert.deepEqual([c.valid, c.invalid], [0, 1]);
      assert.equal(c.error.type, "required");
    });
    test(`${name} ${mode}: validate do consumidor continua rodando com o campo desabilitado`, async () => {
      const c = await submit(lib[name], mode, { enabled: false, rules: { validate: () => "falha do consumidor" } });
      assert.deepEqual([c.valid, c.invalid], [0, 1]);
      assert.equal(c.error.message, "falha do consumidor");
    });
  }
}
