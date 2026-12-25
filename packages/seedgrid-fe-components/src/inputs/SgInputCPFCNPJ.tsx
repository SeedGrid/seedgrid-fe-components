"use client";

import React from "react";
import { SgInputText, SgValueMaskContext, type SgInputTextProps } from "./SgInputText";
import { resolveFieldError } from "../rhf";
import { maskCpfCnpj } from "../masks";
import { isValidCnpj, isValidCpf } from "../validators";
import { t, useComponentsI18n } from "../i18n";
import { reportInvalid, useFieldValidity, withFieldRules } from "./fieldValidity";
import { defaultPublicaCnpjFetch } from "./publicaCnpj";

export type SgInputCPFCNPJProps = Omit<SgInputTextProps, "inputProps" | "error"> & {
  /** Disparado ao receber foco — padrão seedgrid. */
  onEnter?: () => void;
  /** Disparado ao perder o foco (após validação) — padrão seedgrid. */
  onExit?: () => void;
  inputProps?: React.InputHTMLAttributes<HTMLInputElement> & {
    ref?: React.Ref<HTMLInputElement>;
  };
  error?: string;
  required?: boolean;
  requiredMessage?: string;
  lengthMessage?: string;
  invalidMessage?: string;
  validation?: (value: string) => string | null;
  onValidation?: (message: string | null) => void;
  validateOnBlur?: boolean;
  /** Quando o documento e um CNPJ numérico valido, confirma na base publica (publica.cnpj.ws) que ele existe. */
  validateWithPublicaCnpj?: boolean;
  /** Mensagem quando a base publica não encontra o CNPJ. */
  publicaCnpjErrorMessage?: string;
  /** Consulta injetável (testes sem rede). Padrão: https://publica.cnpj.ws. */
  publicaCnpjFetch?: (cnpj: string) => Promise<unknown | null>;
  /** Recebe o resultado da consulta (`null` quando não achou). */
  onPublicaCnpjResult?: (data: unknown | null) => void;
  /** Chamado quando a consulta falha (rede ou limite da API); a validação passa. */
  onPublicaCnpjError?: (error: unknown) => void;
};

function onlyDigits(value: string) {
  return value.replace(/\D/g, "");
}

function onlyAlnumUpper(value: string) {
  return value.replace(/[^0-9A-Za-z]/g, "").toUpperCase();
}

