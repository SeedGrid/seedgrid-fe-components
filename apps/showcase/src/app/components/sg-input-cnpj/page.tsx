"use client";

import React from "react";
import { useForm } from "react-hook-form";
import Link from "next/link";
import { SgGrid, SgInputCNPJ } from "@seedgrid/fe-components";
import { SgPlayground } from "@seedgrid/fe-playground";
import { t, useShowcaseI18n } from "../../../i18n";
import SgCodeBlockBase from "../sgCodeBlockBase";
import I18NReady from "../I18NReady";
import ShowcaseStickyHeader from "../ShowcaseStickyHeader";
import ComponentAiPropsTable from "../ai/ComponentAiPropsTable";
import ComponentAiSummary from "../ai/ComponentAiSummary";
import { useAiManifestComponent } from "../ai/useAiManifestComponent";

function Section(props: { id?: string; title: string; description?: string; children: React.ReactNode }) {
  return (
    <section
      id={props.id}
      className="scroll-mt-[var(--showcase-anchor-offset,18rem)] rounded-lg border border-border p-6"
    >
      <h2 data-anchor-title="true" className="text-lg font-semibold">{props.title}</h2>
      {props.description ? <p className="mt-1 text-sm text-muted-foreground">{props.description}</p> : null}
      <div className="mt-4 flex flex-wrap gap-4">{props.children}</div>
    </section>
  );
}

function CodeBlock(props: { sampleFile: string }) {
  return <SgCodeBlockBase sampleFile={props.sampleFile} />;
}

