import type { SgAiHintsV0, SgMetaV0 } from "../ai-meta/types";

export const sgMeta: SgMetaV0 = {
  version: "0.1",
  componentId: "form.input.currency",
  package: "@seedgrid/fe-components",
  exportName: "SgInputCurrency",
  slug: "sg-input-currency",
  displayName: "SgInputCurrency",
  category: "input",
  subcategory: "currency",
  description:
    "Campo monetário com formatação de moeda, símbolo e validação para preços, valores financeiros e totais.",
  tags: ["form", "currency", "money", "price", "rhf"],
  capabilities: ["rhf", "controlled", "currency-format", "symbol", "min-max", "validation"],
  fieldSemantics: ["money", "currency", "price", "total", "financialAmount"],
  props: [
    {
      name: "id",
      type: "string",
      required: true,
      description: "Identificador único do campo monetário.",
      semanticRole: "data",
      bindable: false
    },
    {
      name: "name",
      type: "string",
      description: "Nome do campo para formulários.",
      semanticRole: "data",
      bindable: true
    },
    {
      name: "defaultValue",
      type: "number | string | null",
      description: "Valor inicial do campo (mesmo nome do Flutter); preenche também quando chega depois, enquanto intocado; inputProps vence se vier.",
      semanticRole: "data",
      bindable: true
    },
    {
      name: "label",
      type: "string",
      description: "Rótulo principal exibido ao usuário.",
      semanticRole: "label",
      bindable: true
    },
    {
      name: "currency",
      type: "string",
      description: "Código ou configuração de moeda usada na formatação.",
      semanticRole: "behavior",
      bindable: true
    },
    {
      name: "required",
      type: "boolean",
      default: false,
      description: "Marca o campo como obrigatório: asterisco no rótulo, marcação de obrigatório para leitores de tela e mensagem ao sair do campo vazio. Vazio é null (só com emptyValueIsNull); o 0 é válido; sem emptyValueIsNull o vazio vale 0 (válido): required só marca visualmente (asterisco e marcação para leitores de tela), sem erro.",
      semanticRole: "validation",
      bindable: true
    },
    {
      name: "requiredMessage",
      type: "string",
      description: "Mensagem exibida quando o campo obrigatório fica vazio; sem ela usa o texto padrão do idioma.",
      semanticRole: "validation",
      bindable: true
    },
    {
      name: "emptyValueIsNull",
      type: "boolean",
      default: false,
      description: "Se true, campo vazio vale null; se false (padrão), vale 0.",
      semanticRole: "behavior",
      bindable: true
    },
    {
      name: "onChange",
      type: "(value: number | null) => void",
      description: "Callback com o valor monetário como number (null somente com emptyValueIsNull).",
      semanticRole: "event",
      bindable: false
    }
  ],
  states: ["default", "focused", "disabled", "readOnly", "error"],
  examples: [
    {
      id: "basic",
      title: "Basico",
      file: "apps/showcase/src/app/components/sg-input-currency/samples/basico.tsx.sample",
      kind: "sample"
    },
    {
      id: "playground",
      title: "Playground",
      file: "apps/showcase/src/app/components/sg-input-currency/sg-input-currency.tsx.playground",
      kind: "playground"
    }
  ],
  showcase: {
    route: "/components/sg-input-currency",
    hasPlayground: true,
    hasPropsTable: true
  },
  sdui: {
    rendererType: "field.currency",
    acceptsDataBinding: true,
    defaultProps: {
      clearButton: true,
      labelPosition: "float",
      currency: "BRL"
    }
  }
};

export const aiHints: SgAiHintsV0 = {
  version: "0.1",
  preferredUseCases: [
    "Captura de precos, totais, descontos e valores financeiros.",
    "Campos monetarios que exigem formatacao de moeda e simbolo visual.",
    "Entradas financeiras em formularios de venda, faturamento e cadastro."
  ],
  avoidUseCases: [
    "Numeros genericos sem semantica monetaria; nesses casos prefira SgInputNumber.",
    "Texto livre; nesses casos prefira SgInputText ou SgInputTextArea.",
    "Datas e horas; nesses casos prefira SgInputDate."
  ],
  synonyms: ["currency input", "money field", "price input", "amount input"],
  relatedEntityFields: ["price", "amount", "total", "subtotal", "discount", "fee"],
  compositionHints: [
    "Combinar com SgInputNumber para quantidades e com SgButton para acoes de submit.",
    "Usar dentro de SgPanel em secoes financeiras ou comerciais."
  ],
  rankingSignals: {
    freeText: 0,
    structuredChoice: 0,
    date: 0,
    number: 0.85,
    denseLayout: 0.7
  }
};
