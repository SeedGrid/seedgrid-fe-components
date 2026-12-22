"use client";

import React from "react";
import { X } from "lucide-react";
import { Controller } from "react-hook-form";
import type { ControllerFieldState, ControllerRenderProps, FieldValues } from "react-hook-form";
import { mergeRequiredRule, resolveFieldError, type RhfFieldProps } from "../rhf";
import { t, useComponentsI18n } from "../i18n";
import { useLateDefault } from "./useLateDefault";

export type SgInputTextAreaProps = {
  id: string;
  label?: string;
  labelText?: string;
  labelPosition?: "float" | "top" | "left";
  labelWidth?: number | string;
  labelAlign?: "start" | "center" | "end";
  elevation?: "none" | "sm" | "md" | "lg";
  hintText?: string;
  error?: string;
  /**
   * Valor inicial do campo (P243.F4.T26), com o mesmo nome do Flutter. Preenche na 1ª renderização e também quando chega
   * depois, enquanto o campo está intocado; nunca sobrescreve o digitado nem dispara `onChange`.
   * Se `textareaProps.defaultValue` também vier, o de `textareaProps` vence. `register` e `control` mandam.
   */
  defaultValue?: string;
  className?: string;
  labelClassName?: string;
  textareaProps?: React.TextareaHTMLAttributes<HTMLTextAreaElement> & {
    ref?: React.Ref<HTMLTextAreaElement>;
  };
  maxLength?: number;
  maxLengthMessage?: string;
  maxLines?: number;
  minLines?: number;
  minLinesMessage?: string;
  minLength?: number;
  minLengthMessage?: string;
  minNumberOfWords?: number;
  minNumberOfWordsMessage?: string;
  required?: boolean;
  requiredMessage?: string;
  prefixIcon?: React.ReactNode;
  width?: number | string;
  height?: number | string;
  clearButton?: boolean;
  filled?: boolean;
  enabled?: boolean;
  showCharCounter?: boolean;
  onEnter?: () => void;
  onExit?: () => void;
  onChange?: (value: string) => void;
  onClear?: () => void;
  withBorder?: boolean;
  borderRadius?: number | string;
  validation?: (value: string) => string | null;
  validateOnBlur?: boolean;
  onValidation?: (message: string | null) => void;
} & RhfFieldProps;

type SgInputTextAreaBaseProps = Omit<SgInputTextAreaProps, "name" | "control" | "register" | "rules"> & {
  /** Interno (P243.F4.T10): campo livre (sem `register`/`control`); o `textareaProps.defaultValue` tardio preenche enquanto intocado. */
  followDefault?: boolean;
};

function ErrorText(props: Readonly<{ id?: string; message?: string }>) {
  if (!props.message) return null;
  return <p id={props.id} role="alert" data-sg-error className="text-xs text-red-600">{props.message}</p>;
}

function mergeTextareaRefs(
  primary: React.Ref<HTMLTextAreaElement> | undefined,
  secondary: React.Ref<HTMLTextAreaElement> | undefined
) {
  return (node: HTMLTextAreaElement | null) => {
    if (typeof primary === "function") {
      primary(node);
    } else if (primary && typeof primary === "object" && "current" in primary) {
      primary.current = node;
    }

    if (typeof secondary === "function") {
      secondary(node);
    } else if (secondary && typeof secondary === "object" && "current" in secondary) {
      secondary.current = node;
    }
  };
}

function mergeTextareaPropsWithField(
  textareaProps: React.TextareaHTMLAttributes<HTMLTextAreaElement> | undefined,
  field: ControllerRenderProps<FieldValues, string>
) {
  const resolvedValue =
    typeof field.value === "string" ? field.value : field.value == null ? "" : String(field.value);

  return {
    ...textareaProps,
    value: resolvedValue,
    onChange: (event: React.ChangeEvent<HTMLTextAreaElement>) => {
      field.onChange(event);
      textareaProps?.onChange?.(event);
    },
    onBlur: (event: React.FocusEvent<HTMLTextAreaElement>) => {
      field.onBlur();
      textareaProps?.onBlur?.(event);
    },
    ref: (node: HTMLTextAreaElement | null) => {
      field.ref(node);
      const ref = (textareaProps as { ref?: React.Ref<HTMLTextAreaElement> })?.ref;
      if (!ref) return;
      if (typeof ref === "function") {
        ref(node);
      } else if (ref && typeof ref === "object" && "current" in ref) {
        (ref as { current: HTMLTextAreaElement | null }).current = node;
      }
    }
  };
}

