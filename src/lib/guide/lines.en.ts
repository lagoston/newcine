import type { GuideLines } from './types';

// The Oracle Guide lines in English (01/12/2026). Same rules as lines.pt.ts:
// up to 90 characters, no em dash, no emoji, no numbers or "N to go".

const LINES: GuideLines = {
  tips: {
    chegada: 'Croak! Bogart the frog, at your service. A movie you love? The magnifier finds it fast.',
    'chegada-volta': 'Croak! Back at the swamp? Think of a movie you love? The magnifier finds it.',
    titulo: 'Remember this one well? Tap here and rate it. If not, save it to your Watchlist, unrated.',
    nota: 'Noted, tadpole! Changed your mind? You can change the rating later, in your Library.',
    watch: 'Saved! No rating, no rush. Your Watchlist lives in your Library, tadpole.',
    duvida: 'Not sure? All good. The Watchlist saves it unrated, and the rating can wait.',
    ovo: 'It hatched, creature. The caterpillar grows with your shelf ratings. I know how to wait.',
    olho: "The three oracles' shelves are behind the eye, down here. Take a peek.",
    letras: 'Kid, each letter up top is a mood. Tap one and the shelf changes.',
    cobra: 'My nest holds the whole world, creature. What almost nobody saw lives with me.',
    raposa: 'Old fox, at your service. Only films up to 1999 in here. I remember them all.',
    biblioteca: "Your shelf: what you've seen, by rating, plus the Watchlist. Every shelf starts empty.",
    importar: 'Got ratings on IMDb? Import brings them all at once. Saves your thumbs, tadpole.',
    quarto: 'This room is yours and grows with your ratings. The book on the shelf explains the rest.',
    maquina: 'Like the machine? One chip a day, posters to collect. It never touches your ratings.',
    palpite: 'That number is our guess at your rating, tadpole. A guess, not a promise.',
    comunidade: "Find people to follow and see what they're watching. A full couch is cozier.",
    perfil: 'This is where you shed your skin: frames, banners, tags. I know how good that feels.',
    fora: 'Those count on your shelf, kid. The Persona is born from the titles behind the eye.',
    humores: 'A Persona is born from three moods, creature. Your ratings still live in two.',
    boasvindas: '',
    busca: 'Found it, tadpole! Tap it to open its page. Then clear it and search for yours.',
    humor: '',
    trocar: '',
  },
  formatura: [
    "Look who's born! The frog's heading back to the couch, tadpole. Call me anytime.",
    'End of the first reel, kid. The tips are kept in your Profile.',
    "The path is yours now, creature. I'm back to my den. You know where to find me.",
  ],
  bye: {
    bogart: 'Got it, tadpole. If you need them, the tips are in your Profile. Croak.',
    fincher: 'Cut. If you need them, the tips are kept in your Profile.',
    cypher: 'I know how to wait, creature. The tips are in your Profile.',
  },
  names: { bogart: 'Bogart the Frog', fincher: 'Fincher the Fox', cypher: 'Cypher the Snake' },
  ui: {
    show: 'Show me',
    ok: 'Got it',
    later: 'Later',
    enough: 'No more tips',
    bye: 'Got it, bye',
    region: 'Oracle tip',
  },
  welcome: {
    title: 'Welcome to CineOracle',
    lead: 'You rate movies and shows, and the three of us learn your taste. Then we predict your ratings, build your shelves and make CineOracle yours.',
    roles: {
      bogart: "Cinema from 2000 on: new releases and what everyone's watching.",
      fincher: 'The classics, from the silent era to 1999.',
      cypher: 'The whole world: films from other countries and gems few people have seen.',
    },
    start: "Let's go",
    skip: 'Skip the tips',
  },
  demo: 'Interstellar',
  humor: {
    'mind-blowing': 'M, Mind-Blowing: good pick! Plots that tie your head in knots and twists at the end.',
    'dark-and-scary': 'X, Dark & Scary: brave! Horror, tension and the dark side of people.',
    'drug-trip': 'S, Sensory: good pick! Strange images, colors and dreams with no logic at all.',
    adventures: 'A, Adventures: good pick! Journeys, quests and new worlds in every scene.',
    catharsis: 'C, Catharsis: good pick! Dramas that move you and end with a lump in your throat.',
    adrenaline: 'Z, Adrenaline: good pick! Action, chases and sports, with your heart racing.',
    romantic: 'R, Romantic: good pick! Meetings, near misses and those butterflies.',
    'family-time': 'F, Family Time: good pick! Animation and adventures to watch together, any age.',
    'laugh-out-loud': 'L, Laugh Out Loud: good pick! Comedies, satire and absurd characters.',
  },
  trocar: {
    bogart: 'Up there live the three of us. I keep cinema from 2000 on. Tap the other two!',
    fincher: 'Up there live the three of us. I keep the classics up to 1999. Tap the other two!',
    cypher: 'Up there live the three of us. I keep the whole world. Tap the other two, creature!',
  },
};

export default LINES;
