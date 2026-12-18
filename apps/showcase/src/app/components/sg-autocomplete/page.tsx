"use client";

import React from "react";
import { useForm } from "react-hook-form";
import { SgAutocomplete, SgButton, type SgAutocompleteItem } from "@seedgrid/fe-components";
import { SgPlayground } from "@seedgrid/fe-playground";
import SgCodeBlockBase from "../sgCodeBlockBase";
import I18NReady from "../I18NReady";
import ComponentAiPropsTable from "../ai/ComponentAiPropsTable";
import ComponentAiSummary from "../ai/ComponentAiSummary";
import { useAiManifestComponent } from "../ai/useAiManifestComponent";
import ShowcasePropsReference, { type ShowcasePropRow } from "../ShowcasePropsReference";
import ShowcaseStickyHeader from "../ShowcaseStickyHeader";
import { useShowcaseAnchors } from "../useShowcaseAnchors";
import { t, useShowcaseI18n } from "../../../i18n";

const MIXED_GROUP_COUNTRIES = [
  { id: 1, description: "Afghanistan", group: "A" },
  { id: 2, description: "Brazil", group: "B" },
  { id: 3, description: "Albania", group: "A" },
  { id: 4, description: "Bolivia", group: "B" }
];

const mixedGroupSource = async (query: string) => {
  const q = query.toLowerCase();
  return MIXED_GROUP_COUNTRIES.filter((c) => c.description.toLowerCase().includes(q));
};

const mixedGroupMapItem = (raw: (typeof MIXED_GROUP_COUNTRIES)[number]): SgAutocompleteItem => ({
  id: raw.id,
  label: raw.description,
  group: raw.group,
  data: raw
});

function Section(props: { title: string; description?: string; children: React.ReactNode; example?: boolean }) {
  return (
    <section
      data-showcase-example={props.example === false ? undefined : "true"}
      className="scroll-mt-[var(--showcase-anchor-offset,18rem)] rounded-lg border border-border p-6"
    >
      <h2 data-anchor-title="true" className="text-lg font-semibold">{props.title}</h2>
      {props.description ? <p className="mt-1 text-sm text-muted-foreground">{props.description}</p> : null}
      <div className="mt-4 flex flex-wrap gap-4">{props.children}</div>
    </section>
  );
}

function CodeBlock(props: { sampleFile: string }) {
  return <SgCodeBlockBase sampleFile={props.sampleFile} />;
}

const SAME_PREFIX_WORDS: SgAutocompleteItem[] = [
  { id: 1, label: "Praia" },
  { id: 2, label: "Prado" },
  { id: 3, label: "Prata" },
  { id: 4, label: "Prato" },
  { id: 5, label: "Prazo", enabled: false },
  { id: 6, label: "Prancha" },
  { id: 7, label: "Pragmático" },
  { id: 8, label: "Pranto" }
];

const samePrefixSource = async (query: string) => {
  const q = query.toLowerCase();
  return SAME_PREFIX_WORDS.filter((w) => w.label.toLowerCase().startsWith(q));
};

function wrapExample(label: string, code: string) {
  return `import React from "react";
import { useForm } from "react-hook-form";
import { SgAutocomplete, type SgAutocompleteItem } from "@seedgrid/fe-components";
import { SgPlayground } from "@seedgrid/fe-playground";

type Country = {
  id: number;
  description: string;
  code: string;
};

const COUNTRIES: Country[] = [
  { id: 1, description: "Afghanistan", code: "AF" },
  { id: 2, description: "Albania", code: "AL" },
  { id: 3, description: "Brazil", code: "BR" },
  { id: 4, description: "South Africa", code: "ZA" }
];

const source = async (query: string) => {
  await new Promise((resolve) => setTimeout(resolve, 200));
  const q = query.toLowerCase();
  return COUNTRIES.filter((c) => c.description.toLowerCase().includes(q));
};

const mapItem = (raw: Country): SgAutocompleteItem => ({
  id: raw.id,
  label: raw.description,
  data: raw
});

export default function Example() {
  const { control, handleSubmit } = useForm({
    defaultValues: { country: "" }
  });

  const onSubmit = (data) => console.log(data);

  return (
    <form onSubmit={handleSubmit(onSubmit)}>
${code.split("\n").map((line) => (line ? `      ${line}` : "")).join("\n")}
    </form>
  );
}`.replace("label=\"\"", `label=\"${label}\"`);
}

