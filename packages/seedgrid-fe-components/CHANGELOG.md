# Changelog

## Nao publicado

### SgAutocomplete: texto solto, defaultValue, setas e value externo (P243)

Os itens abaixo saem juntos numa unica versao do `@seedgrid/fe-components` (o numero e decidido na publicacao). O texto solto (primeiro item abaixo) nao muda props nem tipos exportados; o arquivo interno `inputs/defaultMapItem.ts` nao e exportado. As demais entradas desta versao (`defaultValue` direto, `required`/`ariaDescribedBy`, `SgBadge`) estao descritas em seus proprios itens.

- **Texto solto sem `mapItem` (correcao):** `source` devolvendo texto, numero ou objeto sem `id`+`label` (por exemplo `["Alfa", "Beta"]`) passa a funcionar: a opcao mostra o texto (antes saia sem texto, e o Enter deixava o campo vazio) e o aviso de `key` do console some; o aviso "Cannot update a component while rendering SgAutocompleteBase" do `next dev`, que vinha desse mesmo defeito, tambem some. Objeto que ja e item (`id` texto/numero e `label` texto) passa **inalterado** (campos extras como `icon` e `description` chegam ao `renderItem`, ao `onSelect` e ao `renderValue`); os demais usam o mesmo mapeamento padrao do `SgCombobox` (`id ?? value ?? key ?? label`, `label ?? name ?? description ?? title`). Com `mapItem` proprio nada muda.
- **`disabled` sem `mapItem`:** num objeto que ja e item, `disabled: true` continua sem efeito (so `enabled: false` desabilita; ou use `mapItem`). No mapeamento padrao (objetos sem `id`+`label`), `disabled: true` vira `enabled: false`.
- **`inputProps.defaultValue` (correcao):** o campo ficava vazio. Agora o `defaultValue` (texto ou numero) e o texto inicial e vale como valor ja aceito: o primeiro `onExit` sem edicao nao limpa o campo nem chama `onChange("")`. `value` explicito vence, e o `defaultValue` deixa de ir ao `<input>` (some o aviso "both value and defaultValue"). **Limitacao conhecida:** com `control`/`Controller` o formulario manda: sem valor inicial nele, `field.value ?? ""` vence o `defaultValue` (direto ou de `inputProps`) e o campo fica vazio; ponha o valor em `defaultValues` do `useForm`. Showcase: exemplo novo "Texto inicial (defaultValue)".
- **`defaultValue` direto (P243.F4.T32):** `<SgAutocomplete defaultValue="x" />` (texto ou numero) tem a mesma semantica de `inputProps.defaultValue` (inicial, tardio enquanto intocado, valor aceito no primeiro `onExit`, sem `onChange`); vence o de `inputProps`, que continua valendo. `value`, `register` e `control` mandam.
- **`openOnFocus`:** ja corrigido pelo P210.F3.T2 (entrada abaixo); o P243 acrescentou o teste nas condicoes do `seedgrid-report` (fonte assincrona, `mapItem`, `showDropDownButton`, `minLengthForSearch={0}`, `allowCustomValue`, `onSelect`), que fica vermelho se a chamada do `inputProps.onFocus` voltar a ser removida.
- **Setas pulam a opcao desabilitada (mudanca de comportamento):** ArrowDown/ArrowUp percorrem so as opcoes habilitadas, na ordem exibida (em `grouped` e sem grupo), sem circular; a opcao desabilitada continua na lista, com `aria-disabled`, mas nunca e a opcao ativa (`aria-activedescendant`), e hover, clique e Enter nao a escolhem; se todas estiverem desabilitadas, nada fica ativo. A opcao desabilitada tem `aria-selected="false"` (o leitor de tela deixa de falar "selecionado" nela; reteste no NVDA do exemplo "Navegacao por teclado (mesmo prefixo)": as setas pulam "Prazo"). Isto reverte a regra do P210.F3.T1 (setas paravam nos desabilitados). O Flutter tem a mesma regra (ver o CHANGELOG do `seedgrid_components`).
- **`value` externo com o campo ativo (correcao):** com o cursor no campo (entre `onEnter` e `onExit`), um `value` que vem de fora (por exemplo `form.setValue("campo", "Gama")`) agora e aplicado ao texto; antes era ignorado, e o campo mostrava "Alfa" enquanto o formulario guardava "Gama". So o eco do proprio `onChange` do componente e ignorado, para nao sobrescrever o que o usuario digita. **Limites aceitos (decisao do dono):** (i) com o campo ativo, um valor que o pai normaliza (trim, caixa alta, mascara) e aplicado, porque o componente nunca o emitiu (vale para normalizacao sincrona; a posicao do cursor nao foi medida); (ii) pai assincrono que devolve ecos fora de ordem (a, ab, a) faz o eco "ab" tardio ser aplicado como externo (pisca ou move o cursor); pai sincrono, como o react-hook-form, nao e afetado; (iii) eco que chega depois do `onExit` e aplicado como externo (igual a antes).
- Testes novos: `tests/autocomplete-loose-text-dom.test.mjs`, `tests/autocomplete-default-value-dom.test.mjs`, `tests/autocomplete-disabled-option-dom.test.mjs`, `tests/autocomplete-set-value-focused-dom.test.mjs` e o caso do report em `tests/autocomplete-open-on-focus-dom.test.mjs`; testes de ARIA e de setas do P210 atualizados ao novo contrato das setas.
- Testes de navegador (Playwright, so desenvolvimento, fora do `pnpm test`): `pnpm test:e2e` (Chromium; `E2E_ALL=1` inclui Firefox e WebKit) com `e2e/sg-autocomplete.spec.ts` e `e2e/sg-input-text.spec.ts`; devDependency `@playwright/test`. Nao entra no pacote publicado.
- Showcase: a tabela de props do `SgAutocomplete` ganha `allowCustomValue`, `clearOnSelect`, `maxResult`, `delay`, `loadingText`, `control` e `required` (5 idiomas).
- **Nao provado:** a regra `value` externo so foi exercida com react-hook-form e com pai sincrono; a posicao do cursor em (i) nao foi medida; so Chromium nos testes de navegador.

### Acessibilidade e defaultValue dos campos (P243, decisoes D11 a D22)

Saem na mesma versao do `@seedgrid/fe-components` (o numero e decidido na publicacao). Texto ao leitor: eventos `onEnter`/`onExit`.

**Quebras de API (props ja publicadas):**

- **BREAKING `SgBadge`: `aria-label` passa a `ariaLabel`** (camelCase, **sem apelido** para o nome antigo): quem passava `aria-label` ao `SgBadge` troca para `ariaLabel`. Componentes que herdam atributos de HTML (por exemplo `SgAvatar`, `SgButton`) continuam recebendo o `aria-*` nativo.
- **Nao e breaking (prop ainda nao publicada):** `SgMultiSelect` ganha `ariaDescribedBy` (id de outro elemento que descreve o campo; o valor chega ao campo combinado com o id do erro, sem repetir id). O nome e `ariaDescribedBy`, nao `aria-describedby`.

**Adicionado:**

