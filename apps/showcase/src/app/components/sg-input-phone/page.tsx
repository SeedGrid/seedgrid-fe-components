"use client";

import React from "react";
import { useForm } from "react-hook-form";
import Link from "next/link";
import { SgGrid, SgInputPhone } from "@seedgrid/fe-components";
import { SgPlayground } from "@seedgrid/fe-playground";
import SgCodeBlockBase from "../sgCodeBlockBase";
import I18NReady from "../I18NReady";
import ShowcaseStickyHeader from "../ShowcaseStickyHeader";
import ComponentAiPropsTable from "../ai/ComponentAiPropsTable";
import ComponentAiSummary from "../ai/ComponentAiSummary";
import { useAiManifestComponent } from "../ai/useAiManifestComponent";
import ShowcasePropsReference, { type ShowcasePropRow } from "../ShowcasePropsReference";
import { t, useShowcaseI18n } from "../../../i18n";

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

export default function SgInputPhonePage() {
  const i18n = useShowcaseI18n();
  const aiComponent = useAiManifestComponent("SgInputPhone");
  const [basicValue, setBasicValue] = React.useState("");
  const [validationMsg, setValidationMsg] = React.useState<string | null>(null);
  const [eventLog, setEventLog] = React.useState<string[]>([]);

  const log = (msg: string) => {
    setEventLog((prev) => [`[${new Date().toLocaleTimeString()}] ${msg}`, ...prev].slice(0, 10));
  };

  const stickyHeaderRef = React.useRef<HTMLDivElement | null>(null);
  const { control: formControl, watch: watchControl } = useForm({ defaultValues: { telefone: "11987654321" } });
  const { register: formRegister, watch: watchRegister } = useForm({ defaultValues: { telefone: "11987654321" } });
  const controlValue = String(watchControl("telefone") ?? "");
  const registerValue = String(watchRegister("telefone") ?? "");
  const [anchorOffset, setAnchorOffset] = React.useState(320);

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
      container.scrollTo(
        { top: Math.max(0, titleTopInContainer - desiredTopInContainer), behavior: "auto" }
      );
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
      { id: "exemplo-1", label: `1) ${t(i18n, "showcase.component.inputPhone.sections.basic.title")}` },
      { id: "exemplo-2", label: `2) ${t(i18n, "showcase.component.inputPhone.sections.required.title")}` },
      { id: "exemplo-3", label: `3) ${t(i18n, "showcase.component.inputPhone.sections.invalid.title")}` },
      { id: "exemplo-4", label: `4) ${t(i18n, "showcase.component.inputPhone.sections.validation.title")}` },
      { id: "exemplo-5", label: `5) ${t(i18n, "showcase.common.sections.visual.title")}` },
      { id: "exemplo-6", label: `6) ${t(i18n, "showcase.common.sections.noClear.title")}` },
      { id: "exemplo-7", label: `7) ${t(i18n, "showcase.common.sections.sizeBorder.title")}` },
      { id: "exemplo-8", label: `8) ${t(i18n, "showcase.common.sections.disabled.title")}` },
      { id: "exemplo-9", label: `9) ${t(i18n, "showcase.common.sections.events.title")}` },
      { id: "exemplo-10", label: `10) ${t(i18n, "showcase.common.sections.labelPosition.title")}` },
      { id: "exemplo-11", label: `11) ${t(i18n, "showcase.common.sections.formControl.title")}` },
      { id: "exemplo-12", label: `12) ${t(i18n, "showcase.common.sections.formRegister.title")}` },
      { id: "exemplo-13", label: `13) ${t(i18n, "showcase.common.sections.validateOnBlur.title")}` },
      { id: "exemplo-14", label: "14) Playground" }
    ],
    [i18n.locale]
  );
  const inputPhonePropsRows: ShowcasePropRow[] = [
    { prop: "id", type: "string", defaultValue: "-", description: t(i18n, "showcase.component.inputPhone.props.rows.id") },
    { prop: "label", type: "string", defaultValue: "-", description: t(i18n, "showcase.component.inputPhone.props.rows.label") },
    { prop: "hintText", type: "string", defaultValue: "-", description: t(i18n, "showcase.component.inputPhone.props.rows.hintText") },
    { prop: "required / requiredMessage", type: "boolean / string", defaultValue: "false / auto", description: t(i18n, "showcase.component.inputPhone.props.rows.required") },
    { prop: "invalidMessage", type: "string", defaultValue: "auto", description: t(i18n, "showcase.component.inputPhone.props.rows.invalid") },
    { prop: "validation / onValidation", type: "functions", defaultValue: "-", description: t(i18n, "showcase.component.inputPhone.props.rows.validation") },
    { prop: "withBorder", type: "boolean", defaultValue: "true", description: t(i18n, "showcase.component.inputPhone.props.rows.withBorder") },
    { prop: "labelPosition", type: '"float" | "top" | "left"', defaultValue: '"float"', description: t(i18n, "showcase.common.props.rows.labelPosition") },
    { prop: "labelWidth", type: "number | string", defaultValue: '"11rem"', description: t(i18n, "showcase.common.props.rows.labelWidth") },
    { prop: "labelAlign", type: '"start" | "center" | "end"', defaultValue: '"start"', description: t(i18n, "showcase.common.props.rows.labelAlign") },
    { prop: "elevation", type: '"none" | "sm" | "md" | "lg"', defaultValue: '"sm"', description: t(i18n, "showcase.common.props.rows.elevation") },
    { prop: "filled", type: "boolean", defaultValue: "false", description: t(i18n, "showcase.component.inputPhone.props.rows.filled") },
    { prop: "clearButton", type: "boolean", defaultValue: "true", description: t(i18n, "showcase.component.inputPhone.props.rows.clearButton") },
    { prop: "width / borderRadius", type: "number | string", defaultValue: "100% / -", description: t(i18n, "showcase.component.inputPhone.props.rows.widthBorderRadius") },
    { prop: "enabled", type: "boolean", defaultValue: "true", description: t(i18n, "showcase.component.inputPhone.props.rows.enabled") },
    { prop: "inputProps", type: "InputHTMLAttributes", defaultValue: "{}", description: t(i18n, "showcase.component.inputPhone.props.rows.inputProps") },
    { prop: "onChange / onEnter / onExit / onClear", type: "functions", defaultValue: "-", description: t(i18n, "showcase.component.inputPhone.props.rows.events") }
  ];

  return (
    <I18NReady>
      <div
        className="max-w-4xl space-y-8"
        style={{ ["--showcase-anchor-offset" as string]: `${anchorOffset}px` } as React.CSSProperties}
      >
        <ShowcaseStickyHeader
          stickyHeaderRef={stickyHeaderRef}
          title={t(i18n, "showcase.component.inputPhone.title")}
          subtitle={t(i18n, "showcase.component.inputPhone.subtitle")}
          exampleLinks={exampleLinks}
          onAnchorClick={handleAnchorClick}
        />

      <Section
        id="exemplo-1"
        title={`1) ${t(i18n, "showcase.component.inputPhone.sections.basic.title")}`}
        description={t(i18n, "showcase.component.inputPhone.sections.basic.description")}
      >
        <div className="w-80">
          <SgInputPhone
            id="demo-basic"
            label={t(i18n, "showcase.component.inputPhone.labels.phone")}
            hintText={t(i18n, "showcase.component.inputPhone.labels.phoneHint")}
            onChange={(v) => setBasicValue(v)}
          />
          <p className="mt-2 text-xs text-muted-foreground">
            {t(i18n, "showcase.common.labels.currentValue", { value: `"${basicValue}"` })}
          </p>
        </div>
        <CodeBlock sampleFile="apps/showcase/src/app/components/sg-input-phone/samples/basico.tsx.sample" />
      </Section>

      <Section
        id="exemplo-2"
        title={`2) ${t(i18n, "showcase.component.inputPhone.sections.required.title")}`}
        description={t(i18n, "showcase.component.inputPhone.sections.required.description")}
      >
        <div className="w-80">
          <SgInputPhone
            id="demo-required"
            label={t(i18n, "showcase.component.inputPhone.labels.required")}
            hintText={t(i18n, "showcase.component.inputPhone.labels.requiredHint")}
            required
          />
        </div>
        <div className="w-80">
          <SgInputPhone
            id="demo-required-custom"
            label={t(i18n, "showcase.component.inputPhone.labels.customMessage")}
            hintText={t(i18n, "showcase.component.inputPhone.labels.requiredHint")}
            required
            requiredMessage={t(i18n, "showcase.component.inputPhone.messages.required")}
          />
        </div>
        <CodeBlock sampleFile="apps/showcase/src/app/components/sg-input-phone/samples/obrigatorio.tsx.sample" />
      </Section>

      <Section
        id="exemplo-3"
        title={`3) ${t(i18n, "showcase.component.inputPhone.sections.invalid.title")}`}
        description={t(i18n, "showcase.component.inputPhone.sections.invalid.description")}
      >
        <div className="w-80">
          <SgInputPhone
            id="demo-invalid"
            label={t(i18n, "showcase.component.inputPhone.labels.phone")}
            hintText={t(i18n, "showcase.component.inputPhone.labels.phoneHint")}
            invalidMessage={t(i18n, "showcase.component.inputPhone.messages.invalid")}
          />
        </div>
        <CodeBlock sampleFile="apps/showcase/src/app/components/sg-input-phone/samples/invalido.tsx.sample" />
      </Section>

      <Section
        id="exemplo-4"
        title={`4) ${t(i18n, "showcase.component.inputPhone.sections.validation.title")}`}
        description={t(i18n, "showcase.component.inputPhone.sections.validation.description")}
      >
        <div className="w-80">
          <SgInputPhone
            id="demo-validation"
            label={t(i18n, "showcase.component.inputPhone.labels.phone")}
            hintText={t(i18n, "showcase.component.inputPhone.labels.phoneHint")}
            validation={(v) => (v.startsWith("(00)") ? t(i18n, "showcase.component.inputPhone.messages.dddInvalid") : null)}
            onValidation={(msg) => setValidationMsg(msg)}
          />
          <p className="mt-2 text-xs text-muted-foreground">
            {t(i18n, "showcase.common.labels.onValidation")}: {validationMsg === null
              ? t(i18n, "showcase.common.labels.valid")
              : `"${validationMsg}"`}
          </p>
        </div>
        <CodeBlock sampleFile="apps/showcase/src/app/components/sg-input-phone/samples/validacao-customizada.tsx.sample" />
      </Section>

      <Section
        id="exemplo-5"
        title={`5) ${t(i18n, "showcase.common.sections.visual.title")}`}
        description={t(i18n, "showcase.common.sections.visual.description")}
      >
        <div className="w-80">
          <SgInputPhone
            id="demo-noborder"
            label={t(i18n, "showcase.common.labels.noBorder")}
            hintText={t(i18n, "showcase.component.inputPhone.labels.phone")}
            withBorder={false}
          />
        </div>
        <div className="w-80">
          <SgInputPhone
            id="demo-filled"
            label={t(i18n, "showcase.common.labels.filled")}
            hintText={t(i18n, "showcase.component.inputPhone.labels.phone")}
            filled
          />
        </div>
        <CodeBlock sampleFile="apps/showcase/src/app/components/sg-input-phone/samples/variacoes-visuais.tsx.sample" />
      </Section>

      <Section
        id="exemplo-6"
        title={`6) ${t(i18n, "showcase.common.sections.noClear.title")}`}
        description={t(i18n, "showcase.common.sections.noClear.description")}
      >
        <div className="w-80">
          <SgInputPhone
            id="demo-noclear"
            label={t(i18n, "showcase.common.labels.noClear")}
            hintText={t(i18n, "showcase.component.inputPhone.labels.phone")}
            clearButton={false}
          />
        </div>
        <CodeBlock sampleFile="apps/showcase/src/app/components/sg-input-phone/samples/sem-botao-limpar.tsx.sample" />
      </Section>

      <Section
        id="exemplo-7"
        title={`7) ${t(i18n, "showcase.common.sections.sizeBorder.title")}`}
        description={t(i18n, "showcase.common.sections.sizeBorder.description")}
      >
        <div className="flex flex-wrap gap-4">
          <SgInputPhone
            id="demo-w200"
            label={t(i18n, "showcase.common.labels.width200")}
            hintText={t(i18n, "showcase.component.inputPhone.labels.phone")}
            width={200}
          />
          <SgInputPhone
            id="demo-w300"
            label={t(i18n, "showcase.common.labels.width300Rounded")}
            hintText={t(i18n, "showcase.component.inputPhone.labels.phone")}
            width={300}
            borderRadius={20}
          />
        </div>
        <CodeBlock sampleFile="apps/showcase/src/app/components/sg-input-phone/samples/largura-e-borda.tsx.sample" />
      </Section>

      <Section
        id="exemplo-8"
        title={`8) ${t(i18n, "showcase.common.sections.disabled.title")}`}
        description={t(i18n, "showcase.common.sections.disabled.description")}
      >
        <div className="w-80">
          <SgInputPhone
            id="demo-disabled"
            label={t(i18n, "showcase.common.labels.disabled")}
            hintText={t(i18n, "showcase.component.inputPhone.labels.phone")}
            enabled={false}
            inputProps={{ defaultValue: "(11) 99999-0000" }}
          />
        </div>
        <CodeBlock sampleFile="apps/showcase/src/app/components/sg-input-phone/samples/desabilitado.tsx.sample" />
      </Section>

      <Section
        id="exemplo-9"
        title={`9) ${t(i18n, "showcase.common.sections.events.title")}`}
        description={t(i18n, "showcase.common.sections.events.description")}
      >
        <div className="w-80">
          <SgInputPhone
            id="demo-events"
            label={t(i18n, "showcase.common.labels.typeAndLog")}
            hintText={t(i18n, "showcase.component.inputPhone.labels.phone")}
            required
            onChange={(v) => log(`onChange: "${v}"`)}
            onEnter={() => log(t(i18n, "showcase.component.inputPhone.logs.onEnter"))}
            onExit={() => log(t(i18n, "showcase.component.inputPhone.logs.onExit"))}
            onClear={() => log(t(i18n, "showcase.component.inputPhone.logs.onClear"))}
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
        <CodeBlock sampleFile="apps/showcase/src/app/components/sg-input-phone/samples/eventos.tsx.sample" />
      </Section>

      <Section
  id="exemplo-10"
  title={`10) ${t(i18n, "showcase.common.sections.labelPosition.title")}`}
  description={t(i18n, "showcase.common.sections.labelPosition.description")}
>
  <SgGrid columns={{ base: 1, md: 3 }} gap={8} className="w-full">
    <SgInputPhone
      id="sg-input-phone-label-float"
      label={t(i18n, "showcase.common.labels.labelFloat")}
      labelPosition="float"
    />
    <SgInputPhone
      id="sg-input-phone-label-top"
      label={t(i18n, "showcase.common.labels.labelTop")}
      labelPosition="top"
    />
    <SgInputPhone
      id="sg-input-phone-label-left"
      label={t(i18n, "showcase.common.labels.labelLeft")}
      labelPosition="left"
      labelWidth={140}
      labelAlign="end"
    />
  </SgGrid>
  <CodeBlock sampleFile="apps/showcase/src/app/components/sg-input-phone/samples/posicao-do-rotulo.tsx.sample" />
</Section>

<Section
        id="exemplo-11"
        title={`11) ${t(i18n, "showcase.common.sections.formControl.title")}`}
        description={t(i18n, "showcase.common.sections.formControl.description")}
      >
        <div className="w-80">
          <SgInputPhone
            id="telefone-control"
            name="telefone"
            label={t(i18n, "showcase.component.inputPhone.labels.phone")}
            control={formControl}
          />
          <p className="mt-2 text-xs text-muted-foreground">
            {t(i18n, "showcase.common.labels.formValue", { value: `"${controlValue}"` })}
          </p>
          <p className="text-xs text-muted-foreground">
            {t(i18n, "showcase.common.labels.formDigits", { value: `"${controlValue.replace(/\D/g, "")}"` })}
          </p>
        </div>
        <CodeBlock sampleFile="apps/showcase/src/app/components/sg-input-phone/samples/formulario-control.tsx.sample" />
      </Section>

      <Section
        id="exemplo-12"
        title={`12) ${t(i18n, "showcase.common.sections.formRegister.title")}`}
        description={t(i18n, "showcase.common.sections.formRegister.description")}
      >
        <div className="w-80">
          <SgInputPhone
            id="telefone-register"
            name="telefone"
            label={t(i18n, "showcase.component.inputPhone.labels.phone")}
            register={formRegister}
          />
          <p className="mt-2 text-xs text-muted-foreground">
            {t(i18n, "showcase.common.labels.formValue", { value: `"${registerValue}"` })}
          </p>
          <p className="text-xs text-muted-foreground">
            {t(i18n, "showcase.common.labels.formDigits", { value: `"${registerValue.replace(/\D/g, "")}"` })}
          </p>
        </div>
        <CodeBlock sampleFile="apps/showcase/src/app/components/sg-input-phone/samples/formulario-register.tsx.sample" />
      </Section>

      <Section
        id="exemplo-13"
        title={`13) ${t(i18n, "showcase.common.sections.validateOnBlur.title")}`}
        description={t(i18n, "showcase.common.sections.validateOnBlur.description")}
      >
        <div className="w-80">
          <SgInputPhone
            id="demo-validate-on-blur-default"
            label={t(i18n, "showcase.common.labels.validateOnBlurDefault")}
            hintText={t(i18n, "showcase.component.inputPhone.labels.phoneHint")}
          />
        </div>
        <div className="w-80">
          <SgInputPhone
            id="demo-validate-on-blur-off"
            label={t(i18n, "showcase.common.labels.validateOnBlurOff")}
            hintText={t(i18n, "showcase.component.inputPhone.labels.phoneHint")}
            validateOnBlur={false}
          />
        </div>
        <CodeBlock sampleFile="apps/showcase/src/app/components/sg-input-phone/samples/validar-no-blur.tsx.sample" />
      </Section>

      <Section
        id="exemplo-14"
        title="14) Playground"
        description={t(i18n, "showcase.common.playground.description.withComponent", { component: "SgInputPhone" })}
      >
        <SgPlayground
          title="SgInputPhone Playground"
          interactive
          codeContract="appFile"
          playgroundFile="apps/showcase/src/app/components/sg-input-phone/sg-input-phone.tsx.playground"
          height={620}
          defaultOpen
        />
      </Section>

      <ShowcasePropsReference rows={inputPhonePropsRows} />
      {aiComponent ? <ComponentAiPropsTable component={aiComponent} /> : null}
      {aiComponent ? <ComponentAiSummary component={aiComponent} /> : null}
      <div aria-hidden="true" className="pointer-events-none" style={{ height: `calc(${anchorOffset}px + 40vh)` }} />
      </div>
    </I18NReady>
  );
}

