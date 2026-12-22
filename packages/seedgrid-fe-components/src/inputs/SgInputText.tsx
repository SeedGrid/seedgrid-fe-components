"use client";

import React from "react";
import { X } from "lucide-react";
import { Controller } from "react-hook-form";
import type { ControllerFieldState, ControllerRenderProps, FieldValues } from "react-hook-form";
import { mergeRequiredRule, resolveFieldError, type RhfFieldProps } from "../rhf";
import { t, useComponentsI18n } from "../i18n";
import { useLateDefault } from "./useLateDefault";
import { SG_FIELD_OWNS_REQUIRED } from "./fieldValidity";

export type SgInputTextProps = RhfFieldProps & {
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
  type?: React.HTMLInputTypeAttribute;
  placeholder?: string;
  /**
   * Valor inicial do campo (P243.F4.T26), com o mesmo nome do Flutter. Preenche o campo na 1ª renderização e também
   * quando chega depois, enquanto o campo está intocado; nunca sobrescreve o que o usuário digitou nem dispara `onChange`.
   * Se `inputProps.defaultValue` também vier, o de `inputProps` vence. `value` controlado, `register` e `control` mandam.
   */
  defaultValue?: string;
  className?: string;
  labelClassName?: string;
  inputProps?: (React.InputHTMLAttributes<HTMLInputElement> & {
    ref?: React.Ref<HTMLInputElement>;
  });
  maxLength?: number;
  maxLengthMessage?: string;
  minLength?: number;
  minLengthMessage?: string;
  minNumberOfWords?: number;
  minNumberOfWordsMessage?: string;
  prefixIcon?: React.ReactNode;
  width?: number | string;
  clearButton?: boolean;
  filled?: boolean;
  enabled?: boolean;
  textInputType?: React.InputHTMLAttributes<HTMLInputElement>["inputMode"];
  onEnter?: () => void;
  onExit?: () => void;
  onChange?: (value: string) => void;
  onClear?: () => void;
  withBorder?: boolean;
  borderRadius?: number | string;
  required?: boolean;
  requiredMessage?: string;
  showCharCounter?: boolean;
  iconButtons?: React.ReactNode[];
  readOnly?: boolean;
  validation?: (value: string) => string | null;
  validateOnBlur?: boolean;
  onValidation?: (message: string | null) => void;
};

type SgInputTextBaseProps = Omit<SgInputTextProps, "name" | "control" | "register" | "rules"> & {
  /** Interno (P243.F4.T10): campo livre (sem `register`/`control`); o `inputProps.defaultValue` que chega depois preenche enquanto intocado. */
  followDefault?: boolean;
};

/** @internal Contexto usado pelos campos mascarados (CPF, CNPJ, telefone, CEP) para que o valor do formulario seja sempre mascarado. */
export type SgValueMask = {
  mask: (value: string) => string;
  /** Normalização aplicada só a valor vindo de fora (ex.: tirar o DDI do telefone). */
  normalize?: (value: string) => string;
  /** Máscara do que o usuário digita ou cola (conhece o valor anterior); padrão: `mask`. */
  maskInput?: (value: string, previous: string) => string;
};
export const SgValueMaskContext = React.createContext<SgValueMask | null>(null);

/** Mascara um valor vindo de FORA (defaultValues/setValue/value): excesso alem da mascara e cortado, igual a colar/digitar. */
function maskExternal(spec: SgValueMask, value: string) {
  const base = spec.normalize ? spec.normalize(value) : value;
  return spec.mask(base);
}

function MaskSync(props: { value: unknown; mask: (value: string) => string; onSync: (masked: string) => void }) {
  const { value, mask, onSync } = props;
  React.useEffect(() => {
    if (typeof value !== "string" && typeof value !== "number") return;
    const text = String(value);
    const masked = mask(text);
    if (masked !== text) onSync(masked);
  }, [value, mask, onSync]);
  return null;
}