- **`defaultValue` como prop direta nos 14 campos de texto:** `SgInputText`, `SgInputEmail`, `SgInputPassword`, `SgInputTextArea`, `SgInputTextSearch`, `SgInputCPF`, `SgInputCNPJ`, `SgInputCPFCNPJ`, `SgInputPhone`, `SgInputPostalCode`, `SgInputDate`, `SgInputBirthDate`, `SgInputNumber` e `SgInputCurrency` (nos dois ultimos, `number | string | null`). O mesmo nome do Flutter. **Precedencia nestes 14: se vierem os dois, `inputProps.defaultValue` VENCE o `defaultValue` direto.** Com `value` controlado a prop direta nao e injetada (sem o aviso "controlled and uncontrolled").
- **`SgAutocomplete` tem a precedencia OPOSTA:** no `SgAutocomplete` o `defaultValue` direto (P243.F4.T32, D22) VENCE o `inputProps.defaultValue` (`defaultValue=""` direto deixa o campo vazio mesmo com `inputProps.defaultValue="IP"`). Quem migra codigo entre os dois grupos deve conferir qual dos dois valores quer.
- **`SgInputNumber` e `SgInputCurrency`: `required` e `requiredMessage` (D20):** asterisco no rotulo, `aria-required` e mensagem ao sair do campo vazio (`onExit`). O vazio e `null` e so existe com `emptyValueIsNull`; o `0` e valido; sem `emptyValueIsNull` o vazio vale `0` e `required` so marca visualmente (asterisco). Limite (igual ao `SgInputText`): com erro visivel, um `defaultValue` tardio ou a troca de `required` de `true` para `false` mantem a mensagem ate o proximo `onExit` ou digitacao.
- `SgInputCPF`, `SgInputCNPJ`, `SgInputCPFCNPJ`, `SgInputPostalCode` e `SgInputBirthDate` passam a repassar `required`/`requiredMessage` (asterisco no rotulo e `aria-required`; com `register`/react-hook-form ganham a regra `required`). `SgInputDate` e `SgInputDateTime` tambem repassam `required`.

**Mudancas de comportamento:**

- **`defaultValue` preenche sempre (D15, D17):** o valor padrao que chega DEPOIS da montagem (estado assincrono: vazio na 1a render e o valor depois, sem remontar) e honrado enquanto o campo esta intocado; depois da primeira edicao do usuario (digitar, colar, setas, limpar, arrastar, escolher arquivo) nao sobrescreve o digitado. O formulario (react-hook-form: `register`, `control`) e o `value` controlado continuam mandando e desligam o default tardio. O default tardio nunca dispara `onChange`; nos campos mascarados a mascara e aplicada. Sem prop nova nem mudanca de assinatura. Componentes que passam a acompanhar (hook interno `useLateDefault`): `SgInputText` e os que o envolvem (e-mail, CPF, CNPJ, CPF/CNPJ, telefone, CEP, senha, data), `SgInputTextSearch`, `SgInputTextArea`, `SgInputNumber`, `SgInputCurrency`, `SgInputDateTime`, `SgAutocomplete`, `SgSlider`, `SgStepperInput`, `SgInputOTP`, `SgFileUpload`, `SgTextEditor` e `SgToggleSwitch`. No `SgInputNumber` nunca tinha acompanhado (nem no 2026.11.15 publicado). No `SgTextEditor`, "Carregar HTML" conta como edicao.
- **`SgInputText.handleChange` limpa o erro "obrigatorio" ao digitar valor valido**, so quando o erro e exatamente a mensagem de obrigatorio (corrige `SgInputPhone` e `SgInputEmail`; vale tambem para CPF, CNPJ, CPF/CNPJ, CEP e BirthDate, que passam a repassar `required`). **Limites conhecidos:** um erro de `validation` propria com texto igual ao de obrigatorio tambem some ao digitar; a troca de idioma entre o erro e a digitacao pode deixar a mensagem antiga.
- **`aria-required="true"` em todo campo com `required` (D11, "vamos de C"):** no `<input>`, **sem `required` nativo** (sem balao do navegador), com o asterisco visivel mantido; `required` vence um `aria-required` vindo em `inputProps`. O nome acessivel nao inclui o asterisco.
- **`SgInputPassword`, botao mostrar/ocultar (D18):** fora do Tab (`tabIndex={-1}`) e `aria-hidden="true"`; **reverte** a entrada "Aviso (senha)" do P210 (ver acima). Custo aceito: quem usa so teclado e enxerga nao alcanca o botao pelo Tab. Seletores e2e que buscavam o botao por papel `button` deixam de achar (esta escondido da arvore de acessibilidade).
- **Um so `<label for>` no `SgInputDate` e no `SgInputDateTime` (D12):** antes havia dois rotulos ligados ao mesmo input e o nome acessivel do `SgInputDate` saia "Data Data"; agora sai "Data". Sem mudanca de API. Visual conferido: em 525 estados, 517 identicos e 8 com diferenca de ate 13 px a 1280 px de largura; o rotulo visivel segue em `float`, `top` e `left`.
- **`aria-expanded` no botao de abrir lista (D14)** do `SgCombobox`, `SgMultiSelect` e `SgMultiSelectChips` (`true`/`false` conforme a lista).
- `SgSlider` e `SgStepperInput` compoem o `onChange` interno com o `inputProps.onChange` (antes o `inputProps.onChange` do consumidor SUBSTITUIA o handler interno; agora os dois sao chamados).

**Nao provado / limites:** e2e multi-navegador so roda local (Chromium; `E2E_ALL=1` inclui Firefox e WebKit) e fica fora do `pnpm test` e do CI (D10); a fala real de leitores de tela nao foi medida (so o DOM).

### Listas: Shift+Seta e selecao que acompanha o foco anunciam "selecionado" (P210, SgOrderList/SgPickList)

- A selecao passa a ser aplicada antes de mover o foco; no instante do foco o item novo ja tem `aria-selected` correto, entao o leitor de tela fala "selecionado" no item novo (Shift+Seta no multiple; setas/Home/End no single). Nenhum outro comportamento muda.

### Campos mascarados invalidos agora bloqueiam o envio do formulario (P210, validade)

- **MUDANCA DE COMPORTAMENTO (quebra quem dependia de enviar valor invalido):** `SgInputCPF`, `SgInputCNPJ`, `SgInputCPFCNPJ`, `SgInputPhone`, `SgInputPostalCode` e `SgInputEmail` com valor invalido, **incompleto** inclusive (ex.: CPF com 8 digitos, CEP com 3, telefone com 7), nao enviam mais o `<form>`: nem por clique em "salvar", nem por Enter dentro do campo. Antes a mensagem so aparecia na tela e o formulario aceitava o valor, mesmo sem sair do campo.
- Como: a mensagem de validade passa a ser calculada sempre (mesmo quando o erro novo ainda nao deve aparecer, regra do blur de P210.K/L) e aplicada no `<input>` com `setCustomValidity`, que o navegador usa para bloquear o envio. Ela acompanha valor digitado, `defaultValue`, `setValue`, atribuicao por codigo e `reset` do formulario. Campo desabilitado ou `readOnly` (prop `enabled={false}`, `readOnly`, `inputProps.disabled/readOnly` ou `<fieldset disabled>`) nao bloqueia, nem no navegador nem no `handleSubmit` do react-hook-form, com `register` ou `Controller`, com ou sem `noValidate`: o `rules.validate` do campo devolve valido enquanto ele esta inativo, e volta a validar quando e habilitado. `inputProps.ref` do consumidor continua recebendo o `<input>`.
- Ao tentar enviar, o evento `invalid` mostra o erro do campo (`role="alert"`, `aria-invalid`) e o navegador leva o foco ao primeiro campo invalido. O erro novo continua so no blur durante a digitacao; erro ja visivel continua acompanhando cada tecla; `validateOnBlur={false}` continua mostrando por tecla.
- `required` agora bloqueia o vazio tambem em `SgInputCPF`, `SgInputCNPJ`, `SgInputCPFCNPJ` e `SgInputPostalCode` (a prop era lida so para a mensagem e nao chegava ao `rules.required` do react-hook-form; telefone e e-mail ja bloqueavam).
- react-hook-form: o campo passa a incluir no `rules.validate` a propria validade (junto da regra `validate` do consumidor, funcao ou mapa, que continua valendo). Assim `handleSubmit` cai em `onInvalid` mesmo em `<form noValidate>`, onde o navegador ignora o `setCustomValidity`. Nenhuma prop nova. Quem usa `noValidate` sem react-hook-form continua responsavel por validar no proprio submit (por exemplo com `onValidation`).
- O `required` do campo agora considera `onlyDigits`: valor sem digitos (ex.: "abc" no telefone) da a mensagem de obrigatorio; antes o react-hook-form o considerava preenchido. Uma chave `required` no mapa `rules.validate` do consumidor nao desliga o `required` do campo.
- O `validate` e o `rules.required` do consumidor continuam valendo mesmo com o campo inativo (desabilitado/readOnly); so a validade e o `required` do proprio campo respeitam a inatividade.
- A `validation` do consumidor tambem passa a bloquear o envio (antes so exibia a mensagem).
- Consulta externa (`validateWithPublicaCnpj`, `validateWithViaCep`): enquanto a resposta nao chega o campo nao bloqueia (como antes, falha de rede tambem nao bloqueia); "nao encontrado" bloqueia depois da resposta e deixa de bloquear ao editar o valor.
- Nao mudam: `onEnter`, `onExit`, `onFocus`, `onBlur`, `onChange` e `onValidation` (mesma ordem e mesmos valores por tecla/blur; medido contra a main).
- Interno novo: `src/inputs/fieldValidity.ts`. Testes novos: `p210-validade-dom.test.mjs` (73 testes) e `p210-validade-inativo-dom.test.mjs` (108 testes, campo inativo no react-hook-form). **Paridade:** o Flutter deve decidir o espelho (nao alterado aqui).