function SgInputTextAreaBase(props: SgInputTextAreaBaseProps) {
  const i18n = useComponentsI18n();
  const textareaProps = props.textareaProps ?? {};
  const labelPosition = props.labelPosition ?? "float";
  const isFloatLabel = labelPosition === "float";
  const showExternalLabel = !isFloatLabel;
  const labelAlign = props.labelAlign ?? "start";
  const labelText = props.labelText ?? props.label ?? "";
  const placeholder = isFloatLabel
    ? props.hintText ?? labelText
    : props.hintText ?? "";
  const textareaRef = React.useRef<HTMLTextAreaElement | null>(null);
  const [internalError, setInternalError] = React.useState<string | null>(null);
  const [hasInteracted, setHasInteracted] = React.useState(false);
  const [isFilled, setIsFilled] = React.useState<boolean>(() => {
    const value = textareaProps.value ?? textareaProps.defaultValue ?? "";
    return String(value).length > 0;
  });
  const [valueLength, setValueLength] = React.useState<number>(() => {
    const value = textareaProps.value ?? textareaProps.defaultValue ?? "";
    return String(value).length;
  });

  React.useEffect(() => {
    const next = (textareaRef.current?.value ?? "").length > 0;
    if (next !== isFilled) setIsFilled(next);
    setValueLength((textareaRef.current?.value ?? "").length);
  });

  React.useEffect(() => {
    if (textareaProps.value === undefined) return;
    setIsFilled(String(textareaProps.value ?? "").length > 0);
    setValueLength(String(textareaProps.value ?? "").length);
  }, [textareaProps.value]);

  const setRefs = React.useCallback(
    (node: HTMLTextAreaElement | null) => {
      textareaRef.current = node;
      const ref = (textareaProps as { ref?: React.Ref<HTMLTextAreaElement> }).ref;
      if (!ref) return;
      if (typeof ref === "function") {
        ref(node);
      } else if (typeof ref === "object") {
        (ref as { current: HTMLTextAreaElement | null }).current = node;
      }
    },
    [textareaProps]
  );

  const runValidation = React.useCallback(
    (value: string) => {
      const required = props.required ?? false;
      if (!value && required) {
        const message = props.requiredMessage ?? t(i18n, "components.inputs.textarea.required");
        setInternalError(message);
        props.onValidation?.(message);
        return;
      }
      if (props.maxLength && value.length > props.maxLength) {
        const message =
          props.maxLengthMessage ??
          t(i18n, "components.inputs.textarea.maxLength", { max: props.maxLength });
        setInternalError(message);
        props.onValidation?.(message);
        return;
      }
      if (props.minLength && value.length < props.minLength) {
        const message =
          props.minLengthMessage ??
          t(i18n, "components.inputs.textarea.minLength", { min: props.minLength });
        setInternalError(message);
        props.onValidation?.(message);
        return;
      }
      if (props.minNumberOfWords && wordCount(value) < props.minNumberOfWords) {
        const message =
          props.minNumberOfWordsMessage ??
          t(i18n, "components.inputs.textarea.minWords", { min: props.minNumberOfWords });
        setInternalError(message);
        props.onValidation?.(message);
        return;
      }
      if (props.minLines && lineCount(value) < props.minLines) {
        const message = props.minLinesMessage ?? t(i18n, "components.inputs.textarea.minLines", { min: props.minLines });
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

  // P243.F4.T10: `defaultValue` que chega/muda depois da montagem preenche o campo enquanto ele esta intocado.
  const markTouched = useLateDefault<unknown>(
    textareaProps.defaultValue,
    (next) => {
      const node = textareaRef.current;
      if (!node) return;
      const text = next == null ? "" : String(next);
      if (node.value !== text) node.value = text;
      setIsFilled(text.length > 0);
      setValueLength(text.length);
    },
    { enabled: Boolean(props.followDefault) && textareaProps.value === undefined }
  );

  const handleChange = (event: React.ChangeEvent<HTMLTextAreaElement>) => {
    markTouched();
    setIsFilled(event.currentTarget.value.length > 0);
    setValueLength(event.currentTarget.value.length);
    setHasInteracted(true);
    runValidation(event.currentTarget.value);
    textareaProps.onChange?.(event);
    props.onChange?.(event.currentTarget.value);
  };

  const handleBlur = (event: React.FocusEvent<HTMLTextAreaElement>) => {
    setIsFilled(event.currentTarget.value.length > 0);
    if ((props.validateOnBlur ?? true) || hasInteracted) {
      runValidation(event.currentTarget.value);
    }
    textareaProps.onBlur?.(event);
    props.onExit?.();
  };

  const handleFocus = () => {
    props.onEnter?.();
  };

  const handleClear = () => {
    if (!textareaRef.current) return;
    markTouched();
    textareaRef.current.value = "";
    setIsFilled(false);
    setValueLength(0);
    const event = {
      target: textareaRef.current,
      currentTarget: textareaRef.current
    } as React.ChangeEvent<HTMLTextAreaElement>;
    textareaProps.onChange?.(event);
    props.onChange?.("");
    props.onClear?.();
  };

  const isDisabled = props.enabled === false || textareaProps.readOnly;
  // O X so aparece com texto, mas o espaco dele fica sempre reservado (o texto do campo nao anda).
  const clearEnabled = (props.clearButton ?? true) && !isDisabled;
  const canShowClear = clearEnabled && isFilled;
  const hasSuffix = clearEnabled;
  const paddingLeft = props.prefixIcon ? "pl-10" : "px-3";
  const paddingRight = hasSuffix ? "pr-10" : "pr-3";
  const placeholderClass = isFloatLabel
    ? "placeholder-transparent"
    : "placeholder:text-[var(--sg-input-placeholder,hsl(var(--muted-foreground)))]";
  const baseClass =
    `peer w-full rounded-md text-sm text-[var(--sg-input-fg,hsl(var(--foreground)))] caret-[var(--sg-input-fg,hsl(var(--foreground)))] disabled:text-[var(--sg-input-disabled-fg,hsl(var(--muted-foreground)))] disabled:bg-[var(--sg-input-disabled-bg,hsl(var(--muted)))] focus:outline-none ${placeholderClass}`;
  const hasError = Boolean(props.error ?? internalError);
  const errorId = `${props.id}-error`;
  const consumerDescribedBy = textareaProps["aria-describedby"];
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
    "pt-4",
    "pb-3"
  ].join(" ");
  let resolvedBorderRadius: string | undefined;
  if (props.borderRadius !== undefined) {
    resolvedBorderRadius =
      typeof props.borderRadius === "number"
        ? `${props.borderRadius}px`
        : props.borderRadius;
  }

  const resolvedHeight = props.height;
  const textareaStyle: React.CSSProperties = {
    borderRadius: resolvedBorderRadius,
    ...(textareaProps.style ?? {})
  };
  if (resolvedHeight !== undefined) {
    textareaStyle.height =
      typeof resolvedHeight === "number" ? `${resolvedHeight}px` : resolvedHeight;
  }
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
        {props.prefixIcon ? (
          <span className="pointer-events-none absolute left-3 top-3 text-foreground/60">
            {props.prefixIcon}
          </span>
        ) : null}
        <textarea
          id={props.id}
          placeholder={placeholder}
          className={props.className ?? finalClass}
          style={textareaStyle}
          maxLength={props.maxLength}
          rows={props.maxLines ?? 2}
          readOnly={props.enabled === false ? true : textareaProps.readOnly}
          disabled={props.enabled === false}
          {...textareaProps}
          aria-describedby={ariaDescribedBy}
          aria-invalid={hasError ? true : textareaProps["aria-invalid"]}
          aria-required={props.required ? true : textareaProps["aria-required"]}
          ref={setRefs}
          onChange={handleChange}
          onBlur={handleBlur}
          onFocus={handleFocus}
        />
        {isFloatLabel ? (
          <label
            htmlFor={props.id}
            className={[
              "absolute left-3 bg-[var(--sg-input-bg,hsl(var(--background)))] px-1 transition-all",
              isFilled ? "-top-2 text-xs" : "top-3 text-sm",
              hasError ? "text-[hsl(var(--destructive))]" : isFilled ? "text-[hsl(var(--primary))]" : "text-foreground/60",
              hasError
                ? "peer-focus:-top-2 peer-focus:text-xs peer-focus:text-[hsl(var(--destructive))]"
                : "peer-focus:-top-2 peer-focus:text-xs peer-focus:text-[hsl(var(--primary))]",
              props.labelClassName ?? ""
            ].join(" ")}
          >
            {labelText}
          </label>
        ) : null}
        {canShowClear ? (
          <button
            type="button"
            tabIndex={-1}
            onMouseDown={(event) => event.preventDefault()}
            onClick={handleClear}
            className="absolute right-2 top-3 rounded px-1 text-xs text-foreground/60 hover:text-foreground"
            aria-label={t(i18n, "components.actions.clear")}
          >
            <X size={16} />
          </button>
        ) : null}
      </div>
      <div className="mt-0 flex items-center justify-between gap-2">
        <ErrorText id={errorId} message={props.error ?? internalError ?? undefined} />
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
            <label htmlFor={props.id} className={externalLabelClass}>
              {labelText}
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
          {labelText}
        </label>
      ) : null}
      <div className={showExternalLabel ? "mt-1" : undefined}>
        {fieldNode}
      </div>
    </div>
  );
}