const AUTOCOMPLETE_PLAYGROUND_APP_FILE = `import * as React from "react";
import {
  SgAutocomplete,
  type SgAutocompleteItem,
} from "@seedgrid/fe-components";
import { SgPlayground } from "@seedgrid/fe-playground";

type Country = {
  id: number;
  description: string;
  code: string;
};

const COUNTRIES: Country[] = [
  { id: 1, description: "Afghanistan", code: "AF" },
  { id: 2, description: "Albania", code: "AL" },
  { id: 3, description: "Brazil", code: "BR" },
  { id: 4, description: "Canada", code: "CA" },
  { id: 5, description: "Germany", code: "DE" },
  { id: 6, description: "India", code: "IN" },
  { id: 7, description: "United States", code: "US" }
];

const source = async (query: string) => {
  await new Promise((resolve) => setTimeout(resolve, 200));
  const q = query.toLowerCase();
  return COUNTRIES.filter((c) => c.description.toLowerCase().includes(q));
};

export default function App() {
  const [selected, setSelected] = React.useState<{ id: number | string; label: string } | null>(null);
  const [grouped, setGrouped] = React.useState(false);
  const [showDropDownButton, setShowDropDownButton] = React.useState(true);

  return (
    <div className="space-y-4 p-2">
      <div className="flex flex-wrap items-center gap-3">
        <label className="text-sm inline-flex items-center gap-1">
          <input
            className="mr-1"
            type="checkbox"
            checked={grouped}
            onChange={(e) => setGrouped(e.target.checked)}
          />
          grouped
        </label>
        <label className="text-sm inline-flex items-center gap-1">
          <input
            className="mr-1"
            type="checkbox"
            checked={showDropDownButton}
            onChange={(e) => setShowDropDownButton(e.target.checked)}
          />
          showDropDownButton
        </label>
      </div>

      <div className="w-80">
        <SgAutocomplete
          id="ac-playground"
          label="Country"
          source={source}
          minLengthForSearch={1}
          grouped={grouped}
          showDropDownButton={showDropDownButton}
          openOnFocus
          mapItem={(raw: Country) => ({
            id: raw.id,
            label: raw.description,
            group: raw.description[0]
          })}
          onSelect={(item) => setSelected({ id: item.id, label: item.label })}
        />
      </div>

      <div className="rounded border border-border bg-muted/30 p-3 text-xs">
        {selected ? \`Selected: \${selected.label} (id \${selected.id})\` : "No item selected"}
      </div>
    </div>
  );
}`;

type Country = {
  id: number;
  description: string;
  code: string;
};

const COUNTRIES: Country[] = [
  { id: 1, description: "Afghanistan", code: "AF" },
  { id: 2, description: "Albania", code: "AL" },
  { id: 3, description: "Algeria", code: "DZ" },
  { id: 4, description: "American Samoa", code: "AS" },
  { id: 5, description: "Andorra", code: "AD" },
  { id: 6, description: "Angola", code: "AO" },
  { id: 7, description: "Argentina", code: "AR" },
  { id: 8, description: "Australia", code: "AU" },
  { id: 9, description: "Brazil", code: "BR" },
  { id: 10, description: "Canada", code: "CA" },
  { id: 11, description: "Central African Republic", code: "CF" },
  { id: 12, description: "Chile", code: "CL" },
  { id: 13, description: "Colombia", code: "CO" },
  { id: 14, description: "France", code: "FR" },
  { id: 15, description: "Germany", code: "DE" },
  { id: 16, description: "India", code: "IN" },
  { id: 17, description: "South Africa", code: "ZA" },
  { id: 18, description: "United States", code: "US" }
];

const source = async (query: string) => {
  await new Promise((resolve) => setTimeout(resolve, 200));
  const q = query.toLowerCase();
  return COUNTRIES.filter((c) => c.description.toLowerCase().includes(q));
};

