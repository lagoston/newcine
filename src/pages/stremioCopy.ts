import i18n from 'i18next';

// Os textos da página /stremio (10/12/2026; claude/stremio.md). Moram aqui, no
// pedaço da página, e não em locales/*.json: o idioma inteiro é baixado na
// abertura do site, e a casca já está no limite do orçamento (check:size).
// Entram no i18next quando a página carrega (addResourceBundle), então a
// página continua usando t('stremio.…'). A chave "stremio" não existe nos
// JSON: quando o outro idioma chega, a mistura rasa do i18next não apaga estes
// textos. Os três textos da entrada nas Configurações ficam em settings.stremio*.

export const STREMIO_COPY = {
  pt: {
    "kicker": "Add-on para o Stremio",
    "title": "Os oráculos no Stremio",
    "lead": "Leve as suas fileiras do CineOracle para dentro do Stremio: a Watchlist, a biblioteca, as listas e o que cada oráculo prevê 7 ou mais para você.",
    "readOnly": "O Stremio só lê. Nota, Watchlist e lista continuam sendo daqui: o que você muda no CineOracle aparece lá em poucos minutos.",
    "statusLive": "Conectado · o Stremio passou aqui {{when}}",
    "statusWaiting": "Pronto para instalar · o Stremio ainda não apareceu",
    "install": "Instalar no Stremio",
    "installWeb": "Stremio Web",
    "copy": "Copiar endereço",
    "copied": "Endereço copiado",
    "copyFail": "Não deu para copiar. Toque em Mostrar e copie à mão.",
    "addressLabel": "O endereço do seu add-on",
    "addressHint": "Ele é a sua chave: quem tiver este endereço vê as suas fileiras. Não poste por aí.",
    "show": "Mostrar",
    "hide": "Esconder",
    "rowsTitle": "Fileiras",
    "rowsLead": "Escolha o que entra e em que ordem. No Stremio cada fileira aparece uma vez para filmes e outra para séries.",
    "moveUp": "Subir {{name}}",
    "moveDown": "Descer {{name}}",
    "modules": {
      "watchlist": {
        "name": "Sua Watchlist",
        "desc": "O que você guardou para ver, com a previsão do Oráculo em cada um. O filtro do Stremio troca a ordem: mais recentes ou maior previsão."
      },
      "bogart": {
        "name": "Bogart para você",
        "desc": "As prateleiras do Sapo, só o que ele prevê 7 ou mais para você. O filtro de gênero do Stremio vira as prateleiras."
      },
      "fincher": {
        "name": "Fincher para você",
        "desc": "As escolhas da Raposa com previsão de 7 ou mais, com um comentário em cada título."
      },
      "cypher": {
        "name": "Cypher para você",
        "desc": "O nicho da Cobra: só o que a previsão dá 7 ou mais para você."
      },
      "ten": {
        "name": "Seus possíveis 10",
        "desc": "Os 50 títulos dos três oráculos mais perto de virar 10 para você."
      },
      "whispers": {
        "name": "Sussurros dos amigos",
        "desc": "O que os amigos sussurraram para você e você ainda não avaliou."
      },
      "library": {
        "name": "Sua biblioteca",
        "desc": "Tudo o que você já avaliou, da nota 10 para baixo, para rever. O filtro do Stremio mostra uma nota só."
      },
      "lists": {
        "name": "Suas listas",
        "desc": "Cada lista pessoal vira uma fileira própria."
      }
    },
    "listsCount_one": "{{count}} lista: {{names}}",
    "listsCount_other": "{{count}} listas: {{names}}",
    "noLists": "Você ainda não tem listas.",
    "typesTitle": "Mostrar no Stremio",
    "types": {
      "movie": "Filmes",
      "series": "Séries"
    },
    "langTitle": "Idioma das fileiras",
    "langs": {
      "pt": "Português",
      "en": "English"
    },
    "create": "Criar meu add-on",
    "creating": "Criando…",
    "created": "Add-on criado. Agora é instalar.",
    "save": "Salvar",
    "saving": "Salvando…",
    "saved": "Salvo",
    "unsaved": "Mudanças não salvas",
    "reinstallHint": "Mudou as fileiras? Toque em Instalar no Stremio de novo. É o mesmo endereço: o Stremio só atualiza a lista.",
    "needOneModule": "Deixe pelo menos uma fileira ligada.",
    "needOneType": "Escolha filmes, séries ou os dois.",
    "previewTitle": "Prévia",
    "previewLead": "É o que o Stremio recebe agora, do jeito que está salvo.",
    "previewEmpty": "Nada nesta fileira por enquanto.",
    "previewError": "Não deu para carregar a prévia.",
    "previewNote": "O recado de cada título aparece no Descobrir do Stremio, ao lado do pôster.",
    "stepsTitle": "Como instalar",
    "step1Title": "Tenha o Stremio",
    "step1": "É grátis, para celular, computador e TV.",
    "step1Link": "Baixar o Stremio",
    "step2Title": "Toque em Instalar",
    "step2": "O botão abre o app e pergunta se quer instalar o CineOracle. Sem o app neste aparelho? Use o Stremio Web, ou copie o endereço e cole na busca da tela de Add-ons.",
    "step3Title": "Procure as fileiras",
    "step3": "Na tela inicial do Stremio, role até as fileiras do CineOracle. No Descobrir, escolha o catálogo: o filtro de gênero vira as prateleiras dos oráculos.",
    "careTitle": "Cuidados",
    "rotate": "Gerar endereço novo",
    "rotateHint": "O endereço de agora para de funcionar na hora. Use se ele vazou; depois instale o novo no Stremio.",
    "rotateConfirm": "Sim, gerar outro",
    "rotated": "Endereço novo pronto. Instale de novo no Stremio.",
    "disconnect": "Desligar o add-on",
    "disconnectHint": "Apaga o endereço e as previsões guardadas. No Stremio, remova também o CineOracle da lista de add-ons.",
    "disconnectConfirm": "Sim, desligar",
    "disconnected": "Add-on desligado.",
    "cancel": "Cancelar",
    "loadError": "Não deu para abrir o add-on agora.",
    "saveError": "Não deu para salvar. Tente de novo.",
    "topTitle": "Pôr no topo do Stremio",
    "topLead": "O app do Stremio não deixa mudar a ordem das fileiras: as do Cinemeta (Populares, Em alta…) ficam sempre em cima. Confirme com a sua conta do Stremio e o CineOracle sobe para o topo, em todos os aparelhos.",
    "topPrivacy": "Nada passa pelo CineOracle: esta página fala direto com o Stremio, só muda a ordem dos add-ons e sai da sua conta no fim.",
    "topButton": "Pôr no topo",
    "topCodeHint": "Abra o Stremio, entre com a sua conta e confirme o código {{code}}. Depois é só voltar: esta página espera sozinha.",
    "topConfirm": "Confirmar no Stremio",
    "topQr": "Ou aponte a câmera do celular",
    "topWaiting": "Esperando a confirmação…",
    "topWorking": "Arrumando a ordem dos add-ons…",
    "topDone": "Pronto: o CineOracle está no topo.",
    "topInstalled": "Ele ainda não estava instalado nessa conta, então já ficou instalado também.",
    "topAlready": "Ele já estava no topo dessa conta.",
    "topReopen": "Feche e abra o Stremio em cada aparelho para ver a ordem nova.",
    "topUndo": "Para voltar como era, desinstale o CineOracle no Stremio e instale de novo: ele vai para o fim da lista.",
    "topExpired": "O código venceu antes da confirmação. Tente de novo.",
    "topFailed": "Não deu para mudar a ordem no Stremio. Nada foi alterado na sua conta.",
    "topAgain": "Tentar de novo",
    "previewPosters": "Os pôsteres que você equipou no Poster Jackpot vão junto, com o efeito (parado: o Stremio só mostra imagem).",
    "retry": "Tentar de novo"
  },
  en: {
    "kicker": "Stremio add-on",
    "title": "The oracles on Stremio",
    "lead": "Bring your CineOracle rows into Stremio: your Watchlist, library, lists and what each oracle predicts you'll rate 7 or more.",
    "readOnly": "Stremio only reads. Ratings, Watchlist and lists still live here: whatever you change on CineOracle shows up there within minutes.",
    "statusLive": "Connected · Stremio stopped by {{when}}",
    "statusWaiting": "Ready to install · Stremio hasn't shown up yet",
    "install": "Install on Stremio",
    "installWeb": "Stremio Web",
    "copy": "Copy address",
    "copied": "Address copied",
    "copyFail": "Couldn't copy. Tap Show and copy it by hand.",
    "addressLabel": "Your add-on address",
    "addressHint": "It is your key: anyone with this address sees your rows. Don't post it around.",
    "show": "Show",
    "hide": "Hide",
    "rowsTitle": "Rows",
    "rowsLead": "Choose what goes in and in which order. On Stremio each row shows up once for movies and once for series.",
    "moveUp": "Move {{name}} up",
    "moveDown": "Move {{name}} down",
    "modules": {
      "watchlist": {
        "name": "Your Watchlist",
        "desc": "What you saved to watch, with the Oracle's prediction on each one. Stremio's filter changes the order: most recent or highest prediction."
      },
      "bogart": {
        "name": "Bogart for you",
        "desc": "The Frog's shelves, only what he predicts you'll rate 7 or more. Stremio's genre filter becomes the shelves."
      },
      "fincher": {
        "name": "Fincher for you",
        "desc": "The Fox's picks predicted at 7 or more, with a comment on each title."
      },
      "cypher": {
        "name": "Cypher for you",
        "desc": "The Snake's niche: only what's predicted at 7 or more for you."
      },
      "ten": {
        "name": "Your potential 10s",
        "desc": "The 50 titles from the three oracles closest to becoming a 10 for you."
      },
      "whispers": {
        "name": "Whispers from friends",
        "desc": "What friends whispered to you and you haven't rated yet."
      },
      "library": {
        "name": "Your library",
        "desc": "Everything you've rated, from 10 down, to rewatch. Stremio's filter shows a single rating."
      },
      "lists": {
        "name": "Your lists",
        "desc": "Each personal list becomes a row of its own."
      }
    },
    "listsCount_one": "{{count}} list: {{names}}",
    "listsCount_other": "{{count}} lists: {{names}}",
    "noLists": "You don't have any lists yet.",
    "typesTitle": "Show on Stremio",
    "types": {
      "movie": "Movies",
      "series": "Series"
    },
    "langTitle": "Row language",
    "langs": {
      "pt": "Português",
      "en": "English"
    },
    "create": "Create my add-on",
    "creating": "Creating…",
    "created": "Add-on created. Now install it.",
    "save": "Save",
    "saving": "Saving…",
    "saved": "Saved",
    "unsaved": "Unsaved changes",
    "reinstallHint": "Changed the rows? Tap Install on Stremio again. It's the same address: Stremio just updates the list.",
    "needOneModule": "Keep at least one row on.",
    "needOneType": "Pick movies, series or both.",
    "previewTitle": "Preview",
    "previewLead": "This is what Stremio gets right now, as saved.",
    "previewEmpty": "Nothing in this row for now.",
    "previewError": "Couldn't load the preview.",
    "previewNote": "Each title's note shows up in Stremio's Discover, next to the poster.",
    "stepsTitle": "How to install",
    "step1Title": "Get Stremio",
    "step1": "It's free, for phone, computer and TV.",
    "step1Link": "Download Stremio",
    "step2Title": "Tap Install",
    "step2": "The button opens the app and asks whether to install CineOracle. No app on this device? Use Stremio Web, or copy the address and paste it into the search on the Add-ons screen.",
    "step3Title": "Find the rows",
    "step3": "On Stremio's home screen, scroll to the CineOracle rows. In Discover, pick the catalog: the genre filter becomes the oracles' shelves.",
    "careTitle": "Careful",
    "rotate": "Generate a new address",
    "rotateHint": "The current address stops working right away. Use it if it leaked; then install the new one on Stremio.",
    "rotateConfirm": "Yes, generate another",
    "rotated": "New address ready. Install it again on Stremio.",
    "disconnect": "Turn off the add-on",
    "disconnectHint": "Deletes the address and the saved predictions. On Stremio, also remove CineOracle from your add-ons.",
    "disconnectConfirm": "Yes, turn it off",
    "disconnected": "Add-on turned off.",
    "cancel": "Cancel",
    "loadError": "Couldn't open the add-on right now.",
    "saveError": "Couldn't save. Try again.",
    "topTitle": "Put it on top of Stremio",
    "topLead": "The Stremio app doesn't let you reorder rows: Cinemeta's (Popular, Trending…) always stay on top. Confirm with your Stremio account and CineOracle moves to the top, on every device.",
    "topPrivacy": "Nothing goes through CineOracle: this page talks straight to Stremio, only changes the add-on order and signs out of your account at the end.",
    "topButton": "Put on top",
    "topCodeHint": "Open Stremio, sign in with your account and confirm the code {{code}}. Then just come back: this page waits by itself.",
    "topConfirm": "Confirm on Stremio",
    "topQr": "Or point your phone's camera",
    "topWaiting": "Waiting for the confirmation…",
    "topWorking": "Reordering the add-ons…",
    "topDone": "Done: CineOracle is on top.",
    "topInstalled": "It wasn't installed on that account yet, so now it is too.",
    "topAlready": "It was already on top of that account.",
    "topReopen": "Close and reopen Stremio on each device to see the new order.",
    "topUndo": "To go back, uninstall CineOracle on Stremio and install it again: it goes to the end of the list.",
    "topExpired": "The code expired before it was confirmed. Try again.",
    "topFailed": "Couldn't change the order on Stremio. Nothing was changed on your account.",
    "topAgain": "Try again",
    "previewPosters": "The posters you equipped in the Poster Jackpot come along, with their effect (still: Stremio only shows an image).",
    "retry": "Try again"
  },
} as const;

type CopyLang = keyof typeof STREMIO_COPY;
const isCopyLang = (lang: string): lang is CopyLang => lang in STREMIO_COPY;

// Só entra num idioma que o i18next já baixou: um idioma com qualquer texto
// guardado conta como "baixado" para ele, e o JSON de verdade nunca viria.
function addTo(lang: string) {
  if (!isCopyLang(lang) || !i18n.hasResourceBundle(lang, 'translation')) return;
  i18n.addResourceBundle(lang, 'translation', { stremio: STREMIO_COPY[lang] }, true, true);
}

let registered = false;
export function registerStremioCopy() {
  addTo('pt');
  addTo('en');
  if (registered) return;
  registered = true;
  // o outro idioma, quando a pessoa trocar (o i18next baixa e só depois troca)
  i18n.on('loaded', (loaded: Record<string, unknown>) => Object.keys(loaded).forEach(addTo));
}
