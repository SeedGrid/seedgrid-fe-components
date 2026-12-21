"use client";

import React from "react";

/**
 * Roving tabindex para listbox (padrao APG): UM Tab stop por listbox. Os itens sao os filhos
 * `[role="option"]` do elemento apontado por `listRef`, na mesma ordem de `items`.
 * Variante provada com NVDA em 2026-12-19 (1 Tab stop, setas anunciam "N de M", a tecla L acha a lista) e
 * definitiva (P210.M).
 */
export type RovingItem = { key: string | number; enabled: boolean };

export function useRovingListbox(items: RovingItem[], selectedKeys: Set<string | number>) {
  const listRef = React.useRef<HTMLUListElement | null>(null);
  const [activeKey, setActiveKey] = React.useState<string | number | null>(null);
  const restoreKeyRef = React.useRef<string | number | null>(null);

  const tabStopIndex = React.useMemo(() => {
    if (activeKey !== null) {
      const active = items.findIndex((entry) => entry.key === activeKey && entry.enabled);
      if (active >= 0) return active;
    }
    const selected = items.findIndex((entry) => entry.enabled && selectedKeys.has(entry.key));
    if (selected >= 0) return selected;
    return items.findIndex((entry) => entry.enabled);
  }, [activeKey, items, selectedKeys]);

  const focusIndex = React.useCallback((index: number) => {
    const nodes = listRef.current?.querySelectorAll<HTMLElement>('[role="option"]');
    nodes?.[index]?.focus();
  }, []);

  // Depois de reordenar por teclado o <li> pode ser remontado (e, com `source` controlado, so muda quando o pai
  // atualiza, talvez em outro tick): a chave pendente fica ate o efeito achar o item E o foco ter se perdido
  // (body). Sai quando outro item recebe foco ou apos 2s (rede de seguranca contra pendencia velha).
  React.useEffect(() => {
    const key = restoreKeyRef.current;
    if (key === null) return;
    const index = items.findIndex((entry) => entry.key === key);
    if (index < 0) return;
    const nodes = listRef.current?.querySelectorAll<HTMLElement>('[role="option"]');
    const node = nodes?.[index];
    if (!node) return;
    const doc = node.ownerDocument;
    const active = doc.activeElement;
    const focusLost = !active || active === doc.body || !active.isConnected;
    // Nao limpa quando o item ja tem o foco: o pai controlado pode ainda nao ter reordenado (render antecipado).
    if (node !== active && focusLost) {
      restoreKeyRef.current = null;
      node.focus();
    }
  });

  const cancelRef = React.useRef<(() => void) | null>(null);

  // Encerra a pendencia: limpa a chave, o timer e os ouvidores do documento (um por chamada; a chamada nova
  // cancela a anterior, entao dois Ctrl+seta seguidos nao zeram a chave do segundo).
  const clearPending = React.useCallback(() => {
    cancelRef.current?.();
    cancelRef.current = null;
    restoreKeyRef.current = null;
  }, []);

  const restoreFocusTo = React.useCallback((key: string | number) => {
    cancelRef.current?.();
    restoreKeyRef.current = key;
    setActiveKey(key);
    const doc = listRef.current?.ownerDocument ?? (typeof document !== "undefined" ? document : null);
    const token = key;
    const timer = setTimeout(() => {
      if (restoreKeyRef.current === token) clearPending();
    }, 2000);
    // O usuario tomou o foco/clique: a pendencia deixa de valer (nao devolve o foco depois).
    const onUserInput = (event: Event) => {
      if (event.type === "focusin") {
        const target = event.target as Node | null;
        if (target && listRef.current?.contains(target)) return;
      }
      clearPending();
    };
    doc?.addEventListener("pointerdown", onUserInput, true);
    doc?.addEventListener("mousedown", onUserInput, true);
    doc?.addEventListener("focusin", onUserInput, true);
    cancelRef.current = () => {
      clearTimeout(timer);
      doc?.removeEventListener("pointerdown", onUserInput, true);
      doc?.removeEventListener("mousedown", onUserInput, true);
      doc?.removeEventListener("focusin", onUserInput, true);
    };
  }, [clearPending]);

  React.useEffect(() => () => clearPending(), [clearPending]);

  const onItemFocus = React.useCallback((key: string | number) => {
    if (restoreKeyRef.current !== null && restoreKeyRef.current !== key) clearPending();
    setActiveKey(key);
  }, [clearPending]);

  const neighbor = React.useCallback((from: number, delta: 1 | -1) => {
    for (let index = from + delta; index >= 0 && index < items.length; index += delta) {
      if (items[index]!.enabled) return index;
    }
    return -1;
  }, [items]);

  const first = React.useMemo(() => items.findIndex((entry) => entry.enabled), [items]);
  const last = React.useMemo(() => {
    for (let index = items.length - 1; index >= 0; index -= 1) if (items[index]!.enabled) return index;
    return -1;
  }, [items]);

  return {
    listRef,
    tabStopIndex,
    setActiveKey: onItemFocus,
    focusIndex,
    restoreFocusTo,
    neighbor,
    first,
    last
  };
}