### Texto: campo mascarado invalido bloqueia o envio no react-hook-form (P210, so documentacao)

- Descricao de `validateOnBlur` nas metas de `SgInputCPF`, `SgInputCNPJ`, `SgInputCPFCNPJ`, `SgInputPhone`, `SgInputPostalCode` e `SgInputEmail` e o texto da secao "Erro no blur e o caminho de volta" do showcase (5 idiomas) ganham a frase: "Dentro de um <form> com react-hook-form, o campo mascarado inválido bloqueia o envio (inclusive com noValidate); fora de um formulário só mostra o erro no blur. Campo desabilitado, somente leitura ou em <fieldset disabled> não bloqueia." Nenhuma mudanca de comportamento nesta branch.
- **Depende da T1s** (branch `feature/p210-validade`, commit 7e74da3): o comportamento descrito vive la; as duas branches devem ser mescladas e publicadas juntas.

### SgOrderList e SgPickList: listbox APG com roving tabindex (P210.M)

- `SgOrderList` e `SgPickList`: listbox no padrao APG. Os itens deixam de ser `<li role="none"><button role="option">` e passam a ser `<li role="option">` direto no `ul role="listbox"`, com **roving tabindex**: UM Tab stop por listbox (o item ativo: o ultimo focado, senao o primeiro selecionado, senao o primeiro habilitado). Hook novo interno: `src/inputs/useRovingListbox.ts`.
- **MUDANCA DE INTERACAO (quebra quem dependia do comportamento antigo):**
  - No `selectionMode="single"` a selecao acompanha o foco: `onSelectionChange` (e `onChange`/valor de form, se ligados a selecao) **dispara a cada seta**, nao so a cada clique/Espaco. No `multiple` as setas so movem o foco.
  - Seletores e2e quebram: `button[role=option]`, `getByRole('button')` para itens e `[disabled]` nos itens deixam de existir; use `[role=option]` / `getByRole('option')` e `[aria-disabled=true]`. Item desabilitado usa `aria-disabled` e fica fora da navegacao por setas.
  - Quem Tabulava item a item perde esse acesso: agora Tab entra/sai da lista e as setas percorrem os itens (Home/End vao ao primeiro/ultimo; sem circular).
  - Assimetria: Shift+Cima/Baixo estende a selecao so no `SgOrderList`; o `SgPickList` nao tem Shift+seta (Espaco/Enter alternam).
  - Mantidos: clique, duplo clique do PickList, arrastar, `aria-multiselectable`, nomes dos listbox, botoes de mover/transferir; no OrderList, Ctrl+Cima/Baixo/Home/End reordenam e o foco segue o item movido (inclusive com `value` controlado atualizado em outro tick). Foco apos transferir item no PickList cai no body (ja era assim; pendente).
  - **Divergencia com o Flutter (registrar, nao alterado aqui):** o `seedgrid_components` nao tem roving nem setas com selecao acompanhando o foco; o `front-componentes-flutter` deve decidir se espelha.
  - Item desabilitado continua focavel por clique (`tabIndex=-1` e `onFocus`), mas clique, selecao e duplo clique ficam bloqueados; ele fica fora das setas e do Tab.
  - O texto dos itens nao e selecionavel (`select-none`), como ja era nos botoes antigos: Shift+clique e duplo clique nao realcam texto.
  - A devolucao do foco apos Ctrl+seta termina quando o usuario clica ou foca outra coisa, em 2s, ou ao desmontar.
  - `package.json`/versao: nao alterados; ficam a criterio do publicador.
- Testes: `slider-groups-lists-aria-dom.test.mjs` tinha dois testes que exigiam `li role="none"` nos itens; foram reescritos (agora `option`; `none` so na mensagem de vazio e na area de soltar) porque a estrutura mudou de proposito. Testes novos: `p210-m-listbox-roving-dom`, `p210-m-qa-extra-dom`.

### Campos validados: erro novo so no blur (P210.K e P210.L, achados do NVDA)

- **mudanca de comportamento** em `SgInputCPF`, `SgInputCNPJ`, `SgInputCPFCNPJ`, `SgInputPhone`, `SgInputPostalCode` e `SgInputEmail`: o erro NOVO (incompleto/invalido/obrigatorio) so aparece ao sair do campo (blur), nao a cada tecla. O `role="alert"` inserido durante a digitacao era engolido pelo eco do caractere e o NVDA nao falava o erro ao tabular. Erro ja exibido continua atualizando/limpando a cada tecla, e `onValidation` segue a cada tecla. `validateOnBlur={false}` devolve o comportamento antigo (erro a cada tecla).
- Testes e2e que leem o erro durante a digitacao quebram: agora e preciso sair do campo (blur). **Limitacao:** Enter/submit sem sair do campo nao mostra o erro (o componente nao conhece o form; valide no submit ou use `validateOnBlur={false}`).
- `onValidation` de CPF, CNPJ, CPF/CNPJ, telefone e CEP deixa de ser repassado ao `SgInputText`: o consumidor deixa de receber o `null` da validacao interna do `SgInputText` antes da mensagem; recebe a mensagem sem o `null` espurio do `SgInputText`; no caminho assincrono (publicaCnpj, ViaCEP) a mesma mensagem pode chegar na resposta e de novo no blur (1 `role=alert` no DOM) (o `SgInputEmail` ja consumia sozinho).
- Consulta externa (`validateWithPublicaCnpj`, `validateWithViaCep`): sair do campo antes da resposta nao dispara uma segunda consulta (ref "em andamento"); o resultado da consulta em curso passa a ser exibido.
- **Correcao de comportamento (consulta externa):** em `SgInputCNPJ`, `SgInputCPFCNPJ` (`validateWithPublicaCnpj`) e `SgInputPostalCode` (`validateWithViaCep`), a resposta tardia de um valor antigo deixa de sobrescrever o estado do valor atual (o resultado e descartado se o valor mudou ou o campo foi limpo); com um erro antigo exibido, digitar um valor valido limpa o erro enquanto a consulta esta pendente.
- **LIMITACAO CONHECIDA (decisao do dono, nao muda agora):** a validacao de CPF, CNPJ, CPF/CNPJ, telefone, CEP e e-mail so roda na digitacao (`onChange`) e ao sair do campo (`onBlur`). Atribuir o `value` por codigo, `reset()` de formulario ou carregar um registro para edicao NAO revalida nem consulta servicos externos (publicaCnpj/ViaCEP), e um erro ja exibido permanece ate o proximo blur ou tecla. Se o `value` for trocado por fora durante a consulta, a resposta antiga ainda pode gravar o cache/mostrar erro.
- Ao limpar o erro antigo com a consulta pendente, `onValidation` NAO e chamado: o consumidor mantem a mensagem antiga ate a resposta chegar. O `onClear` zerar o ref de consulta e redundancia de seguranca (o `onChange("")` ja zera).
- **Divergencia de paridade com o Flutter:** o `seedgrid_components` valida e exibe o erro a cada tecla; o React agora exibe o erro novo so no blur. Nao alterado no Flutter nem em `DIVERGENCES.md` (a documentar).
- **Nao provado:** a fala real do NVDA nestes campos (so o DOM: alerta inserido no blur, uma vez) e navegadores reais alem do Chrome headless; o precedente do erro externo (`error`) difere entre os campos (`resolveFieldError` vs `error ?? internalError`) e nao foi alterado.
- Testes novos: `tests/p210-l-announce-dom.test.mjs`, `tests/p210-l-qa-borders-dom.test.mjs`, `tests/p210-l-async-extern-dom.test.mjs`.
### SgInputOTP: autoFocus (P210.N)