function patchValueSetter(node: HTMLInputElement, mask: (value: string) => string, notify: (masked: string) => void) {
  // Encadeia no descritor da propria instancia (o React instala um para rastrear mudancas) ou, se nao houver, no do prototipo.
  const proto = Object.getPrototypeOf(node) as object;
  const desc = Object.getOwnPropertyDescriptor(node, "value") ?? Object.getOwnPropertyDescriptor(proto, "value");
  if (!desc?.get || !desc.set) return;
  const flag = "__sgMaskPatched";
  if ((node as unknown as Record<string, unknown>)[flag]) return;
  (node as unknown as Record<string, unknown>)[flag] = true;
  Object.defineProperty(node, "value", {
    configurable: true,
    get() {
      return desc.get!.call(node) as string;
    },
    set(next: string) {
      const text = next == null ? "" : String(next);
      const masked = mask(text);
      desc.set!.call(node, masked);
      if (masked !== text) notify(masked);
    }
  });
}

function ErrorText(props: { id?: string; message?: string }) {
  if (!props.message) return null;
  return (
    <p id={props.id} role="alert" data-sg-error className="text-xs text-red-600">
      {props.message}
    </p>
  );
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

function mergeInputPropsWithField(
  inputProps: React.InputHTMLAttributes<HTMLInputElement> | undefined,
  field: ControllerRenderProps<FieldValues, string>,
  options?: {
    normalizeValue?: (value: unknown) => string;
    toFieldValue?: (raw: string, previous: string) => string;
  }
) {
  const resolvedValue =
    options?.normalizeValue
      ? options.normalizeValue(field.value)
      : typeof field.value === "string" ||
          typeof field.value === "number" ||
          Array.isArray(field.value)
        ? field.value
        : field.value == null
          ? ""
          : String(field.value);

  return {
    ...inputProps,
    value: resolvedValue,
    onChange: (event: React.ChangeEvent<HTMLInputElement>) => {
      const rawValue = event.currentTarget.value;
      if (options?.toFieldValue) {
        field.onChange(options.toFieldValue(rawValue, String(resolvedValue ?? "")));
      } else {
        field.onChange(rawValue);
      }
      inputProps?.onChange?.(event);
    },
    onBlur: (event: React.FocusEvent<HTMLInputElement>) => {
      field.onBlur();
      inputProps?.onBlur?.(event);
    },
    ref: (node: HTMLInputElement | null) => {
      field.ref(node);
      const ref = (inputProps as { ref?: React.Ref<HTMLInputElement> })?.ref;
      if (!ref) return;
      if (typeof ref === "function") {
        ref(node);
      } else if (ref && typeof ref === "object" && "current" in ref) {
        (ref as { current: HTMLInputElement | null }).current = node;
      }
    }
  };
}

function SgInputTextBase(props: SgInputTextBaseProps) {
  const i18n = useComponentsI18n();
  const inputProps = props.inputProps ?? {};
  const prefixText = props.prefixText ?? "";
  const suffixText = props.suffixText ?? "";
  const stripAffixes = React.useCallback(
    (value: unknown) => {
      if (value == null) return "";
      let text = String(value);
      if (!text) return "";
      if (prefixText && text.startsWith(prefixText)) {
        text = text.slice(prefixText.length);
      }
      if (suffixText && text.endsWith(suffixText)) {
        text = text.slice(0, -suffixText.length);
      }
      return text;
    },
    [prefixText, suffixText]
  );
  const buildFullValue = React.useCallback(
    (raw: string) => {
      if (!raw) return "";
      return `${prefixText}${raw}${suffixText}`;
    },
    [prefixText, suffixText]
  );
  const resolvedInputProps: React.InputHTMLAttributes<HTMLInputElement> = React.useMemo(() => {
    const next: React.InputHTMLAttributes<HTMLInputElement> = {
      ...inputProps
    };
    if (inputProps.value !== undefined) {
      next.value = stripAffixes(inputProps.value);
    }
    return next;
  }, [inputProps, stripAffixes]);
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
  const [isFilled, setIsFilled] = React.useState<boolean>(() => {
    const value = stripAffixes(inputProps.value ?? inputProps.defaultValue ?? "");
    return value.length > 0;
  });
  const [valueLength, setValueLength] = React.useState<number>(() => {
    const value = stripAffixes(inputProps.value ?? inputProps.defaultValue ?? "");
    return value.length;
  });

  const syncFilledStateFromDom = React.useCallback(() => {
    const nextValue = inputRef.current?.value ?? "";
    const nextFilled = nextValue.length > 0;
    const nextLength = nextValue.length;
    setIsFilled((prev) => (prev === nextFilled ? prev : nextFilled));
    setValueLength((prev) => (prev === nextLength ? prev : nextLength));
  }, []);

  React.useEffect(() => {
    syncFilledStateFromDom();
  }, [syncFilledStateFromDom]);

  React.useEffect(() => {
    if (inputProps.value === undefined) return;
    const raw = stripAffixes(inputProps.value ?? "");
    setIsFilled(raw.length > 0);
    setValueLength(raw.length);
  }, [inputProps.value, stripAffixes]);

  React.useEffect(() => {
    if (inputProps.value !== undefined) return;

    const node = inputRef.current;
    if (!node) return;

    const sync = () => {
      syncFilledStateFromDom();
    };

    // Browsers/password managers may hydrate the value without dispatching React events.
    const timers = [
      window.setTimeout(sync, 0),
      window.setTimeout(sync, 100),
      window.setTimeout(sync, 300)
    ];

    node.addEventListener("input", sync);
    node.addEventListener("change", sync);

    return () => {
      timers.forEach((timer) => window.clearTimeout(timer));
      node.removeEventListener("input", sync);
      node.removeEventListener("change", sync);
    };
  }, [inputProps.value, syncFilledStateFromDom]);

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
  }, [prefixText, suffixText, prefixWidth, suffixWidth]);

  // P243.F4.T10: o `defaultValue` que chega depois da montagem preenche o campo enquanto ele esta intocado. React so
  // atualiza o atributo `defaultValue`, e o navegador ignora o atributo depois que o valor foi posto uma vez.
  const lateDefault = inputProps.defaultValue;
  const markTouched = useLateDefault<unknown>(
    lateDefault,
    (next) => {
      const node = inputRef.current;
      if (!node) return;
      const text = next == null ? "" : String(next);
      if (node.value !== text) node.value = text;
      syncFilledStateFromDom();
    },
    { enabled: Boolean(props.followDefault) && inputProps.value === undefined }
  );

  const forwardedRefRef = React.useRef<React.Ref<HTMLInputElement> | undefined>(undefined);
  forwardedRefRef.current = (resolvedInputProps as { ref?: React.Ref<HTMLInputElement> }).ref;

  const setRefs = React.useCallback(
    (node: HTMLInputElement | null) => {
      inputRef.current = node;
      const ref = forwardedRefRef.current;
      if (!ref) return;
      if (typeof ref === "function") {
        ref(node);
      } else if (typeof ref === "object") {
        (ref as { current: HTMLInputElement | null }).current = node;
      }
    },
    []
  );

  const runValidation = React.useCallback(
    (value: string) => {
      const required = props.required ?? false;
      if (!value && required) {
        const message = props.requiredMessage ?? t(i18n, "components.inputs.required");
        setInternalError(message);
        props.onValidation?.(message);
        return;
      }
      if (props.maxLength && value.length > props.maxLength) {
        const message =
          props.maxLengthMessage ??
          t(i18n, "components.inputs.maxLength", { max: props.maxLength });
        setInternalError(message);
        props.onValidation?.(message);
        return;
      }
      if (props.minLength && value.length < props.minLength) {
        const message =
          props.minLengthMessage ??
          t(i18n, "components.inputs.minLength", { min: props.minLength });
        setInternalError(message);
        props.onValidation?.(message);
        return;
      }
      if (props.minNumberOfWords && wordCount(value) < props.minNumberOfWords) {
        const message =
          props.minNumberOfWordsMessage ??
          t(i18n, "components.inputs.minWords", { min: props.minNumberOfWords });
        setInternalError(message);
        props.onValidation?.(message);
        return;
      }
      if (props.validation) {
        const message = props.validation(value);
        setInternalError(message);
        props.onValidation?.(message ?? null);
        return;
      }
      setInternalError(null);
      props.onValidation?.(null);
    },
    [i18n, props]
  );

  const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    markTouched();
    resolvedInputProps.onChange?.(event);
    const rawValue = event.currentTarget.value;
    setIsFilled(rawValue.length > 0);
    setValueLength(rawValue.length);
    setHasInteracted(true);
    if (props.validateOnBlur === false) {
      runValidation(rawValue);
    } else if (
      props.required &&
      rawValue &&
      internalError !== null &&
      internalError === (props.requiredMessage ?? t(i18n, "components.inputs.required"))
    ) {
      // Muda comportamento (P243.F4.T22): o erro de "obrigatorio" exibido sai assim que o campo recebe valor, sem rodar
      // a cadeia de validacao (as demais so no blur); antes o erro ficava preso quando o wrapper (CPF, Phone...) nao tem erro.
      setInternalError(null);
      props.onValidation?.(null);
    }
    props.onChange?.(buildFullValue(rawValue));
  };

  const handleBlur = (event: React.FocusEvent<HTMLInputElement>) => {
    setIsFilled(event.currentTarget.value.length > 0);
    if ((props.validateOnBlur ?? true) || hasInteracted) {
      runValidation(event.currentTarget.value);
    }
    resolvedInputProps.onBlur?.(event);
    props.onExit?.();
  };

  const handleFocus = (event: React.FocusEvent<HTMLInputElement>) => {
    resolvedInputProps.onFocus?.(event);
    syncFilledStateFromDom();
    props.onEnter?.();
  };

  const handleClear = () => {
    if (!inputRef.current) return;
    markTouched();
    inputRef.current.value = "";
    setIsFilled(false);
    setValueLength(0);
    const event = {
      target: inputRef.current,
      currentTarget: inputRef.current
    } as React.ChangeEvent<HTMLInputElement>;
    resolvedInputProps.onChange?.(event);
    props.onChange?.("");
    props.onClear?.();
  };

  const isDisabled = props.enabled === false || props.readOnly || resolvedInputProps.readOnly;
  // O X so aparece com texto, mas o espaco dele fica sempre reservado (o texto do campo nao anda).
  const clearEnabled = (props.clearButton ?? true) && !isDisabled;
  const canShowClear = clearEnabled && isFilled;
  const hasSuffix = clearEnabled || (props.iconButtons?.length ?? 0) > 0;
  const iconButtonsCount = props.iconButtons?.length ?? 0;
  const paddingLeft = props.prefixIcon ? "pl-10" : "px-3";
  const paddingRight = hasSuffix ? "pr-10" : "pr-3";
  const placeholderClass = isFloatLabel
    ? "placeholder-transparent"
    : "placeholder:text-[var(--sg-input-placeholder,hsl(var(--muted-foreground)))]";
  const baseClass =
    `peer h-11 w-full rounded-md text-sm text-[var(--sg-input-fg,hsl(var(--foreground)))] caret-[var(--sg-input-fg,hsl(var(--foreground)))] disabled:text-[var(--sg-input-disabled-fg,hsl(var(--muted-foreground)))] disabled:bg-[var(--sg-input-disabled-bg,hsl(var(--muted)))] focus:outline-none ${placeholderClass}`;
  const errorMessage = props.error ?? internalError ?? undefined;
  const hasError = Boolean(errorMessage);
  // Mesmo padrao do SgFileUpload/SgToggleSwitch: id estavel `${id}-error` ligado ao input por aria-describedby.
  // O aria-describedby do consumidor (inputProps) e combinado, nunca sobrescrito.
  const errorId = `${props.id}-error`;
  // id estavel do rotulo visivel (`${id}-label`), para quem precisa nomear outro elemento por ele
  // (ex.: o listbox do SgAutocomplete via aria-labelledby).
  const labelId = `${props.id}-label`;
  const consumerDescribedBy = resolvedInputProps["aria-describedby"];
  const ariaDescribedBy = hasError
    ? Array.from(new Set([...(consumerDescribedBy ?? "").split(/\s+/).filter(Boolean), errorId])).join(" ")
    : consumerDescribedBy;
  const ariaInvalid = hasError ? true : resolvedInputProps["aria-invalid"];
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
    "leading-[1.2]",
    prefixText && suffixText ? "text-center" : suffixText ? "text-right" : "text-left"
  ].join(" ");
  let resolvedBorderRadius: string | undefined;
  if (props.borderRadius !== undefined) {
    resolvedBorderRadius =
      typeof props.borderRadius === "number"
        ? `${props.borderRadius}px`
        : props.borderRadius;
  }
  const prefixPaddingStyle = prefixText
    ? `calc(${prefixWidth}px + 0.75rem${props.prefixIcon ? " + 0.75rem" : ""})`
    : undefined;
  const labelLeftStyle = prefixPaddingStyle ?? (props.prefixIcon ? "2.5rem" : "0.75rem");
  const iconButtonsPadding = iconButtonsCount > 0 ? `${iconButtonsCount * 1.5}rem` : "0rem";
  const baseRightPadding = clearEnabled ? "2rem" : "0.75rem";
  const suffixActionGap = suffixText && hasSuffix ? "0.375rem" : "0rem";
  const suffixPaddingStyle = suffixText
    ? `calc(${suffixWidth}px + ${baseRightPadding} + ${iconButtonsPadding} + ${suffixActionGap})`
    : hasSuffix
      ? `calc(${baseRightPadding} + ${iconButtonsPadding})`
      : undefined;
  const clearRightStyle = suffixText && suffixWidth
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
      <style>{`
        @keyframes sg-input-autofill-detect {
          from {}
          to {}
        }

        input:-webkit-autofill {
          animation-name: sg-input-autofill-detect;
          animation-duration: 0.01s;
        }
      `}</style>
      <div className="relative">
        {prefixText ? (
          <span
            ref={prefixRef}
            className="pointer-events-none absolute left-0 top-0 z-10 flex h-11 items-center rounded-l-md border border-border bg-muted/40 px-3 text-xs leading-none text-foreground/70"
          >
            {prefixText}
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
            fontFamily: "inherit",
            fontSize: "inherit",
            fontStyle: "inherit",
            fontWeight: "inherit",
            letterSpacing: "inherit",
            lineHeight: "inherit",
            fontFeatureSettings: "inherit",
            fontVariantNumeric: "inherit",
            fontVariationSettings: "inherit",
            ...(prefixText ? { borderTopLeftRadius: 0, borderBottomLeftRadius: 0, borderLeftWidth: 0 } : {}),
            ...(suffixText ? { borderTopRightRadius: 0, borderBottomRightRadius: 0, borderRightWidth: 0 } : {}),
            ...(resolvedInputProps.style ?? {})
          }}
          maxLength={props.maxLength}
          readOnly={props.readOnly}
          disabled={props.enabled === false}
          inputMode={props.textInputType ?? resolvedInputProps.inputMode}
          {...resolvedInputProps}
          aria-required={props.required ? true : resolvedInputProps["aria-required"]}
          aria-invalid={ariaInvalid}
          aria-describedby={ariaDescribedBy}
          ref={setRefs}
          onChange={handleChange}
          onBlur={handleBlur}
          onFocus={handleFocus}
          onAnimationStart={syncFilledStateFromDom}
        />
        {suffixText ? (
          <span
            ref={suffixRef}
            className="pointer-events-none absolute right-0 top-0 z-10 flex h-11 items-center rounded-r-md border border-border bg-muted/40 px-3 text-xs leading-none text-foreground/70"
          >
            {suffixText}
          </span>
        ) : null}
        {isFloatLabel ? (
          <label
            id={labelId}
            htmlFor={props.id}
            className={[
              "absolute z-10 bg-[var(--sg-input-bg,hsl(var(--background)))] px-1 transition-all",
              isFilled ? "-top-2 text-xs" : "top-3 text-sm",
              hasError ? "text-[hsl(var(--destructive))]" : isFilled ? "text-[hsl(var(--primary))]" : "text-foreground/60",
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
        <ErrorText id={errorId} message={errorMessage} />
        {props.showCharCounter ? (
          <span className="text-[11px] text-foreground/50">
            {valueLength}{props.maxLength ? `/${props.maxLength}` : ""}
          </span>
        ) : null}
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
            <label id={labelId} htmlFor={props.id} className={externalLabelClass}>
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
        <label id={labelId} htmlFor={props.id} className={externalLabelClass}>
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

export function SgInputText(props: SgInputTextProps) {
  const i18n = useComponentsI18n();
  const { control, name, register, rules, defaultValue: directDefault, ...restNoDefault } = props;
  // P243.F4.T26: `defaultValue` direto e a fonte do `inputProps.defaultValue` (o de `inputProps` vence); com `control` o formulario manda.
  const rest: typeof restNoDefault =
    directDefault !== undefined && restNoDefault.inputProps?.value === undefined &&
    !(control && name && !register)
      ? {
          ...restNoDefault,
          inputProps: {
            ...restNoDefault.inputProps,
            defaultValue: restNoDefault.inputProps?.defaultValue ?? directDefault
          }
        }
      : restNoDefault;
  const maskSpec = React.useContext(SgValueMaskContext);
  const valueMask = maskSpec?.mask ?? null;
  const lastRegisterValue = React.useRef("");
  const externalMask = maskSpec ? (value: string) => maskExternal(maskSpec, value) : null;
  const resolvedRules = (rules as Record<symbol, unknown> | undefined)?.[SG_FIELD_OWNS_REQUIRED]
    ? rules
    : mergeRequiredRule(rules, rest.required, rest.requiredMessage ?? t(i18n, "components.inputs.required"));

  if (name && register) {
    const reg = register(name, resolvedRules);
    const notifyMasked = (masked: string) => {
      void reg.onChange({ target: { name, value: masked }, type: "change" });
    };
    return (
      <SgInputTextBase
        {...rest}
        inputProps={{
          ...rest.inputProps,
          name,
          onChange: (event) => {
            if (valueMask) {
              const masked = maskSpec?.maskInput
                ? maskSpec.maskInput(event.target.value, lastRegisterValue.current)
                : valueMask(event.target.value);
              if (masked !== event.target.value) event.target.value = masked;
              lastRegisterValue.current = masked;
            }
            reg.onChange(event);
            rest.inputProps?.onChange?.(event);
          },
          onBlur: (event) => {
            reg.onBlur(event);
            rest.inputProps?.onBlur?.(event);
          },
          ref: mergeRefs(
            externalMask
              ? (node: HTMLInputElement | null) => {
                  if (node) patchValueSetter(node, externalMask, notifyMasked);
                }
              : undefined,
            reg.ref,
            (rest.inputProps as { ref?: React.Ref<HTMLInputElement> })?.ref
          )
        }}
      />
    );
  }
  if (control && name) {
    const prefixText = rest.prefixText ?? "";
    const suffixText = rest.suffixText ?? "";
    const normalizeValue = (value: unknown) => {
      if (value == null) return "";
      let text = String(value);
      if (prefixText && text.startsWith(prefixText)) {
        text = text.slice(prefixText.length);
      }
      if (suffixText && text.endsWith(suffixText)) {
        text = text.slice(0, -suffixText.length);
      }
      return externalMask ? externalMask(text) : text;
    };
    const toFieldValue = (raw: string, previous: string) => {
      if (!raw) return "";
      const typed = maskSpec?.maskInput ? maskSpec.maskInput(raw, previous) : valueMask ? valueMask(raw) : raw;
      return `${prefixText}${typed}${suffixText}`;
    };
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
          <>
            {externalMask ? <MaskSync value={field.value} mask={externalMask} onSync={field.onChange} /> : null}
            <SgInputTextBase
              {...rest}
              error={resolveFieldError(rest.error, fieldState.error?.message)}
              inputProps={mergeInputPropsWithField(rest.inputProps, field, { normalizeValue, toFieldValue })}
            />
          </>
        )}
      />
    );
  }
  if (externalMask) {
    const ip = rest.inputProps as (React.InputHTMLAttributes<HTMLInputElement> & { ref?: React.Ref<HTMLInputElement> }) | undefined;
    const maskedProps = { ...ip } as typeof ip & Record<string, unknown>;
    if (typeof ip?.value === "string") maskedProps.value = externalMask(ip.value);
    if (typeof ip?.defaultValue === "string") maskedProps.defaultValue = externalMask(ip.defaultValue);
    return <SgInputTextBase {...rest} followDefault inputProps={maskedProps} />;
  }
  return <SgInputTextBase {...rest} followDefault />;
}

function wordCount(value: string) {
  return value.trim().split(/\s+/).filter(Boolean).length;
}
