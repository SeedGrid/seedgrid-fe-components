"use client";

import React from "react";
import { SgInputText, type SgInputTextProps } from "./SgInputText";
import { isBlockedEmailDomain, isValidEmail } from "../validators";
import { t, useComponentsI18n } from "../i18n";
import { reportInvalid, useFieldValidity, withFieldRules } from "./fieldValidity";

export type SgInputEmailProps = Omit<SgInputTextProps, "type" | "error"> & {
  error?: string;
  required?: boolean;
  requiredMessage?: string;
  invalidMessage?: string;
  blockFakeMail?: boolean;
  blockedEmailDomains?: string[];
  validation?: (value: string) => string | null;
  validateOnBlur?: boolean;
  onValidation?: (message: string | null) => void;
  /** Disparado quando o campo perde o foco (após a validação) — padrão seedgrid. */
  onExit?: () => void;
  iconButtons?: React.ReactNode[];
};

export function SgInputEmail(props: Readonly<SgInputEmailProps>) {
  const i18n = useComponentsI18n();
  const {
    required,
    requiredMessage,
    invalidMessage,
    blockFakeMail,
    blockedEmailDomains,
    validateOnBlur,
    onValidation,
    error,
    inputProps,
    iconButtons,
    validation,
    onClear,
    onExit,
    ...rest
  } = props;
  const [internalError, setInternalError] = React.useState<string | null>(null);
  const [hasInteracted, setHasInteracted] = React.useState(false);

  // P210 (validade): a mensagem e calculada sempre, tenha ou nao que aparecer; ela alimenta o setCustomValidity do
  // <input> (bloqueia o envio do <form>) e o rules.validate do react-hook-form.
  const computeMessage = React.useCallback(
    (value: string): string | null => {
      if (!value) return required ? (requiredMessage ?? t(i18n, "components.inputs.required")) : null;
      const customMessage = validation?.(value) ?? null;
      if (customMessage) return customMessage;
      if (!isValidEmail(value)) return invalidMessage ?? t(i18n, "components.inputs.email.invalid");
      if ((blockFakeMail ?? true) && isBlockedEmailDomain(value, blockedEmailDomains)) return t(i18n, "components.inputs.email.tempInvalid");
      return null;
    },
    [blockedEmailDomains, blockFakeMail, i18n, invalidMessage, required, requiredMessage, validation]
  );
  const { ref: validityRef, syncValidity, isInactive } = useFieldValidity(
    (inputProps as { ref?: React.Ref<HTMLInputElement> } | undefined)?.ref,
    computeMessage,
    props.enabled === false || !!props.readOnly || !!props.inputProps?.readOnly || !!props.inputProps?.disabled
  );

  const runValidation = React.useCallback(
    (value: string, display: boolean = true) => {
      // P210.L: erro NOVO so aparece ao sair do campo (display=false durante a digitacao); o leitor de tela
      // fala o role=alert inserido no blur, nao o inserido a cada tecla (engolido pelo eco do caractere).
      const message = computeMessage(value);
      syncValidity();
      if (message === null || display) setInternalError(message);
      onValidation?.(message);
    },
    [computeMessage, syncValidity, onValidation]
  );

  const mergedInputProps: React.InputHTMLAttributes<HTMLInputElement> & { ref?: React.Ref<HTMLInputElement> } = {
    ...inputProps,
    ref: validityRef,
    onInvalid: (event: React.FormEvent<HTMLInputElement>) => {
      reportInvalid(event, computeMessage, setInternalError);
      inputProps?.onInvalid?.(event);
    },
    onChange: (event) => {
      setHasInteracted(true);
      runValidation(event.currentTarget.value, !(validateOnBlur ?? true) || internalError !== null);
      inputProps?.onChange?.(event);
    },
    onBlur: (event) => {
      if ((validateOnBlur ?? true) || hasInteracted) {
        runValidation(event.currentTarget.value);
      }
      inputProps?.onBlur?.(event);
    }
  };

  return (
    <SgInputText
      {...rest}
      type="email"
      textInputType={props.textInputType ?? "email"}
      required={required}
      requiredMessage={requiredMessage}
      rules={withFieldRules(rest.rules, { required, requiredMessage: requiredMessage ?? t(i18n, "components.inputs.required"), compute: computeMessage, isInactive })}
      error={error ?? internalError ?? undefined}
      onClear={() => {
        setInternalError(null);
        onValidation?.(null);
        onClear?.();
      }}
      onExit={onExit}
      inputProps={mergedInputProps}
      iconButtons={iconButtons}
    />
  );
}