export default function SgAutocompletePage() {
  const i18n = useShowcaseI18n();
  const aiComponent = useAiManifestComponent("SgAutocomplete");
  const { pageRef, stickyHeaderRef, anchorOffset, exampleLinks, handleAnchorClick } = useShowcaseAnchors({ deps: [i18n.locale] });
  const [selectedId, setSelectedId] = React.useState<number | null>(null);
  const [selectedLabel, setSelectedLabel] = React.useState("");
  const [selectedItem, setSelectedItem] = React.useState<SgAutocompleteItem | null>(null);
  const [submitted, setSubmitted] = React.useState("");
  const { control, handleSubmit } = useForm<{ fruit: string }>({ defaultValues: { fruit: "" } });

  const mapItem = (raw: Country): SgAutocompleteItem => ({
    id: raw.id,
    label: raw.description,
    group: raw.description[0],
    data: raw
  });
  const autocompletePropsRows = React.useMemo<ShowcasePropRow[]>(
    () => [
      { prop: "id", type: "string", defaultValue: "-", description: t(i18n, "showcase.component.autocomplete.props.rows.id") },
      { prop: "label", type: "string", defaultValue: "-", description: t(i18n, "showcase.component.autocomplete.props.rows.label") },
      { prop: "source", type: "array | async function", defaultValue: "-", description: t(i18n, "showcase.component.autocomplete.props.rows.source") },
      { prop: "mapItem", type: "(raw) => item", defaultValue: "auto", description: t(i18n, "showcase.component.autocomplete.props.rows.mapItem") },
      { prop: "grouped", type: "boolean", defaultValue: "false", description: t(i18n, "showcase.component.autocomplete.props.rows.grouped") },
      { prop: "minLengthForSearch", type: "number", defaultValue: "0", description: t(i18n, "showcase.component.autocomplete.props.rows.minLengthForSearch") },
      { prop: "showDropDownButton", type: "boolean", defaultValue: "false", description: t(i18n, "showcase.component.autocomplete.props.rows.showDropDownButton") },
      { prop: "borderRadius", type: "number | string", defaultValue: "-", description: t(i18n, "showcase.component.autocomplete.props.rows.borderRadius") },
      { prop: "openOnFocus", type: "boolean", defaultValue: "false", description: t(i18n, "showcase.component.autocomplete.props.rows.openOnFocus") },
      { prop: "renderItem / renderFooter", type: "functions", defaultValue: "-", description: t(i18n, "showcase.component.autocomplete.props.rows.renderItemRenderFooter") },
      { prop: "onSelect", type: "(item) => void", defaultValue: "-", description: t(i18n, "showcase.component.autocomplete.props.rows.onSelect") },
      { prop: "allowCustomValue", type: "boolean", defaultValue: "false", description: t(i18n, "showcase.component.autocomplete.props.rows.allowCustomValue") },
      { prop: "clearOnSelect", type: "boolean", defaultValue: "false", description: t(i18n, "showcase.component.autocomplete.props.rows.clearOnSelect") },
      { prop: "maxResult", type: "number", defaultValue: "50", description: t(i18n, "showcase.component.autocomplete.props.rows.maxResult") },
      { prop: "delay", type: "number", defaultValue: "300", description: t(i18n, "showcase.component.autocomplete.props.rows.delay") },
      { prop: "loadingText", type: "string", defaultValue: "-", description: t(i18n, "showcase.component.autocomplete.props.rows.loadingText") },
      { prop: "control", type: "Control (react-hook-form)", defaultValue: "-", description: t(i18n, "showcase.component.autocomplete.props.rows.control") },
      { prop: "required", type: "boolean", defaultValue: "false", description: t(i18n, "showcase.component.autocomplete.props.rows.required") }
    ],
    [i18n]
  );

  return (
    <I18NReady>
      <div
        ref={pageRef}
        className="max-w-4xl space-y-8"
        style={{ ["--showcase-anchor-offset" as string]: `${anchorOffset}px` } as React.CSSProperties}
      >
        <ShowcaseStickyHeader
          stickyHeaderRef={stickyHeaderRef}
          title={t(i18n, "showcase.component.autocomplete.title")}
          subtitle={t(i18n, "showcase.component.autocomplete.subtitle")}
          exampleLinks={exampleLinks}
          onAnchorClick={handleAnchorClick}
        />

      <Section
        title={t(i18n, "showcase.component.autocomplete.sections.basic.title")}
        description={t(i18n, "showcase.component.autocomplete.sections.basic.description")}
      >
        <div className="w-80">
          <SgAutocomplete
            id="ac-basic"
            label={t(i18n, "showcase.component.autocomplete.labels.country")}
            source={source}
            mapItem={mapItem}
            minLengthForSearch={1}
            onSelect={(item) => {
              setSelectedId(Number(item.id));
              setSelectedLabel(item.label);
              setSelectedItem(item);
            }}
          />
          <p className="mt-2 text-xs text-muted-foreground">
            {t(i18n, "showcase.component.autocomplete.labels.selected")}: {selectedLabel
              ? `${selectedLabel} (id ${selectedId})`
              : t(i18n, "showcase.component.autocomplete.labels.none")}
          </p>
          {selectedItem ? (
            <pre className="mt-2 rounded border border-border bg-foreground/5 p-2 text-xs">{JSON.stringify(selectedItem, null, 2)}</pre>
          ) : null}
        </div>
        <CodeBlock sampleFile="apps/showcase/src/app/components/sg-autocomplete/samples/basico.tsx.sample" />
      </Section>

      <Section
        title={t(i18n, "showcase.component.autocomplete.sections.custom.title")}
        description={t(i18n, "showcase.component.autocomplete.sections.custom.description")}
      >
        <div className="w-80">
          <SgAutocomplete
            id="ac-custom"
            label={t(i18n, "showcase.component.autocomplete.labels.country")}
            source={source}
            mapItem={mapItem}
            renderItem={(item) => {
              const data = item.data as Country;
              return (
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold">{data.code}</span>
                  <span>{item.label}</span>
                </div>
              );
            }}
          />
        </div>
        <CodeBlock sampleFile="apps/showcase/src/app/components/sg-autocomplete/samples/customizado.tsx.sample" />
      </Section>

      <Section
        title={t(i18n, "showcase.component.autocomplete.sections.grouped.title")}
        description={t(i18n, "showcase.component.autocomplete.sections.grouped.description")}
      >
        <div className="w-80">
          <SgAutocomplete
            id="ac-grouped"
            label={t(i18n, "showcase.component.autocomplete.labels.country")}
            source={source}
            mapItem={mapItem}
            grouped
          />
        </div>
        <CodeBlock sampleFile="apps/showcase/src/app/components/sg-autocomplete/samples/agrupado.tsx.sample" />
      </Section>

      <Section
        title={t(i18n, "showcase.component.autocomplete.sections.groupedArrows.title")}
        description={t(i18n, "showcase.component.autocomplete.sections.groupedArrows.description")}
      >
        <div className="w-80">
          <SgAutocomplete
            id="ac-grouped-arrows"
            label={t(i18n, "showcase.component.autocomplete.labels.country")}
            source={mixedGroupSource}
            mapItem={mixedGroupMapItem}
            grouped
            showDropDownButton
            minLengthForSearch={0}
          />
        </div>
        <CodeBlock sampleFile="apps/showcase/src/app/components/sg-autocomplete/samples/setas-no-modo-agrupado.tsx.sample" />
      </Section>

      <Section
        title={t(i18n, "showcase.component.autocomplete.sections.dropdown.title")}
        description={t(i18n, "showcase.component.autocomplete.sections.dropdown.description")}
      >
        <div className="w-80">
          <SgAutocomplete
            id="ac-dropdown"
            label={t(i18n, "showcase.component.autocomplete.labels.country")}
            source={source}
            mapItem={mapItem}
            showDropDownButton
            openOnFocus
          />
        </div>
        <CodeBlock sampleFile="apps/showcase/src/app/components/sg-autocomplete/samples/dropdown.tsx.sample" />
      </Section>

      <Section
        title={t(i18n, "showcase.component.autocomplete.sections.footer.title")}
        description={t(i18n, "showcase.component.autocomplete.sections.footer.description")}
      >
        <div className="w-80">
          <SgAutocomplete
            id="ac-footer"
            label={t(i18n, "showcase.component.autocomplete.labels.country")}
            source={source}
            mapItem={mapItem}
            renderFooter={(query, hasResults) => (
              <button
                type="button"
                className="w-full rounded bg-primary px-3 py-2 text-sm font-semibold text-white"
              >
                {hasResults
                  ? t(i18n, "showcase.component.autocomplete.actions.addQuery", { query })
                  : t(i18n, "showcase.component.autocomplete.actions.addNew")}
              </button>
            )}
          />
        </div>
        <CodeBlock sampleFile="apps/showcase/src/app/components/sg-autocomplete/samples/footer.tsx.sample" />
      </Section>

      <Section
        title={t(i18n, "showcase.component.autocomplete.sections.minLength.title")}
        description={t(i18n, "showcase.component.autocomplete.sections.minLength.description")}
      >
        <div className="w-80">
          <SgAutocomplete
            id="ac-min"
            label={t(i18n, "showcase.component.autocomplete.labels.country")}
            source={source}
            mapItem={mapItem}
            minLengthForSearch={3}
          />
        </div>
        <CodeBlock sampleFile="apps/showcase/src/app/components/sg-autocomplete/samples/tamanho-minimo.tsx.sample" />
      </Section>

      <Section
        title={t(i18n, "showcase.component.autocomplete.sections.samePrefix.title")}
        description={t(i18n, "showcase.component.autocomplete.sections.samePrefix.description")}
      >
        <div className="w-80">
          <SgAutocomplete
            id="ac-same-prefix"
            label={t(i18n, "showcase.component.autocomplete.labels.word")}
            source={samePrefixSource}
          />
        </div>
        <CodeBlock sampleFile="apps/showcase/src/app/components/sg-autocomplete/samples/navegacao-por-teclado.tsx.sample" />
      </Section>

      <Section
        title={t(i18n, "showcase.component.autocomplete.sections.openOnFocus.title")}
        description={t(i18n, "showcase.component.autocomplete.sections.openOnFocus.description")}
      >
        <div className="w-80">
          <SgAutocomplete
            id="ac-open-on-focus"
            label={t(i18n, "showcase.component.autocomplete.labels.country")}
            source={source}
            mapItem={mapItem}
            openOnFocus
          />
        </div>
        <CodeBlock sampleFile="apps/showcase/src/app/components/sg-autocomplete/samples/abrir-ao-focar.tsx.sample" />
      </Section>

      <Section
        title={t(i18n, "showcase.component.autocomplete.sections.radius.title")}
        description={t(i18n, "showcase.component.autocomplete.sections.radius.description")}
      >
        <div className="w-80">
          <SgAutocomplete
            id="ac-radius"
            label={t(i18n, "showcase.component.autocomplete.labels.country")}
            source={source}
            mapItem={mapItem}
            minLengthForSearch={1}
            showDropDownButton
            openOnFocus
            borderRadius={14}
          />
        </div>
        <CodeBlock sampleFile="apps/showcase/src/app/components/sg-autocomplete/samples/border-radius.tsx.sample" />
      </Section>

      <Section
        title={t(i18n, "showcase.component.autocomplete.sections.async.title")}
        description={t(i18n, "showcase.component.autocomplete.sections.async.description")}
      >
        <div className="w-80">
          <SgAutocomplete
            id="ac-async"
            label={t(i18n, "showcase.component.autocomplete.labels.city")}
            delay={200}
            loadingText={t(i18n, "showcase.component.autocomplete.labels.loadingCities")}
            source={async (query: string) => {
              await new Promise((resolve) => setTimeout(resolve, 600));
              return ["Curitiba", "Cuiabá", "Campinas", "Cascavel"].filter((c) =>
                c.toLowerCase().includes(query.toLowerCase())
              );
            }}
          />
        </div>
        <CodeBlock sampleFile="apps/showcase/src/app/components/sg-autocomplete/samples/fonte-assincrona.tsx.sample" />
      </Section>

      <Section
        title={t(i18n, "showcase.component.autocomplete.sections.freeValue.title")}
        description={t(i18n, "showcase.component.autocomplete.sections.freeValue.description")}
      >
        <div className="w-80 space-y-3">
          <SgAutocomplete
            id="ac-free"
            label={t(i18n, "showcase.component.autocomplete.labels.freeText")}
            allowCustomValue
            source={(query: string) =>
              ["Alpha", "Beta", "Gamma"].filter((item) =>
                item.toLowerCase().includes(query.toLowerCase())
              )
            }
          />
          <SgAutocomplete
            id="ac-add"
            label={t(i18n, "showcase.component.autocomplete.labels.clearOnSelect")}
            clearOnSelect
            source={(query: string) =>
              ["Item A", "Item B", "Item C"].filter((item) =>
                item.toLowerCase().includes(query.toLowerCase())
              )
            }
          />
        </div>
        <CodeBlock sampleFile="apps/showcase/src/app/components/sg-autocomplete/samples/valor-livre.tsx.sample" />
      </Section>

      <Section
        title={t(i18n, "showcase.component.autocomplete.sections.maxResult.title")}
        description={t(i18n, "showcase.component.autocomplete.sections.maxResult.description")}
      >
        <div className="w-80">
          <SgAutocomplete
            id="ac-limit"
            label={t(i18n, "showcase.component.autocomplete.labels.maxTwo")}
            maxResult={2}
            source={(query: string) =>
              ["Rio Branco", "Rio Claro", "Rio Grande", "Rio Verde"].filter((item) =>
                item.toLowerCase().includes(query.toLowerCase())
              )
            }
          />
        </div>
        <CodeBlock sampleFile="apps/showcase/src/app/components/sg-autocomplete/samples/limite-de-resultados.tsx.sample" />
      </Section>

      <Section
        title={t(i18n, "showcase.component.autocomplete.sections.defaultValue.title")}
        description={t(i18n, "showcase.component.autocomplete.sections.defaultValue.description")}
      >
        <div className="w-80">
          <SgAutocomplete
            id="ac-default-value"
            label={t(i18n, "showcase.component.autocomplete.labels.city")}
            inputProps={{ defaultValue: "Curitiba" }}
            source={(query: string) =>
              ["Curitiba", "Cuiabá", "Campinas", "Cascavel"].filter((item) =>
                item.toLowerCase().includes(query.toLowerCase())
              )
            }
          />
        </div>
        <CodeBlock sampleFile="apps/showcase/src/app/components/sg-autocomplete/samples/valor-inicial.tsx.sample" />
      </Section>

      <Section
        title={t(i18n, "showcase.component.autocomplete.sections.form.title")}
        description={t(i18n, "showcase.component.autocomplete.sections.form.description")}
      >
        <form className="w-80 space-y-3" onSubmit={handleSubmit((values) => setSubmitted(values.fruit))}>
          <SgAutocomplete
            id="fruit"
            name="fruit"
            control={control}
            label={t(i18n, "showcase.component.autocomplete.labels.fruit")}
            required
            requiredMessage={t(i18n, "showcase.component.autocomplete.labels.chooseFruit")}
            source={(query: string) =>
              ["Banana", "Laranja", "Uva"].filter((item) =>
                item.toLowerCase().includes(query.toLowerCase())
              )
            }
          />
          <SgButton type="submit">{t(i18n, "showcase.component.autocomplete.labels.send")}</SgButton>
          {submitted ? <p className="text-sm">{t(i18n, "showcase.component.autocomplete.labels.sent", { value: submitted })}</p> : null}
        </form>
        <CodeBlock sampleFile="apps/showcase/src/app/components/sg-autocomplete/samples/dentro-de-um-formulario.tsx.sample" />
      </Section>

      <Section
        title={t(i18n, "showcase.component.autocomplete.sections.playground.title")}
        description={t(i18n, "showcase.common.playground.description.withComponent", { component: "SgAutocomplete" })}
      >
        <SgPlayground
          title="SgAutocomplete Playground"
          interactive
          codeContract="appFile"
          playgroundFile="apps/showcase/src/app/components/sg-autocomplete/sg-autocomplete.tsx.playground"
          height={620}
          defaultOpen
        />
      </Section>

      <ShowcasePropsReference
        id="props-reference"
        title={t(i18n, "showcase.component.autocomplete.props.title")}
        rows={autocompletePropsRows}
      />

      {aiComponent ? <ComponentAiPropsTable component={aiComponent} /> : null}
      <div aria-hidden="true" className="pointer-events-none" style={{ height: `calc(${anchorOffset}px + 40vh)` }} />
    </div>
    </I18NReady>
  );
}


