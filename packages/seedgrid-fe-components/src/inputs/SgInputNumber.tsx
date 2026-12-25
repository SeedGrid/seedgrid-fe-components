"use client";

import React from "react";
import { X } from "lucide-react";
import { Controller } from "react-hook-form";
import type { ControllerFieldState, ControllerRenderProps, FieldValues } from "react-hook-form";
import { mergeRequiredRule, resolveFieldError, type RhfFieldProps } from "../rhf";
import { t, useComponentsI18n } from "../i18n";
import { useLateDefault } from "./useLateDefault";
import { isUnidentifiedKey, textAfterKey } from "./numberTextEdit";
import {
  applyNumberKey,
  applyNumberTextEdit,
  parseCanonicalNumber,
  parseLocaleNumberText,
  stateToDisplay,
  stateToNumber,
  stateToValue,
  type ParsedNumberState as NumberState
} from "./numberParse";

export type SgInputNumberProps = RhfFieldProps & {
  id: string;
  label?: string;
  labelText?: string;
  labelPosition?: "float" | "top" | "left";
  labelWidth?: number | string;
  labelAlign?: "start" | "center" | "end";
  elevation?: "none" | "sm" | "md" | "lg";
  hintText?: string;
  prefixText?: string;
  suffixText?: string;
  decimals?: number; // default 2
  allowNegative?: boolean; // default true
  emptyValueIsNull?: boolean; // default false (empty = 0)
  type?: React.HTMLInputTypeAttribute;
  placeholder?: string;
  /**
   * Valor inicial do campo (P243.F4.T26), com o mesmo nome do Flutter (`Object?`). Preenche na 1ª renderização e também
   * quando chega depois, enquanto o campo está intocado; nunca sobrescreve o digitado nem dispara `onChange`.
   * Se `inputProps.defaultValue` também vier, o de `inputProps` vence. `register` e `control` mandam.
   */
  defaultValue?: number | string | null;
  className?: string;
  labelClassName?: string;
  inputProps?: (React.InputHTMLAttributes<HTMLInputElement> & {
    ref?: React.Ref<HTMLInputElement>;
  });
  maxValue?: number;
  minValue?: number;
  minValueMessage?: string;
  maxValueMessage?: string;
  prefixIcon?: React.ReactNode;
  width?: number | string;
  clearButton?: boolean;
  filled?: boolean;
  enabled?: boolean;
  textInputType?: React.InputHTMLAttributes<HTMLInputElement>["inputMode"];
  onEnter?: () => void;
  onExit?: () => void;
  onChange?: (value: number | null) => void;
  onClear?: () => void;
  withBorder?: boolean;
  borderRadius?: number | string;
  iconButtons?: React.ReactNode[];
  readOnly?: boolean;
  validation?: (value: number | null) => string | null;
  validateOnBlur?: boolean;
  /**
   * Campo obrigatorio (P243.F4.T28): asterisco no rotulo, marcacao de obrigatorio para leitores de tela e mensagem ao sair do campo (onExit) vazio. Vazio = `null` (so ocorre com `emptyValueIsNull`); o 0 e valor valido. Sem `required` nativo.
   * Sem `emptyValueIsNull` o vazio vale 0 (valido): `required` so marca visualmente (asterisco e marcacao para leitores de tela), sem erro. */
  required?: boolean;
  /** Mensagem do obrigatorio; sem ela usa `components.inputs.required` (i18n). */
  requiredMessage?: string;
  onValidation?: (message: string | null) => void;
};

type SgInputNumberBaseProps = Omit<SgInputNumberProps, "name" | "control" | "register" | "rules"> & {
  externalValue?: string | number | null;
  /** Interno (P243.F4.T10): campo livre (sem `register`/`control`); o `inputProps.defaultValue` tardio preenche enquanto intocado. */
  followDefault?: boolean;
  onExternalChange?: (value: number | null) => void;
};

function ErrorText(props: { id?: string; message?: string }) {
  if (!props.message) return null;
  return <p id={props.id} role="alert" data-sg-error className="text-xs text-red-600">{props.message}</p>;
}

function mergeRefs<T>(...refs: Array<React.Ref<T> | undefined>) {
  return (node: T | null) => {
    for (const ref of refs) {
      if (!ref) continue;
      if (typeof ref === "function") {
        ref(node);
      } else if (typeof ref === "object" && "current" in ref) {
        (ref as { current: T | null }).current = node;
      }
    }
  };
}

