"use client";

import React from "react";
import { createPortal } from "react-dom";
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronFirst,
  ChevronLast,
  ChevronLeft,
  ChevronRight,
  ChevronsUpDown,
  GripVertical,
  MoreHorizontal,
  SlidersHorizontal
} from "lucide-react";
import { SgButton } from "../buttons/SgButton";
import { useHasSgEnvironmentProvider, useSgPersistence } from "../environment/SgEnvironmentProvider";
import { SgGroupBox, type SgGroupBoxProps } from "../layout/SgGroupBox";
import { t, useComponentsI18n } from "../i18n";
import { useSgContainerWidth } from "./useSgContainerWidth";

export type SgDatatableRow = Record<string, unknown>;

export type SgDatatableSortOrder = 1 | -1 | 0;
export type SgDatatableSelectionMode = "single" | "multiple";
export type SgDatatableFilterMatchMode = "contains" | "startsWith" | "endsWith" | "equals";

export type SgDatatableSortEvent = {
  sortField: string | null;
  sortOrder: SgDatatableSortOrder;
};

export type SgDatatablePageEvent = {
  first: number;
  rows: number;
  page: number;
  pageCount: number;
  totalRecords: number;
};

export type SgDatatableFilterEvent = {
  filters: Record<string, string>;
  globalFilter: string;
};

export type SgDatatableColumnAlign = "left" | "center" | "right";

/** Comportamento em tela estreita: `scroll` (padrao) rola a tabela na horizontal; `cards` mostra cada linha como cartao. */
export type SgDatatableMobileMode = "scroll" | "cards";

/** Largura (px) do container abaixo da qual o modo `cards` entra. Igual ao corte do Flutter. */
export const SG_DATATABLE_MOBILE_BREAKPOINT = 600;

export type SgDatatableCellMeta<T extends SgDatatableRow> = {
  rowIndex: number;
  field: string | undefined;
  value: unknown;
  rowData: T;
};

export type SgDatatableColumn<T extends SgDatatableRow = SgDatatableRow> = {
  columnId?: string;
  field?: string;
  header: React.ReactNode;
  body?: (rowData: T, meta: SgDatatableCellMeta<T>) => React.ReactNode;
  footer?: React.ReactNode | ((rows: T[]) => React.ReactNode);
  sortable?: boolean;
  sortField?: string;
  sortFunction?: (rowA: T, rowB: T) => number;
  filter?: boolean;
  filterField?: string;
  filterPlaceholder?: string;
  filterMatchMode?: SgDatatableFilterMatchMode;
  excludeGlobalFilter?: boolean;
  align?: SgDatatableColumnAlign;
  width?: number | string;
  minWidth?: number | string;
  hidden?: boolean;
  hideable?: boolean;
  reorderable?: boolean;
  /** No modo cartões, não mostra esta coluna no cartão (continua na tabela). */
  cardHidden?: boolean;
  /** No modo cartões, o valor desta coluna vira o título do cartão (sem rótulo). Só a primeira marcada vale. */
  cardTitle?: boolean;
  className?: string;
  headerClassName?: string;
  bodyClassName?: string | ((rowData: T, rowIndex: number) => string | undefined);
};

export type SgDatatableSelection<T extends SgDatatableRow> = T | T[] | null;

export type SgDatatableRef<T extends SgDatatableRow = SgDatatableRow> = {
  getProcessedRows: () => T[];
  getPagedRows: () => T[];
  clearFilters: () => void;
  clearSelection: () => void;
  resetSort: () => void;
  resetPage: () => void;
  goToPage: (page: number) => void;
};

export type SgDatatableProps<T extends SgDatatableRow = SgDatatableRow> = {
  id?: string;
  title?: string;
  value: T[];
  columns: SgDatatableColumn<T>[];
  dataKey?: string;
  lazy?: boolean;
  totalRecords?: number;
  paginator?: boolean;
  rows?: number;
  first?: number;
  rowsPerPageOptions?: number[];
  onPage?: (event: SgDatatablePageEvent) => void;
  sortField?: string | null;
  sortOrder?: SgDatatableSortOrder;
  onSort?: (event: SgDatatableSortEvent) => void;
  removableSort?: boolean;
  selectionMode?: SgDatatableSelectionMode;
  selection?: SgDatatableSelection<T>;
  onSelectionChange?: (selection: SgDatatableSelection<T>) => void;
  showGlobalFilter?: boolean;
  globalFilter?: string;
  globalFilterPlaceholder?: string;
  onGlobalFilterChange?: (value: string) => void;
  showColumnFilters?: boolean;
  filters?: Record<string, string>;
  onFilter?: (event: SgDatatableFilterEvent) => void;
  showClearFiltersButton?: boolean;
  stripedRows?: boolean;
  showGridlines?: boolean;
  hoverableRows?: boolean;
  loading?: boolean;
  emptyMessage?: string;
  className?: string;
  style?: React.CSSProperties;
  tableClassName?: string;
  rowClassName?: string | ((rowData: T, rowIndex: number) => string | undefined);
  groupBoxProps?: Omit<Partial<SgGroupBoxProps>, "children" | "title"> & { title?: string };
  showColumnManager?: boolean;
  /**
   * Habilita a tabela (padrão `true`). Com `false` as ações que mudam estado ficam bloqueadas:
   * ordenação, seleção de linhas, filtros (global e por coluna), limpar filtros e o gerenciador de
   * colunas. A leitura continua: paginação, rolagem e carga de mais linhas seguem funcionando.
   * O componente fica com aparência de desabilitado e `aria-disabled`.
   */
  enabled?: boolean;
  /**
   * Nome acessível (aria-label) da lista de cartões selecionáveis (`role=listbox`, só com `selectionMode` e em cartões).
   * Omitido: usa o título da tabela (`title`/`groupBoxProps.title`); sem título, a lista fica sem nome.
   */
  ariaLabel?: string;
  columnManagerLabel?: string;
  columnManagerMaxHeight?: number | string;
  /** Omitido (padrão): automático - cartões quando o container fica abaixo de SG_DATATABLE_MOBILE_BREAKPOINT (600 px), tabela acima. `cards` força cartões e `scroll` força a tabela (rolagem horizontal) em qualquer largura. */
  mobileMode?: SgDatatableMobileMode;
  /**
   * Rolagem infinita (P137): sem paginador, ao chegar perto do fim avança a página do `rows` existente.
   * Padrão: ligada quando a lista é exibida como cartoes (abaixo de 600 px no modo automatico) e desligada na tabela.
   * Exige `paginator` (é o `rows` que define o tamanho de cada página). Com `lazy`, o pai acrescenta a próxima página a `value`.
   */
  infiniteScroll?: boolean;
  /** Chamado (além de `onPage`) quando a rolagem infinita pede a próxima página. */
  onLoadMore?: (event: SgDatatablePageEvent) => void;
};

function cn(...parts: Array<string | undefined | null | false>) {
  return parts.filter(Boolean).join(" ");
}

function toCssSize(value?: number | string) {
  if (value === undefined || value === null) return undefined;
  return typeof value === "number" ? `${value}px` : value;
}

function normalizeFilters(filters: Record<string, string> | undefined): Record<string, string> {
  if (!filters) return {};
  return Object.entries(filters).reduce<Record<string, string>>((acc, [field, value]) => {
    const text = String(value ?? "").trim();
    if (!text) return acc;
    acc[field] = text;
    return acc;
  }, {});
}

function getFieldValue(row: SgDatatableRow, field: string | undefined): unknown {
  if (!field) return undefined;
  if (!field.includes(".")) return row[field];

  const chunks = field.split(".");
  let current: unknown = row;
  for (const chunk of chunks) {
    if (current === null || current === undefined) return undefined;
    if (typeof current !== "object") return undefined;
    current = (current as Record<string, unknown>)[chunk];
  }
  return current;
}

function normalizeText(value: unknown) {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value.toLowerCase();
  if (typeof value === "number" || typeof value === "bigint") return String(value);
  if (typeof value === "boolean") return value ? "true" : "false";
  if (value instanceof Date) return value.toISOString().toLowerCase();
  return String(value).toLowerCase();
}

function matchesFilter(value: unknown, query: string, mode: SgDatatableFilterMatchMode): boolean {
  const search = query.trim().toLowerCase();
  if (!search) return true;

  const source = normalizeText(value);
  if (mode === "startsWith") return source.startsWith(search);
  if (mode === "endsWith") return source.endsWith(search);
  if (mode === "equals") return source === search;
  return source.includes(search);
}

function compareValues(a: unknown, b: unknown): number {
  if (a === b) return 0;
  if (a === null || a === undefined) return -1;
  if (b === null || b === undefined) return 1;

  if (typeof a === "number" && typeof b === "number") return a - b;
  if (a instanceof Date && b instanceof Date) return a.getTime() - b.getTime();

  return String(a).localeCompare(String(b), undefined, {
    sensitivity: "base",
    numeric: true
  });
}

function resolveMessage(translated: string, key: string, fallback: string) {
  return translated === key ? fallback : translated;
}

