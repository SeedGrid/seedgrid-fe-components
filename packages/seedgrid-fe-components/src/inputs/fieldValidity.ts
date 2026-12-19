"use client";

import React from "react";
import type { RegisterOptions } from "react-hook-form";

/**
 * P210 (validade): os campos mascarados (CPF, CNPJ, CPF/CNPJ, telefone, CEP, e-mail) calculam a mensagem de erro
 * a cada digitacao, mas ate aqui ela so aparecia na tela (e no `onValidation`): o <form> nao sabia que o valor era
 * invalido e aceitava o envio. Este modulo liga essa mensagem ao <input> (`setCustomValidity`), o que bloqueia o
 * envio nativo (clique em "salvar" e Enter no campo) e dispara o evento `invalid`, e a repassa ao react-hook-form
 * como `rules.validate`, para o formulario `noValidate` (onde o navegador ignora o `setCustomValidity`).
 */

type ComputeMessage = (value: string) => string | null;

/**
 * Mantem o `setCustomValidity` do <input> igual a mensagem do campo, em qualquer caminho: digitacao, valor
 * programatico (`value =`, `setValue`, `reset`), re-render com outra regra (required, validation...).
 * Devolve o ref a ser repassado ao <input> (ele encaminha ao `inputProps.ref` do consumidor) e `syncValidity`, que
 * recalcula a partir do valor atual do DOM (chamar depois de uma resposta assincrona).
 */
export function useFieldValidity(
  consumerRef: React.Ref<HTMLInputElement> | undefined,
  compute: ComputeMessage,
  inactiveByProps: boolean = false
) {
  const nodeRef = React.useRef<HTMLInputElement | null>(null);
  const computeRef = React.useRef(compute);
  computeRef.current = compute;
  const consumerRefRef = React.useRef(consumerRef);
  consumerRefRef.current = consumerRef;
  const cleanupRef = React.useRef<(() => void) | null>(null);
  const inactiveByPropsRef = React.useRef(inactiveByProps);
  inactiveByPropsRef.current = inactiveByProps;

  /** Campo desabilitado ou readOnly (props ou DOM, inclusive `<fieldset disabled>`): o navegador nao o valida. */
  const isInactive = React.useCallback((): boolean => {
    if (inactiveByPropsRef.current) return true;
    const node = nodeRef.current;
    if (!node) return false;
    if (node.disabled || node.readOnly) return true;
    try {
      return node.matches(":disabled");
    } catch {
      return false;
    }
  }, []);

  const syncValidity = React.useCallback(() => {
    const node = nodeRef.current;
    if (!node) return;
    node.setCustomValidity(computeRef.current(node.value) ?? "");
  }, []);

  const ref = React.useCallback(
    (node: HTMLInputElement | null) => {
      cleanupRef.current?.();
      cleanupRef.current = null;
      nodeRef.current = node;
      if (node) {
        const flag = "__sgValidityPatched";
        const holder = node as unknown as Record<string, unknown>;
        if (!holder[flag]) {
          const proto = Object.getPrototypeOf(node) as object;
          const desc = Object.getOwnPropertyDescriptor(node, "value") ?? Object.getOwnPropertyDescriptor(proto, "value");
          if (desc?.get && desc.set) {
            holder[flag] = true;
            Object.defineProperty(node, "value", {
              configurable: true,
              get() {
                return desc.get!.call(node) as string;
              },
              set(next: string) {
                desc.set!.call(node, next);
                // valor programatico (React controlado, setValue, reset): a validade acompanha, sem esperar digitacao.
                syncValidity();
              }
            });
          }
        }
        const form = node.form;
        if (form) {
          const onReset = () => {
            // o reset do formulario devolve o valor ao padrao depois do evento.
            setTimeout(syncValidity, 0);
          };
          form.addEventListener("reset", onReset);
          cleanupRef.current = () => form.removeEventListener("reset", onReset);
        }
        syncValidity();
      }
      const consumer = consumerRefRef.current;
      if (!consumer) return;
      if (typeof consumer === "function") {
        consumer(node);
      } else if (typeof consumer === "object") {
        (consumer as { current: HTMLInputElement | null }).current = node;
      }
    },
    [syncValidity]
  );

  // Re-render com outra regra (required, validation, mensagens): recalcula com o valor atual.
  React.useEffect(() => {
    syncValidity();
  });

  return { ref, syncValidity, isInactive };
}

/**
 * Marca (simbolo nao enumeravel) os `rules` cujo `required` ja esta dentro do `validate` do campo, que sabe se ele
 * esta inativo. O `SgInputText` nao acrescenta a regra `required` do RHF a esses `rules` (ela nao olha o estado).
 */
export const SG_FIELD_OWNS_REQUIRED = Symbol.for("seedgrid.fieldOwnsRequired");

/**
 * `rules` do react-hook-form com a regra `required` do campo e a validade do componente. Assim `required` bloqueia o
 * vazio e o valor invalido bloqueia o envio no `handleSubmit`, mesmo em `<form noValidate>`. O `validate` do
 * consumidor (funcao ou mapa) continua valendo, junto com o do campo.
 */
export function withFieldRules(
  rules: RegisterOptions<any> | undefined,
  options: { required?: boolean; requiredMessage: string; compute: ComputeMessage; isInactive?: () => boolean }
): RegisterOptions<any> {
  // O `required` do campo vai dentro do `validate` (chave `required`, para o erro continuar com type "required"):
  // a regra `required` do RHF nao sabe do estado do campo e bloquearia o envio de um campo desabilitado/readOnly vazio.
  const base = { ...(rules ?? {}) };
  const messageOf = (value: unknown) => options.compute(value == null ? "" : String(value));
  const isRequiredMessage = (message: string | null) => !!options.required && message !== null && message === options.requiredMessage;
  const ownRequired = (value: unknown) => {
    if (options.isInactive?.()) return true;
    const message = messageOf(value);
    return isRequiredMessage(message) ? message : true;
  };
  const own = (value: unknown) => {
    if (options.isInactive?.()) return true;
    const message = messageOf(value);
    return message === null || isRequiredMessage(message) ? true : message;
  };
  const consumer = base.validate;
  const extra: Record<string, unknown> = options.required ? { required: ownRequired } : {};
  const validate =
    consumer === undefined
      ? options.required
        ? { ...extra, sgField: own }
        : own
      : typeof consumer === "function"
        ? { ...extra, consumer, sgField: own }
        : { ...consumer, ...extra, sgField: own }; // o do campo vence uma chave `required` do mapa do consumidor
  const result = { ...base, validate } as RegisterOptions<any>;
  if (options.required) Object.defineProperty(result, SG_FIELD_OWNS_REQUIRED, { value: true });
  return result;
}

/** Exibe a mensagem do campo quando o navegador tenta enviar o formulario (evento `invalid`). */
export function reportInvalid(
  event: React.FormEvent<HTMLInputElement>,
  compute: ComputeMessage,
  show: (message: string) => void
) {
  const message = compute(event.currentTarget.value);
  if (message) show(message);
}