- Defeito: o OTP nao tinha prop de autofoco (so o `inputProps.autoFocus` nao documentado, que focava sempre o slot 0, mesmo com digitos); ao abrir a tela era preciso clicar. Prop nova `autoFocus` (padrao `false`): ao montar foca o primeiro slot vazio (ultimo se ja completo; nao foca se desabilitado/somente leitura). Showcase `otp-basic` usa `autoFocus`.
- **Mudanca de comportamento:** quem usava `inputProps.autoFocus` com valor preenchido agora cai no primeiro slot vazio (antes: slot 0); a logica e a mesma da prop de topo.
- Consumidor alterado: o scaffold `seedgrid-fe-security` (tela 2FA, `auth/2fa/verify`) passa a usar `autoFocus`. As telas de signup e self-enter nao foram alteradas.
- **Limitacao:** valor controlado que chega depois da montagem nao reposiciona o foco (o foco e decidido uma vez, na montagem).
- Deriva de manifesto: o build tambem gera `SgDatatable.ariaLabel` (ja existente em c8d69ee) em `generated-props.json`; nao entra neste commit.
- Testes: `tests/otp-aria-dom.test.mjs` e `tests/otp-autofocus-p210-n-borders-dom.test.mjs` (bordas: valor inicial, desabilitado/readOnly, inputProps, remontagem).

### Achados do NVDA (Guidepup) de 2026-12-17 (P210.K)

- Showcase de `SgStepperInput`: os exemplos somente leitura, desabilitado e com erro ganham `ariaLabel` (eram falados sem nome; o componente ja suportava a prop).

### Decisoes de acessibilidade do grupo h (P210.F3.T1, decisoes do dono de 2026-12-17)

- **Aviso (CEP):** o `SgInputPostalCode` volta a NAO enviar o placeholder do pais (`00000-000`) ao `<input>`: a nota do grupo g (o placeholder visivel com `labelPosition` diferente de `float`) fica **revogada**; o placeholder e o de antes (o do consumidor, ou o rotulo no modo flutuante). A dica de formato `sr-only` (`<id>-format`, por `aria-describedby`) continua.
- **Aviso (senha), revisto pelo P243 (D18):** o botao mostrar/ocultar do `SgInputPassword` fica FORA da ordem de Tab (`tabIndex={-1}`) e escondido do leitor de tela (`aria-hidden="true"`); so mouse ou toque o alcancam. A decisao anterior do grupo h (botao no Tab, sem `aria-pressed`) foi revogada por seguranca de quem usa leitor de tela: a senha nao e falada nem lida, e nao ha regiao `aria-live` que sopre os caracteres. A regiao de forca, a lista de requisitos e o `aria-describedby` do campo continuam visiveis ao leitor. O botao "gerar senha" nao muda (continua fora do Tab). Ver a secao "Acessibilidade e defaultValue dos campos (P243)".
- `SgMultiSelect` e `SgMultiSelectChips`: o `listbox` ganha nome acessivel: `aria-labelledby` para o rotulo visivel (`<id>-label`; no Chips o `<label>` agora tem esse id) ou, sem rotulo, `aria-label` com o `placeholder`.
- `SgDatatable` (cartoes com `selectionMode`): prop nova `ariaLabel` (string) aplicada ao `role="listbox"` da lista de cartoes; omitida, usa o titulo da tabela (`title`/`groupBoxProps.title`); sem titulo, a lista fica sem nome.
- `SgPickList`: os dois `listbox` (origem e destino) ganham `aria-label`: `sourceHeader`/`targetHeader` do consumidor, ou as novas chaves i18n `components.picklist.sourceListLabel`/`targetListLabel` (5 idiomas).
- `SgInputPhone`: a dica `sr-only` mostra celular e fixo (`(00) 00000-0000` e `(00) 0000-0000`) pela nova chave `components.inputs.phoneFormatHint` (5 idiomas); o `SgInputPostalCode` segue com `components.inputs.formatHint` (formato unico).

### SgCombobox: item desabilitado no mapeamento padrao (P210.F3.T1, grupo j)

- O `mapItem` padrao repassava `disabled` ao item, mas o componente le `enabled`; por isso um item `{ disabled: true }` ficava selecionavel. Agora o mapeamento padrao aceita `disabled: true` ou `enabled: false` (e repassa `enabled`): o item fica `aria-disabled`, alcancavel pelas setas e nao selecionavel por clique nem Enter (contrato do grupo c). `SgPeriodSelector`/`SgYearPartSelector` nao tem mapeamento proprio.
- **Mudanca de comportamento:** quem passava `disabled: true` (ou `enabled: false`) sem `mapItem` via o item selecionavel; agora ele fica desabilitado. Sem prop nova. Teste novo: `tests/combobox-disabled-item-dom.test.mjs`.

### SgAutocomplete: setas seguem a ordem exibida no modo agrupado (P210.F3.T1)

- Com `grouped`, ArrowDown/ArrowUp passam a seguir a ordem em que os itens aparecem na tela (por grupo), nao a ordem do array de dados; a abertura por teclado ja usava essa ordem. Itens desabilitados deixaram de ser alcancaveis pelas setas (ver "SgAutocomplete: texto solto, defaultValue, setas e value externo" acima); nas pontas a seta nao circula. Home/End seguem movendo o cursor do texto. Sem mudanca de props publicas.
- **Mudanca de comportamento:** quem tinha dados fora da ordem dos grupos via a seta pular entre grupos; agora ela segue a tela. O Flutter precisa do espelho do exemplo novo "Setas no modo agrupado" do showcase.
- Testes novos: `tests/autocomplete-group-arrows-dom.test.mjs`.

### SgMultiSelect, SgMultiSelectChips, SgCameraCapture e SgInputOTP: acessibilidade (P210.F3.T1)

- `SgMultiSelect` e `SgMultiSelectChips`: o campo (`role="combobox"`) ganha `aria-controls` (so aberto, apontando para o listbox no portal) e `aria-activedescendant` (opcao destacada pelas setas; com `searchable`, a caixa de busca e quem carrega os dois); as opcoes ganham `id` e `aria-disabled` quando desabilitadas ou ao atingir `maxSelected`. A seta para cima passou a funcionar a partir do campo (antes so com o foco na lista).
- `SgCameraCapture`: regiao `role="status"` (`aria-live="polite"`, so para leitor de tela) anuncia "iniciando", "pronta" e "foto tirada"; textos novos `components.inputs.camera.ready` e `.captured` nos 5 idiomas. Erro continua no `role="alert"`.
- `SgInputOTP`: o grupo ganha `aria-describedby` apontando para a dica (`<id>-hint`) e o erro (`<id>-error`, agora com `role="alert"`); regiao `aria-live="polite"` nao verbosa: anuncia "codigo completo" ao completar e "faltam N" apenas na primeira interacao e ao sair do campo incompleto (nada a cada tecla nem no carregamento); textos `components.inputs.otp.remaining` e `.complete` nos 5 idiomas.
- Sem mudanca de props publicas. Testes novos: `tests/multiselect-aria-dom.test.mjs`, `tests/otp-aria-dom.test.mjs`, `tests/camera-aria-dom.test.mjs`. **Aviso:** o teste de caracterizacao `SgMultiSelect aberto` em `tests/input-heirs-characterization-dom.test.mjs` afirmava a ausencia de `id`/`aria-controls`/`aria-activedescendant` e foi atualizado.

