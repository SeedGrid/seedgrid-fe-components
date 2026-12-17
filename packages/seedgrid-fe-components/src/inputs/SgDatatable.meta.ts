import type { SgAiHintsV0, SgMetaV0 } from "../ai-meta/types";

export const sgMeta: SgMetaV0 = {
  version: "0.1",
  componentId: "data.datatable",
  package: "@seedgrid/fe-components",
  exportName: "SgDatatable",
  slug: "sg-datatable",
  displayName: "SgDatatable",
  category: "data",
  subcategory: "datatable",
  description: "Tabela de dados interativa com colunas configuráveis, paginação, ordenação, filtro, seleção e persistência de layout de colunas. Em celular vira lista de cartões automaticamente (mobileMode omitido = automático).",
  tags: ["data", "table", "grid", "listing", "interactive"],
  capabilities: ["pagination", "sorting", "filtering", "selection", "column-config", "column-layout-persistence", "row-actions", "mobile-cards"],
  fieldSemantics: ["tabularData", "dataGrid", "listing", "collectionView"],
  props: [
    { name: "id", type: "string", description: "Identificador da tabela usado para DOM e persistência do layout de colunas.", semanticRole: "data", bindable: true },
    { name: "columns", type: "SgDatatableColumn[]", description: "Definição das colunas da tabela. column.filterPlaceholder vence o dicionário (components.datatable.columnFilterPlaceholder).", semanticRole: "data", bindable: true },
    { name: "emptyMessage", type: "string", default: "(dicionário)", description: "Mensagem exibida quando não há registros. Vence o dicionário (components.datatable.empty).", semanticRole: "appearance", bindable: true },
    { name: "globalFilterPlaceholder", type: "string", default: "(dicionário)", description: "Placeholder da busca global. Vence o dicionário (components.datatable.globalFilterPlaceholder).", semanticRole: "appearance", bindable: true },
    { name: "ariaLabel", type: "string", default: "(título da tabela)", description: "Nome acessível (aria-label) da lista de cartões selecionáveis (role=listbox; só com selectionMode e em cartões). Omitido: usa o título da tabela; sem título, a lista fica sem nome.", semanticRole: "appearance", bindable: true },
    { name: "columnManagerLabel", type: "string", default: "(dicionário)", description: "Título do painel de colunas. Vence o dicionário (components.datatable.columns).", semanticRole: "appearance", bindable: true },
    { name: "rows", type: "number", description: "Linhas por página quando a paginação esta ativa (os dados vão em value).", semanticRole: "behavior", bindable: true },
    { name: "selectionMode", type: "\"single\" | \"multiple\"", description: "Modo de seleção de linhas.", semanticRole: "behavior", bindable: true },
    { name: "loading", type: "boolean", default: false, description: "Indica estado de carregamento.", semanticRole: "appearance", bindable: true },
    { name: "enabled", type: "boolean", default: true, description: "Quando false, bloqueia as ações que mudam estado: ordenação, seleção de linhas, filtros (global e por coluna), limpar filtros e gerenciador de colunas. Paginação, rolagem e carga de mais linhas continuam funcionando. Aparência de desabilitado e aria-disabled.", semanticRole: "behavior", bindable: true },
    { name: "mobileMode", type: "\"scroll\" | \"cards\"", default: "(omitido = automático)", description: "Comportamento em tela estreita. Omitido (padrão): cartões quando o container fica abaixo de 600 px, tabela acima; cards: força cartões em qualquer largura; scroll: força a tabela com rolagem horizontal. Nos cartões mantém ordenação, seleção, ações, rodapé e paginação.", semanticRole: "behavior", bindable: true },
    { name: "infiniteScroll", type: "boolean", default: "(true nos cartões, false na tabela)", description: "Rolagem infinita: sem paginador, ao chegar perto do fim da lista avança a página (rows) e acrescenta os próximos registros, com indicador de carregando e de fim da lista. Padrão ligado quando a lista e exibida como cartões (abaixo de 600 px no modo automático) e desligado na tabela. Exige paginator. Com lazy, o pai acrescenta a próxima página a value (first/rows/page vem em onPage/onLoadMore).", semanticRole: "behavior", bindable: true },
    { name: "onLoadMore", type: "(event: SgDatatablePageEvent) => void", description: "Chamado (além de onPage) quando a rolagem infinita pede a próxima página.", semanticRole: "event", bindable: false },
    { name: "paginator", type: "boolean", default: false, description: "Ativa paginação.", semanticRole: "behavior", bindable: true },
    { name: "onPage", type: "(event: SgDatatablePageEvent) => void", description: "Callback de paginação.", semanticRole: "event", bindable: false },
    { name: "onSort", type: "(event: SgDatatableSortEvent) => void", description: "Callback de ordenação.", semanticRole: "event", bindable: false }
  ],
  states: ["default", "loading", "empty", "filtered"],
  showcase: { route: "/components/sg-datatable", hasPlayground: true, hasPropsTable: true },
  sdui: {
    rendererType: "data.datatable",
    acceptsDataBinding: true,
    defaultProps: { paginator: false, loading: false }
  }
};

export const aiHints: SgAiHintsV0 = {
  version: "0.1",
  preferredUseCases: [
    "Exibicao de colecoes tabulares com interacao.",
    "Listagens administrativas com filtro, ordenacao e pagina.",
    "Tabelas com acoes por linha e selecao.",
    "Listagens que precisam funcionar em celular: por padrao (mobileMode omitido) a tabela vira cartoes abaixo de 600 px; use \"scroll\" para forcar a tabela."
  ],
  avoidUseCases: [
    "Formularios de entrada simples.",
    "Colecoes muito visuais em formato de cards.",
    "Dados pequenos onde uma lista simples basta."
  ],
  synonyms: ["datatable", "tabela no celular", "tabela responsiva", "data grid", "table", "listing grid", "tabela mobile", "lista de cartoes", "cards no celular", "responsive table", "mobile table"],
  relatedEntityFields: ["rows", "records", "items", "results", "tableData"],
  compositionHints: [
    "Combinar com filtros acima da tabela usando inputs de busca e selecao.",
    "Usar com dialogs e buttons para acoes de linha."
  ],
  rankingSignals: { freeText: 0, structuredChoice: 0.4, date: 0, number: 0.1, denseLayout: 0.98 }
};
