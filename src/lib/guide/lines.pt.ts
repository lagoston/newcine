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
  welcome: {
    title: 'Boas-vindas ao CineOracle',
    lead: 'Você dá nota ao que já viu. Nós três aprendemos o seu gosto, arriscamos a nota que você daria a cada título e montamos prateleiras só para você.',
    roles: {
      bogart: 'Ajuda a achar e avaliar os títulos.',
      fincher: 'Explica as prateleiras e a sua Biblioteca.',
      cypher: 'Cuida do seu estúdio e revela a sua Persona.',
    },
    start: 'Começar',
    skip: 'Pular as dicas',
  },
  demo: 'Interestelar',
};

export default LINES;
