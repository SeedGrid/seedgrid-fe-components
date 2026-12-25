import type { SgAiHintsV0, SgMetaV0 } from "../ai-meta/types";

export const sgMeta: SgMetaV0 = {
  version: "0.1",
  componentId: "form.input.number",
  package: "@seedgrid/fe-components",
  exportName: "SgInputNumber",
  slug: "sg-input-number",
  displayName: "SgInputNumber",
  category: "input",
  subcategory: "number",
  description:
    "Campo numérico com suporte a valores inteiros e decimais, validação de limites e integração com react-hook-form.",
  tags: ["form", "number", "numeric", "rhf"],
  capabilities: ["rhf", "controlled", "validation", "min-max", "decimal", "clearable"],
  fieldSemantics: ["number", "integer", "decimal", "quantity", "measurement"],
  props: [
    {
      name: "id",
      type: "string",
      required: true,
      description: "Identificador único do campo numérico.",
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
      name: "decimals",
      type: "number",
      description: "Quantidade de casas decimais permitidas.",
      semanticRole: "behavior",
      bindable: true
    },
    {
      name: "readOnly",
      type: "boolean",
      default: false,
      description: "Impede edição mantendo leitura e foco.",
      semanticRole: "appearance",
      bindable: true
    },
    {
      name: "onChange",
      type: "(value: number | null) => void",
      description: "Callback com o valor numérico atual (number; null somente com emptyValueIsNull).",
      semanticRole: "event",
      bindable: false
    }
  ],
  states: ["default", "focused", "disabled", "readOnly", "error"],
  examples: [
    {
      id: "basic",
      title: "Basico",
      file: "apps/showcase/src/app/components/sg-input-number/samples/basico.tsx.sample",
      kind: "sample"
    },
    {
      id: "playground",
      title: "Playground",
      file: "apps/showcase/src/app/components/sg-input-number/sg-input-number.tsx.playground",
      kind: "playground"
    }
  ],
  showcase: {
    route: "/components/sg-input-number",
    hasPlayground: true,
    hasPropsTable: true
  },
  sdui: {
    rendererType: "field.number",
    acceptsDataBinding: true,
    defaultProps: {
      clearButton: true,
      labelPosition: "float",
      validateOnBlur: true
    }
  }
};

export const aiHints: SgAiHintsV0 = {
  version: "0.1",
  preferredUseCases: [
    "Captura de quantidades, medidas, percentuais e outros valores numericos genericos.",
    "Campos que exigem validacao numerica com limites minimos e maximos.",
    "Entradas inteiras ou decimais em formularios CRUD."
  ],
  avoidUseCases: [
    "Texto livre ou descricoes; nesses casos prefira SgInputText ou SgInputTextArea.",
    "Valores monetarios; nesses casos prefira SgInputCurrency.",
    "Datas e horas; nesses casos prefira SgInputDate."
  ],
  synonyms: ["number input", "numeric field", "quantity input", "decimal input"],
  relatedEntityFields: ["quantity", "amount", "percentage", "weight", "height", "score"],
  compositionHints: [
    "Combinar com SgButton em formularios de calculo ou cadastro.",
    "Usar dentro de SgPanel ou SgGroupBox para secoes de dados numericos."
  ],
  rankingSignals: {
    freeText: 0,
    structuredChoice: 0.1,
    date: 0,
    number: 0.95,
    denseLayout: 0.75
  }
};
