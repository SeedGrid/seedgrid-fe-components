"use client";

// P243.F4.T11: pagina-fixture SO para o e2e local (e2e/sg-default-value-tardio.spec.ts). Fora da navegacao e sem exemplo
// publico. Simula o pai entregando o `defaultValue` DEPOIS do primeiro desenho (o caso do ReportParamForm: "" na 1a render
// e o valor depois, sem remontar).
//
// Modo (query ?mode=):
//   imediato (padrao) - o default A ja vem na primeira renderizacao;
//   tardio            - sem default; o botao "<chave>-arrive" entrega A, "<chave>-change" entrega B;
//   auto              - sem default na 1a render e A entregue por um efeito logo apos a montagem (?delay=<ms> atrasa).
// Outras chaves da query:
//   swap=1            - troca A e B de todo componente (o spec roda nas duas ordens; o interruptor, cujo "vazio" e false,
//                       so tem o default tardio distinto do vazio quando A=true, e so tem o B distinto quando B=true);
//   initial=empty     - no modo tardio/auto o pai ja passa a chave na 1a render, mas VAZIA ("" / false / lista vazia),
//                       como o formulario que inicia com "" e carrega o valor depois (nos demais: sem a chave);
//   only=<chaves>     - mostra so esses componentes; delay=<ms> - atraso do modo auto.
// Cada linha tem: contador de onChange (data-testid "<chave>-count"), "<chave>-arrive", "<chave>-change", "<chave>-remount"
// (key nova) e "<chave>-clear" (volta a undefined).