export function SgInputCPFCNPJ(props: SgInputCPFCNPJProps) {
  const i18n = useComponentsI18n();
  const {
    required,
    requiredMessage,
    lengthMessage,
    invalidMessage,
    validateOnBlur,
    error,
    validation,
    onValidation: _onValidation,
    validateWithPublicaCnpj,
    publicaCnpjErrorMessage,
    publicaCnpjFetch,
    onPublicaCnpjResult,
    onPublicaCnpjError,
    ...rest
  } = props;
  const [internalError, setInternalError] = React.useState<string | null>(null);
  const lastValidatedCnpjRef = React.useRef<string | null>(null);
  const lastPublicaFoundRef = React.useRef<boolean | null>(null);
  const inFlightRef = React.useRef<{ digits: string; display: boolean } | null>(null);

  // P210 (validade): a mensagem e calculada sempre, tenha ou nao que aparecer; ela alimenta o setCustomValidity do
  // <input> (bloqueia o envio do <form>) e o rules.validate do react-hook-form. A consulta publica e assincrona: ate a
  // resposta chegar o campo nao bloqueia; depois, "nao encontrado" bloqueia (e some ao editar o valor).
  const computeSyncMessage = React.useCallback(
    (value: string): string | null => {
      const raw = onlyAlnumUpper(value);
      if (!raw) return required ? (requiredMessage ?? t(i18n, "components.inputs.required")) : null;
      if (validation) {
        const message = validation(value);
        if (message) return message;
      }
      const isCnpj = /[A-Z]/.test(raw) || raw.length > 11;
      if (!isCnpj) {
        if (onlyDigits(value).length !== 11) return lengthMessage ?? t(i18n, "components.inputs.cpf.length");
        if (!isValidCpf(value)) return invalidMessage ?? t(i18n, "components.inputs.cpf.invalid");
        return null;
      }
      if (raw.length !== 14) return lengthMessage ?? t(i18n, "components.inputs.cnpj.length");
      if (!isValidCnpj(value)) return invalidMessage ?? t(i18n, "components.inputs.cnpj.invalid");
      return null;
    },
    [i18n, required, requiredMessage, lengthMessage, invalidMessage, validation]
  );
  const computeMessage = React.useCallback(
    (value: string): string | null => {
      const syncMessage = computeSyncMessage(value);
      if (syncMessage) return syncMessage;
      const raw = onlyAlnumUpper(value);
      if (validateWithPublicaCnpj && raw.length === 14 && !/[A-Z]/.test(raw) && lastValidatedCnpjRef.current === raw && lastPublicaFoundRef.current === false) {
        return publicaCnpjErrorMessage ?? invalidMessage ?? t(i18n, "components.inputs.cnpj.invalid");
      }
      return null;
    },
    [computeSyncMessage, validateWithPublicaCnpj, publicaCnpjErrorMessage, invalidMessage, i18n]
  );
  const { ref: validityRef, syncValidity, isInactive } = useFieldValidity(rest.inputProps?.ref, computeMessage,
    props.enabled === false || !!props.readOnly || !!props.inputProps?.readOnly || !!props.inputProps?.disabled
  );

  const runValidation = React.useCallback(
    (value: string, display: boolean = true) => {
      // P210.L: erro NOVO so aparece ao sair do campo (display=false durante a digitacao); o leitor de tela
      // fala o role=alert inserido no blur, nao o inserido a cada tecla (engolido pelo eco do caractere).
      const publish = (message: string | null) => {
        if (message === null || display) setInternalError(message);
        props.onValidation?.(message);
      };
      const raw = onlyAlnumUpper(value);
      // P210.L: valor mudou com consulta em andamento: a resposta antiga sera descartada.
      if (inFlightRef.current && inFlightRef.current.digits !== onlyDigits(raw)) inFlightRef.current = null;
      const syncMessage = computeSyncMessage(value);
      syncValidity();
      const isCnpj = /[A-Z]/.test(raw) || raw.length > 11;
      if (syncMessage || !raw || !isCnpj) {
        publish(syncMessage);
        return;
      }
      if (validateWithPublicaCnpj && !/[A-Z]/.test(raw)) {
        const digits = onlyDigits(raw);
        if (digits.length === 14) {
          const message = publicaCnpjErrorMessage ?? invalidMessage ?? t(i18n, "components.inputs.cnpj.invalid");
          if (lastValidatedCnpjRef.current === digits) {
            if (lastPublicaFoundRef.current === false) {
              publish(message);
            } else {
              publish(null);
            }
            return;
          }
          // P210.L: blur antes da resposta nao dispara 2a consulta; so promove o resultado a "exibir".
          if (inFlightRef.current?.digits === digits) {
            inFlightRef.current.display = inFlightRef.current.display || display;
            if (display) setInternalError(null);
            return;
          }
          const flight = { digits, display };
          if (display) setInternalError(null);
          inFlightRef.current = flight;
          void (async () => {
            const publishNow = (m: string | null) => {
              if (m === null || flight.display) setInternalError(m);
              props.onValidation?.(m);
            };
            try {
              const checker = publicaCnpjFetch ?? defaultPublicaCnpjFetch;
              const data = await checker(digits);
              if (inFlightRef.current !== flight) return;
              lastValidatedCnpjRef.current = digits;
              lastPublicaFoundRef.current = Boolean(data);
              syncValidity();
              onPublicaCnpjResult?.(data);
              if (!data) {
                publishNow(message);
                return;
              }
            } catch (err) {
              if (inFlightRef.current !== flight) return;
              onPublicaCnpjError?.(err);
            } finally {
              if (inFlightRef.current === flight) inFlightRef.current = null;
            }
            publishNow(null);
          })();
          return;
        }
      }
      publish(null);
    },
    [
      i18n,
      computeSyncMessage,
      syncValidity,
      invalidMessage,
      props,
      validateWithPublicaCnpj,
      publicaCnpjErrorMessage,
      publicaCnpjFetch,
      onPublicaCnpjResult,
      onPublicaCnpjError
    ]
  );

  const shouldValidateOnBlur = validateOnBlur ?? true;

  const inputProps = {
    ...rest.inputProps,
    inputMode: rest.inputProps?.inputMode ?? "text",
    ref: validityRef,
    onInvalid: (event: React.FormEvent<HTMLInputElement>) => {
      reportInvalid(event, computeMessage, setInternalError);
      rest.inputProps?.onInvalid?.(event);
    },
    onChange: (event: React.ChangeEvent<HTMLInputElement>) => {
      event.target.value = maskCpfCnpj(event.target.value);
      runValidation(event.currentTarget.value, !shouldValidateOnBlur || internalError !== null);
      rest.inputProps?.onChange?.(event);
    }
  };

  const onBlur = inputProps.onBlur;

  return (
    <SgValueMaskContext.Provider value={{ mask: maskCpfCnpj }}>
      <SgInputText
        {...rest}
        required={required}
        requiredMessage={requiredMessage}
        maxLength={rest.maxLength ?? 18}
        rules={withFieldRules(rest.rules, { required, requiredMessage: requiredMessage ?? t(i18n, "components.inputs.required"), compute: computeMessage, isInactive })}
        error={resolveFieldError(error, internalError ?? undefined)}
        onClear={() => {
          inFlightRef.current = null;
          setInternalError(null);
          props.onValidation?.(null);
          rest.onClear?.();
        }}
        inputProps={{
          ...inputProps,
          onBlur: (event) => {
            if (shouldValidateOnBlur) runValidation(event.currentTarget.value);
            onBlur?.(event);
          }
        }}
      />
    </SgValueMaskContext.Provider>
  );
}