function getSeparators(locale: string) {
  try {
    const parts = new Intl.NumberFormat(locale).formatToParts(1000.1);
    const group = parts.find((p) => p.type === "group")?.value ?? ",";
    const decimal = parts.find((p) => p.type === "decimal")?.value ?? ".";
    return { group, decimal };
  } catch {
    return { group: ",", decimal: "." };
  }
}

function setCaretToEnd(input: HTMLInputElement | null) {
  if (!input) return;
  const length = input.value.length;
  try {
    input.setSelectionRange(length, length);
  } catch {
    // ignore
  }
}

function SgInputNumberBase(props: SgInputNumberBaseProps) {
  const i18n = useComponentsI18n();
  const decimals = props.decimals ?? 2;
  const allowNegative = props.allowNegative ?? true;
  const emptyValue: "null" | "zero" = props.emptyValueIsNull ? "null" : "zero";
  const { decimal: decimalSep, group: groupSep } = getSeparators(i18n.locale);
  const inputProps = props.inputProps ?? {};
  const {
    value: _ignoredValue,
    defaultValue: _ignoredDefault,
    onChange: inputOnChange,
    ...restInputProps
  } = inputProps as React.InputHTMLAttributes<HTMLInputElement>;
  const labelPosition = props.labelPosition ?? "float";
  const isFloatLabel = labelPosition === "float";
  const showExternalLabel = !isFloatLabel;
  const labelAlign = props.labelAlign ?? "start";
  const labelText = props.labelText ?? props.label ?? "";
  const placeholder = isFloatLabel
    ? props.placeholder ?? props.hintText ?? labelText
    : props.placeholder ?? props.hintText ?? "";
  const inputRef = React.useRef<HTMLInputElement | null>(null);
  const prefixRef = React.useRef<HTMLSpanElement | null>(null);
  const suffixRef = React.useRef<HTMLSpanElement | null>(null);
  const [prefixWidth, setPrefixWidth] = React.useState(0);
  const [suffixWidth, setSuffixWidth] = React.useState(0);
  const [internalError, setInternalError] = React.useState<string | null>(null);
  const [hasInteracted, setHasInteracted] = React.useState(false);

  const initialState = React.useMemo<NumberState | null>(() => {
    const raw = props.externalValue ?? inputProps.value ?? inputProps.defaultValue ?? "";
    if ((raw === "" || raw == null) && emptyValue === "null") return null;
    return parseCanonicalNumber(String(raw), decimals, allowNegative);
  }, [props.externalValue, inputProps.value, inputProps.defaultValue, emptyValue, decimals, allowNegative, decimalSep]);

  const [state, setState] = React.useState<NumberState | null>(initialState);
  const stateRef = React.useRef<NumberState | null>(initialState);
  const lastEmittedRef = React.useRef<string | null>(null);

  // P243.F4.T10: `defaultValue` que chega/muda depois da montagem preenche o campo enquanto ele esta intocado
  // (commitState marca o toque). Nao dispara onChange: e o valor padrao, nao uma edicao.
  const markTouched = useLateDefault<unknown>(
    inputProps.defaultValue,
    (next) => {
      const raw = next == null ? "" : String(next);
      const parsed = raw === "" && emptyValue === "null" ? null : parseCanonicalNumber(raw, decimals, allowNegative);
      stateRef.current = parsed;
      setState(parsed);
    },
    { enabled: Boolean(props.followDefault) && props.externalValue === undefined && inputProps.value === undefined }
  );

  React.useEffect(() => {
    const raw = props.externalValue ?? inputProps.value;
    if (raw === undefined) return;
    if (inputRef.current) {
      const isFocused = typeof document !== "undefined" && document.activeElement === inputRef.current;
      if (isFocused && lastEmittedRef.current === String(raw ?? "")) {
        return;
      }
    }
    if ((raw === "" || raw == null) && emptyValue === "null") {
      stateRef.current = null;
      setState(null);
      return;
    }
    const next = parseCanonicalNumber(String(raw), decimals, allowNegative);
    stateRef.current = next;
    setState(next);
    // Valor posto como TEXTO (defaultValues/setValue): o formulario passa a guardar o numero.
    if (typeof props.externalValue === "string" && props.externalValue !== "") {
      props.onExternalChange?.(stateToNumber(next, decimals));
    }
  }, [props.externalValue, inputProps.value, emptyValue, decimals, allowNegative, decimalSep]);

  // Locale change only affects formatting. State is locale-agnostic (digits + flags).

  // Valor inicial posto pelo formulario (register + defaultValues grava o texto cru, ex. "0.00", direto no input):
  // vira estado do campo e aparece formatado no idioma (0,00).
  React.useLayoutEffect(() => {
    const el = inputRef.current;
    if (!el || (props as { externalValue?: unknown }).externalValue !== undefined || inputProps.value !== undefined) return;
    const raw = el.value;
    if (!raw || raw === displayValue) return;
    const next = parseCanonicalNumber(raw, decimals, allowNegative);
    stateRef.current = next;
    setState(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  React.useLayoutEffect(() => {
    if (prefixRef.current) {
      const next = prefixRef.current.offsetWidth;
      if (next !== prefixWidth) setPrefixWidth(next);
    } else if (prefixWidth !== 0) {
      setPrefixWidth(0);
    }
    if (suffixRef.current) {
      const next = suffixRef.current.offsetWidth;
      if (next !== suffixWidth) setSuffixWidth(next);
    } else if (suffixWidth !== 0) {
      setSuffixWidth(0);
    }
  }, [props.prefixText, props.suffixText, prefixWidth, suffixWidth]);

  const displayValue = stateToDisplay(state, decimals, decimalSep, groupSep);
  const isFilled = displayValue.length > 0;

  const runValidation = React.useCallback(
    (valueState: NumberState | null) => {
      const numberValue = stateToNumber(valueState, decimals);
      // Vazio de verdade (emptyValueIsNull): sem erro de limite. O zero conta como valor e segue para minValue/maxValue.
      if (!valueState || numberValue === null) {
        if (props.required && props.emptyValueIsNull) {
          const message = props.requiredMessage ?? t(i18n, "components.inputs.required");
          setInternalError(message);
          props.onValidation?.(message);
          return;
        }
        // Vazio chega como 0 (padrao) ou null (emptyValueIsNull) na validation.
        const emptyMessage = props.validation ? props.validation(emptyValue === "null" ? null : (numberValue ?? 0)) : null;
        setInternalError(emptyMessage);
        props.onValidation?.(emptyMessage ?? null);
        return;
      }
      if (props.minValue !== undefined && numberValue < props.minValue) {
        const message =
          props.minValueMessage ?? t(i18n, "components.inputs.number.min", { min: String(props.minValue).replace(".", decimalSep) });
        setInternalError(message);
        props.onValidation?.(message);
        return;
      }
      if (props.maxValue !== undefined && numberValue > props.maxValue) {
        const message =
          props.maxValueMessage ?? t(i18n, "components.inputs.number.max", { max: String(props.maxValue).replace(".", decimalSep) });
        setInternalError(message);
        props.onValidation?.(message);
        return;
      }
      if (props.validation) {
        const message = props.validation(numberValue);
        setInternalError(message);
        props.onValidation?.(message ?? null);
        return;
      }
      setInternalError(null);
      props.onValidation?.(null);
    },
    [props, i18n, decimals]
  );

  const commitState = React.useCallback(
    (next: NumberState | null) => {
      markTouched();
      stateRef.current = next;
      setState(next);
      setHasInteracted(true);
      const value = stateToValue(next, decimals);
      const numberValue = stateToNumber(next, decimals);
      lastEmittedRef.current = numberValue === null ? "" : String(numberValue);
      props.onExternalChange?.(numberValue);
      props.onChange?.(numberValue);
      if (inputOnChange) {
        inputOnChange({
          target: { value },
          currentTarget: { value }
        } as React.ChangeEvent<HTMLInputElement>);
      }
      if (props.validateOnBlur === false) {
        runValidation(next);
      } else if (
        props.required &&
        numberValue !== null &&
        internalError !== null &&
        internalError === (props.requiredMessage ?? t(i18n, "components.inputs.required"))
      ) {
        // So o erro de "obrigatorio" some ao digitar; o resto da cadeia de validacao roda ao sair do campo (onExit).
        setInternalError(null);
        props.onValidation?.(null);
      }
    },
    [decimals, props, runValidation, inputOnChange, internalError, i18n]
  );

  // Tecla ja tratada no keydown: se o navegador ainda assim alterar o texto (teclado virtual ignora o
  // preventDefault), o onChange so ressincroniza a exibicao, sem aplicar a tecla de novo.
  const keyHandledRef = React.useRef(false);
  // Texto do campo no keydown (o teclado virtual tambem manda keydown "Unidentified" antes de alterar o
  // texto): e a base da diferenca no onChange, mesmo se o formulario escreveu no campo por fora.
  const textBeforeKeyRef = React.useRef<string | null>(null);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    keyHandledRef.current = false;
    textBeforeKeyRef.current = event.currentTarget.value;
    if (props.readOnly || props.enabled === false || inputProps.readOnly) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;

    const key = event.key;
    if (key === "Tab" || key === "ArrowLeft" || key === "ArrowRight" || key === "Home" || key === "End") {
      return;
    }
    // Teclado virtual/IME: a tecla real chega no onChange (como diferenca de texto).
    if (isUnidentifiedKey(key)) return;

    event.preventDefault();
    keyHandledRef.current = true;

    // Ctrl+A (ou selecao de tudo): a proxima tecla substitui o valor inteiro, como num campo de texto.
    const el = event.currentTarget;
    const allSelected = el.value.length > 0 && el.selectionStart === 0 && el.selectionEnd === el.value.length;
    // P233.D4: caret no meio ou trecho selecionado = edicao sobre o texto exibido (leitura estrita pelo idioma).
    // Tecla que nao edita nada no cursor (Backspace no inicio, Delete no fim) nao faz nada. Edicao que nao muda o
    // valor (tecla nao numerica no meio, apagar o milhar) nao grava, nao emite e nao marca o campo como interagido.
    const atCaret = allSelected ? { kind: "machine" as const } : textAfterKey(el.value, el.selectionStart, el.selectionEnd, key);
    if (atCaret.kind === "noop") return;
    if (atCaret.kind === "edit") {
      const result = applyNumberTextEdit(stateRef.current, el.value, atCaret.text, {
        decimals,
        allowNegative,
        emptyValue,
        decimalSep,
        groupSep: groupSep
      }, atCaret.caret);
      if (result) commitState(result.next);
      return;
    }
    applyKey(key, allSelected);
  };

  // Maquina de teclas (mesma do Flutter, number_state.dart applyKey): usada pelo keydown e pelo onChange.
  const applyKey = (key: string, allSelected: boolean) => {
    const result = applyNumberKey(stateRef.current, key, allSelected, { decimals, allowNegative, emptyValue, decimalSep });
    if (result) commitState(result.next);
  };

  const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (props.readOnly || props.enabled === false || inputProps.readOnly) return;
    const el = event.currentTarget;
    const newText = el.value;
    const oldText = textBeforeKeyRef.current ?? stateToDisplay(stateRef.current, decimals, decimalSep, groupSep);
    textBeforeKeyRef.current = null;
    if (keyHandledRef.current) {
      keyHandledRef.current = false;
    } else {
      const result = applyNumberTextEdit(stateRef.current, oldText, newText, {
        decimals,
        allowNegative,
        emptyValue,
        decimalSep,
        groupSep: groupSep
      }, el.selectionEnd);
      if (result) commitState(result.next);
    }
    // O campo mostra sempre o estado formatado, com o caret no fim (mesmo se a tecla foi ignorada ou o
    // estado nao mudou: sem isso o texto digitado ficava na tela fora do estado).
    el.value = stateToDisplay(stateRef.current, decimals, decimalSep, groupSep);
    setCaretToEnd(el);
  };

  const handlePaste = (event: React.ClipboardEvent<HTMLInputElement>) => {
    if (props.readOnly || props.enabled === false || inputProps.readOnly) return;
    const text = event.clipboardData.getData("text");
    if (!text) return;
    event.preventDefault();
    const parsed = parseLocaleNumberText(text, decimals, allowNegative, decimalSep, groupSep);
    commitState(parsed);
  };

  const handleBlur = (event: React.FocusEvent<HTMLInputElement>) => {
    if ((props.validateOnBlur ?? true) || hasInteracted) {
      runValidation(state);
    }
    inputProps.onBlur?.(event);
    props.onExit?.();
  };

  const handleFocus = () => {
    props.onEnter?.();
  };

  const handleClear = () => {
    if (!inputRef.current) return;
    const next = emptyValue === "null"
      ? null
      : { negative: false, intDigits: "0", decDigits: "", hasDecimal: false };
    commitState(next);
    if (inputRef.current) {
      inputRef.current.value = stateToDisplay(next, decimals, decimalSep, groupSep);
      setCaretToEnd(inputRef.current);
    }
    props.onClear?.();
  };

  React.useEffect(() => {
    if (!inputRef.current) return;
    inputRef.current.value = displayValue;
    setCaretToEnd(inputRef.current);
  }, [displayValue]);

  const isDisabled = props.enabled === false || props.readOnly || inputProps.readOnly;
  // O X so aparece com texto, mas o espaco dele fica sempre reservado (o texto do campo nao anda).
  const clearEnabled = (props.clearButton ?? true) && !isDisabled;
  const canShowClear = clearEnabled && isFilled;
  const iconButtonsCount = props.iconButtons?.length ?? 0;
  const hasSuffix = clearEnabled || iconButtonsCount > 0;
  const paddingLeft = props.prefixIcon ? "pl-10" : "px-3";
  const paddingRight = hasSuffix ? "pr-10" : "pr-3";
  const placeholderClass = isFloatLabel
    ? "placeholder-transparent"
    : "placeholder:text-[var(--sg-input-placeholder,hsl(var(--muted-foreground)))]";
  const baseClass =
    `peer h-11 w-full rounded-md text-sm text-[var(--sg-input-fg,hsl(var(--foreground)))] caret-[var(--sg-input-fg,hsl(var(--foreground)))] disabled:text-[var(--sg-input-disabled-fg,hsl(var(--muted-foreground)))] disabled:bg-[var(--sg-input-disabled-bg,hsl(var(--muted)))] focus:outline-none text-right ${placeholderClass}`;
  const hasError = Boolean(props.error ?? internalError);
  // P210: id estavel `${id}-error` ligado ao input por aria-describedby (combinado com o do consumidor, nunca sobrescrito).
  const errorId = `${props.id}-error`;
  const consumerDescribedBy = (restInputProps as React.InputHTMLAttributes<HTMLInputElement>)["aria-describedby"];
  const ariaDescribedBy = hasError
    ? Array.from(new Set([...(consumerDescribedBy ?? "").split(/\s+/).filter(Boolean), errorId])).join(" ")
    : consumerDescribedBy;
  const elevationClass = props.elevation === "none"
    ? ""
    : props.elevation === "md"
      ? "shadow-md"
      : props.elevation === "lg"
        ? "shadow-lg"
        : "shadow-sm";
  const borderClass = (props.withBorder ?? true) || hasError
    ? hasError
      ? "border border-[hsl(var(--destructive))] focus:border-[hsl(var(--destructive))] focus:ring-2 focus:ring-[hsl(var(--destructive)/0.25)]"
      : "border border-border focus:border-[hsl(var(--primary))] focus:ring-2 focus:ring-[hsl(var(--primary)/0.25)]"
    : "border border-transparent";
  const bgClass = props.filled
    ? "bg-muted/40"
    : "bg-[var(--sg-input-bg,hsl(var(--background)))]";
  const finalClass = [
    baseClass,
    borderClass,
    elevationClass,
    bgClass,
    paddingLeft,
    paddingRight,
    isFloatLabel ? "pt-4 pb-1" : "py-2",
    "leading-[1.2]"
  ].join(" ");

  let resolvedBorderRadius: string | undefined;
  if (props.borderRadius !== undefined) {
    resolvedBorderRadius =
      typeof props.borderRadius === "number"
        ? `${props.borderRadius}px`
        : props.borderRadius;
  }

  const prefixPaddingStyle = props.prefixText
    ? `calc(${prefixWidth}px + 0.75rem${props.prefixIcon ? " + 0.75rem" : ""})`
    : undefined;
  const labelLeftStyle = prefixPaddingStyle ?? (props.prefixIcon ? "2.5rem" : "0.75rem");
  const iconButtonsPadding = iconButtonsCount > 0 ? `${iconButtonsCount * 1.5}rem` : "0rem";
  const baseRightPadding = clearEnabled ? "2rem" : "0.75rem";
  const suffixActionGap = props.suffixText && hasSuffix ? "0.375rem" : "0rem";
  const suffixPaddingStyle = props.suffixText
    ? `calc(${suffixWidth}px + ${baseRightPadding} + ${iconButtonsPadding} + ${suffixActionGap})`
    : hasSuffix
      ? `calc(${baseRightPadding} + ${iconButtonsPadding})`
      : undefined;
  const clearRightStyle = props.suffixText && suffixWidth
    ? `calc(${suffixWidth}px + ${suffixActionGap})`
    : undefined;
  const resolvedLabelWidth = props.labelWidth !== undefined
    ? typeof props.labelWidth === "number"
      ? `${props.labelWidth}px`
      : props.labelWidth
    : "11rem";
  const labelAlignClass = labelAlign === "center"
    ? "text-center"
    : labelAlign === "end"
      ? "text-right"
      : "text-left";
  const externalLabelClass = [
    "block text-sm font-medium",
    hasError ? "text-[hsl(var(--destructive))]" : "text-foreground/70",
    labelPosition === "left" ? `pt-2 ${labelAlignClass}` : "",
    props.labelClassName ?? ""
  ].join(" ");
  const outerLayoutStyle = labelPosition === "left"
    ? ({ ["--sg-input-label-width" as string]: resolvedLabelWidth } as React.CSSProperties)
    : undefined;
  const fieldNode = (
    <>
      <div className="relative">
        {props.prefixText ? (
          <span
            ref={prefixRef}
            className="pointer-events-none absolute left-0 top-0 z-10 flex h-11 items-center rounded-l-md border border-border bg-muted/40 px-3 text-xs leading-none text-foreground/70"
          >
            {props.prefixText}
          </span>
        ) : null}
        {props.prefixIcon ? (
          <span className="pointer-events-none absolute left-3 top-1/2 z-10 -translate-y-1/2 text-foreground/60">
            {props.prefixIcon}
          </span>
        ) : null}
        <input
          id={props.id}
          type={props.type ?? "text"}
          placeholder={placeholder}
          className={props.className ?? finalClass}
          style={{
            borderRadius: resolvedBorderRadius,
            paddingLeft: prefixPaddingStyle,
            paddingRight: suffixPaddingStyle,
            ...(props.prefixText ? { borderTopLeftRadius: 0, borderBottomLeftRadius: 0, borderLeftWidth: 0 } : {}),
            ...(props.suffixText ? { borderTopRightRadius: 0, borderBottomRightRadius: 0, borderRightWidth: 0 } : {}),
            ...(inputProps.style ?? {})
          }}
          inputMode={props.textInputType ?? "decimal"}
          readOnly={props.readOnly}
          disabled={props.enabled === false}
          {...restInputProps}
          aria-required={props.required ? true : restInputProps["aria-required"]}
          aria-invalid={hasError ? true : restInputProps["aria-invalid"]}
          aria-describedby={ariaDescribedBy}
          ref={mergeRefs(inputRef, (inputProps as { ref?: React.Ref<HTMLInputElement> })?.ref)}
          onKeyDown={handleKeyDown}
          onKeyUp={(event) => {
            keyHandledRef.current = false;
            textBeforeKeyRef.current = null;
            restInputProps.onKeyUp?.(event);
          }}
          onChange={handleChange}
          onPaste={handlePaste}
          onBlur={handleBlur}
          onFocus={handleFocus}
        />
        {props.suffixText ? (
          <span
            ref={suffixRef}
            className="pointer-events-none absolute right-0 top-0 z-10 flex h-11 items-center rounded-r-md border border-border bg-muted/40 px-3 text-xs leading-none text-foreground/70"
          >
            {props.suffixText}
          </span>
        ) : null}
        {isFloatLabel ? (
          <label
            htmlFor={props.id}
            className={[
              "absolute z-10 bg-[var(--sg-input-bg,hsl(var(--background)))] px-1 transition-all",
              isFilled ? "-top-2 text-xs" : "top-3 text-sm",
              hasError
                ? "text-[hsl(var(--destructive))]"
                : isFilled
                  ? "text-[hsl(var(--primary))]"
                  : "text-foreground/60",
              hasError
                ? "peer-focus:-top-2 peer-focus:text-xs peer-focus:text-[hsl(var(--destructive))]"
                : "peer-focus:-top-2 peer-focus:text-xs peer-focus:text-[hsl(var(--primary))]",
              props.labelClassName ?? ""
            ].join(" ")}
            style={{ left: labelLeftStyle }}
          >
            <span>{labelText}</span>
            {props.required ? (
              <span className="ml-1 text-[hsl(var(--destructive))]" aria-hidden="true">
                *
              </span>
            ) : null}
          </label>
        ) : null}
        {hasSuffix ? (
          <span
            className="absolute right-2 top-1/2 z-20 flex -translate-y-1/2 items-center gap-1"
            style={clearRightStyle ? { right: clearRightStyle } : undefined}
          >
            {clearEnabled ? (
              isFilled ? (
              <button
                type="button"
                tabIndex={-1}
                onMouseDown={(event) => event.preventDefault()}
                onClick={handleClear}
                className="rounded px-1 text-xs text-foreground/60 hover:text-foreground"
                aria-label={t(i18n, "components.actions.clear")}
              >
                <X size={16} />
              </button>
              ) : (
                <span aria-hidden="true" className="inline-block w-6" />
              )
            ) : null}
            {props.iconButtons?.map((node, index) => (
              <span key={index}>{node}</span>
            ))}
          </span>
        ) : null}
      </div>
      <div className="mt-1 flex items-center justify-between gap-2">
        <ErrorText id={errorId} message={props.error ?? internalError ?? undefined} />
      </div>
    </>
  );

  if (labelPosition === "left") {
    return (
      <div style={{ width: props.width ?? "100%" }}>
        <div
          className="grid grid-cols-1 gap-2 sm:grid-cols-[var(--sg-input-label-width)_minmax(0,1fr)] sm:items-start sm:gap-3"
          style={outerLayoutStyle}
        >
          {showExternalLabel ? (
            <label htmlFor={props.id} className={externalLabelClass}>
              <span>{labelText}</span>
              {props.required ? (
                <span className="ml-1 text-[hsl(var(--destructive))]" aria-hidden="true">
                  *
                </span>
              ) : null}
            </label>
          ) : null}
          <div>{fieldNode}</div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ width: props.width ?? "100%" }}>
      {showExternalLabel ? (
        <label htmlFor={props.id} className={externalLabelClass}>
          <span>{labelText}</span>
          {props.required ? (
            <span className="ml-1 text-[hsl(var(--destructive))]" aria-hidden="true">
              *
            </span>
          ) : null}
        </label>
      ) : null}
      <div className={showExternalLabel ? "mt-1" : undefined}>
        {fieldNode}
      </div>
    </div>
  );
}