export function SgInputTextArea(props: Readonly<SgInputTextAreaProps>) {
  const i18n = useComponentsI18n();
  const { control, name, register, rules, defaultValue: directDefault, ...restNoDefault } = props;
  // P243.F4.T26: `defaultValue` direto e a fonte do `textareaProps.defaultValue` (o de `textareaProps` vence); com `control` o formulario manda.
  const rest: typeof restNoDefault =
    directDefault !== undefined && restNoDefault.textareaProps?.value === undefined &&
    !(control && name && !register)
      ? {
          ...restNoDefault,
          textareaProps: {
            ...restNoDefault.textareaProps,
            defaultValue: restNoDefault.textareaProps?.defaultValue ?? directDefault
          }
        }
      : restNoDefault;
  const resolvedRules = mergeRequiredRule(
    rules,
    rest.required,
    rest.requiredMessage ?? t(i18n, "components.inputs.textarea.required")
  );

  if (name && register) {
    const reg = register(name, resolvedRules);
    return (
      <SgInputTextAreaBase
        {...rest}
        textareaProps={{
          ...rest.textareaProps,
          name,
          onChange: (event) => {
            reg.onChange(event);
            rest.textareaProps?.onChange?.(event);
          },
          onBlur: (event) => {
            reg.onBlur(event);
            rest.textareaProps?.onBlur?.(event);
          },
          ref: mergeTextareaRefs(
            reg.ref,
            (rest.textareaProps as { ref?: React.Ref<HTMLTextAreaElement> })?.ref
          )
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
          <SgInputTextAreaBase
            {...rest}
            error={resolveFieldError(rest.error, fieldState.error?.message)}
            textareaProps={mergeTextareaPropsWithField(rest.textareaProps, field)}
          />
        )}
      />
    );
  }
  return <SgInputTextAreaBase {...rest} followDefault />;
}

function wordCount(value: string) {
  return value.trim().split(/\s+/).filter(Boolean).length;
}

function lineCount(value: string) {
  return value.split("\n").length;
}