### SgDatatable (cartoes) e SgRating: teclado e anuncio para leitor de tela (P210.F3.T1)

- `SgDatatable` no modo cartoes: com `selectionMode`, a lista passa a `role="listbox"` (`aria-multiselectable` na selecao multipla) e cada cartao a `role="option"` com `aria-selected` explicito (true/false) e `tabIndex` roving; setas/Home/End movem o foco e Enter/Espaco alternam a selecao (so quando o foco esta no proprio cartao, nao nos botoes internos). Sem `selectionMode` continua `list`/`listitem`. "Carregando" e "vazio" ficam numa regiao `role="status"` (`aria-live="polite"`) sempre montada. O modo tabela nao muda.
- **Aviso para quem testa:** testes de consumidor que buscam `getByRole('listitem')` nos cartoes com selecao devem trocar para `getByRole('option')`.
- `SgRating`: as estrelas viram um `role="slider"` (um unico foco; `aria-valuemin/max/now`, `aria-valuetext` "N de M", `aria-labelledby` no rotulo, `aria-readonly`, `aria-disabled`, `aria-required`, `aria-invalid`); setas mudam o valor (passo 1, ou 0,5 com `allowHalf`), Home zera e End vai ao maximo. Nova chave i18n `components.rating.valueText` (5 idiomas). Sem mudanca de props publicas nem de visual.
- Testes novos: `tests/datatable-cards-aria-dom.test.mjs`, `tests/rating-aria-dom.test.mjs`.

### Acessibilidade dos demais campos e dialogos (P210.F3.T1, grupo g)

- `SgInputNumber`: erro de validacao ligado ao `<input>` (`aria-invalid`, `aria-describedby` combinado com o do consumidor; texto de erro com `id` `<id>-error` e `role="alert"`). `SgInputDate` e `SgInputDateTime` ja herdavam do `SgInputText`.
- `SgInputPhone` e `SgInputPostalCode`: dica de formato so para leitor de tela (`<id>-format`, `sr-only`) ligada por `aria-describedby`; nova chave i18n `components.inputs.formatHint` (5 idiomas). O `SgInputPostalCode` passa a enviar o placeholder do pais (ex.: `00000-000`) ao `<input>` (**mudanca visual** com `labelPosition` diferente de `float`; o `placeholder` do consumidor prevalece).
- `SgFileUpload` (e `SgImageUpload`, que o compoe): "carregando" vira regiao `role="status"` com `aria-live="polite"` sempre presente e a zona ganha `aria-busy`.
- `SgDialog`/`SgConfirmationDialog`: com `title` ReactNode (nao string) o dialogo e nomeado por `aria-labelledby` apontando para o titulo renderizado, em vez do texto generico; `title` string e `ariaLabel` seguem em `aria-label`.
- `SgSlider`: texto de erro com `id` e `role="alert"` ligado ao `<input>` por `aria-describedby`.
- `SgCheckboxGroup`: removidos `aria-readonly`/`aria-required` do `role="group"` (nao suportados); `SgCheckboxGroup`/`SgRadioGroup`: erro com `id` `<id|name>-error`, `role="alert"` e `aria-describedby` no grupo (`aria-invalid` tambem no `radiogroup`).
- `SgPickList`/`SgOrderList`: `<li>` dentro do `listbox` com `role="none"`; o `listbox` do `SgOrderList` ganha `aria-label` com o titulo.
- Sem mudanca de props publicas. Testes novos: `tests/number-date-aria-dom.test.mjs`, `phone-postalcode-aria-dom`, `upload-busy-aria-dom`, `dialog-title-aria-dom`, `slider-groups-lists-aria-dom`.

### SgTextEditor e SgInputPassword: barra de ferramentas e anuncio de forca acessiveis (P210.F3.T1)

- `SgTextEditor`: a barra ganha `role="toolbar"` com `aria-label` (chave i18n nova `components.textEditor.toolbarAriaLabel`, nos 5 idiomas). Os botoes de alternancia (negrito, italico, sublinhado, tachado, subscrito, sobrescrito, marcadores, numeracao e os 4 alinhamentos) escrevem `aria-pressed` conforme o estado ativo; botoes de acao (link, imagem, recuo, limpar) nao. Sem mudanca de props nem de visual.
- `SgInputPassword`: nova regiao `role="status"`/`aria-live="polite"` (`sr-only`, sempre no DOM) com um resumo curto ("Forca da senha: media. Requisitos pendentes: 2."); o texto so muda quando o nivel de forca ou o conjunto de requisitos pendentes muda, entao digitar sem mudar nada nao anuncia. A barra de forca ganha `role="meter"` com `aria-valuenow`/`aria-valuemax`/`aria-valuetext`; a lista de requisitos ganha `id` `<id>-requirements` e entra no `aria-describedby` do campo (junto do erro herdado do `SgInputText`). Chaves i18n novas `components.password.strength.*`, `pendingCount` e `allMet` (5 idiomas).
- O botao mostrar/ocultar continua trocando o rotulo (nao recebe `aria-pressed`: rotulo que muda e `aria-pressed` juntos seriam lidos invertidos duas vezes).
- **Aviso para quem testa:** o `aria-describedby` do campo de senha passa a conter `<id>-requirements` quando ha requisitos pendentes, e a barra de forca passa a ser `role="meter"`. Testes que comparam o `aria-describedby` exato devem ser ajustados. Testes novos: `tests/text-editor-aria-dom.test.mjs`, `tests/input-password-aria-dom.test.mjs` (a caracterizacao de `SgInputPassword` em `tests/input-heirs-characterization-dom.test.mjs` foi atualizada).

### SgCombobox: combobox select-only com listbox acessivel (P210.F3.T1, grupo c)

- O `<input>` (somente leitura) passa a ser `role="combobox"` com `aria-haspopup="listbox"`, `aria-expanded`, `aria-controls` (so com a lista aberta, apontando para `<id>-listbox`, que existe no DOM mesmo em portal) e `aria-activedescendant` (a opcao destacada). Padrao APG "Select-Only Combobox".
- O popup ganha `role="listbox"` com nome acessivel igual ao do campo; cada item e `role="option"` com id `<id>-option-<indice>`, `aria-selected` (a opcao destacada) e `aria-disabled` quando `enabled === false`; no modo `grouped`, cada grupo e `role="group"` rotulado pelo cabecalho (`<id>-group-<n>`).
- "Carregando" e "vazio" sao anunciados numa regiao `role="status"`/`aria-live="polite"`; o texto visual fica fora do listbox e com `aria-hidden`.
- Teclado: Home/End com a lista aberta destacam a primeira/ultima opcao (antes eram ignorados); setas, Enter, Espaco, Esc, Tab e a busca por prefixo nao mudam. `openOnFocus` continua funcionando.
- `SgPeriodSelector` e `SgYearPartSelector` herdam tudo (usam o `SgCombobox`). O erro acessivel (`aria-invalid`/`aria-describedby`/`role="alert"`) ja vinha do `SgInputText`.
- **Aviso para quem testa:** o campo do `SgCombobox` (e dos dois seletores) passa a ter `role="combobox"`; testes com `getByRole('textbox')` devem trocar para `getByRole('combobox')`. O teste de caracterizacao `input-heirs-characterization-dom.test.mjs` foi atualizado (antes afirmava a ausencia desses atributos).
- Sem mudanca de visual nem de props publicas. Teste novo: `tests/combobox-aria-dom.test.mjs`.

