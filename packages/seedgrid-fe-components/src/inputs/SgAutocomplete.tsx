"use client";

import React from "react";
import { createPortal } from "react-dom";
import { ChevronDown } from "lucide-react";
import { Controller } from "react-hook-form";
import type { ControllerFieldState, ControllerRenderProps, FieldValues } from "react-hook-form";
import { mergeRequiredRule, resolveFieldError, type RhfFieldProps } from "../rhf";
import { SgInputText, type SgInputTextProps } from "./SgInputText";
import { t, useComponentsI18n } from "../i18n";
import { defaultMapItem } from "./defaultMapItem";
import { useLateDefault } from "./useLateDefault";

export type SgAutocompleteItem = {
  id: string | number;
  label: string;
  value?: string;
  group?: string;
  enabled?: boolean;
  data?: unknown;
};

export type SgAutocompleteSource<T = SgAutocompleteItem> = (query: string) => Promise<T[]> | T[];

export type SgAutocompleteProps<T = SgAutocompleteItem> = Omit<SgInputTextProps, "onChange" | "value" | "defaultValue"> & {
  value?: string;
  /**
   * Texto inicial do campo, com o mesmo nome do Flutter. Preenche na 1ª renderização e também quando chega depois,
   * enquanto o campo está intocado (nem digitou nem escolheu opção); nunca sobrescreve o digitado nem dispara `onChange`.
   * Vale como valor já aceito: o primeiro `onExit` sem edição não limpa o campo. Se `inputProps.defaultValue` também
   * vier, este vence. `value` controlado, `register` e `control` mandam.
   */
  defaultValue?: string | number;
  onChange?: (value: string) => void;
  source: SgAutocompleteSource<T>;
  mapItem?: (raw: T) => SgAutocompleteItem;
  minLengthForSearch?: number;
  delay?: number;
  maxResult?: number;
  cacheEnabled?: boolean;
  cacheTTL?: number;
  showDropDownButton?: boolean;
  openOnFocus?: boolean;
  clearOnSelect?: boolean;
  allowCustomValue?: boolean;
  grouped?: boolean;
  groupped?: boolean;
  placeholderEmpty?: string;
  loadingText?: string;
  onSelect?: (item: SgAutocompleteItem) => void;
  onSearch?: (query: string) => void;
  onOpenChange?: (open: boolean) => void;
  renderItem?: (item: SgAutocompleteItem, isActive: boolean) => React.ReactNode;
  renderGroupHeader?: (group: string) => React.ReactNode;
  renderFooter?: (query: string, hasResults: boolean) => React.ReactNode;
  renderEmpty?: (query: string) => React.ReactNode;
  formatSelection?: (item: SgAutocompleteItem) => string;
  renderValue?: (item: SgAutocompleteItem | null) => React.ReactNode;
  itemTooltip?: (item: SgAutocompleteItem) => React.ReactNode;
} & RhfFieldProps;

type SgAutocompleteBaseProps<T> = Omit<SgAutocompleteProps<T>, "control">;

function isPromise<T>(value: Promise<T> | T): value is Promise<T> {
  return typeof (value as Promise<T>)?.then === "function";
}

export function SgAutocomplete<T = SgAutocompleteItem>(props: SgAutocompleteProps<T>) {
  const i18n = useComponentsI18n();
  const { control, name, register, rules, ...rest } = props;
  const resolvedRules = mergeRequiredRule(
    rules,
    rest.required,
    rest.requiredMessage ?? t(i18n, "components.inputs.required")
  );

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
          <SgAutocompleteBase
            {...rest}
            error={resolveFieldError(rest.error, fieldState.error?.message)}
            // Com control/Controller e form sem valor, field.value ?? "" vence o defaultValue direto e o de inputProps (desenho: o formulario manda).
            value={field.value ?? ""}
            onChange={(value) => field.onChange(value)}
          />
        )}
      />
    );
  }

  return (
    <SgAutocompleteBase
      {...rest}
      name={name}
      register={register}
      rules={resolvedRules}
    />
  );
}