type SgDatatablePageToken =
  | { type: "page"; page: number }
  | { type: "ellipsis"; target: number; direction: "backward" | "forward" };

function pageRange(start: number, end: number): SgDatatablePageToken[] {
  const tokens: SgDatatablePageToken[] = [];
  for (let page = start; page <= end; page += 1) {
    tokens.push({ type: "page", page });
  }
  return tokens;
}

// Builds a paginator sequence with the first and last pages always anchored and
// clickable ellipsis tokens filling the gaps. `maxButtons` is the target number
// of numeric slots (responsive: e.g. 15/10/5); ellipsis clicks jump a whole
// window instead of a single page.
function buildPageTokens(
  currentPage: number,
  pageCount: number,
  maxButtons: number
): SgDatatablePageToken[] {
  if (pageCount <= 0) return [];

  const totalSlots = Math.max(5, maxButtons);
  if (pageCount <= totalSlots) return pageRange(1, pageCount);

  const boundaryCount = 1;
  const siblingCount = Math.max(1, Math.floor((totalSlots - 5) / 2));

  const firstAnchor = boundaryCount; // page 1
  const lastAnchor = pageCount - boundaryCount + 1; // last page

  const siblingsStart = Math.max(
    Math.min(currentPage - siblingCount, pageCount - boundaryCount - siblingCount * 2 - 1),
    boundaryCount + 2
  );
  const siblingsEnd = Math.min(
    Math.max(currentPage + siblingCount, boundaryCount + siblingCount * 2 + 2),
    lastAnchor - 2
  );

  const tokens: SgDatatablePageToken[] = pageRange(1, firstAnchor);

  if (siblingsStart > boundaryCount + 2) {
    tokens.push({
      type: "ellipsis",
      direction: "backward",
      target: Math.max(firstAnchor + 1, siblingsStart - 1)
    });
  } else if (boundaryCount + 1 < lastAnchor) {
    tokens.push({ type: "page", page: boundaryCount + 1 });
  }

  tokens.push(...pageRange(siblingsStart, siblingsEnd));

  if (siblingsEnd < lastAnchor - 2) {
    tokens.push({
      type: "ellipsis",
      direction: "forward",
      target: Math.min(lastAnchor - 1, siblingsEnd + 1)
    });
  } else if (lastAnchor - 1 > firstAnchor) {
    tokens.push({ type: "page", page: lastAnchor - 1 });
  }

  tokens.push(...pageRange(lastAnchor, pageCount));

  return tokens;
}

function resolveMaxPageButtons(width: number): number {
  if (width >= 1024) return 15;
  if (width >= 640) return 10;
  return 5;
}

function getRowIdentity<T extends SgDatatableRow>(rowData: T, dataKey: string | undefined): unknown {
  if (!dataKey) return rowData;
  return getFieldValue(rowData, dataKey);
}

function rowsAreEqual<T extends SgDatatableRow>(
  rowA: T,
  rowB: T,
  dataKey: string | undefined
): boolean {
  if (!dataKey) return rowA === rowB;
  return getRowIdentity(rowA, dataKey) === getRowIdentity(rowB, dataKey);
}

function getColumnKey<T extends SgDatatableRow>(column: SgDatatableColumn<T>, index: number): string {
  if (column.columnId?.trim()) return `columnId:${column.columnId.trim()}`;
  if (column.field?.trim()) return `field:${column.field.trim()}`;
  return `index:${index}`;
}

type SgDatatablePersistedColumnsState = {
  version: 1;
  columnOrder: string[];
  hiddenColumnsMap: Record<string, boolean>;
};

function buildDatatableColumnsPersistenceKey(id: string | undefined) {
  const normalizedId = id?.trim();
  if (!normalizedId) return null;
  return `datatable:${normalizedId}:columns`;
}

function isPersistedColumnsState(value: unknown): value is SgDatatablePersistedColumnsState {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<SgDatatablePersistedColumnsState>;
  return (
    candidate.version === 1 &&
    Array.isArray(candidate.columnOrder) &&
    candidate.hiddenColumnsMap !== null &&
    typeof candidate.hiddenColumnsMap === "object"
  );
}

function sameStringList(a: string[], b: string[]): boolean {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  for (let index = 0; index < a.length; index += 1) {
    if (a[index] !== b[index]) return false;
  }
  return true;
}

function sameBooleanMap(a: Record<string, boolean>, b: Record<string, boolean>): boolean {
  if (a === b) return true;
  const keysA = Object.keys(a);
  if (keysA.length !== Object.keys(b).length) return false;
  for (const key of keysA) {
    if (a[key] !== b[key]) return false;
  }
  return true;
}

function moveItem<T>(list: T[], fromIndex: number, toIndex: number): T[] {
  if (fromIndex === toIndex) return list;
  if (fromIndex < 0 || fromIndex >= list.length) return list;
  if (toIndex < 0 || toIndex >= list.length) return list;

  const next = [...list];
  const item = next[fromIndex];
  if (item === undefined) return list;
  next.splice(fromIndex, 1);
  next.splice(toIndex, 0, item);
  return next;
}

function resolveAlignmentClass(align: SgDatatableColumnAlign | undefined): string {
  if (align === "center") return "text-center";
  if (align === "right") return "text-right";
  return "text-left";
}