### SgInputTextArea, SgInputCurrency e SgStepperInput: erro de validacao acessivel (P210.F3.T1, grupo b)

- Com erro (prop `error` ou validacao interna), o campo ganha `aria-invalid="true"` e `aria-describedby` apontando para o texto de erro, que passa a ter `id="<id>-error"` estavel e `role="alert"` (mesmo padrao do `SgInputText`). O `aria-describedby` do consumidor (`textareaProps`/`inputProps`) e combinado, nunca sobrescrito; sem erro, nada e emitido alem do que o consumidor passou. Sem mudanca de props publicas.
- Aviso: o `aria-describedby` e o `aria-invalid` do componente agora vencem os do `textareaProps`/`inputProps` apenas quando ha erro; sem erro, o valor do consumidor e preservado.
- Testes novos: `tests/inputs-b-error-aria-dom.test.mjs`.

### SgInputText: respeita o onFocus recebido em inputProps; openOnFocus do SgAutocomplete passa a funcionar (P210.F3.T2)

- Correcao: o `SgInputText` sobrescrevia o `inputProps.onFocus` (o `onFocus` nativo do `<input>`; o `onFocus={handleFocus}` vinha depois do spread), entao o `openOnFocus` do `SgAutocomplete` e do `SgCombobox` nunca abria a lista ao focar. Agora o `handleFocus` chama o `inputProps.onFocus` do chamador e segue com a sincronia do estado preenchido e o `onEnter`. As props publicas `onEnter`/`onExit` nao mudam; `inputProps.onBlur` e `inputProps.onChange` ja eram chamados dentro dos handlers e nao tinham o problema.
- **Mudanca de comportamento:** listas com `openOnFocus` ja ligado passam a abrir ao focar (clique ou Tab). Sem a opcao, nada muda. Sem mudanca de props publicas. Afetados: `SgPeriodSelector` (preset), `SgYearPartSelector` (tres seletores), `SgMenu` (busca), `SgCombobox` (opcao `openOnFocus`), o signup do scaffold do `login-tenancy` (dois campos), o signup do scaffold do `subdomain-tenancy` (dois campos), o `CompanyEditor` do scaffold do `security` e os exemplos do showcase (`sg-autocomplete`: playground, Botao dropdown, Raio da borda e Abrir ao focar; `sg-combobox`: playground e exemplos). O `SgClockThemePicker` **nao** muda: a busca dele deixou de usar `openOnFocus` para nao abrir uma segunda lista por cima da lista com miniaturas.
- Efeito colateral (correcao): o `SgMultiSelect` passa `inputProps.onFocus = () => onEnter?.()`, que antes era codigo morto (sobrescrito pelo `SgInputText`); agora o `onEnter` do `SgMultiSelect` dispara ao focar. E o comportamento esperado, mas e uma mudanca.
- Testes novos: `tests/autocomplete-open-on-focus-dom.test.mjs`.

### SgAutocomplete: combobox com listbox acessivel (P210.F2.T1)

- O `<input>` passa a ser `role="combobox"` com `aria-expanded`, `aria-autocomplete="list"`, `aria-controls` (so com a lista aberta, apontando para o id do popup, que existe no DOM mesmo em portal) e `aria-activedescendant` (a opcao destacada pelas setas ou pelo mouse).
- O popup ganha `role="listbox"` com id estavel `<id>-listbox` e nome acessivel igual ao do campo: `aria-labelledby` para o rotulo visivel (`<id>-label`), ou o `aria-labelledby`/`aria-label` passado em `inputProps`, ou o `placeholder`/`hintText` quando nao ha rotulo; cada sugestao e `role="option"` com id `<id>-option-<indice>`, `aria-selected` (a opcao destacada) e `aria-disabled` quando `enabled === false`. No modo agrupado, cada grupo e `role="group"` rotulado pelo cabecalho (`<id>-group-<n>`).
- "Carregando" e "vazio" sao anunciados numa regiao `role="status"`/`aria-live="polite"` persistente (`sr-only`); o texto visual padrao fica fora do listbox e com `aria-hidden` para nao ser lido duas vezes (`renderEmpty` do consumidor nao e escondido; como ele e um no React sem texto garantido, a regiao continua anunciando `placeholderEmpty`).
- Convive com o erro acessivel do `SgInputText` (P210.F2.T0): `aria-invalid` e `aria-describedby` continuam combinados, sem duplicar.
- Teclado conforme o WAI-ARIA APG (Editable Combobox With List Autocomplete): com a lista fechada, seta para baixo abre e destaca a primeira opcao habilitada, seta para cima abre e destaca a ultima habilitada e Alt+seta para baixo abre sem destacar (com fonte assincrona, o destaque entra quando os itens chegam). "Primeira" e "ultima" seguem a ordem exibida (no modo agrupado, a ordem dos grupos na tela). A seta so abre com o texto no `minLengthForSearch` ou acima: abaixo dele (inclusive com o campo vazio e minimo > 0) nada muda, a fonte nao e chamada e a tecla segue nativa, como antes. O botao de dropdown continua abrindo abaixo do minimo, como ja era. Home/End e setas para a esquerda/direita com uma opcao destacada tiram o destaque (o `aria-activedescendant` some) e o cursor anda no texto, como antes. Setas para cima/baixo com a lista aberta, Enter e Esc nao mudam.
- **Aviso para quem testa:** o campo do `SgAutocomplete` passa a ter `role="combobox"`. Testes que o buscam com `getByRole('textbox')` devem trocar para `getByRole('combobox')`; `getByRole('listbox')` e `getByRole('option')` (com a lista aberta) passam a funcionar.
- Sem mudanca de visual nem de props publicas. Teste novo: `tests/autocomplete-combobox-aria-dom.test.mjs`.

### SgInputText: erro de validacao acessivel (P210.F2.T0)

- Com erro (prop `error` ou validacao interna), o `<input>` passa a ter `aria-invalid="true"` e `aria-describedby` apontando para o texto de erro, que ganha `id` estavel `<id>-error` e `role="alert"` (mesmo padrao do `SgFileUpload`/`SgToggleSwitch`). Leitor de tela anuncia o erro e o associa ao campo.
- O `aria-describedby` passado em `inputProps` e combinado com o do erro (sem sobrescrever nem repetir id); sem erro, fica so o do consumidor. Sem erro, nada muda no DOM.
- Vale tambem, sem codigo proprio, para os herdeiros: `SgInputCPF`, `SgInputCNPJ`, `SgInputCPFCNPJ`, `SgInputEmail`, `SgInputPhone`, `SgInputPostalCode`, `SgInputTextSearch` e `SgAutocomplete`. `SgInputTextArea`, `SgInputCurrency` e `SgStepperInput` ficam para a F3 do P210.
- O rotulo visivel (`<label>`, nas posicoes float, top e left) ganha `id` estavel `<id>-label`, usado pelo `SgAutocomplete` para nomear o listbox.
- Sem mudanca de visual nem de props publicas. Teste novo: `tests/inputs-error-aria-dom.test.mjs`.

### fe-core: tempo limite no createApiClient (P192)

