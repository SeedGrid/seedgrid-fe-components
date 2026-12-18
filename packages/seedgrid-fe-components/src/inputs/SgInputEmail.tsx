"use client";

import React from "react";
import { SgInputText, type SgInputTextProps } from "./SgInputText";
import { isBlockedEmailDomain, isValidEmail } from "../validators";
import { t, useComponentsI18n } from "../i18n";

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

  const runValidation = React.useCallback(
    (value: string, display: boolean = true) => {
      // P210.L: erro NOVO so aparece ao sair do campo (display=false durante a digitacao); o leitor de tela
      // fala o role=alert inserido no blur, nao o inserido a cada tecla (engolido pelo eco do caractere).
      const publish = (message: string | null) => {
        if (message === null || display) setInternalError(message);
        onValidation?.(message);
      };
      if (!value && !required) {
        publish(null);
        return;
      }
      if (!value && required) {
        const message = requiredMessage ?? t(i18n, "components.inputs.required");
        publish(message);
        return;
      }
      const customMessage = validation?.(value) ?? null;
      if (customMessage) {
        publish(customMessage);
        return;
      }
      if (!isValidEmail(value)) {
        const message = invalidMessage ?? t(i18n, "components.inputs.email.invalid");
        publish(message);
        return;
      }
      if ((blockFakeMail ?? true) && isBlockedEmailDomain(value, blockedEmailDomains)) {
        const message = t(i18n, "components.inputs.email.tempInvalid");
        publish(message);
        return;
      }
      const message = null;
      publish(message);
    },
    [
      blockedEmailDomains,
      blockFakeMail,
      i18n,
      invalidMessage,
      onValidation,
      required,
      requiredMessage,
      validation
    ]
  );

  const mergedInputProps: React.InputHTMLAttributes<HTMLInputElement> = {
    ...inputProps,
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