function SgDatatableBase<T extends SgDatatableRow>(
  props: SgDatatableProps<T>,
  imperativeRef?: React.ForwardedRef<SgDatatableRef<T>>
) {
  const i18n = useComponentsI18n();
  const hasEnvironmentProvider = useHasSgEnvironmentProvider();
  const persistence = useSgPersistence();
  const {
    id,
    title,
    ariaLabel,
    value,
    columns,
    dataKey,
    lazy = false,
    totalRecords: controlledTotalRecords,
    paginator = false,
    rows = 10,
    first,
    rowsPerPageOptions,
    onPage,
    infiniteScroll,
    onLoadMore,
    sortField,
    sortOrder,
    onSort,
    removableSort = true,
    enabled = true,
    selectionMode,
    selection,
    onSelectionChange,
    showGlobalFilter = false,
    globalFilter,
    globalFilterPlaceholder,
    onGlobalFilterChange,
    showColumnFilters = false,
    filters,
    onFilter,
    showClearFiltersButton = false,
    stripedRows = false,
    showGridlines = false,
    hoverableRows = true,
    loading = false,
    emptyMessage,
    className = "",
    style,
    tableClassName = "",
    rowClassName,
    groupBoxProps = {},
    showColumnManager = true,
    columnManagerLabel,
    columnManagerMaxHeight = 320,
    mobileMode
  } = props;

  const isFirstControlled = first !== undefined;
  const isSortFieldControlled = sortField !== undefined;
  const isSortOrderControlled = sortOrder !== undefined;
  const isSelectionControlled = selection !== undefined;
  const isGlobalFilterControlled = globalFilter !== undefined;
  const isFiltersControlled = filters !== undefined;

  const [internalFirst, setInternalFirst] = React.useState<number>(Math.max(0, first ?? 0));
  const [internalRows, setInternalRows] = React.useState<number>(Math.max(1, rows));
  const [internalSortField, setInternalSortField] = React.useState<string | null>(sortField ?? null);
  const [internalSortOrder, setInternalSortOrder] = React.useState<SgDatatableSortOrder>(sortOrder ?? 0);
  const [internalSelection, setInternalSelection] = React.useState<SgDatatableSelection<T>>(null);
  const [internalGlobalFilter, setInternalGlobalFilter] = React.useState<string>(globalFilter ?? "");
  const [internalFilters, setInternalFilters] = React.useState<Record<string, string>>(() => normalizeFilters(filters));

  const rootRef = React.useRef<HTMLDivElement | null>(null);
  const containerWidth = useSgContainerWidth(rootRef, mobileMode === undefined);
  const cardsActive =
    mobileMode === "cards" ||
    (mobileMode === undefined && containerWidth !== null && containerWidth < SG_DATATABLE_MOBILE_BREAKPOINT);
  const infiniteActive = paginator && (infiniteScroll ?? cardsActive);
  const [isCardFiltersOpen, setIsCardFiltersOpen] = React.useState(false);

  const columnManagerRef = React.useRef<HTMLDivElement | null>(null);
  const columnManagerButtonRef = React.useRef<HTMLButtonElement | null>(null);
  const columnManagerPanelRef = React.useRef<HTMLDivElement | null>(null);
  const [isColumnManagerOpen, setIsColumnManagerOpen] = React.useState(false);
  const [draggingColumnKey, setDraggingColumnKey] = React.useState<string | null>(null);
  const [columnManagerPosition, setColumnManagerPosition] = React.useState<{ top: number; left: number } | null>(null);

  const columnDescriptors = React.useMemo(
    () =>
      columns.map((column, index) => ({
        key: getColumnKey(column, index),
        column,
        originalIndex: index
      })),
    [columns]
  );

  const [columnOrder, setColumnOrder] = React.useState<string[]>(() =>
    columnDescriptors.map((item) => item.key)
  );

  const [hiddenColumnsMap, setHiddenColumnsMap] = React.useState<Record<string, boolean>>(() =>
    columnDescriptors.reduce<Record<string, boolean>>((acc, item) => {
      acc[item.key] = Boolean(item.column.hidden);
      return acc;
    }, {})
  );
  const [columnsStateHydrated, setColumnsStateHydrated] = React.useState(false);
  const columnsPersistenceKey = React.useMemo(() => buildDatatableColumnsPersistenceKey(id), [id]);

  // A hidratacao so' precisa reagir a QUAIS colunas existem, nao a uma nova
  // identidade do array. A assinatura mantem o efeito estavel enquanto o conjunto
  // de colunas for o mesmo; o conteudo corrente sai do ref.
  const columnKeysSignature = React.useMemo(
    () => columnDescriptors.map((item) => item.key).join(" "),
    [columnDescriptors]
  );
  const columnDescriptorsRef = React.useRef(columnDescriptors);
  columnDescriptorsRef.current = columnDescriptors;

  React.useEffect(() => {
    if (!isFirstControlled) return;
    setInternalFirst(Math.max(0, first ?? 0));
  }, [isFirstControlled, first]);

  React.useEffect(() => {
    setInternalRows(Math.max(1, rows));
  }, [rows]);

  React.useEffect(() => {
    if (!isSortFieldControlled) return;
    setInternalSortField(sortField ?? null);
  }, [isSortFieldControlled, sortField]);

  React.useEffect(() => {
    if (!isSortOrderControlled) return;
    setInternalSortOrder(sortOrder ?? 0);
  }, [isSortOrderControlled, sortOrder]);

  React.useEffect(() => {
    if (!isSelectionControlled) return;
    setInternalSelection(selection ?? null);
  }, [isSelectionControlled, selection]);

  React.useEffect(() => {
    if (!isGlobalFilterControlled) return;
    setInternalGlobalFilter(globalFilter ?? "");
  }, [isGlobalFilterControlled, globalFilter]);

  React.useEffect(() => {
    if (!isFiltersControlled) return;
    setInternalFilters(normalizeFilters(filters));
  }, [isFiltersControlled, filters]);

  // Consumidores costumam declarar `columns` como literal, entao `columnDescriptors`
  // ganha identidade nova a cada render do pai e este efeito re-executa. Devolver
  // `prev` quando o conteudo nao mudou evita um commit extra por render — e, em
  // cascata, a releitura e a regravacao do layout de colunas na persistencia.
  React.useEffect(() => {
    const availableKeys = columnDescriptors.map((item) => item.key);

    setColumnOrder((prev) => {
      const kept = prev.filter((key) => availableKeys.includes(key));
      const missing = availableKeys.filter((key) => !kept.includes(key));
      const next = [...kept, ...missing];
      return sameStringList(prev, next) ? prev : next;
    });

    setHiddenColumnsMap((prev) => {
      const next: Record<string, boolean> = {};
      for (const item of columnDescriptors) {
        next[item.key] = prev[item.key] ?? Boolean(item.column.hidden);
      }
      return sameBooleanMap(prev, next) ? prev : next;
    });
  }, [columnDescriptors]);

  React.useEffect(() => {
    if (!hasEnvironmentProvider || !columnsPersistenceKey) {
      setColumnsStateHydrated(true);
      return;
    }

    let alive = true;
    setColumnsStateHydrated(false);

    void (async () => {
      try {
        const loaded = await persistence.load(columnsPersistenceKey);
        if (!alive) return;
        if (isPersistedColumnsState(loaded)) {
          const descriptors = columnDescriptorsRef.current;
          const availableKeys = descriptors.map((item) => item.key);
          const persistedOrder = loaded.columnOrder.filter((key) => availableKeys.includes(key));
          const missingKeys = availableKeys.filter((key) => !persistedOrder.includes(key));

          const restoredOrder = [...persistedOrder, ...missingKeys];
          setColumnOrder((prev) => (sameStringList(prev, restoredOrder) ? prev : restoredOrder));
          setHiddenColumnsMap((prev) => {
            const next: Record<string, boolean> = {};
            for (const item of descriptors) {
              next[item.key] = loaded.hiddenColumnsMap[item.key] ?? Boolean(item.column.hidden);
            }
            return sameBooleanMap(prev, next) ? prev : next;
          });
        }
      } catch {
        // ignore persistence errors and keep current in-memory state
      } finally {
        if (alive) setColumnsStateHydrated(true);
      }
    })();

    return () => {
      alive = false;
    };
  }, [hasEnvironmentProvider, columnsPersistenceKey, persistence.load, columnKeysSignature]);

  React.useEffect(() => {
    if (!hasEnvironmentProvider || !columnsPersistenceKey || !columnsStateHydrated) return;

    void persistence.save(columnsPersistenceKey, {
      version: 1,
      columnOrder,
      hiddenColumnsMap
    } satisfies SgDatatablePersistedColumnsState);
  }, [
    hasEnvironmentProvider,
    columnsPersistenceKey,
    columnsStateHydrated,
    persistence.save,
    columnOrder,
    hiddenColumnsMap
  ]);

  React.useEffect(() => {
    if (!isColumnManagerOpen) return;

    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (columnManagerRef.current?.contains(target)) return;
      if (columnManagerPanelRef.current?.contains(target)) return;
      setIsColumnManagerOpen(false);
    };

    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, [isColumnManagerOpen]);

  const updateColumnManagerPosition = React.useCallback(() => {
    const button = columnManagerButtonRef.current;
    if (!button) return;

    const rect = button.getBoundingClientRect();
    const panelWidth = 300;
    const viewportPadding = 12;
    const left = Math.min(
      Math.max(rect.left, viewportPadding),
      Math.max(viewportPadding, window.innerWidth - panelWidth - viewportPadding)
    );

    setColumnManagerPosition({
      top: rect.bottom + 8,
      left
    });
  }, []);

  React.useLayoutEffect(() => {
    if (!isColumnManagerOpen) return;

    updateColumnManagerPosition();
    const raf = window.requestAnimationFrame(updateColumnManagerPosition);
    return () => window.cancelAnimationFrame(raf);
  }, [isColumnManagerOpen, updateColumnManagerPosition]);

  React.useEffect(() => {
    if (!isColumnManagerOpen) return;

    const handleViewportChange = () => updateColumnManagerPosition();
    const useCapture = true;
    window.addEventListener("resize", handleViewportChange);
    window.addEventListener("scroll", handleViewportChange, useCapture);

    return () => {
      window.removeEventListener("resize", handleViewportChange);
      window.removeEventListener("scroll", handleViewportChange, useCapture);
    };
  }, [isColumnManagerOpen, updateColumnManagerPosition]);

  const orderedColumns = React.useMemo(() => {
    const map = new Map(columnDescriptors.map((item) => [item.key, item] as const));
    return columnOrder
      .map((key) => map.get(key))
      .filter((item): item is (typeof columnDescriptors)[number] => Boolean(item));
  }, [columnDescriptors, columnOrder]);

  const visibleColumns = React.useMemo(
    () => orderedColumns.filter((item) => !hiddenColumnsMap[item.key]).map((item) => item.column),
    [orderedColumns, hiddenColumnsMap]
  );

  const visibleColumnCount = React.useMemo(
    () => orderedColumns.filter((item) => !hiddenColumnsMap[item.key]).length,
    [orderedColumns, hiddenColumnsMap]
  );

  const currentFirst = isFirstControlled ? Math.max(0, first ?? 0) : internalFirst;
  const currentRows = Math.max(1, internalRows);
  const currentSortField = isSortFieldControlled ? sortField ?? null : internalSortField;
  const currentSortOrder = isSortOrderControlled ? sortOrder ?? 0 : internalSortOrder;
  const currentSelection = isSelectionControlled ? selection ?? null : internalSelection;
  const currentGlobalFilter = isGlobalFilterControlled ? globalFilter ?? "" : internalGlobalFilter;
  const currentFilters = isFiltersControlled ? normalizeFilters(filters) : internalFilters;

  const globalFilterColumns = React.useMemo(
    () =>
      visibleColumns.filter((column) => column.field && !column.excludeGlobalFilter) as Array<
        SgDatatableColumn<T> & { field: string }
      >,
    [visibleColumns]
  );

  const filteredRows = React.useMemo(() => {
    if (lazy) return value;

    return value.filter((rowData) => {
      const matchesGlobal = !currentGlobalFilter.trim()
        ? true
        : globalFilterColumns.some((column) => {
            const columnField = column.filterField ?? column.field;
            return matchesFilter(getFieldValue(rowData, columnField), currentGlobalFilter, "contains");
          });

      if (!matchesGlobal) return false;

      const columnFilterEntries = Object.entries(currentFilters);
      if (columnFilterEntries.length === 0) return true;

      for (const [field, query] of columnFilterEntries) {
        const column = visibleColumns.find((item) => (item.filterField ?? item.field) === field);
        if (!column) continue;
        const matchMode = column.filterMatchMode ?? "contains";
        const fieldValue = getFieldValue(rowData, field);
        if (!matchesFilter(fieldValue, query, matchMode)) return false;
      }

      return true;
    });
  }, [lazy, value, currentGlobalFilter, currentFilters, globalFilterColumns, visibleColumns]);

  const sortedRows = React.useMemo(() => {
    if (lazy) return filteredRows;
    if (!currentSortField || currentSortOrder === 0) return filteredRows;

    const sortColumn = visibleColumns.find(
      (column) => (column.sortField ?? column.field) === currentSortField
    );

    const direction = currentSortOrder === -1 ? -1 : 1;
    return [...filteredRows].sort((rowA, rowB) => {
      if (sortColumn?.sortFunction) {
        return sortColumn.sortFunction(rowA, rowB) * direction;
      }

      const sortFieldName = sortColumn?.sortField ?? sortColumn?.field ?? currentSortField;
      const aValue = getFieldValue(rowA, sortFieldName);
      const bValue = getFieldValue(rowB, sortFieldName);
      return compareValues(aValue, bValue) * direction;
    });
  }, [lazy, currentSortField, currentSortOrder, filteredRows, visibleColumns]);

  const resolvedTotalRecords = lazy ? Math.max(0, controlledTotalRecords ?? value.length) : sortedRows.length;
  const pageCount = Math.max(1, Math.ceil(Math.max(resolvedTotalRecords, 1) / currentRows));
  const maxFirst = Math.max(0, (pageCount - 1) * currentRows);
  const safeFirst = Math.min(currentFirst, maxFirst);

  const [loadedPages, setLoadedPages] = React.useState(1);
  const pagedRows = React.useMemo(() => {
    if (!paginator) return sortedRows;
    if (lazy) return sortedRows;
    if (infiniteActive) return sortedRows.slice(0, loadedPages * currentRows);
    return sortedRows.slice(safeFirst, safeFirst + currentRows);
  }, [paginator, lazy, infiniteActive, loadedPages, sortedRows, safeFirst, currentRows]);
  const infiniteHasMore = infiniteActive && (lazy ? value.length < resolvedTotalRecords : sortedRows.length > loadedPages * currentRows);
  // Ordenar/filtrar/mudar o tamanho da pagina recomeca a rolagem infinita na primeira pagina.
  const infiniteResetKey = JSON.stringify([currentSortField, currentSortOrder, currentGlobalFilter, currentFilters, currentRows]);
  React.useEffect(() => {
    setLoadedPages(1);
  }, [infiniteResetKey]);

  const currentPage = Math.floor(safeFirst / currentRows) + 1;

  const paginatorRef = React.useRef<HTMLDivElement | null>(null);
  const [maxPageButtons, setMaxPageButtons] = React.useState(5);

  React.useEffect(() => {
    if (!paginator) return;
    const element = paginatorRef.current;
    if (!element || typeof ResizeObserver === "undefined") return;

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const next = resolveMaxPageButtons(entry.contentRect.width);
        setMaxPageButtons((prev) => (prev === next ? prev : next));
      }
    });

    observer.observe(element);
    return () => observer.disconnect();
  }, [paginator]);

  const pageTokens = React.useMemo(
    () => buildPageTokens(currentPage, pageCount, maxPageButtons),
    [currentPage, pageCount, maxPageButtons]
  );

  // `resolvedTotalRecords` and `onPage` change on every parent render (new fetch
  // result / inline callback). Read them through refs so `commitPage` stays
  // stable; otherwise the reconciliation effect below re-runs in a loop and
  // React throws "Maximum update depth exceeded" (notably when changing
  // rows-per-page while `first` is controlled).
  const resolvedTotalRecordsRef = React.useRef(resolvedTotalRecords);
  resolvedTotalRecordsRef.current = resolvedTotalRecords;
  const onPageRef = React.useRef(onPage);
  onPageRef.current = onPage;

  const commitPage = React.useCallback(
    (nextFirst: number, nextRows: number) => {
      const normalizedRows = Math.max(1, nextRows);
      const normalizedFirst = Math.max(0, nextFirst);
      if (!isFirstControlled) setInternalFirst(normalizedFirst);
      setInternalRows(normalizedRows);

      const total = resolvedTotalRecordsRef.current;
      const nextPageCount = Math.max(1, Math.ceil(Math.max(total, 1) / normalizedRows));
      const page = Math.floor(normalizedFirst / normalizedRows) + 1;
      onPageRef.current?.({
        first: normalizedFirst,
        rows: normalizedRows,
        page,
        pageCount: nextPageCount,
        totalRecords: total
      });
    },
    [isFirstControlled]
  );

  // When the current page falls out of range (e.g. rows-per-page grew and the
  // old offset no longer exists), clamp back into range. Guard against firing
  // for the same offset twice in a row so a controlled parent that lags one
  // render behind cannot drive an update loop.
  const lastReconciledFirstRef = React.useRef<number | null>(null);
  React.useEffect(() => {
    if (safeFirst === currentFirst) {
      lastReconciledFirstRef.current = null;
      return;
    }
    if (lastReconciledFirstRef.current === safeFirst) return;
    lastReconciledFirstRef.current = safeFirst;
    commitPage(safeFirst, currentRows);
  }, [safeFirst, currentFirst, commitPage, currentRows]);

  const sentinelRef = React.useRef<HTMLDivElement | null>(null);
  const onLoadMoreRef = React.useRef(onLoadMore);
  onLoadMoreRef.current = onLoadMore;
  const requestedLengthRef = React.useRef(-1);
  const loadMore = React.useCallback(() => {
    if (!infiniteHasMore || loading) return;
    const total = resolvedTotalRecordsRef.current;
    const pageCountNow = Math.max(1, Math.ceil(Math.max(total, 1) / currentRows));
    let nextFirst: number;
    if (lazy) {
      if (requestedLengthRef.current === value.length) return;
      requestedLengthRef.current = value.length;
      nextFirst = value.length;
    } else {
      nextFirst = loadedPages * currentRows;
      setLoadedPages(loadedPages + 1);
    }
    const event: SgDatatablePageEvent = {
      first: nextFirst,
      rows: currentRows,
      page: Math.floor(nextFirst / currentRows) + 1,
      pageCount: pageCountNow,
      totalRecords: total
    };
    onPageRef.current?.(event);
    onLoadMoreRef.current?.(event);
  }, [infiniteHasMore, loading, lazy, value.length, loadedPages, currentRows]);
  React.useEffect(() => {
    if (!infiniteHasMore) return;
    const element = sentinelRef.current;
    if (!element || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) loadMore();
      },
      { rootMargin: "200px" }
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [infiniteHasMore, loadMore, pagedRows.length]);

  const commitSort = React.useCallback(
    (nextSortField: string | null, nextSortOrder: SgDatatableSortOrder) => {
      if (!enabled) return;
      if (!isSortFieldControlled) setInternalSortField(nextSortField);
      if (!isSortOrderControlled) setInternalSortOrder(nextSortOrder);
      onSort?.({ sortField: nextSortField, sortOrder: nextSortOrder });
    },
    [enabled, isSortFieldControlled, isSortOrderControlled, onSort]
  );

  const commitSelection = React.useCallback(
    (nextSelection: SgDatatableSelection<T>) => {
      if (!enabled) return;
      if (!isSelectionControlled) setInternalSelection(nextSelection);
      onSelectionChange?.(nextSelection);
    },
    [enabled, isSelectionControlled, onSelectionChange]
  );

  const commitFilters = React.useCallback(
    (nextFilters: Record<string, string>, nextGlobalFilter: string) => {
      if (!enabled) return;
      if (!isFiltersControlled) setInternalFilters(nextFilters);
      if (!isGlobalFilterControlled) setInternalGlobalFilter(nextGlobalFilter);
      onGlobalFilterChange?.(nextGlobalFilter);
      onFilter?.({ filters: nextFilters, globalFilter: nextGlobalFilter });
      commitPage(0, currentRows);
    },
    [
      isFiltersControlled,
      isGlobalFilterControlled,
      onGlobalFilterChange,
      onFilter,
      commitPage,
      currentRows
    ]
  );

  const clearFilters = React.useCallback(() => {
    commitFilters({}, "");
  }, [commitFilters]);

  const resetSort = React.useCallback(() => {
    commitSort(null, 0);
  }, [commitSort]);

  const clearSelection = React.useCallback(() => {
    if (selectionMode === "multiple") {
      commitSelection([]);
      return;
    }
    commitSelection(null);
  }, [selectionMode, commitSelection]);

  const goToPage = React.useCallback(
    (page: number) => {
      const normalizedPage = Math.max(1, Math.min(page, pageCount));
      commitPage((normalizedPage - 1) * currentRows, currentRows);
    },
    [commitPage, currentRows, pageCount]
  );

  React.useImperativeHandle(
    imperativeRef,
    () => ({
      getProcessedRows: () => sortedRows,
      getPagedRows: () => pagedRows,
      clearFilters,
      clearSelection,
      resetSort,
      resetPage: () => commitPage(0, currentRows),
      goToPage
    }),
    [sortedRows, pagedRows, clearFilters, clearSelection, resetSort, commitPage, currentRows, goToPage]
  );

  const emptyLabel = emptyMessage ?? t(i18n, "components.datatable.empty");

  const loadingLabel = t(i18n, "components.datatable.loading");
  const loadingMoreLabel = t(i18n, "components.datatable.loadingMore");
  const endOfListLabel = t(i18n, "components.datatable.endOfList");

  const globalFilterLabel = globalFilterPlaceholder ?? t(i18n, "components.datatable.globalFilterPlaceholder");

  const clearFiltersLabel = t(i18n, "components.datatable.clearFilters");

  const firstLabel = t(i18n, "components.datatable.first");

  const prevLabel = t(i18n, "components.datatable.prev");

  const nextLabel = t(i18n, "components.datatable.next");

  const lastLabel = t(i18n, "components.datatable.last");

  const jumpBackwardLabel = t(i18n, "components.datatable.jumpBackward");

  const jumpForwardLabel = t(i18n, "components.datatable.jumpForward");

  const rowsPerPageLabel = t(i18n, "components.datatable.rowsPerPage");

  const pageReport = t(i18n, "components.datatable.pageReport", {
    first: resolvedTotalRecords === 0 ? 0 : safeFirst + 1,
    last: Math.min(safeFirst + currentRows, resolvedTotalRecords),
    total: resolvedTotalRecords
  });

  const shouldShowToolbar = showGlobalFilter || showClearFiltersButton;
  const shouldShowFiltersRow = showColumnFilters && visibleColumns.some((column) => column.filter);
  const hasFooter = visibleColumns.some((column) => column.footer !== undefined);

  const handleHeaderSort = (column: SgDatatableColumn<T>) => {
    if (!column.sortable) return;
    const nextSortField = column.sortField ?? column.field;
    if (!nextSortField) return;

    if (currentSortField !== nextSortField) {
      commitSort(nextSortField, 1);
      return;
    }

    if (currentSortOrder === 1) {
      commitSort(nextSortField, -1);
      return;
    }

    if (currentSortOrder === -1) {
      if (removableSort) {
        commitSort(null, 0);
      } else {
        commitSort(nextSortField, 1);
      }
      return;
    }

    commitSort(nextSortField, 1);
  };

  const isRowSelected = React.useCallback(
    (rowData: T): boolean => {
      if (!selectionMode) return false;
      if (selectionMode === "single") {
        return currentSelection !== null && !Array.isArray(currentSelection)
          ? rowsAreEqual(currentSelection, rowData, dataKey)
          : false;
      }

      const list = Array.isArray(currentSelection) ? currentSelection : [];
      return list.some((entry) => rowsAreEqual(entry, rowData, dataKey));
    },
    [selectionMode, currentSelection, dataKey]
  );

  const handleRowSelection = React.useCallback(
    (rowData: T) => {
      if (!selectionMode) return;

      if (selectionMode === "single") {
        if (currentSelection !== null && !Array.isArray(currentSelection) && rowsAreEqual(currentSelection, rowData, dataKey)) {
          commitSelection(null);
        } else {
          commitSelection(rowData);
        }
        return;
      }

      const previous = Array.isArray(currentSelection) ? currentSelection : [];
      const exists = previous.some((entry) => rowsAreEqual(entry, rowData, dataKey));
      const next = exists
        ? previous.filter((entry) => !rowsAreEqual(entry, rowData, dataKey))
        : [...previous, rowData];
      commitSelection(next);
    },
    [selectionMode, currentSelection, dataKey, commitSelection]
  );

  // P210: cartoes com selecao seguem o padrao APG listbox/option (aria-selected so existe em option),
  // com tabindex "roving" e teclado: setas/Home/End movem o foco, Enter/Espaco alternam a selecao.
  const cardsSelectable = Boolean(selectionMode);
  const [cardsFocusIndex, setCardsFocusIndex] = React.useState(0);
  const cardsTabStop = Math.min(cardsFocusIndex, Math.max(0, pagedRows.length - 1));
  const handleCardsKeyDown = (event: React.KeyboardEvent<HTMLUListElement>) => {
    const target = event.target as HTMLElement;
    if (target.tagName !== "LI") return;
    const cards = Array.from(event.currentTarget.querySelectorAll<HTMLElement>(":scope > li[data-sg-card]"));
    const current = cards.indexOf(target);
    if (current < 0) return;
    const focusAt = (index: number) => {
      event.preventDefault();
      cards[Math.max(0, Math.min(cards.length - 1, index))]?.focus();
    };
    switch (event.key) {
      case "ArrowDown":
        focusAt(current + 1);
        break;
      case "ArrowUp":
        focusAt(current - 1);
        break;
      case "Home":
        focusAt(0);
        break;
      case "End":
        focusAt(cards.length - 1);
        break;
      case "Enter":
      case " ": {
        event.preventDefault();
        const row = pagedRows[current];
        if (row !== undefined) handleRowSelection(row);
        break;
      }
      default:
    }
  };

  const resolvedColumnManagerLabel =
    columnManagerLabel ??
    resolveMessage(t(i18n, "components.datatable.columns"), "components.datatable.columns", "Columns");

  const restoreColumnsLabel = resolveMessage(
    t(i18n, "components.datatable.restoreColumns"),
    "components.datatable.restoreColumns",
    "Restore default"
  );

  const showAllColumnsLabel = resolveMessage(
    t(i18n, "components.datatable.showAllColumns"),
    "components.datatable.showAllColumns",
    "Show all"
  );

  const dragHandleLabel = resolveMessage(
    t(i18n, "components.datatable.dragToReorder"),
    "components.datatable.dragToReorder",
    "Drag to reorder"
  );

  const toggleColumnVisibility = React.useCallback(
    (columnKey: string, forceVisible?: boolean) => {
      if (!enabled) return;
      setHiddenColumnsMap((prev) => {
        const isCurrentlyHidden = Boolean(prev[columnKey]);
        const willHide = forceVisible === undefined ? !isCurrentlyHidden : !forceVisible;

        if (willHide && visibleColumnCount <= 1) {
          return prev;
        }

        return {
          ...prev,
          [columnKey]: willHide
        };
      });
    },
    [visibleColumnCount]
  );

  const handleReorderColumn = React.useCallback((fromKey: string, toKey: string) => {
    setColumnOrder((prev) => {
      const fromIndex = prev.indexOf(fromKey);
      const toIndex = prev.indexOf(toKey);
      if (fromIndex < 0 || toIndex < 0) return prev;
      return moveItem(prev, fromIndex, toIndex);
    });
  }, []);

  const restoreDefaultColumns = React.useCallback(() => {
    if (!enabled) return;
    setColumnOrder(columnDescriptors.map((item) => item.key));
    setHiddenColumnsMap(
      columnDescriptors.reduce<Record<string, boolean>>((acc, item) => {
        acc[item.key] = Boolean(item.column.hidden);
        return acc;
      }, {})
    );
  }, [columnDescriptors]);

  const showAllColumns = React.useCallback(() => {
    if (!enabled) return;
    setHiddenColumnsMap((prev) => {
      const next = { ...prev };
      for (const item of columnDescriptors) {
        next[item.key] = false;
      }
      return next;
    });
  }, [columnDescriptors]);

  const renderCellContent = (column: SgDatatableColumn<T>, rowData: T, absoluteRowIndex: number) => {
    const cellField = column.field;
    const cellValue = getFieldValue(rowData, cellField);
    return column.body ? (
      column.body(rowData, {
        rowData,
        rowIndex: absoluteRowIndex,
        field: cellField,
        value: cellValue
      })
    ) : (
      <span>{cellValue === null || cellValue === undefined ? "-" : String(cellValue)}</span>
    );
  };

  // Modo cartoes: o titulo é a primeira coluna marcada com cardTitle; as demais viram "rotulo: valor",
  // exceto as marcadas com cardHidden.
  const cardTitleColumn = cardsActive ? visibleColumns.find((column) => column.cardTitle) : undefined;
  const cardBodyColumns = cardsActive
    ? visibleColumns.filter((column) => column !== cardTitleColumn && !column.cardHidden)
    : [];
  const cardFilterColumns = cardsActive
    ? visibleColumns.filter((column) => column.filter && (column.filterField ?? column.field))
    : [];
  const cardSortColumns = cardsActive
    ? visibleColumns.filter((column) => column.sortable && (column.sortField ?? column.field))
    : [];
  const cardHeaderLabel = (column: SgDatatableColumn<T>) =>
    typeof column.header === "string" || typeof column.header === "number"
      ? String(column.header)
      : column.field ?? "";
  const sortByLabel = resolveMessage(t(i18n, "components.datatable.sortBy"), "components.datatable.sortBy", "Sort by");
  const sortNoneLabel = resolveMessage(t(i18n, "components.datatable.sortNone"), "components.datatable.sortNone", "No order");
  const sortDirectionLabel = resolveMessage(
    t(i18n, "components.datatable.sortDirection"),
    "components.datatable.sortDirection",
    "Reverse order"
  );
  const filtersPanelLabel = resolveMessage(t(i18n, "components.datatable.filters"), "components.datatable.filters", "Filters");

  const resolvedTitle = (groupBoxProps.title ?? title ?? "").trim() || " ";

  return (
    <div
      ref={rootRef}
      className={enabled ? className : cn(className, "opacity-60")}
      style={style}
      aria-disabled={enabled ? undefined : true}
      data-sg-enabled={enabled ? undefined : "false"}
    >
      <SgGroupBox {...groupBoxProps} title={resolvedTitle}>
        <div className="space-y-3">
          {shouldShowToolbar ? (
            <div className="flex flex-wrap items-center gap-2">
              {showGlobalFilter ? (
                <input
                  value={currentGlobalFilter}
                  disabled={!enabled}
                  onChange={(event) => commitFilters(currentFilters, event.target.value)}
                  placeholder={globalFilterLabel}
                  className="min-w-[220px] flex-1 rounded-md border border-[rgb(var(--sg-border))] bg-[rgb(var(--sg-input-bg,var(--sg-surface)))] px-3 py-2 text-sm text-[rgb(var(--sg-input-fg,var(--sg-text)))] placeholder:text-[rgb(var(--sg-input-placeholder,var(--sg-muted)))] outline-none focus:ring-2 focus:ring-[rgb(var(--sg-ring))]"
                />
              ) : null}

              {showClearFiltersButton ? (
                <SgButton size="sm" appearance="outline" enabled={enabled} onClick={clearFilters}>
                  {clearFiltersLabel}
                </SgButton>
              ) : null}
            </div>
          ) : null}

          <div className="relative" ref={columnManagerRef}>
            {showColumnManager ? (
              <div className="mb-2 flex items-center justify-start">
                <button
                  ref={columnManagerButtonRef}
                  type="button"
                  aria-label={resolvedColumnManagerLabel}
                  title={resolvedColumnManagerLabel}
                  disabled={!enabled}
                  onClick={() => enabled && setIsColumnManagerOpen((prev) => !prev)}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-[rgb(var(--sg-border))] bg-[rgb(var(--sg-surface))] text-[rgb(var(--sg-primary-600))] shadow-sm transition hover:bg-[rgb(var(--sg-primary-50))] hover:text-[rgb(var(--sg-primary-700))]"
                >
                  <SlidersHorizontal size={18} />
                </button>
              </div>
            ) : null}

            {showColumnManager && isColumnManagerOpen && columnManagerPosition && typeof document !== "undefined"
              ? createPortal(
                  <div
                    ref={columnManagerPanelRef}
                    className="fixed z-[1400] w-[300px] rounded-xl border border-[rgb(var(--sg-border))] bg-[rgb(var(--sg-surface))] shadow-xl"
                    style={{
                      top: columnManagerPosition.top,
                      left: columnManagerPosition.left
                    }}
                  >
                    <div className="flex items-center gap-2 border-b border-[rgb(var(--sg-border))] px-4 py-3">
                      <SlidersHorizontal size={18} className="text-[rgb(var(--sg-primary-600))]" />
                      <span className="text-sm font-semibold text-[rgb(var(--sg-text))]">{resolvedColumnManagerLabel}</span>
                    </div>

                    <div
                      className="overflow-y-auto px-2 py-2"
                      style={{ maxHeight: toCssSize(columnManagerMaxHeight) }}
                    >
                      <div className="space-y-1">
                        {orderedColumns.map((item) => {
                          const isHidden = Boolean(hiddenColumnsMap[item.key]);
                          const isHideable = item.column.hideable !== false;
                          const isReorderable = item.column.reorderable !== false;
                          const canHideThisColumn = isHideable && (!isHidden ? visibleColumnCount > 1 : true);
                          const columnLabel =
                            typeof item.column.header === "string" || typeof item.column.header === "number"
                              ? String(item.column.header)
                              : item.column.field ?? item.key;

                          return (
                            <div
                              key={`manager-${item.key}`}
                              draggable={isReorderable}
                              onDragStart={() => setDraggingColumnKey(item.key)}
                              onDragOver={(event) => {
                                if (!isReorderable) return;
                                event.preventDefault();
                              }}
                              onDrop={(event) => {
                                event.preventDefault();
                                if (!isReorderable) return;
                                if (!draggingColumnKey || draggingColumnKey === item.key) return;
                                handleReorderColumn(draggingColumnKey, item.key);
                                setDraggingColumnKey(null);
                              }}
                              onDragEnd={() => setDraggingColumnKey(null)}
                              className={cn(
                                "flex items-center gap-3 rounded-md px-2 py-2",
                                draggingColumnKey === item.key ? "opacity-60" : "",
                                "hover:bg-[rgb(var(--sg-primary-50))]"
                              )}
                            >
                              <button
                                type="button"
                                disabled={!canHideThisColumn}
                                onClick={() => toggleColumnVisibility(item.key)}
                                className={cn(
                                  "inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md border bg-[rgb(var(--sg-surface))] shadow-sm transition",
                                  !isHidden
                                    ? "border-[rgb(var(--sg-text))] bg-[rgb(var(--sg-text))] text-[rgb(var(--sg-surface))]"
                                    : "border-[rgb(var(--sg-text))] text-transparent",
                                  !canHideThisColumn ? "cursor-not-allowed opacity-50" : "hover:scale-[1.02]"
                                )}
                              >
                                <Check size={14} />
                              </button>

                              <button
                                type="button"
                                disabled={!canHideThisColumn}
                                onClick={() => toggleColumnVisibility(item.key)}
                                className={cn(
                                  "flex-1 truncate text-left text-sm",
                                  isHidden
                                    ? "text-[rgb(var(--sg-muted))]"
                                    : "text-[rgb(var(--sg-text))]",
                                  !canHideThisColumn ? "cursor-not-allowed" : ""
                                )}
                              >
                                {columnLabel}
                              </button>

                              <div
                                className={cn(
                                  "inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[rgb(var(--sg-muted))]",
                                  isReorderable ? "cursor-grab active:cursor-grabbing" : "opacity-40"
                                )}
                                title={dragHandleLabel}
                              >
                                <GripVertical size={16} />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 border-t border-[rgb(var(--sg-border))] px-3 py-3">
                      <SgButton size="sm" appearance="outline" onClick={restoreDefaultColumns}>
                        {restoreColumnsLabel}
                      </SgButton>
                      <SgButton size="sm" appearance="outline" onClick={showAllColumns}>
                        {showAllColumnsLabel}
                      </SgButton>
                    </div>
                  </div>,
                  document.body
                )
              : null}

            {cardsActive ? (
              <div data-sg-datatable-cards="true" className="space-y-2">
                {cardSortColumns.length > 0 || (showColumnFilters && cardFilterColumns.length > 0) ? (
                  <div className="flex flex-wrap items-center gap-2">
                    {cardSortColumns.length > 0 ? (
                      <>
                        <select
                          aria-label={sortByLabel}
                          disabled={!enabled}
                          value={currentSortOrder === 0 || !currentSortField ? "" : currentSortField}
                          onChange={(event) => {
                            const next = event.target.value;
                            if (!next) commitSort(null, 0);
                            else commitSort(next, 1);
                          }}
                          className="min-w-0 flex-1 rounded-md border border-[rgb(var(--sg-border))] bg-[rgb(var(--sg-input-bg,var(--sg-surface)))] px-2 py-2 text-sm text-[rgb(var(--sg-input-fg,var(--sg-text)))]"
                        >
                          <option value="">{sortNoneLabel}</option>
                          {cardSortColumns.map((column, columnIndex) => {
                            const key = (column.sortField ?? column.field) as string;
                            return (
                              <option key={`sort-${column.columnId ?? key}-${columnIndex}`} value={key}>
                                {cardHeaderLabel(column)}
                              </option>
                            );
                          })}
                        </select>
                        <SgButton
                          size="sm"
                          appearance="outline"
                          iconOnly
                          aria-label={sortDirectionLabel}
                          title={sortDirectionLabel}
                          enabled={enabled && !(!currentSortField || currentSortOrder === 0)}
                          onClick={() => {
                            if (!currentSortField) return;
                            commitSort(currentSortField, currentSortOrder === 1 ? -1 : 1);
                          }}
                          leftIcon={currentSortOrder === -1 ? <ArrowDown size={16} /> : <ArrowUp size={16} />}
                        />
                      </>
                    ) : null}
                    {showColumnFilters && cardFilterColumns.length > 0 ? (
                      <SgButton
                        size="sm"
                        appearance="outline"
                        aria-expanded={isCardFiltersOpen}
                        onClick={() => setIsCardFiltersOpen((prev) => !prev)}
                      >
                        {filtersPanelLabel}
                      </SgButton>
                    ) : null}
                  </div>
                ) : null}

                {showColumnFilters && isCardFiltersOpen && cardFilterColumns.length > 0 ? (
                  <div
                    data-sg-datatable-filters-panel="true"
                    className="space-y-2 rounded-lg border border-[rgb(var(--sg-border))] bg-[rgb(var(--sg-surface))] p-3"
                  >
                    {cardFilterColumns.map((column, columnIndex) => {
                      const filterField = (column.filterField ?? column.field) as string;
                      const filterValue = currentFilters[filterField] ?? "";
                      return (
                        <label key={`cardfilter-${column.columnId ?? filterField}-${columnIndex}`} className="block space-y-1">
                          <span className="text-xs font-semibold text-[rgb(var(--sg-muted))]">{column.header}</span>
                          <input
                            value={filterValue}
                            disabled={!enabled}
                            onChange={(event) => {
                              const normalized = normalizeFilters({ ...currentFilters, [filterField]: event.target.value });
                              commitFilters(normalized, currentGlobalFilter);
                            }}
                            placeholder={column.filterPlaceholder ?? t(i18n, "components.datatable.columnFilterPlaceholder", { column: String(column.header ?? "") })}
                            className="w-full rounded-md border border-[rgb(var(--sg-border))] bg-[rgb(var(--sg-input-bg,var(--sg-surface)))] px-3 py-2 text-sm text-[rgb(var(--sg-input-fg,var(--sg-text)))] placeholder:text-[rgb(var(--sg-input-placeholder,var(--sg-muted)))] outline-none focus:ring-2 focus:ring-[rgb(var(--sg-ring))]"
                          />
                        </label>
                      );
                    })}
                  </div>
                ) : null}

                <div role="status" aria-live="polite" className="contents">
                  {loading && !(infiniteActive && pagedRows.length > 0) ? (
                    <p data-sg-card-state="loading" className="px-4 py-6 text-center text-sm text-[rgb(var(--sg-muted))]">
                      {loadingLabel}
                    </p>
                  ) : pagedRows.length === 0 ? (
                    <p data-sg-card-state="empty" className="px-4 py-6 text-center text-sm text-[rgb(var(--sg-muted))]">
                      {emptyLabel}
                    </p>
                  ) : null}
                </div>
                {(loading && !(infiniteActive && pagedRows.length > 0)) || pagedRows.length === 0 ? null : (
                  <ul
                    role={cardsSelectable ? "listbox" : "list"}
                    aria-multiselectable={cardsSelectable && selectionMode === "multiple" ? true : undefined}
                    aria-label={cardsSelectable ? (ariaLabel ?? groupBoxProps.title ?? title ?? "").trim() || undefined : undefined}
                    className="space-y-2"
                    onKeyDown={cardsSelectable ? handleCardsKeyDown : undefined}
                  >
                    {pagedRows.map((rowData, rowIndex) => {
                      const absoluteRowIndex = safeFirst + rowIndex;
                      const selected = isRowSelected(rowData);
                      const customRowClass =
                        typeof rowClassName === "function" ? rowClassName(rowData, absoluteRowIndex) : rowClassName;

                      return (
                        <li
                          key={String(getRowIdentity(rowData, dataKey) ?? absoluteRowIndex)}
                          data-sg-card="true"
                          role={cardsSelectable ? "option" : undefined}
                          tabIndex={cardsSelectable ? (rowIndex === cardsTabStop ? 0 : -1) : undefined}
                          aria-selected={cardsSelectable ? selected : selected || undefined}
                          onFocus={cardsSelectable ? () => setCardsFocusIndex(rowIndex) : undefined}
                          onClick={(event) => {
                            const target = event.target as HTMLElement;
                            if (target.closest("button,a,input,select,textarea,label,[data-sg-stop-row-select='true']")) {
                              return;
                            }
                            handleRowSelection(rowData);
                          }}
                          className={cn(
                            "rounded-lg border border-[rgb(var(--sg-border))] bg-[rgb(var(--sg-surface))] p-3",
                            selectionMode && enabled ? "cursor-pointer" : "",
                            stripedRows && absoluteRowIndex % 2 === 1 ? "bg-[rgb(var(--sg-primary-50))]" : "",
                            selected ? "border-[rgb(var(--sg-primary-600))] bg-[rgb(var(--sg-primary-100))]" : "",
                            customRowClass
                          )}
                        >
                          {cardTitleColumn ? (
                            <div data-sg-card-title="true" className="mb-2 text-base font-semibold text-[rgb(var(--sg-text))]">
                              {renderCellContent(cardTitleColumn, rowData, absoluteRowIndex)}
                            </div>
                          ) : null}
                          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-sm">
                            {cardBodyColumns.map((column, columnIndex) => (
                              <React.Fragment key={`card-${column.columnId ?? column.field ?? columnIndex}-${absoluteRowIndex}`}>
                                <dt className="font-semibold text-[rgb(var(--sg-muted))]">{column.header}</dt>
                                <dd className={cn("min-w-0 break-words text-[rgb(var(--sg-text))]", column.className)}>
                                  {renderCellContent(column, rowData, absoluteRowIndex)}
                                </dd>
                              </React.Fragment>
                            ))}
                          </dl>
                        </li>
                      );
                    })}
                  </ul>
                )}

                {hasFooter ? (
                  <dl
                    data-sg-card-footer="true"
                    className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 rounded-lg bg-[rgb(var(--sg-primary-50))] p-3 text-sm font-semibold text-[rgb(var(--sg-text))]"
                  >
                    {visibleColumns
                      .filter((column) => column.footer !== undefined && !column.cardHidden)
                      .map((column, columnIndex) => (
                        <React.Fragment key={`cardfoot-${column.columnId ?? column.field ?? columnIndex}`}>
                          <dt>{column.header}</dt>
                          <dd>{typeof column.footer === "function" ? column.footer(sortedRows) : column.footer}</dd>
                        </React.Fragment>
                      ))}
                  </dl>
                ) : null}
              </div>
            ) : (
            <div className="overflow-x-auto rounded-lg border border-[rgb(var(--sg-border))] bg-[rgb(var(--sg-surface))]">
              <table id={id} className={cn("min-w-full border-collapse text-sm", tableClassName)}>
                <thead>
                  <tr className="bg-[rgb(var(--sg-primary-50))]">
                    {visibleColumns.map((column, columnIndex) => {
                      const sortCandidate = column.sortField ?? column.field;
                      const isSorted = Boolean(sortCandidate) && sortCandidate === currentSortField;
                      // O indicador de ordenacao era TEXTO literal (" ^", " v", " <>"), entao o
                      // cabecalho aparecia como "Status <>" na tela. Sao icones: a coluna sem
                      // ordem aplicada mostra o par de setas (ordenavel), e a ordenada mostra a
                      // direcao. `aria-hidden` no wrapper mantem o leitor de tela lendo so' o
                      // rotulo, como antes.
                      const sortIcon = !column.sortable ? null : isSorted && currentSortOrder === 1 ? (
                        <ArrowUp size={14} />
                      ) : isSorted && currentSortOrder === -1 ? (
                        <ArrowDown size={14} />
                      ) : (
                        <ChevronsUpDown size={14} className="opacity-60" />
                      );

                      return (
                        <th
                          key={`head-${column.columnId ?? column.field ?? columnIndex}`}
                          className={cn(
                            "px-3 py-2 font-semibold text-[rgb(var(--sg-text))]",
                            resolveAlignmentClass(column.align),
                            showGridlines ? "border-b border-r border-[rgb(var(--sg-border))] last:border-r-0" : "border-b border-[rgb(var(--sg-border))]",
                            column.headerClassName,
                            column.className
                          )}
                          style={{ width: toCssSize(column.width), minWidth: toCssSize(column.minWidth) }}
                        >
                          {column.sortable ? (
                            <button
                              type="button"
                              disabled={!enabled}
                              onClick={() => handleHeaderSort(column)}
                              className={cn(
                                "inline-flex items-center gap-1 font-semibold",
                                resolveAlignmentClass(column.align),
                                "text-[rgb(var(--sg-text))] hover:text-[rgb(var(--sg-primary-600))]"
                              )}
                            >
                              <span>{column.header}</span>
                              <span aria-hidden="true" className="inline-flex items-center">
                                {sortIcon}
                              </span>
                            </button>
                          ) : (
                            <span>{column.header}</span>
                          )}
                        </th>
                      );
                    })}
                  </tr>

                  {shouldShowFiltersRow ? (
                    <tr>
                      {visibleColumns.map((column, columnIndex) => {
                        const filterField = column.filterField ?? column.field;
                        const filterValue = filterField ? currentFilters[filterField] ?? "" : "";

                        return (
                          <th
                            key={`filter-${column.columnId ?? column.field ?? columnIndex}`}
                            className={cn(
                              "px-3 py-2 align-top",
                              showGridlines ? "border-b border-r border-[rgb(var(--sg-border))] last:border-r-0" : "border-b border-[rgb(var(--sg-border))]"
                            )}
                          >
                            {column.filter && filterField ? (
                              <input
                                value={filterValue}
                                disabled={!enabled}
                                onChange={(event) => {
                                  const nextFilters = {
                                    ...currentFilters,
                                    [filterField]: event.target.value
                                  };
                                  const normalized = normalizeFilters(nextFilters);
                                  commitFilters(normalized, currentGlobalFilter);
                                }}
                                placeholder={column.filterPlaceholder ?? t(i18n, "components.datatable.columnFilterPlaceholder", { column: String(column.header ?? "") })}
                                className="w-full rounded-md border border-[rgb(var(--sg-border))] bg-[rgb(var(--sg-input-bg,var(--sg-surface)))] px-2 py-1 text-xs text-[rgb(var(--sg-input-fg,var(--sg-text)))] placeholder:text-[rgb(var(--sg-input-placeholder,var(--sg-muted)))] outline-none focus:ring-2 focus:ring-[rgb(var(--sg-ring))]"
                              />
                            ) : null}
                          </th>
                        );
                      })}
                    </tr>
                  ) : null}
                </thead>

                <tbody>
                  {loading ? (
                    <tr>
                      <td
                        colSpan={Math.max(1, visibleColumns.length)}
                        className="px-4 py-6 text-center text-sm text-[rgb(var(--sg-muted))]"
                      >
                        {loadingLabel}
                      </td>
                    </tr>
                  ) : pagedRows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={Math.max(1, visibleColumns.length)}
                        className="px-4 py-6 text-center text-sm text-[rgb(var(--sg-muted))]"
                      >
                        {emptyLabel}
                      </td>
                    </tr>
                  ) : (
                    pagedRows.map((rowData, rowIndex) => {
                      const absoluteRowIndex = safeFirst + rowIndex;
                      const selected = isRowSelected(rowData);
                      const customRowClass =
                        typeof rowClassName === "function" ? rowClassName(rowData, absoluteRowIndex) : rowClassName;

                      return (
                        <tr
                          key={String(getRowIdentity(rowData, dataKey) ?? absoluteRowIndex)}
                          aria-selected={selected || undefined}
                          onClick={(event) => {
                            const target = event.target as HTMLElement;
                            if (target.closest("button,a,input,select,textarea,label,[data-sg-stop-row-select='true']")) {
                              return;
                            }
                            handleRowSelection(rowData);
                          }}
                          className={cn(
                            selectionMode && enabled ? "cursor-pointer" : "",
                            stripedRows && absoluteRowIndex % 2 === 1 ? "bg-[rgb(var(--sg-primary-50))]" : "",
                            hoverableRows ? "hover:bg-[rgb(var(--sg-primary-100))]" : "",
                            selected ? "bg-[rgb(var(--sg-primary-100))]" : "",
                            customRowClass
                          )}
                        >
                          {visibleColumns.map((column, columnIndex) => {
                            const cellField = column.field;
                            const customCellClass =
                              typeof column.bodyClassName === "function"
                                ? column.bodyClassName(rowData, absoluteRowIndex)
                                : column.bodyClassName;

                            const renderedValue = renderCellContent(column, rowData, absoluteRowIndex);

                            return (
                              <td
                                key={`cell-${column.columnId ?? cellField ?? columnIndex}-${absoluteRowIndex}`}
                                className={cn(
                                  "px-3 py-2 text-[rgb(var(--sg-text))]",
                                  resolveAlignmentClass(column.align),
                                  showGridlines ? "border-b border-r border-[rgb(var(--sg-border))] last:border-r-0" : "border-b border-[rgb(var(--sg-border))]",
                                  column.className,
                                  customCellClass
                                )}
                                style={{ width: toCssSize(column.width), minWidth: toCssSize(column.minWidth) }}
                              >
                                {renderedValue}
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })
                  )}
                </tbody>

                {hasFooter ? (
                  <tfoot>
                    <tr className="bg-[rgb(var(--sg-primary-50))]">
                      {visibleColumns.map((column, columnIndex) => {
                        const footerValue =
                          typeof column.footer === "function" ? column.footer(sortedRows) : column.footer;

                        return (
                          <td
                            key={`foot-${column.columnId ?? column.field ?? columnIndex}`}
                            className={cn(
                              "px-3 py-2 font-semibold text-[rgb(var(--sg-text))]",
                              resolveAlignmentClass(column.align),
                              showGridlines ? "border-t border-r border-[rgb(var(--sg-border))] last:border-r-0" : "border-t border-[rgb(var(--sg-border))]",
                              column.className
                            )}
                            style={{ width: toCssSize(column.width), minWidth: toCssSize(column.minWidth) }}
                          >
                            {footerValue ?? null}
                          </td>
                        );
                      })}
                    </tr>
                  </tfoot>
                ) : null}
              </table>
            </div>
            )}
          </div>

          {infiniteActive ? (
            <div
              ref={sentinelRef}
              data-sg-infinite-sentinel="true"
              role="status"
              aria-live="polite"
              className="px-4 py-3 text-center text-xs text-[rgb(var(--sg-muted))]"
            >
              {infiniteHasMore ? (loading ? loadingMoreLabel : "") : pagedRows.length > 0 ? endOfListLabel : ""}
            </div>
          ) : null}

          {paginator && !infiniteActive ? (
            <div ref={paginatorRef} className="flex flex-wrap items-center gap-1.5">
              <nav
                aria-label={t(i18n, "components.datatable.pagination")}
                className="flex flex-wrap items-center gap-1.5"
              >
                <SgButton
                  size="sm"
                  appearance="outline"
                  shape="default"
                  iconOnly
                  aria-label={firstLabel}
                  title={firstLabel}
                  enabled={!(currentPage <= 1)}
                  onClick={() => goToPage(1)}
                  leftIcon={<ChevronFirst size={16} />}
                />

                <SgButton
                  size="sm"
                  appearance="outline"
                  shape="default"
                  iconOnly
                  aria-label={prevLabel}
                  title={prevLabel}
                  enabled={!(currentPage <= 1)}
                  onClick={() => goToPage(currentPage - 1)}
                  leftIcon={<ChevronLeft size={16} />}
                />

                {pageTokens.map((token, tokenIndex) => {
                  if (token.type === "ellipsis") {
                    const ellipsisLabel =
                      token.direction === "backward" ? jumpBackwardLabel : jumpForwardLabel;
                    return (
                      <SgButton
                        key={`ellipsis-${token.direction}-${tokenIndex}`}
                        size="sm"
                        appearance="ghost"
                        shape="default"
                        iconOnly
                        aria-label={ellipsisLabel}
                        title={ellipsisLabel}
                        onClick={() => goToPage(token.target)}
                        leftIcon={<MoreHorizontal size={16} />}
                      />
                    );
                  }

                  const isCurrent = token.page === currentPage;
                  return (
                    <SgButton
                      key={`page-${token.page}`}
                      size="sm"
                      appearance={isCurrent ? "solid" : "outline"}
                      aria-label={t(i18n, "components.datatable.page", { page: token.page })}
                      aria-current={isCurrent ? "page" : undefined}
                      onClick={() => goToPage(token.page)}
                    >
                      {String(token.page)}
                    </SgButton>
                  );
                })}

                <SgButton
                  size="sm"
                  appearance="outline"
                  shape="default"
                  iconOnly
                  aria-label={nextLabel}
                  title={nextLabel}
                  enabled={!(currentPage >= pageCount)}
                  onClick={() => goToPage(currentPage + 1)}
                  leftIcon={<ChevronRight size={16} />}
                />

                <SgButton
                  size="sm"
                  appearance="outline"
                  shape="default"
                  iconOnly
                  aria-label={lastLabel}
                  title={lastLabel}
                  enabled={!(currentPage >= pageCount)}
                  onClick={() => goToPage(pageCount)}
                  leftIcon={<ChevronLast size={16} />}
                />
              </nav>

              <span className="min-w-[180px] text-xs text-[rgb(var(--sg-muted))] md:ml-auto">
                {pageReport}
              </span>

              {rowsPerPageOptions && rowsPerPageOptions.length > 0 ? (
                <label className="ml-auto inline-flex items-center gap-2 text-xs text-[rgb(var(--sg-muted))] md:ml-0">
                  <span>{rowsPerPageLabel}</span>
                  <select
                    value={currentRows}
                    onChange={(event) => {
                      const nextRows = Number(event.target.value) || currentRows;
                      commitPage(0, nextRows);
                    }}
                    className="rounded-md border border-[rgb(var(--sg-border))] bg-[rgb(var(--sg-input-bg,var(--sg-surface)))] px-2 py-1 text-xs text-[rgb(var(--sg-input-fg,var(--sg-text)))]"
                  >
                    {rowsPerPageOptions.map((option) => (
                      <option key={option} value={option}>{option}</option>
                    ))}
                  </select>
                </label>
              ) : null}
            </div>
          ) : null}
        </div>
      </SgGroupBox>
    </div>
  );
}

export const SgDatatable = React.forwardRef(SgDatatableBase) as <T extends SgDatatableRow>(
  props: SgDatatableProps<T> & { ref?: React.Ref<SgDatatableRef<T>> }
) => React.ReactElement;