- `createApiClient` agora tem tempo limite: `timeoutMs` no config (padrao `DEFAULT_API_TIMEOUT_MS` = 60 s) e por chamada (`options.timeoutMs`, vence o do config; `0` = sem limite). Vale por tentativa, ate o corpo da resposta ser lido.
- Estourou: lanca `ApiTimeoutError` (herda de `ApiClientError`, `status` 504, `code` `REQUEST_TIMEOUT`, `responseBody` `{ code, title, status, detail }`) com mensagem fixa ("A operação demorou mais de 1 minuto e foi interrompida. Confira se ela foi concluída antes de repetir."), que `extractApiErrorMessage` ja exibe. Sem retry no tempo limite; a operacao pode ter sido concluida no servidor.
- Combina com o `signal` do chamador: se ele abortar, a requisicao aborta e o erro continua sendo `AbortError` (nao vira tempo limite).
- Comportamento novo por padrao: chamadas que antes ficavam abertas indefinidamente passam a ser interrompidas aos 60 s. Para operacoes longas, suba o limite na chamada (`timeoutMs`) ou use `0`.

### fe-core: o cliente HTTP nao imprime mais a requisicao no console (P193, seguranca)

- `createApiClient` imprimia, SEM condicao e em todo app, 12 saidas no console: o curl da requisicao (com `Authorization`), URL, metodo, **corpo (senhas no login e na troca de senha)**, cabecalhos, o objeto da resposta, o erro e o texto/JSON de toda resposta. Todas foram removidas, sem trocar por outro log.
- `formatCurlCommand` (exportada, so formata; ninguem a chama mais) passa a mascarar `Authorization`, `Cookie` e `x-api-key` como `[REDACTED]`. O corpo continua como veio: nao logue em producao.
- Teste `tests/no-console-log.test.mjs`: reprova `console.log/debug/info` em `src/` do fe-core e prova que uma requisicao nao imprime nada.

### SgNotificationBell: acao ao abrir por tipo de notificacao (P186)

- Novo registro de acoes por tipo: `registerNotificationAction(type, { label?, icon?, run })` (devolve a funcao que desfaz), `unregisterNotificationAction(type)` e `getNotificationAction(type)`. Cada modulo registra os tipos que emite; o sino nao conhece tipo nenhum e o host nao precisa de `switch`.
- `SgNotification` ganha `actionable?: boolean` (o backend declara que ESTA notificacao ainda e abrivel). O item so e clicavel com `actionable=true` E acao registrada; sem o campo ou com `false` e informativa (o clique so marca como lida). `actionable=true` sem acao registrada fica informativa e avisa uma vez por tipo no console.
- Nova prop `actions` (acoes por tipo so da instancia, com prioridade sobre o registro). `run` recebe a notificacao (o `payload` so traz identificadores); se lancar erro, o painel fica aberto com a mensagem do erro (novas chaves i18n `bell.openFailed` e `bell.openFailedNoReason`).
- `onOpen` continua como valvula de escape (roda depois da acao do tipo). `types[tipo].onOpen` continua funcionando.

## 2026.12.2 - 2026-12-11

### SgInputNumber e SgInputCurrency: separador decimal no teclado do celular (P233, correcao)

- No teclado virtual (Android/Gboard) a virgula e o ponto chegam como tecla "Unidentified" e o texto entrava pelo `onChange`, que relia o campo inteiro: "12,00" + "," virava "1.200,00" e a casa decimal travava ("1.200,50" e nao saia do lugar). Digitos isolados tambem podiam ficar na tela fora do valor ("0,005").
- Agora a diferenca entre o texto exibido e o novo vira a tecla equivalente (1 caractere no fim = essa tecla; apagar o ultimo = Backspace), na mesma maquina de teclas do teclado fisico, como o Flutter ja fazia. Trocar o texto inteiro (autopreenchimento) segue a regra de colar. O campo sempre volta a mostrar o valor formatado.
- Nesta correcao o teclado fisico nao muda (a mudanca do teclado fisico com o cursor no meio e da P233.D4, na secao abaixo). Teste `tests/number-currency-soft-keyboard-p233.test.mjs`.
- Showcase do SgInputCurrency: o exemplo "Moeda" (BRL) usava `name="total"`, o mesmo do exemplo Basico; o formulario escrevia o numero cru de um campo no outro ("1234"). Passa a usar `name="brl"`, como no snippet.

### SgInputNumber e SgInputCurrency: colar e autopreencher respeitam o idioma (P233.F2.T3, correcao)

- Colar, autopreencher ou trocar o texto inteiro tratava o ultimo `.` ou `,` como decimal sem olhar o idioma: em pt-BR, colar `1.234` dava 1 (decimals 0) ou 1,23 (decimals 2).
- Agora o texto do usuario e lido pelo idioma (separadores de exibicao; no SgInputCurrency, os da moeda no idioma): com os dois separadores, o ultimo e o decimal; so o decimal do idioma, ele e o decimal; so o milhar do idioma, e milhar quando todo grupo depois da 1a ocorrencia tem 3 digitos, senao e o decimal. pt-BR: `1.234` = 1234, `1.234.567` = 1234567, `12.5` = 12,5, `1234.56` = 1234,56. en-US espelhado: `1,234` = 1234, `12,5` = 12.5.
- O valor das props e do formulario (`inputProps.value`/`defaultValue`, defaultValues, setValue, register), number ou string, continua canonico: ponto sempre decimal, sem milhar (`"1.234"` = 1,234 em pt-BR). Digitar nao muda. Sem prop nova ou removida.
- Ler, colar, digitar, exibir e emitir ficam num so lugar, usado pelos dois componentes (`src/inputs/numberParse.ts`, interno): o `normalizeState` duplicado em cada arquivo saiu.
- Teste `tests/number-currency-locale-parse-p233.test.mjs` (matriz componente x idioma x decimals x ler/colar/digitar).

### SgInputNumber e SgInputCurrency: edicao no meio do texto lida pelo idioma (P233.D4, mudanca de comportamento do teclado fisico e do virtual)

- Inserir ou apagar 1 caractere, ou trocar um trecho selecionado por no maximo 1 caractere, em qualquer posicao que nao seja a tecla no fim, e lido estritamente pelo idioma: o milhar do idioma sai e o decimal do idioma e o decimal (havendo dois, vale o ultimo). Vale no teclado virtual (diferenca de texto, com o caret) e no **teclado fisico com o caret no meio ou trecho selecionado**: antes o teclado fisico ignorava o caret e a tecla ia para o fim.
- Exemplos: pt-BR decimals 0, apagar o `2` de `1.234` dava 1 (teclado virtual) ou 123 (teclado fisico); agora da 134. pt-BR decimals 2: `1.234,50` + `9` depois de `1.` = `19.234,50`; `2,50` com `50` selecionado + `7` = `2,70` (antes `2,57` no teclado fisico). en-US espelhado. O caret volta ao fim depois da edicao.
- Tecla que nao edita nada no cursor nao faz nada: Backspace com o caret no inicio e Delete com o caret no fim (antes apagavam o ultimo digito).
- Edicao que nao muda o valor nao grava, nao emite `onChange` e nao marca o campo como interagido: tecla nao numerica no meio (`a`, espaco, o separador de milhar do idioma) e apagar o separador de milhar (`1.234,50` continua `1.234,50`).
- `_` com o cursor no meio ou sobre um trecho selecionado troca o sinal, como antes do P233 e como no fim do texto (respeita `allowNegative`; com `allowNegative=false` nao faz nada e nao emite). Nao entra no texto nem apaga a selecao. Vale no teclado fisico e no virtual (decisao do dono, 2026-12-11).
- Sem mudanca: a tecla no fim (inclusive Backspace no fim), tudo selecionado, colar e autopreencher. Sem prop nova ou removida. Teste `tests/number-currency-text-edit-p233.test.mjs`.

## 2026.11.14 - 2026-11-17

### BREAKING: SgInputNumber e SgInputCurrency sem `required` e `requiredMessage`

