import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import React from "react";
import { act } from "react";
import { setupDomHarness, flushDom, dispatchInput } from "./dom-harness.mjs";

// P210 (validade): campo desabilitado ou readOnly nao entra na validacao do react-hook-form (mesmo criterio do DOM:
// o navegador nao valida input disabled/readOnly). O rules.validate do campo e o required nao podem derrubar o
// handleSubmit. Ao voltar a ficar habilitado, volta a validar.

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
const INACTIVE = [{ enabled: false }, { readOnly: true }];
const clickSave = async (hn) => {
  await act(async () => { hn.document.querySelector("#go").click(); });
  await flushDom();
};

function Form({ Comp, mode, noValidate, extra, defaultValue, counts, wrap }) {
  const f = useForm({ defaultValues: { x: defaultValue } });
  const field = h(Comp, { id: "x", label: "L", name: "x", ...(mode === "register" ? { register: f.register } : { control: f.control }), ...extra });
  return h("form", { noValidate, onSubmit: f.handleSubmit(() => { counts.valid++; }, () => { counts.invalid++; }) },
    wrap ? wrap(field) : field,
    h("button", { type: "submit", id: "go" }, "salvar"));
}

for (const name of NAMES) {
  for (const mode of ["register", "control"]) {
    for (const noValidate of [false, true]) {
      for (const inactive of INACTIVE) {
        for (const scenario of ["invalido", "required-vazio"]) {
          test(`${name} ${mode} noValidate=${noValidate} ${JSON.stringify(inactive)} ${scenario}: nao bloqueia o handleSubmit`, async () => {
            const hn = setupDomHarness();
            try {
              const counts = { valid: 0, invalid: 0 };
              await hn.render(h(Form, {
                Comp: lib[name], mode, noValidate, counts,
                extra: { ...inactive, ...(scenario === "required-vazio" ? { required: true } : {}) },
                defaultValue: scenario === "invalido" ? BAD[name] : ""
              }));
              await clickSave(hn);
              assert.deepEqual([counts.valid, counts.invalid], [1, 0]);
            } finally { hn.restore(); }
          });
        }
      }
    }
  }

  test(`${name}: container <fieldset disabled> tambem nao bloqueia o handleSubmit (register e Controller)`, async () => {
    for (const mode of ["register", "control"]) {
      const hn = setupDomHarness();
      try {
        const counts = { valid: 0, invalid: 0 };
        await hn.render(h(Form, {
          Comp: lib[name], mode, noValidate: true, counts, defaultValue: BAD[name],
          wrap: (field) => h("fieldset", { disabled: true }, field)
        }));
        await clickSave(hn);
        assert.deepEqual([counts.valid, counts.invalid], [1, 0], mode);
      } finally { hn.restore(); }
    }
  });

  test(`${name}: passa de desabilitado a habilitado e volta a validar (register e Controller)`, async () => {
    for (const mode of ["register", "control"]) {
      const hn = setupDomHarness();
      try {
        const counts = { valid: 0, invalid: 0 };
        let setEnabled;
        function F() {
          const [enabled, set] = React.useState(false);
          setEnabled = set;
          return h(Form, { Comp: lib[name], mode, noValidate: true, counts, extra: { enabled, required: true }, defaultValue: BAD[name] });
        }
        await hn.render(h(F));
        await clickSave(hn);
        assert.deepEqual([counts.valid, counts.invalid], [1, 0], `${mode}: desabilitado envia`);
        await act(async () => { setEnabled(true); });
        await flushDom();
        await clickSave(hn);
        assert.deepEqual([counts.valid, counts.invalid], [1, 1], `${mode}: habilitado com valor invalido bloqueia`);
        const input = hn.document.querySelector("input#x");
        await dispatchInput(input, GOOD[name]);
        await clickSave(hn);
        assert.equal(counts.valid, 2, `${mode}: valido envia`);
        await dispatchInput(input, "");
        await clickSave(hn);
        assert.equal(counts.invalid, 2, `${mode}: required vazio bloqueia`);
      } finally { hn.restore(); }
    }
  });
}
