import type { GuideLines } from './types';

// As falas do Guia dos Oráculos em português (01/12/2026).
//
// Escritas à mão (nada de IA na hora do uso), aprovadas pelo Bruno junto com o
// roteiro do protótipo ("Faça todos os ajustes recomendados", 01/12, 19h06).
// Regras (as mesmas da Mesa, src/lib/mesa/dialogue/rules.ts, mais o limite do
// balão): até 90 caracteres; nenhuma palavra que muda com o gênero da pessoa
// ("às ordens", nunca "bem-vindo"); sem travessão, sem emoji; nenhum número,
// nenhum "faltam", nenhuma contagem de dias. Apelidos que já estão no código:
// girino (Sapo), estreante (Raposo), criatura (Cobra).
//
// Ficam fora do pt.json de propósito: o pt.json vai na abertura do site, e
// estas falas só baixam para quem vai ouvi-las.

const LINES: GuideLines = {
  tips: {
    chegada: 'Croac! Sapo Bogart, às ordens. Lembra de um filme que você ama? A lupa acha num pulo.',
    'chegada-volta': 'Croac! De volta ao pântano? Lembra de um filme que você ama? A lupa acha num pulo.',
    titulo: 'Lembra bem desse? Toque aqui e dê a nota. Se não, guarde na Watchlist, sem nota.',
    nota: 'Anotado, girino! Mudou de ideia? Dá pra trocar a nota depois, na sua Biblioteca.',
    watch: 'Guardado! Sem nota e sem pressa. A Watchlist fica na sua Biblioteca, girino.',
    duvida: 'Na dúvida? Tudo certo. A Watchlist guarda sem nota, e a nota espera você lembrar.',
    ovo: 'Saiu do ovo, criatura. A lagarta cresce com as notas das prateleiras. Eu sei esperar.',
    olho: 'As prateleiras dos três oráculos ficam no olho, aqui embaixo. Dá uma espiada.',
    letras: 'Estreante, cada letra lá no alto é um humor. Toque numa e a prateleira muda.',
    cobra: 'Meu ninho guarda o mundo todo, criatura. O que quase ninguém viu mora comigo.',
    raposa: 'Raposa velha, a seu dispor. Aqui só entra cinema até 1999. Eu lembro de todos.',
    biblioteca: 'Sua estante: o que você viu, por nota, e a Watchlist. Toda estante começa vazia.',
    importar: 'Tem notas no IMDb? O Importar traz tudo de uma vez. Poupa o dedo, girino.',
    quarto: 'Esse quarto é seu e cresce com as suas notas. O livro na estante explica o resto.',
    maquina: 'Gostou da máquina? Uma ficha por dia e pôsteres pra colecionar. Não mexe nas notas.',
    palpite: 'Esse número é o nosso palpite da sua nota, girino. Palpite, não promessa.',
    comunidade: 'Aqui você acha gente pra seguir e vê o que andam vendo. Sofá cheio é mais gostoso.',
    perfil: 'Aqui você troca de pele: moldura, banner, tags. Eu sei como isso é bom.',
    fora: 'Esses contam na sua estante, estreante. A Persona nasce dos títulos do olho.',
    humores: 'A Persona nasce de três humores, criatura. As suas notas ainda moram em dois.',
    // 02/12/2026: não aparecem em balão próprio de chegada
    boasvindas: '',
    busca: 'Achei, girino! Toque nele para abrir a ficha. Depois é só apagar e buscar os seus.',
    // montadas na hora (lines.humor e lines.trocar, abaixo)
    humor: '',
    trocar: '',
  },
  formatura: [
    'Olha quem nasceu! O sapo volta pro sofá, girino. Me chama quando quiser.',
    'Fim do primeiro rolo, estreante. As dicas ficam guardadas no seu Perfil.',
    'Agora o caminho é seu, criatura. Eu volto pra toca. Você sabe onde me achar.',
  ],
  bye: {
    bogart: 'Entendido, girino. Se precisar, as dicas ficam no seu Perfil. Croac.',
    fincher: 'Corta. Se precisar, as dicas ficam guardadas no seu Perfil.',
    cypher: 'Eu sei esperar, criatura. As dicas ficam no seu Perfil.',
  },
  names: { bogart: 'Sapo Bogart', fincher: 'Raposo Fincher', cypher: 'Cobra Cypher' },
  ui: {
    show: 'Me mostra',
    ok: 'Valeu',
    later: 'Depois',
    enough: 'Chega de dicas',
    bye: 'Valeu, tchau',
    region: 'Dica dos oráculos',
  },
  // 02/12/2026, pedido do Bruno: "Senti falta de um pergaminho de boas vindas
  // com uma breve apresentação". "Boas-vindas" e não "bem-vindo" (a regra do
  // gênero); "Pular as dicas" e não "explorar sozinho" pelo mesmo motivo.
  // 02/12/2026, 15h04 (Bruno): "ao invés de ter 'Sapo Bogart - ajuda a achar e
  // avaliar títulos' ter Sapo Bogart e a descrição do que ele representa no
  // app [...] no parágrafo de boas vindas algo mais confiante". O que cada um
  // guarda é o das prateleiras (claude/curadoria-de-filmes.md): Bogart de 2000
  // para cá e popular; Fincher de 1920 a 1999; Cypher o mundo e o pouco visto.
  welcome: {
    title: 'Boas-vindas ao CineOracle',
    lead: 'Você avalia filmes e séries, e nós três aprendemos o seu gosto. Com isso, prevemos as suas notas, montamos prateleiras e deixamos o CineOracle com a sua cara.',
    roles: {
      bogart: 'O cinema de 2000 para cá: os lançamentos e o que todo mundo está vendo.',
      fincher: 'Os clássicos, do cinema mudo até 1999.',
      cypher: 'O mundo inteiro: filmes de outros países e joias que pouca gente viu.',
    },
    start: 'Começar',
    skip: 'Pular as dicas',
  },
  demo: 'Interestelar',
  // 02/12/2026, 15h04 (Bruno): "quando o usuário clicar em uma das categorias,
  // seria o oráculo responder por exemplo, 'Z - Adrenalina, boa escolha! Aqui
  // temos…'". Uma fala por humor, dita pelo oráculo da aba aberta.
  humor: {
    'mind-blowing': 'M, Mind-Blowing: boa escolha! Tramas que dão nó na cabeça e reviravoltas no fim.',
    'dark-and-scary': 'X, Sombrio e Assustador: coragem! Terror, tensão e o lado escuro das pessoas.',
    'drug-trip': 'S, Sensorial: boa escolha! Imagens estranhas, cores e sonhos sem lógica nenhuma.',
    adventures: 'A, Aventuras: boa escolha! Viagens, missões e mundos novos a cada cena.',
    catharsis: 'C, Catarse: boa escolha! Dramas que mexem por dentro e terminam com um nó na garganta.',
    adrenaline: 'Z, Adrenalina: boa escolha! Ação, perseguição e esporte, com o coração na boca.',
    romantic: 'R, Romântico: boa escolha! Encontros, desencontros e aquele frio na barriga.',
    'family-time': 'F, Família: boa escolha! Animações e aventuras para ver junto, de qualquer idade.',
    'laugh-out-loud': 'L, Muitas Risadas: boa escolha! Comédias, sátiras e personagens absurdos.',
  },
  // "o interessante é o tutorial ensinar a trocar entre os 3 oráculos do topo,
  // porque essa troca é algo pouco intuitivo"
  trocar: {
    bogart: 'Lá no alto moramos nós três. Eu guardo o cinema de 2000 pra cá. Toque nos outros dois!',
    fincher: 'Lá no alto moramos nós três. Eu guardo os clássicos até 1999. Toque nos outros dois!',
    cypher: 'Lá no alto moramos nós três. Eu guardo o mundo inteiro. Toque nos outros dois, criatura!',
  },
};

export default LINES;