export default function SgInputCNPJPage() {
  const i18n = useShowcaseI18n();
  const aiComponent = useAiManifestComponent("SgInputCNPJ");
  const [basicValue, setBasicValue] = React.useState("");
  const [validationMsg, setValidationMsg] = React.useState<string | null>(null);
  const [eventLog, setEventLog] = React.useState<string[]>([]);
  const [publicaResult, setPublicaResult] = React.useState<unknown | null>(null);
  const [publicaError, setPublicaError] = React.useState<string | null>(null);
  const stickyHeaderRef = React.useRef<HTMLDivElement | null>(null);
  const { control: formControl, watch: watchControl } = useForm({ defaultValues: { cnpj: "11222333000181" } });
  const { register: formRegister, watch: watchRegister } = useForm({ defaultValues: { cnpj: "11222333000181" } });
  const controlValue = String(watchControl("cnpj") ?? "");
  const registerValue = String(watchRegister("cnpj") ?? "");
  const [anchorOffset, setAnchorOffset] = React.useState(320);

  const log = (msg: string) => {
    setEventLog((prev) => [`[${new Date().toLocaleTimeString()}] ${msg}`, ...prev].slice(0, 10));
  };

  React.useEffect(() => {
    const updateAnchorOffset = () => {
      const headerHeight = stickyHeaderRef.current?.getBoundingClientRect().height ?? 0;
      setAnchorOffset(Math.max(240, Math.ceil(headerHeight + 40)));
    };

    updateAnchorOffset();
    const resizeObserver = typeof ResizeObserver !== "undefined" ? new ResizeObserver(updateAnchorOffset) : null;
    if (resizeObserver && stickyHeaderRef.current) resizeObserver.observe(stickyHeaderRef.current);

    window.addEventListener("resize", updateAnchorOffset);
    return () => {
      resizeObserver?.disconnect();
      window.removeEventListener("resize", updateAnchorOffset);
    };
  }, [i18n.locale]);

  const findScrollContainer = React.useCallback((element: HTMLElement | null): HTMLElement | Window => {
    let current = element?.parentElement ?? null;
    while (current) {
      const style = window.getComputedStyle(current);
      const overflowY = style.overflowY;
      if ((overflowY === "auto" || overflowY === "scroll") && current.scrollHeight > current.clientHeight) {
        return current;
      }
      current = current.parentElement;
    }
    return window;
  }, []);

  const navigateToAnchor = React.useCallback((anchorId: string) => {
    const target = document.getElementById(anchorId);
    if (!target) return;

    const scrollContainer = findScrollContainer(target);
    const extraTopGap = 12;
    const titleEl = (target.querySelector("[data-anchor-title='true']") as HTMLElement | null) ?? target;

    const correctIfNeeded = () => {
      const stickyBottomNow = stickyHeaderRef.current?.getBoundingClientRect().bottom ?? 0;
      const desiredTopNow = stickyBottomNow + extraTopGap;
      const currentTop = titleEl.getBoundingClientRect().top;
      const delta = currentTop - desiredTopNow;
      if (Math.abs(delta) <= 1) return;

      if (scrollContainer === window) {
        const next = Math.max(0, window.scrollY + delta);
        window.scrollTo({ top: next, behavior: "auto" });
        return;
      }

      const container = scrollContainer as HTMLElement;
      const next = Math.max(0, container.scrollTop + delta);
      container.scrollTo({ top: next, behavior: "auto" });
    };

    if (scrollContainer === window) {
      const stickyBottomNow = stickyHeaderRef.current?.getBoundingClientRect().bottom ?? 0;
      const desiredTopNow = stickyBottomNow + extraTopGap;
      const titleTop = window.scrollY + titleEl.getBoundingClientRect().top;
      window.scrollTo({ top: Math.max(0, titleTop - desiredTopNow), behavior: "auto" });
    } else {
      const container = scrollContainer as HTMLElement;
      const containerRect = container.getBoundingClientRect();
      const stickyBottomNow = stickyHeaderRef.current?.getBoundingClientRect().bottom ?? 0;
      const desiredTopInContainer = stickyBottomNow + extraTopGap - containerRect.top;
      const titleRect = titleEl.getBoundingClientRect();
      const titleTopInContainer = container.scrollTop + (titleRect.top - containerRect.top);
      container.scrollTo({ top: Math.max(0, titleTopInContainer - desiredTopInContainer), behavior: "auto" });
    }

    window.history.replaceState(null, "", `#${anchorId}`);
    requestAnimationFrame(() => {
      correctIfNeeded();
      requestAnimationFrame(correctIfNeeded);
    });
    window.setTimeout(correctIfNeeded, 120);
    window.setTimeout(correctIfNeeded, 260);
  }, [findScrollContainer]);

  const handleAnchorClick = React.useCallback((event: React.MouseEvent<HTMLAnchorElement>, anchorId: string) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    navigateToAnchor(anchorId);
  }, [navigateToAnchor]);

  const navigateToAnchorRef = React.useRef(navigateToAnchor);
  React.useEffect(() => {
    navigateToAnchorRef.current = navigateToAnchor;
  }, [navigateToAnchor]);

  React.useEffect(() => {
    const applyHashNavigation = () => {
      const hash = window.location.hash.replace(/^#/, "");
      if (!hash) return;
      navigateToAnchorRef.current(hash);
    };

    const timer = window.setTimeout(applyHashNavigation, 0);
    window.addEventListener("hashchange", applyHashNavigation);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("hashchange", applyHashNavigation);
    };
  }, []);

  const exampleLinks = React.useMemo(
    () => [
      { id: "exemplo-1", label: `1) ${t(i18n, "showcase.component.cnpj.sections.basic.title")}` },
      { id: "exemplo-2", label: `2) ${t(i18n, "showcase.component.cnpj.sections.alnum.title")}` },
      { id: "exemplo-3", label: `3) ${t(i18n, "showcase.component.cnpj.sections.alnumList.title")}` },
      { id: "exemplo-4", label: `4) ${t(i18n, "showcase.component.cnpj.sections.publica.title")}` },
      { id: "exemplo-5", label: `5) ${t(i18n, "showcase.component.cnpj.sections.required.title")}` },
      { id: "exemplo-6", label: `6) ${t(i18n, "showcase.component.cnpj.sections.length.title")}` },
      { id: "exemplo-7", label: `7) ${t(i18n, "showcase.component.cnpj.sections.invalid.title")}` },
      { id: "exemplo-8", label: `8) ${t(i18n, "showcase.component.cnpj.sections.validation.title")}` },
      { id: "exemplo-9", label: `9) ${t(i18n, "showcase.common.sections.visual.title")}` },
      { id: "exemplo-10", label: `10) ${t(i18n, "showcase.common.sections.noClear.title")}` },
      { id: "exemplo-11", label: `11) ${t(i18n, "showcase.common.sections.sizeBorder.title")}` },
      { id: "exemplo-12", label: `12) ${t(i18n, "showcase.common.sections.disabled.title")}` },
      { id: "exemplo-13", label: `13) ${t(i18n, "showcase.common.sections.events.title")}` },
      { id: "exemplo-14", label: `14) ${t(i18n, "showcase.common.sections.labelPosition.title")}` },
      { id: "exemplo-15", label: `15) ${t(i18n, "showcase.common.sections.formControl.title")}` },
      { id: "exemplo-16", label: `16) ${t(i18n, "showcase.common.sections.formRegister.title")}` },
      { id: "exemplo-17", label: `17) ${t(i18n, "showcase.common.sections.validateOnBlur.title")}` },
      { id: "exemplo-18", label: "18) Playground" }
    ],
    [i18n.locale]
  );

  return (
    <I18NReady>
      <div
        className="max-w-4xl space-y-8"
        style={{ ["--showcase-anchor-offset" as string]: `${anchorOffset}px` } as React.CSSProperties}
      >
        <ShowcaseStickyHeader
          stickyHeaderRef={stickyHeaderRef}
          title={t(i18n, "showcase.component.cnpj.title")}
          subtitle={<>
            {t(i18n, "showcase.component.cnpj.subtitle")}
            <span className="mt-2 block text-sm">
              {t(i18n, "showcase.component.cnpj.i18nNote").split("\n").map((part, idx, arr) => (
                <span key={idx}>
                  {part}
                  {idx < arr.length - 1 ? <code className="rounded bg-muted px-1">components.*</code> : null}
                </span>
              ))}
            </span>
          </>}
          exampleLinks={exampleLinks}
          onAnchorClick={handleAnchorClick}
        />

      <Section
        id="exemplo-1"
        title={`1) ${t(i18n, "showcase.component.cnpj.sections.basic.title")}`}
        description={t(i18n, "showcase.component.cnpj.sections.basic.description")}
      >
        <div className="w-80">
          <SgInputCNPJ
            id="demo-basic"
            label={t(i18n, "showcase.component.cnpj.labels.cnpj")}
            hintText={t(i18n, "showcase.component.cnpj.labels.cnpjHint")}
            inputProps={{}}
            onChange={(v) => setBasicValue(v)}
          />
          <p className="mt-2 text-xs text-muted-foreground">
            {t(i18n, "showcase.common.labels.currentValue", { value: `\"${basicValue}\"` })}
          </p>
        </div>
        <CodeBlock sampleFile="apps/showcase/src/app/components/sg-input-cnpj/samples/basico.tsx.sample" />
      </Section>

      <Section
        id="exemplo-2"
        title={`2) ${t(i18n, "showcase.component.cnpj.sections.alnum.title")}`}
        description={t(i18n, "showcase.component.cnpj.sections.alnum.description")}
      >
        <div className="w-80">
          <SgInputCNPJ
            id="demo-alnum"
            label={t(i18n, "showcase.component.cnpj.labels.alnum")}
            hintText={t(i18n, "showcase.component.cnpj.labels.alnumHint")}
            inputProps={{ defaultValue: "00.000.000/E08G-12" }}
          />
        </div>
        <CodeBlock sampleFile="apps/showcase/src/app/components/sg-input-cnpj/samples/alfanumerico.tsx.sample" />
      </Section>

      <Section
        id="exemplo-3"
        title={`3) ${t(i18n, "showcase.component.cnpj.sections.alnumList.title")}`}
        description={t(i18n, "showcase.component.cnpj.sections.alnumList.description")}
      >
        <CodeBlock sampleFile="apps/showcase/src/app/components/sg-input-cnpj/samples/lista-alfanumerica.tsx.sample" />
      </Section>

      <Section
        id="exemplo-4"
        title={`4) ${t(i18n, "showcase.component.cnpj.sections.publica.title")}`}
        description={t(i18n, "showcase.component.cnpj.sections.publica.description")}
      >
        <div className="w-80">
          <SgInputCNPJ
            id="demo-publica"
            label={t(i18n, "showcase.component.cnpj.labels.cnpj")}
            hintText={t(i18n, "showcase.component.cnpj.labels.cnpjHint")}
            validateWithPublicaCnpj
            publicaCnpjErrorMessage={t(i18n, "showcase.component.cnpj.messages.publicaNotFound")}
            onPublicaCnpjResult={(data) => {
              setPublicaResult(data);
              setPublicaError(null);
            }}
            onPublicaCnpjError={() => setPublicaError(t(i18n, "showcase.component.cnpj.messages.publicaError"))}
            inputProps={{}}
          />
        </div>
        <CodeBlock sampleFile="apps/showcase/src/app/components/sg-input-cnpj/samples/cnpj-publico.tsx.sample" />
        {publicaResult ? (
          <div className="mt-3 w-full rounded border border-border bg-foreground/5 p-3 text-xs">
            <div className="mb-2 text-sm font-semibold">{t(i18n, "showcase.component.cnpj.labels.publicaResult")}</div>
            <pre className="whitespace-pre-wrap">{JSON.stringify(publicaResult, null, 2)}</pre>
          </div>
        ) : null}
        {publicaError ? (
          <p className="mt-2 text-xs text-muted-foreground">{publicaError}</p>
        ) : null}
        <p className="mt-2 text-xs text-muted-foreground">
          {t(i18n, "showcase.component.cnpj.notes.publicaUnavailable")}
        </p>
      </Section>

      <Section
        id="exemplo-5"
        title={`5) ${t(i18n, "showcase.component.cnpj.sections.required.title")}`}
        description={t(i18n, "showcase.component.cnpj.sections.required.description")}
      >
        <div className="w-80">
          <SgInputCNPJ
            id="demo-required"
            label={t(i18n, "showcase.component.cnpj.labels.required")}
            hintText={t(i18n, "showcase.component.cnpj.labels.requiredHint")}
            required
            inputProps={{}}
          />
        </div>
        <div className="w-80">
          <SgInputCNPJ
            id="demo-required-custom"
            label={t(i18n, "showcase.component.cnpj.labels.customMessage")}
            hintText={t(i18n, "showcase.component.cnpj.labels.requiredHint")}
            required
            requiredMessage={t(i18n, "showcase.component.cnpj.messages.required")}
            inputProps={{}}
          />
        </div>
        <CodeBlock sampleFile="apps/showcase/src/app/components/sg-input-cnpj/samples/obrigatorio.tsx.sample" />
      </Section>

      <Section
        id="exemplo-6"
        title={`6) ${t(i18n, "showcase.component.cnpj.sections.length.title")}`}
        description={t(i18n, "showcase.component.cnpj.sections.length.description")}
      >
        <div className="w-80">
          <SgInputCNPJ
            id="demo-length"
            label={t(i18n, "showcase.component.cnpj.labels.cnpj")}
            hintText={t(i18n, "showcase.component.cnpj.labels.cnpjHint")}
            lengthMessage={t(i18n, "showcase.component.cnpj.messages.length")}
            inputProps={{}}
          />
        </div>
        <CodeBlock sampleFile="apps/showcase/src/app/components/sg-input-cnpj/samples/tamanho.tsx.sample" />
      </Section>

      <Section
        id="exemplo-7"
        title={`7) ${t(i18n, "showcase.component.cnpj.sections.invalid.title")}`}
        description={t(i18n, "showcase.component.cnpj.sections.invalid.description")}
      >
        <div className="w-80">
          <SgInputCNPJ
            id="demo-invalid"
            label={t(i18n, "showcase.component.cnpj.labels.cnpj")}
            hintText={t(i18n, "showcase.component.cnpj.labels.cnpjHint")}
            invalidMessage={t(i18n, "showcase.component.cnpj.messages.invalid")}
            inputProps={{}}
          />
        </div>
        <CodeBlock sampleFile="apps/showcase/src/app/components/sg-input-cnpj/samples/invalido.tsx.sample" />
      </Section>

      <Section
        id="exemplo-8"
        title={`8) ${t(i18n, "showcase.component.cnpj.sections.validation.title")}`}
        description={t(i18n, "showcase.component.cnpj.sections.validation.description")}
      >
        <div className="w-80">
          <SgInputCNPJ
            id="demo-validation"
            label={t(i18n, "showcase.component.cnpj.labels.cnpj")}
            hintText={t(i18n, "showcase.component.cnpj.labels.cnpjHint")}
            validation={(v) => (v.startsWith("00") ? t(i18n, "showcase.component.cnpj.messages.cannotStart") : null)}
            onValidation={(msg) => setValidationMsg(msg)}
            inputProps={{}}
          />
          <p className="mt-2 text-xs text-muted-foreground">
            {t(i18n, "showcase.common.labels.onValidation")}: {validationMsg === null
              ? t(i18n, "showcase.common.labels.valid")
              : `\"${validationMsg}\"`}
          </p>
        </div>
        <CodeBlock sampleFile="apps/showcase/src/app/components/sg-input-cnpj/samples/validacao-customizada.tsx.sample" />
      </Section>

      <Section
        id="exemplo-9"
        title={`9) ${t(i18n, "showcase.common.sections.visual.title")}`}
        description={t(i18n, "showcase.common.sections.visual.description")}
      >
        <div className="w-80">
          <SgInputCNPJ
            id="demo-noborder"
            label={t(i18n, "showcase.common.labels.noBorder")}
            hintText={t(i18n, "showcase.component.cnpj.labels.cnpj")}
            withBorder={false}
            inputProps={{}}
          />
        </div>
        <div className="w-80">
          <SgInputCNPJ
            id="demo-filled"
            label={t(i18n, "showcase.common.labels.filled")}
            hintText={t(i18n, "showcase.component.cnpj.labels.cnpj")}
            filled
            inputProps={{}}
          />
        </div>
        <CodeBlock sampleFile="apps/showcase/src/app/components/sg-input-cnpj/samples/variacoes-visuais.tsx.sample" />
      </Section>

      <Section
        id="exemplo-10"
        title={`10) ${t(i18n, "showcase.common.sections.noClear.title")}`}
        description={t(i18n, "showcase.common.sections.noClear.description")}
      >
        <div className="w-80">
          <SgInputCNPJ
            id="demo-noclear"
            label={t(i18n, "showcase.common.labels.noClear")}
            hintText={t(i18n, "showcase.component.cnpj.labels.cnpj")}
            clearButton={false}
            inputProps={{}}
          />
        </div>
        <CodeBlock sampleFile="apps/showcase/src/app/components/sg-input-cnpj/samples/sem-botao-limpar.tsx.sample" />
      </Section>

      <Section
        id="exemplo-11"
        title={`11) ${t(i18n, "showcase.common.sections.sizeBorder.title")}`}
        description={t(i18n, "showcase.common.sections.sizeBorder.description")}
      >
        <div className="flex flex-wrap gap-4">
          <SgInputCNPJ
            id="demo-w200"
            label={t(i18n, "showcase.common.labels.width200")}
            hintText={t(i18n, "showcase.component.cnpj.labels.cnpj")}
            width={200}
            inputProps={{}}
          />
          <SgInputCNPJ
            id="demo-w300"
            label={t(i18n, "showcase.common.labels.width300Rounded")}
            hintText={t(i18n, "showcase.component.cnpj.labels.cnpj")}
            width={300}
            borderRadius={20}
            inputProps={{}}
          />
        </div>
        <CodeBlock sampleFile="apps/showcase/src/app/components/sg-input-cnpj/samples/largura-e-borda.tsx.sample" />
      </Section>

      <Section
        id="exemplo-12"
        title={`12) ${t(i18n, "showcase.common.sections.disabled.title")}`}
        description={t(i18n, "showcase.common.sections.disabled.description")}
      >
        <div className="w-80">
          <SgInputCNPJ
            id="demo-disabled"
            label={t(i18n, "showcase.common.labels.disabled")}
            hintText={t(i18n, "showcase.component.cnpj.labels.cnpj")}
            enabled={false}
            inputProps={{ defaultValue: "00.000.000/0000-00" }}
          />
        </div>
        <CodeBlock sampleFile="apps/showcase/src/app/components/sg-input-cnpj/samples/desabilitado.tsx.sample" />
      </Section>

      <Section
        id="exemplo-13"
        title={`13) ${t(i18n, "showcase.common.sections.events.title")}`}
        description={t(i18n, "showcase.common.sections.events.description")}
      >
        <div className="w-80">
          <SgInputCNPJ
            id="demo-events"
            label={t(i18n, "showcase.common.labels.typeAndLog")}
            hintText={t(i18n, "showcase.component.cnpj.labels.cnpj")}
            required
            inputProps={{}}
            onChange={(v) => log(`onChange: \"${v}\"`)}
            onEnter={() => log(t(i18n, "showcase.component.cnpj.logs.onEnter"))}
            onExit={() => log(t(i18n, "showcase.component.cnpj.logs.onExit"))}
            onClear={() => log(t(i18n, "showcase.component.cnpj.logs.onClear"))}
            onValidation={(msg) => log(`onValidation: ${msg ?? t(i18n, "showcase.common.labels.valid")}`)}
          />
          <div className="mt-3 h-40 overflow-y-auto rounded border border-border bg-foreground/5 p-2 font-mono text-xs">
            {eventLog.length === 0 ? (
              <span className="text-muted-foreground">{t(i18n, "showcase.common.labels.interactHint")}</span>
            ) : (
              eventLog.map((entry, i) => <div key={i}>{entry}</div>)
            )}
          </div>
        </div>
        <CodeBlock sampleFile="apps/showcase/src/app/components/sg-input-cnpj/samples/eventos.tsx.sample" />
      </Section>

      <Section
  id="exemplo-14"
  title={`14) ${t(i18n, "showcase.common.sections.labelPosition.title")}`}
  description={t(i18n, "showcase.common.sections.labelPosition.description")}
>
  <SgGrid columns={{ base: 1, md: 3 }} gap={8} className="w-full">
    <SgInputCNPJ
      id="sg-input-cnpj-label-float"
      label={t(i18n, "showcase.common.labels.labelFloat")}
      inputProps={{}}
      labelPosition="float"
    />
    <SgInputCNPJ
      id="sg-input-cnpj-label-top"
      label={t(i18n, "showcase.common.labels.labelTop")}
      inputProps={{}}
      labelPosition="top"
    />
    <SgInputCNPJ
      id="sg-input-cnpj-label-left"
      label={t(i18n, "showcase.common.labels.labelLeft")}
      inputProps={{}}
      labelPosition="left"
      labelWidth={140}
      labelAlign="end"
    />
  </SgGrid>
  <CodeBlock sampleFile="apps/showcase/src/app/components/sg-input-cnpj/samples/posicao-do-rotulo.tsx.sample" />
</Section>

<Section
        id="exemplo-15"
        title={`15) ${t(i18n, "showcase.common.sections.formControl.title")}`}
        description={t(i18n, "showcase.common.sections.formControl.description")}
      >
        <div className="w-80">
          <SgInputCNPJ
            id="cnpj-control"
            name="cnpj"
            label="CNPJ"
            control={formControl}
          />
          <p className="mt-2 text-xs text-muted-foreground">
            {t(i18n, "showcase.common.labels.formValue", { value: `"${controlValue}"` })}
          </p>
          <p className="text-xs text-muted-foreground">
            {t(i18n, "showcase.common.labels.formDigits", { value: `"${controlValue.replace(/\D/g, "")}"` })}
          </p>
        </div>
        <CodeBlock sampleFile="apps/showcase/src/app/components/sg-input-cnpj/samples/formulario-control.tsx.sample" />
      </Section>

      <Section
        id="exemplo-16"
        title={`16) ${t(i18n, "showcase.common.sections.formRegister.title")}`}
        description={t(i18n, "showcase.common.sections.formRegister.description")}
      >
        <div className="w-80">
          <SgInputCNPJ
            id="cnpj-register"
            name="cnpj"
            label="CNPJ"
            register={formRegister}
          />
          <p className="mt-2 text-xs text-muted-foreground">
            {t(i18n, "showcase.common.labels.formValue", { value: `"${registerValue}"` })}
          </p>
          <p className="text-xs text-muted-foreground">
            {t(i18n, "showcase.common.labels.formDigits", { value: `"${registerValue.replace(/\D/g, "")}"` })}
          </p>
        </div>
        <CodeBlock sampleFile="apps/showcase/src/app/components/sg-input-cnpj/samples/formulario-register.tsx.sample" />
      </Section>

      <Section
        id="exemplo-17"
        title={`17) ${t(i18n, "showcase.common.sections.validateOnBlur.title")}`}
        description={t(i18n, "showcase.common.sections.validateOnBlur.description")}
      >
        <div className="w-80">
          <SgInputCNPJ
            id="demo-validate-on-blur-default"
            label={t(i18n, "showcase.common.labels.validateOnBlurDefault")}
            hintText={t(i18n, "showcase.component.cnpj.labels.cnpjHint")}
            inputProps={{}}
          />
        </div>
        <div className="w-80">
          <SgInputCNPJ
            id="demo-validate-on-blur-off"
            label={t(i18n, "showcase.common.labels.validateOnBlurOff")}
            hintText={t(i18n, "showcase.component.cnpj.labels.cnpjHint")}
            validateOnBlur={false}
            inputProps={{}}
          />
        </div>
        <CodeBlock sampleFile="apps/showcase/src/app/components/sg-input-cnpj/samples/validar-no-blur.tsx.sample" />
      </Section>

      <Section id="exemplo-18" title="18) Playground" description={t(i18n, "showcase.common.playground.description")}>
        <SgPlayground
          title="SgInputCNPJ Playground"
          interactive
          codeContract="appFile"
          playgroundFile="apps/showcase/src/app/components/sg-input-cnpj/sg-input-cnpj.tsx.playground"
          height={640}
          defaultOpen
        />
      </Section>

      <section
        id="props-reference"
        className="scroll-mt-[var(--showcase-anchor-offset,18rem)] rounded-lg border border-border p-6"
      >
        <h2 data-anchor-title="true" className="text-lg font-semibold">{t(i18n, "showcase.component.cnpj.props.title")}</h2>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left">
                <th className="pb-2 pr-4 font-semibold">{t(i18n, "showcase.component.cnpj.props.headers.prop")}</th>
                <th className="pb-2 pr-4 font-semibold">{t(i18n, "showcase.component.cnpj.props.headers.type")}</th>
                <th className="pb-2 pr-4 font-semibold">{t(i18n, "showcase.component.cnpj.props.headers.default")}</th>
                <th className="pb-2 font-semibold">{t(i18n, "showcase.component.cnpj.props.headers.description")}</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              <tr><td className="py-2 pr-4 font-mono text-xs">id</td><td className="py-2 pr-4">string</td><td className="py-2 pr-4">-</td><td className="py-2">{t(i18n, "showcase.component.cnpj.props.rows.id")}</td></tr>
              <tr><td className="py-2 pr-4 font-mono text-xs">label / hintText</td><td className="py-2 pr-4">string</td><td className="py-2 pr-4">-</td><td className="py-2">{t(i18n, "showcase.component.cnpj.props.rows.labelHintText")}</td></tr>
              <tr><td className="py-2 pr-4 font-mono text-xs">required / requiredMessage</td><td className="py-2 pr-4">boolean / string</td><td className="py-2 pr-4">false / auto</td><td className="py-2">{t(i18n, "showcase.component.cnpj.props.rows.required")}</td></tr>
              <tr><td className="py-2 pr-4 font-mono text-xs">lengthMessage / invalidMessage</td><td className="py-2 pr-4">string</td><td className="py-2 pr-4">auto</td><td className="py-2">{t(i18n, "showcase.component.cnpj.props.rows.lengthInvalid")}</td></tr>
              <tr><td className="py-2 pr-4 font-mono text-xs">validation / onValidation</td><td className="py-2 pr-4">functions</td><td className="py-2 pr-4">-</td><td className="py-2">{t(i18n, "showcase.component.cnpj.props.rows.validation")}</td></tr>
              <tr><td className="py-2 pr-4 font-mono text-xs">validateWithPublicaCnpj / publicaCnpjErrorMessage</td><td className="py-2 pr-4">boolean / string</td><td className="py-2 pr-4">false / auto</td><td className="py-2">{t(i18n, "showcase.component.cnpj.props.rows.publicaSettings")}</td></tr>
              <tr><td className="py-2 pr-4 font-mono text-xs">onPublicaCnpjResult / onPublicaCnpjError</td><td className="py-2 pr-4">callbacks</td><td className="py-2 pr-4">-</td><td className="py-2">{t(i18n, "showcase.component.cnpj.props.rows.publicaCallbacks")}</td></tr>
              <tr><td className="py-2 pr-4 font-mono text-xs">onChange / onEnter / onExit / onClear</td><td className="py-2 pr-4">callbacks</td><td className="py-2 pr-4">-</td><td className="py-2">{t(i18n, "showcase.component.cnpj.props.rows.events")}</td></tr>
              <tr><td className="py-2 pr-4 font-mono text-xs">withBorder / filled / enabled / readOnly / clearButton</td><td className="py-2 pr-4">boolean</td><td className="py-2 pr-4">varies</td><td className="py-2">{t(i18n, "showcase.component.cnpj.props.rows.visualFlags")}</td></tr>
              <tr><td className="py-2 pr-4 font-mono text-xs">labelPosition</td><td className="py-2 pr-4">"float" | "top" | "left"</td><td className="py-2 pr-4">"float"</td><td className="py-2">{t(i18n, "showcase.common.props.rows.labelPosition")}</td></tr>
              <tr><td className="py-2 pr-4 font-mono text-xs">labelWidth</td><td className="py-2 pr-4">number | string</td><td className="py-2 pr-4">"11rem"</td><td className="py-2">{t(i18n, "showcase.common.props.rows.labelWidth")}</td></tr>
              <tr><td className="py-2 pr-4 font-mono text-xs">labelAlign</td><td className="py-2 pr-4">"start" | "center" | "end"</td><td className="py-2 pr-4">"start"</td><td className="py-2">{t(i18n, "showcase.common.props.rows.labelAlign")}</td></tr>
              <tr><td className="py-2 pr-4 font-mono text-xs">elevation</td><td className="py-2 pr-4">"none" | "sm" | "md" | "lg"</td><td className="py-2 pr-4">"sm"</td><td className="py-2">{t(i18n, "showcase.common.props.rows.elevation")}</td></tr>
              <tr><td className="py-2 pr-4 font-mono text-xs">width / borderRadius</td><td className="py-2 pr-4">number | string</td><td className="py-2 pr-4">100% / -</td><td className="py-2">{t(i18n, "showcase.component.cnpj.props.rows.widthBorderRadius")}</td></tr>
              <tr><td className="py-2 pr-4 font-mono text-xs">inputProps</td><td className="py-2 pr-4">InputHTMLAttributes</td><td className="py-2 pr-4">{"{}"}</td><td className="py-2">{t(i18n, "showcase.component.cnpj.props.rows.inputProps")}</td></tr>
            </tbody>
          </table>
        </div>
      </section>
      {aiComponent ? <ComponentAiPropsTable component={aiComponent} /> : null}
      {aiComponent ? <ComponentAiSummary component={aiComponent} /> : null}
      <div aria-hidden="true" className="pointer-events-none" style={{ height: `calc(${anchorOffset}px + 40vh)` }} />
      </div>
    </I18NReady>
  );
}