import React, { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import {
  SgAutocomplete,
  SgFileUpload,
  SgInputBirthDate,
  SgInputCNPJ,
  SgInputCPF,
  SgInputCPFCNPJ,
  SgInputCurrency,
  SgInputDate,
  SgInputDateTime,
  SgInputEmail,
  SgInputNumber,
  SgInputOTP,
  SgInputPassword,
  SgInputPhone,
  SgInputPostalCode,
  SgInputText,
  SgInputTextArea,
  SgInputTextSearch,
  SgSlider,
  SgStepperInput,
  SgTextEditor,
  SgToggleSwitch
} from "@seedgrid/fe-components";

type Mode = "imediato" | "tardio" | "auto";
type Rendered = (dv: any, spy: (...args: any[]) => void, id: string) => React.ReactNode;
// `E` = valor vazio de `?initial=empty` (padrao ""); undefined em E = componente sem "vazio" (Slider/Stepper: sem a chave).
type Entry = { key: string; title: string; A: unknown; B: unknown; E?: unknown; render: Rendered };

const file = (name: string) => ({ name, url: `/f/${name}` });
const FILE_A = [file("a.pdf")];
const FILE_B = [file("b.pdf")];
const OPTIONS = [
  { id: 1, label: "Alfa" },
  { id: 2, label: "Beta" },
  { id: 3, label: "Gama" }
];

// `dv === undefined` = ainda sem default (nao passa a chave, como o pai que ainda nao carregou).
const dvProps = (dv: unknown, key = "defaultValue") => (dv === undefined ? {} : { [key]: dv });
const text = (C: React.ComponentType<any>, extra: Record<string, unknown> = {}, propsKey = "inputProps"): Rendered =>
  (dv, spy, id) => React.createElement(C, { id, label: id, ...extra, [propsKey]: { ...dvProps(dv), onChange: spy } });

const ENTRIES: Entry[] = [
  { key: "text", title: "SgInputText", A: "Alfa", B: "Beta", render: text(SgInputText) },
  { key: "textarea", title: "SgInputTextArea", A: "Alfa", B: "Beta", render: text(SgInputTextArea, {}, "textareaProps") },
  { key: "email", title: "SgInputEmail", A: "a@x.com", B: "b@x.com", render: text(SgInputEmail) },
  { key: "password", title: "SgInputPassword", A: "senha1", B: "senha2", render: text(SgInputPassword) },
  { key: "textsearch", title: "SgInputTextSearch", A: "busca1", B: "busca2", render: (dv, spy, id) => <SgInputTextSearch id={id} label={id} inputProps={dvProps(dv)} onChange={spy} onSearchChange={() => {}} /> },
  { key: "cpf", title: "SgInputCPF", A: "52998224725", B: "11144477735", render: text(SgInputCPF) },
  { key: "cnpj", title: "SgInputCNPJ", A: "11222333000181", B: "11444777000161", render: text(SgInputCNPJ) },
  { key: "cpfcnpj", title: "SgInputCPFCNPJ", A: "52998224725", B: "11144477735", render: text(SgInputCPFCNPJ) },
  { key: "phone", title: "SgInputPhone", A: "11987654321", B: "21987654321", render: text(SgInputPhone) },
  { key: "postalcode", title: "SgInputPostalCode", A: "01001000", B: "20040020", render: text(SgInputPostalCode) },
  { key: "date", title: "SgInputDate", A: "2024-05-10", B: "2025-06-11", render: text(SgInputDate) },
  { key: "birthdate", title: "SgInputBirthDate", A: "1990-05-10", B: "1991-06-11", render: text(SgInputBirthDate) },
  {
    key: "datetime", title: "SgInputDateTime", A: "2024-05-10T08:30", B: "2025-06-11T09:45",
    render: (dv, spy, id) => <SgInputDateTime id={id} label={id} {...dvProps(dv)} onChange={spy} />
  },
  {
    key: "number", title: "SgInputNumber", A: "90", B: "45",
    render: (dv, spy, id) => <SgInputNumber id={id} label={id} inputProps={dvProps(dv)} onChange={spy} />
  },
  {
    key: "currency", title: "SgInputCurrency", A: "90", B: "45",
    render: (dv, spy, id) => (
      <SgInputCurrency id={id} label={id} currency="BRL" locale="pt-BR" showCurrencySymbol={false} inputProps={dvProps(dv)} onChange={spy} />
    )
  },
  {
    key: "otp", title: "SgInputOTP", A: "1234", B: "5678",
    render: (dv, spy, id) => <SgInputOTP id={id} label={id} mask="9999" {...dvProps(dv)} onChange={spy} />
  },
  {
    key: "slider", title: "SgSlider", A: 20, B: 70, E: undefined,
    render: (dv, spy, id) => <SgSlider id={id} minValue={0} maxValue={100} ariaLabel={id} {...dvProps(dv)} onChange={spy} />
  },
  {
    key: "stepper", title: "SgStepperInput", A: 20, B: 70, E: undefined,
    render: (dv, spy, id) => <SgStepperInput id={id} ariaLabel={id} minValue={0} maxValue={100} {...dvProps(dv)} onChange={spy} />
  },
  {
    key: "autocomplete", title: "SgAutocomplete", A: "Alfa", B: "Beta",
    render: (dv, spy, id) => (
      <SgAutocomplete
        id={id}
        label={id}
        source={(q: string) => OPTIONS.filter((o) => o.label.toLowerCase().includes(q.toLowerCase()))}
        minLengthForSearch={1}
        delay={0}
        cacheEnabled={false}
        allowCustomValue
        inputProps={dvProps(dv)}
        onChange={spy}
      />
    )
  },
  {
    key: "toggle", title: "SgToggleSwitch (defaultChecked)", A: true, B: false, E: false,
    render: (dv, spy, id) => <SgToggleSwitch id={id} label={id} {...dvProps(dv, "defaultChecked")} onChange={spy} />
  },
  {
    key: "fileupload", title: "SgFileUpload", A: FILE_A, B: FILE_B, E: [],
    render: (dv, spy, id) => <SgFileUpload id={id} label={id} {...dvProps(dv)} onChange={spy} />
  },
  {
    key: "texteditor", title: "SgTextEditor (defaultValueHtml)", A: "<p>Alfa</p>", B: "<p>Beta</p>",
    render: (dv, spy, id) => <SgTextEditor id={id} height={160} {...dvProps(dv, "defaultValueHtml")} onChangeHtml={spy} />
  }
];

const emptyOf = (e: Entry) => ("E" in e ? e.E : "");

function Row({ entry, mode, delay, empty }: { entry: Entry; mode: Mode; delay: number; empty: boolean }) {
  const [dv, setDv] = React.useState<unknown>(mode === "imediato" ? entry.A : empty ? emptyOf(entry) : undefined);
  const [count, setCount] = React.useState(0);
  const [gen, setGen] = React.useState(0);
  const spy = () => setCount((c) => c + 1);

  React.useEffect(() => {
    if (mode !== "auto") return;
    if (delay <= 0) {
      setDv(entry.A);
      return;
    }
    const timer = window.setTimeout(() => setDv(entry.A), delay);
    return () => window.clearTimeout(timer);
  }, [mode, delay, entry]);

  const k = entry.key;
  return (
    <section data-testid={`row-${k}`} className="border-b border-slate-200 p-3">
      <h2 className="text-sm font-semibold">{entry.title}</h2>
      <div className="my-1 flex flex-wrap items-center gap-2 text-xs">
        <button type="button" data-testid={`${k}-arrive`} onClick={() => setDv(entry.A)} className="rounded border px-2 py-0.5">chegar tardio</button>
        <button type="button" data-testid={`${k}-change`} onClick={() => setDv(entry.B)} className="rounded border px-2 py-0.5">mudar de novo</button>
        <button type="button" data-testid={`${k}-clear`} onClick={() => setDv(undefined)} className="rounded border px-2 py-0.5">sem default</button>
        <button type="button" data-testid={`${k}-remount`} onClick={() => setGen((g) => g + 1)} className="rounded border px-2 py-0.5">remontar</button>
        <span>onChange: <b data-testid={`${k}-count`}>{count}</b></span>
      </div>
      <div data-testid={`field-${k}`} key={gen}>{entry.render(dv, spy, `f-${k}`)}</div>
    </section>
  );
}

function Fixture() {
  const params = useSearchParams();
  const raw = params.get("mode");
  const mode: Mode = raw === "tardio" || raw === "auto" ? raw : "imediato";
  const delay = Number(params.get("delay") ?? "0") || 0;
  const only = params.get("only");
  const swap = params.get("swap") === "1";
  const empty = params.get("initial") === "empty";
  // Marca de hidratacao: o spec so clica nos botoes depois dela (antes disso o clique nao faz nada).
  const [hydrated, setHydrated] = React.useState(false);
  React.useEffect(() => setHydrated(true), []);
  const all = only ? ENTRIES.filter((e) => only.split(",").includes(e.key)) : ENTRIES;
  const entries = swap ? all.map((e) => ({ ...e, A: e.B, B: e.A })) : all;
  return (
    <main className="mx-auto max-w-3xl p-4" data-testid="fixture" data-mode={mode} data-swap={swap ? "1" : "0"} data-initial={empty ? "empty" : "none"} data-hydrated={hydrated ? "true" : "false"}>
      <h1 className="text-lg font-bold">e2e: defaultValue tardio (P243.F4.T11)</h1>
      {entries.map((e) => (
        <Row key={`${mode}-${swap}-${empty}-${e.key}`} entry={e} mode={mode} delay={delay} empty={empty} />
      ))}
    </main>
  );
}

export default function DefaultValueTardioFixturePage() {
  return (
    <Suspense fallback={null}>
      <Fixture />
    </Suspense>
  );
}