- As props `required` e `requiredMessage` foram **removidas** de `SgInputNumber` e `SgInputCurrency` (tipos, asterisco no rotulo e validacao). Para exigir um valor use
  `minValue` e `minValueMessage` (ex.: `minValue={0.01} minValueMessage="Informe um valor maior que zero."`).
- O zero passa a contar como valor: `minValue` e `maxValue` validam tambem o `0` (antes o zero era tratado como vazio e pulava os limites).
  Com `emptyValueIsNull`, o campo vazio de verdade (`null`) continua sem erro de limite.
- `Ctrl+A` seguido de digito substitui o valor; `Backspace`/`Delete` com tudo selecionado apaga tudo.
- Com `register`, o valor inicial vindo do formulario e formatado no idioma (`"0.00"` aparece como `0,00` em pt-BR em `SgInputCurrency`).
- A mensagem padrao de `minValue`/`maxValue` usa o separador decimal do idioma (pt-BR `0,01`; en-US `0.01`).

### SgMultiSelect e SgMultiSelectChips: `requiredMessage` e obrigatorio fora de formulario

- Nova prop `requiredMessage` (mensagem para ausencia de valor). Os chips mostram o erro de `required` tambem fora de um formulario.

### SgButton: `onClick` aceita Promise com loading automatico

- `onClick` pode devolver uma `Promise`: enquanto pendente o botao fica em `loading` (`aria-busy`), cliques sao ignorados e o erro e relancado.
  `onClick` sincrono continua igual.

### Arraste do cartao: `draggable` com tres estados em SgCard, SgClock e SgCalendar

- `SgClock` e `SgCalendar` ganham a prop `draggable` no topo (`undefined` = automatico, arrasta a partir de 640 px; `true` = sempre; `false` = nunca), com prioridade sobre `cardProps.draggable`.
  `SgCard` avulso continua nao arrastavel por padrao. Sem `id`/`dragPersistKey` o `SgClock` nao persiste a posicao, e posicao salva fora da tela e descartada.

### Campos mascarados: detalhes

- Valor externo (`value`, `defaultValue`, `setValue`) maior que a mascara e cortado nela, como ao digitar ou colar; colar telefone com DDI `+55` tira o `55`.
  As secoes seguintes (mascara, numero sempre numero, `valueMode`) fazem parte do mesmo lote.

### Tema (`@seedgrid/fe-theme`): cor de destaque com contraste garantido

- O tema escolhe, a partir da cor semente, o tom que garante contraste minimo de 4,5:1 (claro escurece, escuro clareia so o que falha): texto sobre fundo, texto do contorno
  (tom 600), anel de foco solido e rotulos. Fundo cheio de botao usa a cor pura da semente (`--primary-fill`/`--destructive-fill`). No tema claro, borda, anel e rotulo dos campos usam a cor pura
  da semente. No editor de tema do showcase, a cor livre avisa quando o contraste e baixo e o seletor tem 7 cores predefinidas (o amarelo saiu).

### Tema: vermelho de erro com texto branco legivel (selo e avatar `danger`)

- O numero do selo do `SgNotificationBell` (e o texto de `SgBadge`/`SgAvatar` com `severity="danger"`) saia PRETO sobre o vermelho (o branco dava ~3,8:1 e o tema caia no preto). Agora o
  `--destructive` escurece so o necessario para o BRANCO passar em 4,5:1 (claro `#E7200D`, 4,56:1; escuro `#E62514`, 4,53:1) e o texto fica branco, nos dois modos e com qualquer vermelho
  customizado (`error`). O degrau `--sg-error-500` acompanha. O botao `danger` (fundo `--sg-error-fill`) nao muda.

### Tema: botao `danger` e cor `info` com texto branco

- O botao `danger` no tema escuro (antes texto preto) e o botao, o selo e o avatar `info` (claro e escuro) passam a ter texto BRANCO com contraste >= 4,5:1. O fundo escurece so o necessario
  (`darkenForWhiteText`), com a mesma cor nos dois temas; hover e active escurecem a partir dele. Alerta e link nao mudam.

### Showcase

- Aviso "gire o aparelho" com o celular deitado (paisagem e altura menor que 500 px), nos 5 idiomas.

### BREAKING: campos com mascara entregam sempre o valor mascarado

- `SgInputCPF`, `SgInputCNPJ`, `SgInputCPFCNPJ`, `SgInputPhone` e `SgInputPostalCode` entregam o valor **mascarado**
  (`529.982.247-25`, `(11) 98765-4321`, `01310-100`) em qualquer caminho: `onChange` standalone, `control` (Controller) e `register`,
  tanto digitado quanto setado por codigo (`defaultValues`, `setValue`, `reset`, `value`). Antes, `control` entregava o texto cru.
- A entrada aceita texto cru ou ja mascarado e converte; nao ha prop nova.
- Quem precisa so dos digitos deve limpar ao usar: `value.replace(/\D/g, "")`.
- Limites conhecidos: com `control`, se `defaultValues` vier cru o campo normaliza para mascarado e o formulario passa a constar como alterado (dirty);
  com `register`, `reset({ campo: cru })` nao atualiza o DOM de campos nao controlados (comportamento do react-hook-form), mascare o valor ao resetar.

### SgInputNumber e SgInputCurrency: texto posto por codigo vira numero no formulario

- `defaultValues`, `setValue` e `initialValue` com texto (`"37.5"`) passam a ser gravados no formulario como `number` (`37.5`) logo na montagem/atribuicao, nao so apos a primeira edicao. No React isso vale com `control`; o campo normaliza e o formulario pode constar como alterado (dirty).

### BREAKING: SgInputNumber e SgInputCurrency emitem sempre numero

- `onChange`, o valor gravado no formulario (react-hook-form) e `onExternalChange` agora entregam `number`
  (antes entregavam texto, como `"37.00"`). Com `emptyValueIsNull`, campo vazio entrega `null`; sem ele, entrega `0`.
- `defaultValues`, `setValue`, `reset` e a prop `value` continuam aceitando numero **ou** texto (`"37.5"`).
- A prop `emptyValue` (`"null" | "zero"`) foi **removida**, sem alias. Use `emptyValueIsNull` (boolean, padrao `false`):
  `emptyValue="null"` vira `emptyValueIsNull`; `emptyValue="zero"` (padrao) nao precisa de prop.
- O numero e um `double`. Valores com muitas casas decimais nao sao preservados de forma exata
  (uma prop explicita para texto fica para uma versao futura).
- Backends que esperavam texto devem converter ou aceitar numero no JSON.
- `validation` de SgInputNumber/SgInputCurrency agora recebe `number | null` (antes `string`):
  `validation={(v) => v !== null && v >= 1000 ? null : "Minimo 1000"}`. Vazio tambem chama `validation`: recebe `0` (padrao) ou `null` (com `emptyValueIsNull`);
  `onValidation` segue `(message: string | null) => void`.

### SgInputDateTime: modo do valor (`valueMode`) — BREAKING no padrao

- Nova prop `valueMode`: `"local"` (padrao, `2026-01-15T10:30`), `"utc"` (`2026-01-15T13:30:00Z`) ou `"offset"`
  (`2026-01-15T10:30:00-03:00`, com o deslocamento do `timeZone`). Vale para o primeiro argumento de `onChange` e para o valor
  gravado no formulario (`control`); `value`, `defaultValue`, `defaultValues` e `setValue` aceitam qualquer um dos formatos
  (texto sem fuso e o relogio do proprio campo, no `timeZone`). `timeZone` continua: `local` (dispositivo), `UTC`, `+03:00` ou IANA.
- **Mudanca que quebra:** antes o primeiro argumento de `onChange` era sempre o instante UTC com milissegundos
  (`2026-11-03T17:30:00.000Z`); agora o padrao e `local`. Para manter o instante UTC use `valueMode="utc"` (sem milissegundos).
- Com `register`, `utc`/`offset` convertem so o que e digitado; para atribuir por codigo use `control`.