export function SgInputNumber(props: SgInputNumberProps) {
  const i18n = useComponentsI18n();
  const { control, name, register, rules, defaultValue: directDefault, ...restNoDefault } = props;
  // P243.F4.T26: `defaultValue` direto e a fonte do `inputProps.defaultValue` (o de `inputProps` vence); com `control` o formulario manda.
  const rest: typeof restNoDefault =
    directDefault != null && restNoDefault.inputProps?.value === undefined &&
    !(control && name && !register)
      ? {
          ...restNoDefault,
          inputProps: {
            ...restNoDefault.inputProps,
            defaultValue: restNoDefault.inputProps?.defaultValue ?? directDefault
          }
        }
      : restNoDefault;
  const resolvedRules = mergeRequiredRule(
    rules,
    rest.required && rest.emptyValueIsNull,
    rest.requiredMessage ?? t(i18n, "components.inputs.required")
  );

  if (name && register) {
    const reg = register(name, resolvedRules);
    return (
      <SgInputNumberBase
        {...rest}
        onExternalChange={(value) => {
          reg.onChange({ target: { name, value } });
        }}
        inputProps={{
          ...rest.inputProps,
          name,
          ref: mergeRefs(reg.ref, (rest.inputProps as { ref?: React.Ref<HTMLInputElement> })?.ref),
          onBlur: (event) => {
            reg.onBlur(event);
            rest.inputProps?.onBlur?.(event);
          }
        }}
      />
    );
  }

  if (control && name) {
    return (
      <Controller
        name={name}
        control={control}
        rules={resolvedRules}
        render={({
          field,
          fieldState
        }: {
          field: ControllerRenderProps<FieldValues, string>;
          fieldState: ControllerFieldState;
        }) => (
          <SgInputNumberBase
            {...rest}
            externalValue={field.value}
            onExternalChange={(value) => field.onChange(value)}
            error={resolveFieldError(rest.error, fieldState.error?.message)}
            inputProps={{
              ...rest.inputProps,
              onBlur: (event) => {
                field.onBlur();
                rest.inputProps?.onBlur?.(event);
              }
            }}
          />
        )}
      />
    );
  }

  return <SgInputNumberBase {...rest} followDefault />;
}