// P243.F2.T2: o campo e sempre controlado (value: inputValue), entao o defaultValue de inputProps
// vira o texto inicial; `value` explicito vence.
function initialDefaultText(defaultValue: unknown): string {
  if (typeof defaultValue === "string") return defaultValue;
  if (typeof defaultValue === "number") return String(defaultValue);
  return "";
}

function SgAutocompleteBase<T>(props: SgAutocompleteBaseProps<T>) {
  const {
    value,
    onChange,
    source,
    mapItem,
    minLengthForSearch = 2,
    delay = 300,
    maxResult = 50,
    cacheEnabled = true,
    cacheTTL = 5 * 60 * 1000,
    showDropDownButton = false,
    openOnFocus = false,
    clearOnSelect = false,
    allowCustomValue = false,
    grouped,
    groupped,
    placeholderEmpty: placeholderEmptyProp,
    loadingText: loadingTextProp,
    onSelect,
    onSearch,
    onOpenChange,
    renderItem,
    renderGroupHeader,
    renderFooter,
    renderEmpty,
    formatSelection,
    renderValue,
    itemTooltip,
    inputProps,
    defaultValue: directDefault,
    iconButtons,
    enabled,
    readOnly,
    borderRadius,
    ...rest
  } = props;

  const { defaultValue: inputPropsDefault, ...inputPropsNoDefault } = inputProps ?? {};
  // `defaultValue` direto vence o de `inputProps` (que continua valendo por compatibilidade).
  const effectiveDefault = directDefault ?? inputPropsDefault;
  const i18n = useComponentsI18n();
  const placeholderEmpty = placeholderEmptyProp ?? t(i18n, "components.autocomplete.empty");
  const loadingText = loadingTextProp ?? t(i18n, "components.autocomplete.loading");
  const effectiveGrouped = grouped ?? groupped ?? false;
  const initialText = value ?? initialDefaultText(effectiveDefault);
  const [inputValue, setInputValue] = React.useState(initialText);
  const [internalError, setInternalError] = React.useState<string | null>(null);
  const [items, setItems] = React.useState<SgAutocompleteItem[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [open, setOpen] = React.useState(false);
  const wrapperRef = React.useRef<HTMLDivElement | null>(null);
  const inputRef = React.useRef<HTMLInputElement | null>(null);
  const dropdownRef = React.useRef<HTMLDivElement | null>(null);
  const listRef = React.useRef<HTMLDivElement | null>(null);
  const ignoreBlurRef = React.useRef(false);
  const [activeIndex, setActiveIndex] = React.useState(-1);
  const [lastSelected, setLastSelected] = React.useState<string>(initialText);
  const [selectedItem, setSelectedItem] = React.useState<SgAutocompleteItem | null>(null);
  const [dropdownStyle, setDropdownStyle] = React.useState<React.CSSProperties>({});
  const cacheRef = React.useRef<Map<string, { ts: number; items: SgAutocompleteItem[] }>>(new Map());
  const requestIdRef = React.useRef(0);
  const openRef = React.useRef(false);
  openRef.current = open;
  // Quando a lista abre pelo botao dropdown (ou por openOnFocus) com um item ja
  // selecionado, ela deve listar o catalogo inteiro em vez de refiltrar pelo
  // label do proprio item selecionado -- senao a lista volta com 1 item so.
  const browseModeRef = React.useRef(false);
  // true enquanto o texto do input for algo que o usuario digitou (e ainda nao
  // virou selecao). Enquanto for false, o texto e uma selecao (ou esta vazio) e
  // abrir a lista deve mostrar o catalogo inteiro, nao refiltrar por ele.
  const typedRef = React.useRef(false);
  // WAI-ARIA APG (combobox com lista): ao abrir pelo teclado com a lista fechada, qual opcao
  // destacar quando os itens chegarem ("first" = seta para baixo, "last" = seta para cima,
  // "none" = Alt+seta para baixo). Resolvido no efeito abaixo, depois do carregamento.
  const pendingHighlightRef = React.useRef<"first" | "last" | "none" | null>(null);
  const inputValueRef = React.useRef(inputValue);
  inputValueRef.current = inputValue;
  // While the user is focused (typing), every incoming `value` prop change is
  // just the parent echoing back our own onChange. Overwriting inputValue in
  // that window drops characters typed faster than one render cycle.
  const isFocusedRef = React.useRef(false);
  const resolvedBorderRadius = React.useMemo(() => {
    if (borderRadius === undefined) return undefined;
    return typeof borderRadius === "number" ? `${borderRadius}px` : borderRadius;
  }, [borderRadius]);

  // P243.F2.T8: valores que o proprio componente emitiu pelo onChange e que o pai ainda pode estar
  // devolvendo (eco). Com o campo focado, so o eco e ignorado; um `value` que nunca emitimos veio de
  // fora (ex.: form.setValue) e e aplicado.
  const emittedRef = React.useRef<string[]>([]);
  const emitChange = React.useCallback((next: string) => {
    emittedRef.current.push(next);
    if (emittedRef.current.length > 50) emittedRef.current.shift();
    onChange?.(next);
  }, [onChange]);

  // P243.F4.T10: `inputProps.defaultValue` que chega/muda depois da montagem preenche o texto enquanto o campo esta
  // intocado (nem digitou nem escolheu uma opcao). So no modo livre: `value` (ou o formulario) manda. Nao emite
  // onChange (nao entra no emittedRef) e vira o "ultimo valido", para o 1o blur nao limpar o texto.
  const markTouched = useLateDefault<unknown>(
    effectiveDefault,
    (next) => {
      const text = initialDefaultText(next);
      typedRef.current = false;
      setLastSelected(text);
      setInputValue(text);
      if (!text) setInternalError(null);
    },
    { enabled: value === undefined }
  );

  React.useEffect(() => {
    if (value === undefined) return;
    if (isFocusedRef.current) {
      // Never clobber what the user is actively typing: eco do nosso onChange.
      const emitted = emittedRef.current;
      if (emitted.includes(value)) {
        // Eco alcancado: consome-o e os anteriores; so ficam emissoes ainda nao devolvidas pelo pai.
        // Limite aceito (D9): pai assincrono que devolve ecos fora de ordem (a, ab, a) faz o eco 'ab' tardio
        // ser aplicado como externo (flicker/cursor); pai sincrono (RHF) nao e afetado.
        emittedRef.current = emitted.slice(emitted.lastIndexOf(value) + 1);
        return;
      }
    }
    emittedRef.current = [];
    // Valor identico ao que ja exibimos e apenas o pai ecoando nosso onChange:
    // nao ha o que sincronizar, e trata-lo como valor externo apagaria o fato de
    // o texto ter sido digitado pelo usuario.
    if (value === inputValueRef.current) return;
    typedRef.current = false;
    setLastSelected(value);
    setInputValue(value);
    if (!value) {
      setInternalError(null);
    }
  }, [value]);

  React.useEffect(() => {
    if (!value) {
      setSelectedItem(null);
      return;
    }

    setSelectedItem((current) => {
      if (current && (current.value === value || current.label === value)) {
        return current;
      }
      return current;
    });
  }, [value]);

  const toItem = React.useCallback(
    (raw: T): SgAutocompleteItem => {
      if (mapItem) return mapItem(raw);
      // Objeto que ja e um item (id string/number + label string): preserva como veio (icon, description etc.).
      if (raw && typeof raw === "object") {
        const candidate = raw as { id?: unknown; label?: unknown };
        if (
          (typeof candidate.id === "string" || typeof candidate.id === "number") &&
          typeof candidate.label === "string"
        ) {
          return raw as unknown as SgAutocompleteItem;
        }
      }
      return defaultMapItem(raw);
    },
    [mapItem]
  );

  const runSearch = React.useCallback(
    (query: string, forceOpen?: boolean) => {
      const trimmed = query ?? "";
      if (trimmed.length < minLengthForSearch && !forceOpen) {
        setItems([]);
        setLoading(false);
        setOpen(false);
        onOpenChange?.(false);
        return;
      }

      onSearch?.(trimmed);
      setLoading(true);

      const now = Date.now();
      if (cacheEnabled) {
        const cached = cacheRef.current.get(trimmed);
        if (cached && now - cached.ts < cacheTTL) {
          setItems(cached.items);
          setLoading(false);
          setOpen(true);
          onOpenChange?.(true);
          return;
        }
      }

      const currentRequest = ++requestIdRef.current;
      const result = source(trimmed);
      const handle = (data: T[]) => {
        if (currentRequest !== requestIdRef.current) return;
        const mapped = data.map(toItem).slice(0, maxResult);
        if (cacheEnabled) {
          cacheRef.current.set(trimmed, { ts: Date.now(), items: mapped });
        }
        setItems(mapped);
        setLoading(false);
        setOpen(true);
        onOpenChange?.(true);
      };

      if (isPromise(result)) {
        result.then(handle).catch(() => {
          if (currentRequest !== requestIdRef.current) return;
          setItems([]);
          setLoading(false);
          setOpen(true);
          onOpenChange?.(true);
        });
      } else {
        handle(result);
      }
    },
    [cacheEnabled, cacheTTL, maxResult, minLengthForSearch, onOpenChange, onSearch, source, toItem]
  );

  React.useEffect(() => {
    if (!openRef.current) return;
    if (browseModeRef.current) return;
    const handler = setTimeout(() => {
      // A lista pode ter fechado (ou entrado em modo browse) enquanto o debounce
      // estava pendente; disparar aqui reabriria/refiltraria a lista sozinha.
      if (!openRef.current || browseModeRef.current) return;
      runSearch(inputValue);
    }, delay);
    return () => clearTimeout(handler);
  }, [delay, inputValue, runSearch]);

  // Abre a lista em modo "browse" (catalogo completo) quando o texto do input
  // nao foi digitado pelo usuario -- e uma selecao ou esta vazio. Se o usuario
  // digitou algo, o filtro digitado e respeitado.
  const openList = React.useCallback(() => {
    const browse = !typedRef.current;
    browseModeRef.current = browse;
    setOpen(true);
    onOpenChange?.(true);
    runSearch(browse ? "" : inputValue, true);
  }, [inputValue, onOpenChange, runSearch]);

  const closeList = React.useCallback(() => {
    browseModeRef.current = false;
    setOpen(false);
    onOpenChange?.(false);
  }, [onOpenChange]);

  const selectItem = (item: SgAutocompleteItem) => {
    if ((item.enabled === false)) return;
    markTouched();
    const selection = formatSelection ? formatSelection(item) : item.label;
    setSelectedItem(item);
    setInputValue(selection);
    setInternalError(null);
    emitChange(selection);
    setLastSelected(selection);
    onSelect?.(item);
    typedRef.current = false;
    browseModeRef.current = false;
    setOpen(false);
    onOpenChange?.(false);
    if (clearOnSelect) {
      setInputValue("");
      emitChange("");
    }
  };

  const handleInputChange = (next: string) => {
    markTouched();
    if (selectedItem && next !== (formatSelection ? formatSelection(selectedItem) : selectedItem.label)) {
      setSelectedItem(null);
    }
    browseModeRef.current = false;
    typedRef.current = next.length > 0;
    setInternalError(null);
    setInputValue(next);
    if (allowCustomValue || next.length === 0) {
      emitChange(next);
    } else {
      emitChange("");
    }
    if (next.length === 0) {
      setItems([]);
      setOpen(false);
      onOpenChange?.(false);
      setActiveIndex(-1);
      return;
    }
    if (!open && (openOnFocus || next.length >= minLengthForSearch)) {
      setOpen(true);
      onOpenChange?.(true);
    }
    setActiveIndex(-1);
  };

  const handleBlur = (event?: React.FocusEvent<HTMLInputElement>) => {
    if (event?.relatedTarget && wrapperRef.current?.contains(event.relatedTarget as Node)) {
      return;
    }
    if (ignoreBlurRef.current) {
      setTimeout(() => {
        ignoreBlurRef.current = false;
      }, 0);
      return;
    }
    isFocusedRef.current = false;
    if (!allowCustomValue) {
      typedRef.current = false;
    }
    if (!allowCustomValue && inputValue !== lastSelected) {
      if (lastSelected) {
        setInputValue(lastSelected);
        setInternalError(null);
        emitChange(lastSelected);
      } else {
        setInputValue("");
        setSelectedItem(null);
        setInternalError(
          props.required
            ? props.requiredMessage ?? t(i18n, "components.inputs.required")
            : null
        );
        emitChange("");
      }
    }
    browseModeRef.current = false;
    setOpen(false);
    onOpenChange?.(false);
  };

  const handleFocus = () => {
    isFocusedRef.current = true;
    // Zera so aqui (nao no blur: o focus vem sempre depois e o blur ainda emite o texto restaurado):
    // emissoes de antes do blur nao podem mascarar um value externo depois do novo foco.
    emittedRef.current = [];
    if (renderValue && selectedItem) {
      const selection = formatSelection ? formatSelection(selectedItem) : selectedItem.label;
      setInputValue(selection);
    }
    if (openOnFocus) {
      openList();
    }
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (!open) {
      // APG: seta para baixo abre e destaca a primeira opcao; seta para cima abre e destaca
      // a ultima; Alt+seta para baixo abre sem destacar. O foco do DOM fica no input.
      if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
      if (event.key === "ArrowUp" && event.altKey) return;
      if (enabled === false || readOnly) return;
      // Abaixo do minLengthForSearch a seta nao abre nem dispara busca (como antes da P210): nenhum
      // produto passa a receber uma consulta que nao recebia (ex.: "ab" com minimo 3, ou source("")
      // com o campo vazio). So o botao de dropdown abre abaixo do minimo, como ja era.
      if (inputValue.length < minLengthForSearch) return;
      event.preventDefault();
      pendingHighlightRef.current = event.key === "ArrowUp" ? "last" : event.altKey ? "none" : "first";
      openList();
      return;
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      // Ordem exibida: no modo agrupado os itens aparecem por grupo, entao a seta segue a tela
      // (nao a ordem do array). Desabilitados ficam na lista (aria-disabled) mas a seta os pula
      // (P243.D8); nas pontas a seta nao circula.
      const displayed = groupedItems ? groupedItems.flatMap(({ list }) => list) : items;
      const order = displayed.filter((item) => item.enabled !== false).map((item) => items.indexOf(item));
      if (order.length === 0) return;
      const down = event.key === "ArrowDown";
      setActiveIndex((prev) => {
        const pos = order.indexOf(prev);
        if (pos < 0) return order[0] ?? prev;
        return order[Math.max(0, Math.min(order.length - 1, pos + (down ? 1 : -1)))] ?? prev;
      });
    } else if (event.key === "Enter") {
      event.preventDefault();
      const item = items[activeIndex];
      if (item) selectItem(item);
    } else if (event.key === "Escape") {
      closeList();
    } else if (
      event.key === "Home" ||
      event.key === "End" ||
      event.key === "ArrowLeft" ||
      event.key === "ArrowRight"
    ) {
      // APG: o foco visual volta ao texto (o destaque sai) e o cursor anda (inicio/fim ou um
      // caractere) pelo comportamento nativo do input (sem preventDefault).
      setActiveIndex(-1);
    }
  };

  const syncDropdownPosition = React.useCallback(() => {
    const anchor = wrapperRef.current?.querySelector("input") ?? inputRef.current ?? wrapperRef.current;
    if (!anchor) return;

    const rect = anchor.getBoundingClientRect();
    setDropdownStyle({
      position: "fixed",
      top: rect.bottom + 4,
      left: rect.left,
      minWidth: rect.width,
      width: "max-content",
      maxWidth: "min(32rem, calc(100vw - 24px))",
      borderRadius: resolvedBorderRadius
    });
  }, [resolvedBorderRadius]);

  const dropdownButton = showDropDownButton ? (
    <button
      type="button"
      className="text-foreground/60 hover:text-foreground"
      onMouseDown={(event) => {
        event.preventDefault();
        ignoreBlurRef.current = true;
      }}
      onClick={() => {
        if (open) {
          closeList();
          return;
        }
        openList();
      }}
      aria-label={t(i18n, "components.actions.openList")}
    >
      <ChevronDown size={16} />
    </button>
  ) : null;

  const mergedIconButtons = dropdownButton ? [...(iconButtons ?? []), dropdownButton] : iconButtons;

  // WAI-ARIA 1.2 (combobox com listbox popup): ids estaveis derivados do id do componente,
  // no mesmo padrao `${id}-...` do texto de erro do SgInputText.
  const listboxId = `${rest.id}-listbox`;
  const optionId = (index: number) => `${rest.id}-option-${index}`;
  const popupVisible = open && !(enabled === false || readOnly) && typeof document !== "undefined";
  const activeOptionId =
    popupVisible && !loading && activeIndex >= 0 && activeIndex < items.length && items[activeIndex]?.enabled !== false
      ? optionId(activeIndex)
      : undefined;
  // Nome acessivel do listbox: o mesmo que nomeia o input, na mesma precedencia (aria-labelledby
  // do consumidor, aria-label do consumidor, rotulo visivel `${id}-label` do SgInputText, placeholder).
  const consumerLabelledBy = inputProps?.["aria-labelledby"];
  const consumerAriaLabel = inputProps?.["aria-label"];
  const visibleLabelText = rest.labelText ?? rest.label ?? "";
  const listboxLabelledBy = consumerLabelledBy || (!consumerAriaLabel && visibleLabelText ? `${rest.id}-label` : undefined);
  const listboxAriaLabel = listboxLabelledBy
    ? undefined
    : consumerAriaLabel || inputProps?.placeholder || rest.placeholder || rest.hintText || undefined;
  const liveMessage = popupVisible
    ? loading
      ? loadingText
      : items.length === 0
        ? placeholderEmpty
        : ""
    : "";

  const groupedItems = React.useMemo(() => {
    if (!effectiveGrouped) return null;
    const map = new Map<string, SgAutocompleteItem[]>();
    items.forEach((item) => {
      const key = item.group ?? "";
      if (!map.has(key)) map.set(key, []);
      map.get(key)?.push(item);
    });
    return Array.from(map.entries()).map(([group, list]) => ({ group, list }));
  }, [effectiveGrouped, items]);

  // Carregando e vazio ficam fora do listbox (listbox so contem option/group) e sao
  // anunciados pela regiao aria-live persistente; o texto visual padrao fica aria-hidden
  // para o leitor de tela nao ler duas vezes. O renderEmpty do consumidor nao e escondido.
  const statusContent = () => {
    if (loading) {
      return <div aria-hidden="true" className="px-3 py-2 text-sm text-muted-foreground">{loadingText}</div>;
    }
    if (items.length === 0) {
      return renderEmpty ? renderEmpty(inputValue) : <div aria-hidden="true" className="px-3 py-2 text-sm text-muted-foreground">{placeholderEmpty}</div>;
    }
    return null;
  };

  const listContent = () => {
    if (loading || items.length === 0) return null;
    if (groupedItems) {
      return groupedItems.map(({ group, list }, groupIndex) => (
        <div
          key={group || "default"}
          role="group"
          aria-labelledby={`${rest.id}-group-${groupIndex}`}
          className="border-b border-border last:border-b-0"
        >
          <div id={`${rest.id}-group-${groupIndex}`} className="px-3 py-1 text-xs font-semibold text-muted-foreground">
            {renderGroupHeader ? renderGroupHeader(group) : group || " "}
          </div>
          {list.map((item, index) => {
            const flatIndex = items.indexOf(item);
            const isActive = flatIndex === activeIndex && item.enabled !== false;
            return (
              <div
                key={item.id}
                id={optionId(flatIndex)}
                role="option"
                aria-selected={isActive}
                aria-disabled={item.enabled === false ? true : undefined}
                data-sg-index={flatIndex}
                className={`group relative cursor-pointer px-3 py-2 text-sm ${isActive ? "bg-muted/60" : ""} ${(item.enabled === false) ? "opacity-50 cursor-not-allowed" : "hover:bg-muted/40"}`}
                onMouseEnter={() => { if (item.enabled !== false) setActiveIndex(flatIndex); }}
                onMouseDown={(event) => {
                  event.preventDefault();
                  ignoreBlurRef.current = true;
                }}
                onClick={() => selectItem(item)}
              >
                {renderItem ? renderItem(item, isActive) : item.label}
                {itemTooltip ? (
                  <div className="pointer-events-none absolute left-full top-1/2 z-20 ml-2 -translate-y-1/2 rounded border border-border bg-[rgb(var(--sg-surface,var(--sg-bg)))] px-2 py-1 text-xs text-[rgb(var(--sg-text,var(--sg-fg)))] shadow-md opacity-0 transition-opacity group-hover:opacity-100">
                    {itemTooltip(item)}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      ));
    }
    return items.map((item, index) => {
      const isActive = index === activeIndex && item.enabled !== false;
      return (
        <div
          key={item.id}
          id={optionId(index)}
          role="option"
          aria-selected={isActive}
          aria-disabled={item.enabled === false ? true : undefined}
          data-sg-index={index}
          className={`group relative cursor-pointer px-3 py-2 text-sm ${isActive ? "bg-muted/60" : ""} ${(item.enabled === false) ? "opacity-50 cursor-not-allowed" : "hover:bg-muted/40"}`}
          onMouseEnter={() => { if (item.enabled !== false) setActiveIndex(index); }}
          onMouseDown={(event) => {
            event.preventDefault();
            ignoreBlurRef.current = true;
          }}
          onClick={() => selectItem(item)}
        >
          {renderItem ? renderItem(item, isActive) : item.label}
          {itemTooltip ? (
            <div className="pointer-events-none absolute left-full top-1/2 z-20 ml-2 -translate-y-1/2 rounded border border-border bg-[rgb(var(--sg-surface,var(--sg-bg)))] px-2 py-1 text-xs text-[rgb(var(--sg-text,var(--sg-fg)))] shadow-md opacity-0 transition-opacity group-hover:opacity-100">
              {itemTooltip(item)}
            </div>
          ) : null}
        </div>
      );
    });
  };

  // No modo browse a lista abre inteira: destaca o item ja selecionado para o
  // usuario se situar dentro dela.
  React.useEffect(() => {
    if (!open || !browseModeRef.current || !selectedItem) return;
    const index = items.findIndex((item) => item.id === selectedItem.id);
    if (index >= 0 && items[index]?.enabled !== false) setActiveIndex(index);
  }, [items, open, selectedItem]);

  // Destaque pedido pelo teclado ao abrir (ver pendingHighlightRef). Fica depois do efeito
  // do modo browse para prevalecer sobre ele, e espera o fim do carregamento.
  React.useEffect(() => {
    if (!open) {
      pendingHighlightRef.current = null;
      return;
    }
    const pending = pendingHighlightRef.current;
    if (!pending || loading) return;
    pendingHighlightRef.current = null;
    if (pending === "none") {
      setActiveIndex(-1);
      return;
    }
    // Ordem exibida: no modo agrupado os itens aparecem por grupo, nao na ordem de `items`.
    const displayed = groupedItems ? groupedItems.flatMap(({ list }) => list) : items;
    const enabledIndexes = displayed.flatMap((item) => (item.enabled === false ? [] : [items.indexOf(item)]));
    const target = pending === "first" ? enabledIndexes[0] : enabledIndexes[enabledIndexes.length - 1];
    setActiveIndex(target ?? -1);
  }, [groupedItems, items, loading, open]);

  // Mantem o item ativo visivel (item destacado ao abrir e navegacao por teclado).
  React.useEffect(() => {
    if (!open || activeIndex < 0) return;
    const container = listRef.current;
    const node = container?.querySelector(`[data-sg-index="${activeIndex}"]`) as HTMLElement | null;
    if (!container || !node) return;
    const top = node.offsetTop - container.offsetTop;
    const bottom = top + node.offsetHeight;
    if (top < container.scrollTop) {
      container.scrollTop = top;
    } else if (bottom > container.scrollTop + container.clientHeight) {
      container.scrollTop = bottom - container.clientHeight;
    }
  }, [activeIndex, items, open]);

  React.useEffect(() => {
    if (!open) return;

    const handleOutside = (event: MouseEvent) => {
      if (wrapperRef.current?.contains(event.target as Node)) return;
      if (dropdownRef.current?.contains(event.target as Node)) return;
      if (!allowCustomValue && inputValue !== lastSelected) {
        if (lastSelected) {
          setInputValue(lastSelected);
          setInternalError(null);
          emitChange(lastSelected);
        } else {
          setInputValue("");
          setSelectedItem(null);
          setInternalError(
            props.required
              ? props.requiredMessage ?? t(i18n, "components.inputs.required")
              : null
          );
          emitChange("");
        }
      }
      browseModeRef.current = false;
      setOpen(false);
      onOpenChange?.(false);
    };

    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [allowCustomValue, emitChange, inputValue, lastSelected, onOpenChange, open]);

  React.useEffect(() => {
    if (!open) return;

    syncDropdownPosition();

    const handleLayoutChange = () => {
      syncDropdownPosition();
    };

    window.addEventListener("resize", handleLayoutChange);
    window.addEventListener("scroll", handleLayoutChange, true);

    return () => {
      window.removeEventListener("resize", handleLayoutChange);
      window.removeEventListener("scroll", handleLayoutChange, true);
    };
  }, [open, syncDropdownPosition]);

  return (
    <div className="relative" ref={wrapperRef}>
      <SgInputText
        {...rest}
        error={resolveFieldError(rest.error, internalError ?? undefined)}
        enabled={enabled}
        readOnly={readOnly}
        borderRadius={borderRadius}
        iconButtons={mergedIconButtons}
        inputProps={{
          ...inputPropsNoDefault,
          ref: inputRef,
          autoComplete: "off",
          autoCorrect: "off",
          autoCapitalize: "off",
          spellCheck: false,
          role: "combobox",
          "aria-expanded": popupVisible,
          "aria-controls": popupVisible ? listboxId : undefined,
          "aria-autocomplete": "list",
          "aria-activedescendant": activeOptionId,
          value: inputValue,
          style: renderValue && selectedItem && !open
            ? {
              ...(inputProps?.style ?? {}),
              color: "transparent",
              textShadow: "none"
            }
            : inputProps?.style,
          onChange: (event) => handleInputChange(event.currentTarget.value),
          onBlur: (event) => {
            inputProps?.onBlur?.(event);
            handleBlur(event);
          },
          onFocus: (event) => {
            inputProps?.onFocus?.(event);
            handleFocus();
          },
          onKeyDown: (event) => {
            inputProps?.onKeyDown?.(event);
            handleKeyDown(event);
          }
        }}
      />
      {renderValue && selectedItem && !open ? (
        <div className="pointer-events-none absolute inset-y-0 left-3 right-10 z-10 flex items-center overflow-hidden">
          {renderValue(selectedItem)}
        </div>
      ) : null}
      <span className="sr-only" role="status" aria-live="polite">
        {liveMessage}
      </span>
      {popupVisible
        ? createPortal(
          <div
            ref={dropdownRef}
            className="z-[1100] overflow-hidden rounded-md border border-border bg-[rgb(var(--sg-surface,var(--sg-bg)))] text-[rgb(var(--sg-text,var(--sg-fg)))] shadow-lg"
            style={dropdownStyle}
          >
            <div ref={listRef} className="max-h-64 overflow-auto">
              {statusContent()}
              <div id={listboxId} role="listbox" aria-labelledby={listboxLabelledBy} aria-label={listboxAriaLabel}>
                {listContent()}
              </div>
            </div>
            {renderFooter ? (
              <div className="border-t border-border bg-[rgb(var(--sg-surface,var(--sg-bg)))] px-3 py-2">
                {renderFooter(inputValue, items.length > 0)}
              </div>
            ) : null}
          </div>,
          document.body
        )
        : null}
    </div>
  );
}

