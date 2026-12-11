// As páginas legais do CineOracle (10/12/2026; claude/loja-android.md):
// política de privacidade, termos de uso, exclusão de conta e créditos.
// Pedido do Bruno: "Não existem política de privacidade, termos de uso, nem
// uma página na web para excluir a conta. Crie tudo isso."
//
// Os textos ficam neste módulo (baixado só quando alguém abre uma dessas
// páginas), nos dois idiomas do site. Um parágrafo é uma string; uma lista é
// um array de strings. support@cineoracle.com e os caminhos /privacidade,
// /termos, /excluir-conta e /sobre viram links sozinhos (Legal.tsx).
//
// ⚠️ Ao mudar o que o site coleta, guarda ou compartilha, mude aqui também e
// atualize a data (UPDATED).
//
// 11/12/2026 (Bruno: "Tem muitas opções de 'Excluir Conta' [...] Precisamos
// dificultar ao máximo respeitando o limite mínimo permitido"): a página de
// excluir a conta ficou só com o caminho pelo site ou app (o pedido por e-mail
// saiu; as lojas não o exigem). Quem não consegue entrar ainda pode exercer os
// direitos da LGPD pelo e-mail da política de privacidade.

export type LegalDocId = 'privacy' | 'terms' | 'delete' | 'about';
export type LegalBlock = string | string[];
export interface LegalSection {
  h: string;
  blocks: LegalBlock[];
}
export interface LegalDoc {
  title: string;
  lead: string;
  sections: LegalSection[];
}

// Quem responde pelo CineOracle. Com CNPJ, acrescentar aqui (vale para as
// duas línguas e para todas as páginas).
export const LEGAL = {
  controller: 'Lagostom Productions',
  email: 'support@cineoracle.com',
  site: 'cineoracle.com',
};

const UPDATED = { pt: '11 de dezembro de 2026', en: 'December 11, 2026' };

const pt: Record<LegalDocId, LegalDoc> = {
  privacy: {
    title: 'Política de privacidade',
    lead: `Esta política explica quais dados o CineOracle usa, por quê, com quem eles são compartilhados e como você controla tudo isso. Vale para o site ${LEGAL.site} e para o app do CineOracle. Última atualização: ${UPDATED.pt}.`,
    sections: [
      {
        h: '1. Quem cuida dos seus dados',
        blocks: [
          `O CineOracle é mantido por ${LEGAL.controller}, a controladora dos dados pessoais tratados no serviço, nos termos da Lei Geral de Proteção de Dados (LGPD, Lei 13.709/2018). Para qualquer assunto de privacidade, inclusive falar com o encarregado, escreva para ${LEGAL.email}.`,
        ],
      },
      {
        h: '2. O que coletamos',
        blocks: [
          'Dados que você informa:',
          [
            'conta: e-mail, senha (guardada só como código cifrado, nunca em texto), nome de usuário, e, se quiser, foto e bio;',
            'atividade de cinema: notas, resenhas, watchlist, listas, episódios vistos, títulos favoritos e as respostas da calibragem da sua persona;',
            'atividade social: pedidos de amizade, amizades, sussurros (indicações e mensagens para amigos), curtidas e comentários nos stories, denúncias e bloqueios;',
            'jogos e coleção: fichas, pôsteres, trocas, partidas e conquistas (tags);',
            'preferências: idioma, visibilidade do perfil e outras escolhas das Configurações;',
            'a cidade da Previsão da Semana do jornal, se você escolher uma: o nome, o país e a posição arredondada (cerca de 1 km), e a sua seleção de prateleiras.',
          ],
          'Dados gerados pelo serviço:',
          [
            'a sua persona e as previsões de nota, calculadas a partir das suas notas;',
            'textos do Oráculo gerados por inteligência artificial quando você usa esses recursos;',
            'se você assina o Premium pelo site: o identificador de cliente e da assinatura no Stripe, o estado da assinatura e a bandeira e os 4 últimos dígitos do cartão (o número completo fica só com o Stripe);',
            'registros técnicos: endereço IP, data e hora de acesso, tipo de aparelho e navegador, mantidos pelos nossos provedores de hospedagem para segurança e funcionamento.',
          ],
          'No seu aparelho guardamos a sessão de login e preferências (armazenamento local do navegador ou do app). Não usamos cookies de publicidade nem ferramentas de rastreamento de terceiros, e não vendemos dados.',
        ],
      },
      {
        h: '3. Para que usamos e com que base legal',
        blocks: [
          [
            'Criar e manter a sua conta, mostrar a sua biblioteca, perfil, amigos, jogos e recomendações, calcular previsões e a persona: execução do contrato com você (art. 7º, V, da LGPD).',
            'Assinatura Premium e pagamentos: execução do contrato e cumprimento de obrigações legais (art. 7º, II e V).',
            'Segurança, prevenção de fraude e abuso, moderação de denúncias e defesa em processos: legítimo interesse e exercício regular de direitos (art. 7º, VI e IX).',
            'Melhorar o serviço com estatísticas internas e testar a fórmula de previsão: legítimo interesse, sempre com o mínimo de dados.',
            'E-mails da conta (confirmação, troca de senha) e as Transmissões dos Oráculos: execução do contrato e legítimo interesse. Toda Transmissão tem o link para sair da lista.',
          ],
        ],
      },
      {
        h: '4. O que fica visível para outras pessoas',
        blocks: [
          'Nome de usuário, foto, moldura e itens equipados, bio e tag ativa são públicos. A biblioteca, as listas e as estatísticas seguem a visibilidade do perfil escolhida nas Configurações (pública ou só amigos). Resenhas aparecem para quem está logado. Sussurros e mensagens são vistos só por quem envia e quem recebe. Quem você bloqueia deixa de ver as suas resenhas e comentários (e você as dele).',
        ],
      },
      {
        h: '5. Com quem compartilhamos',
        blocks: [
          'Só com os serviços que fazem o CineOracle funcionar, cada um para a sua parte:',
          [
            'Supabase: banco de dados, login e arquivos. Os dados ficam em servidores em São Paulo (Brasil);',
            'Netlify: hospedagem do site (EUA);',
            'DeepSeek: gera os textos do Oráculo. Recebe notas e trechos de resenhas, sem nome nem e-mail. Os servidores ficam na China;',
            'Stripe: pagamentos do Premium no site (EUA). Os dados do cartão são enviados direto ao Stripe;',
            'Resend: envio de e-mails (EUA);',
            'MET Norway (Instituto de Meteorologia da Noruega): a previsão do tempo do lago da Pipoqueira e da Previsão da Semana do jornal. Nosso servidor pede o tempo do lugar escolhido; o seu aparelho não fala com eles e nenhum dado pessoal é enviado;',
            'OpenStreetMap (Nominatim): a busca da cidade da Previsão da Semana. Nosso servidor manda só o nome que você digitou; o seu aparelho não fala com eles e nenhum dado pessoal é enviado;',
            'TMDB (The Movie Database): catálogo de filmes e séries e as imagens dos pôsteres. Não enviamos dados pessoais, mas o seu aparelho baixa as imagens dos servidores do TMDB, que recebem o seu IP como qualquer site;',
            'Stremio, só se você criar o add-on do CineOracle: o endereço do add-on leva uma chave que dá acesso às suas fileiras (watchlist, biblioteca, listas e previsões) a quem tiver o endereço. Você pode trocar ou desligar a chave a qualquer momento.',
          ],
          'Também podemos compartilhar dados quando a lei ou uma autoridade competente exigir.',
        ],
      },
      {
        h: '6. Transferência internacional',
        blocks: [
          'Alguns desses serviços ficam fora do Brasil (EUA e China). A transferência acontece porque é necessária para prestar o serviço que você pediu, nas hipóteses do art. 33 da LGPD, e usamos provedores que se comprometem com padrões de segurança e confidencialidade.',
        ],
      },
      {
        h: '7. Por quanto tempo guardamos',
        blocks: [
          [
            'Os dados da conta ficam enquanto ela existir. Ao excluir a conta, eles são apagados na hora; o que sobra em tabelas auxiliares sai em até 24 horas (veja /excluir-conta).',
            'Denúncias ficam guardadas para a moderação, sem o nome de quem denunciou depois que essa conta é excluída.',
            'Registros técnicos dos provedores ficam pelo prazo deles (em geral, dias) ou pelo prazo exigido em lei.',
            'Dados de pagamento ficam com o Stripe pelo prazo exigido pelas leis fiscais.',
          ],
        ],
      },
      {
        h: '8. Seus direitos',
        blocks: [
          `Pela LGPD você pode pedir: confirmação de que tratamos seus dados, acesso a eles, correção, anonimização, bloqueio ou eliminação do que for desnecessário, portabilidade, informação sobre com quem compartilhamos, e se opor a um tratamento. Boa parte você faz sozinho no próprio CineOracle (editar perfil, apagar notas e resenhas, mudar a visibilidade, excluir a conta). Para o resto, escreva para ${LEGAL.email}: respondemos em até 15 dias. Você também pode reclamar à Autoridade Nacional de Proteção de Dados (ANPD).`,
        ],
      },
      {
        h: '9. Crianças e adolescentes',
        blocks: [
          'O CineOracle não é direcionado a crianças. Para criar uma conta é preciso ter pelo menos 13 anos; quem tem menos de 18 precisa da autorização de um responsável. O Pôster Poker é só para maiores de 18 anos. Se você é responsável e acha que uma criança criou uma conta, escreva para nós que a conta é excluída.',
        ],
      },
      {
        h: '10. Segurança',
        blocks: [
          'Usamos conexão cifrada (HTTPS), senhas guardadas como código cifrado, regras de acesso no banco de dados (cada pessoa só acessa o que é dela) e limites contra tentativas repetidas de login. Nenhum sistema é 100% seguro: se acontecer um incidente que traga risco a você, avisamos você e a ANPD, como manda a lei.',
        ],
      },
      {
        h: '11. Mudanças nesta política',
        blocks: [
          'Quando esta política mudar, a data lá em cima muda junto. Se a mudança for importante, avisamos no site ou por e-mail.',
        ],
      },
    ],
  },

  terms: {
    title: 'Termos de uso',
    lead: `Estes termos são o acordo entre você e o CineOracle (${LEGAL.controller}). Ao criar uma conta ou usar o site ${LEGAL.site} ou o app, você concorda com eles e com a /privacidade. Última atualização: ${UPDATED.pt}.`,
    sections: [
      {
        h: '1. O serviço',
        blocks: [
          'O CineOracle é uma rede social de cinema: você cataloga e avalia filmes e séries, monta listas, conversa com amigos, joga e recebe recomendações e previsões de nota dos Oráculos. O CineOracle não exibe nem hospeda filmes e não indica fontes não autorizadas.',
        ],
      },
      {
        h: '2. Sua conta',
        blocks: [
          [
            'É preciso ter pelo menos 13 anos; quem tem menos de 18 precisa da autorização de um responsável. O Pôster Poker é só para maiores de 18 anos.',
            'Use dados verdadeiros, uma conta por pessoa, e guarde a sua senha. Você responde pelo que for feito na sua conta.',
            'Você pode excluir a conta quando quiser (veja /excluir-conta).',
          ],
        ],
      },
      {
        h: '3. O que você publica',
        blocks: [
          'Resenhas, comentários, mensagens, listas, bio e foto continuam sendo seus. Você nos dá uma licença gratuita e não exclusiva para guardar, exibir e adaptar esse conteúdo dentro do CineOracle (por exemplo, numa imagem de story), só para fazer o serviço funcionar. A licença acaba quando você apaga o conteúdo ou a conta.',
          'Não é permitido publicar:',
          [
            'conteúdo ilegal, discurso de ódio, assédio, ameaças ou incitação à violência;',
            'qualquer conteúdo sexual envolvendo menores (tolerância zero, com comunicação às autoridades);',
            'conteúdo sexual explícito, spam, golpes ou propaganda não autorizada;',
            'dados pessoais de outras pessoas sem autorização, ou fingir ser outra pessoa;',
            'conteúdo que viole direitos autorais ou marcas de terceiros;',
            'spoilers sem a marcação de spoiler, quando a resenha oferece essa opção.',
          ],
        ],
      },
      {
        h: '4. Moderação, denúncias e bloqueio',
        blocks: [
          `Você pode denunciar perfis, resenhas, comentários, mensagens e textos do Oráculo pelo botão Denunciar, e bloquear qualquer pessoa pelo perfil dela. As denúncias são analisadas pela moderação do CineOracle, que pode remover conteúdo, limitar recursos ou suspender e excluir contas que descumpram estes termos. Para recorrer de uma decisão ou falar sobre um caso urgente, escreva para ${LEGAL.email}.`,
        ],
      },
      {
        h: '5. O Oráculo e a inteligência artificial',
        blocks: [
          'As previsões de nota, recomendações, a persona e os textos dos Oráculos são estimativas automáticas, feitas por fórmulas e por inteligência artificial a partir das suas notas. Podem errar, não são opinião profissional e não garantem que você vai gostar de um título. Ao usar a geração de resenhas, suas resenhas anteriores são usadas como referência de estilo.',
        ],
      },
      {
        h: '6. Jogos, fichas e itens',
        blocks: [
          'Fichas, pôsteres da coleção, efeitos, tags, conjuntos de cartas e outros itens do CineOracle:',
          [
            'são ganhos só usando o serviço (missões, ficha do dia e a trilha da semana, eventos); nenhuma ficha, giro ou pôster é vendido por dinheiro, nem avulso nem dentro do Premium (o Premium libera só visuais, como molduras, banners e conjuntos de cartas, sem vantagem nos jogos);',
            'não têm valor em dinheiro, não podem ser trocados por dinheiro nem vendidos fora do CineOracle;',
            'podem ser trocados entre amigos só dentro do serviço;',
            'podem ter as regras, chances e quantidades ajustadas, e deixam de existir com a exclusão da conta.',
          ],
          'Os jogos não envolvem apostas com dinheiro real.',
        ],
      },
      {
        h: '7. Premium',
        blocks: [
          [
            'O Premium é uma assinatura mensal vendida só pelo site, com pagamento processado pelo Stripe. O preço é mostrado antes da compra. O app não vende assinaturas.',
            'A assinatura renova sozinha todo mês até você cancelar em Premium → Gerenciar assinatura, no site. Cancelada, os benefícios continuam até o fim do mês já pago.',
            `Direito de arrependimento: em até 7 dias da primeira assinatura você pode desistir e receber o valor de volta: cancele em Gerenciar assinatura e peça o reembolso para ${LEGAL.email}.`,
            'Antes de excluir a conta, cancele a assinatura (a exclusão pede isso).',
          ],
        ],
      },
      {
        h: '8. Conteúdo de terceiros',
        blocks: [
          'Os dados de filmes e séries e as imagens vêm do TMDB. Este produto usa a API do TMDB, mas não é endossado nem certificado pelo TMDB. Os dados de onde assistir vêm do JustWatch. Pôsteres, imagens, nomes e marcas de filmes e séries pertencem aos seus donos e aparecem aqui só para identificar as obras.',
          'Algumas contas da comunidade são perfis de demonstração mantidos pelo CineOracle, criados para testar e mostrar as recomendações.',
          'O add-on para o Stremio é uma integração opcional: o CineOracle só envia as suas fileiras de títulos e não fornece vídeos.',
        ],
      },
      {
        h: '9. Disponibilidade e mudanças',
        blocks: [
          'Trabalhamos para o CineOracle ficar sempre no ar, mas ele pode passar por manutenção, mudanças ou interrupções. Recursos podem ser criados, mudados ou retirados. Quando estes termos mudarem, a data lá em cima muda; mudanças importantes são avisadas no site ou por e-mail.',
        ],
      },
      {
        h: '10. Responsabilidade',
        blocks: [
          'Dentro do que a lei permite, o CineOracle não responde por conteúdo publicado por outras pessoas, por decisões tomadas com base nas previsões, nem por serviços de terceiros (Stremio, plataformas de streaming, TMDB). Nada nestes termos limita os seus direitos como consumidor.',
        ],
      },
      {
        h: '11. Lei e contato',
        blocks: [
          `Estes termos seguem as leis do Brasil. Para conflitos, vale o foro do seu domicílio, como prevê o Código de Defesa do Consumidor. Dúvidas, pedidos e reclamações: ${LEGAL.email}.`,
        ],
      },
    ],
  },

  delete: {
    title: 'Excluir a conta',
    lead: 'Você pode excluir a sua conta do CineOracle a qualquer momento, pelo próprio site ou app.',
    sections: [
      {
        h: 'Pelo site ou pelo app',
        blocks: [
          [
            'Entre na sua conta.',
            'Abra o seu Perfil e toque na engrenagem (Configurações).',
            'No fim das Configurações, toque em Excluir conta, siga a confirmação e confirme.',
          ],
          'A exclusão é imediata e não pode ser desfeita.',
        ],
      },
      {
        h: 'O que é apagado',
        blocks: [
          [
            'conta, e-mail e senha;',
            'perfil, foto, bio, itens e tags;',
            'notas, resenhas, watchlist, listas e episódios vistos;',
            'amizades, sussurros, curtidas e comentários;',
            'fichas, pôsteres, trocas e partidas;',
            'a persona, as previsões guardadas e o add-on do Stremio.',
          ],
          'O que sobra em tabelas auxiliares sai em até 24 horas. O seu e-mail sai da lista das Transmissões na próxima atualização dela.',
        ],
      },
      {
        h: 'O que pode ficar',
        blocks: [
          [
            'denúncias que você fez ficam para a moderação, sem o seu nome;',
            'registros técnicos dos provedores (como IP e horário de acesso) ficam pelo prazo deles ou pelo exigido em lei;',
            'se você assinou o Premium, o Stripe guarda os registros de pagamento pelo prazo das leis fiscais.',
          ],
        ],
      },
      {
        h: 'Assinatura Premium',
        blocks: [
          'Se a sua assinatura ainda renova, cancele antes em Premium → Gerenciar assinatura, no site. Sem isso, a exclusão avisa e não continua, para você não ser cobrado sem conta.',
        ],
      },
      {
        h: 'Apagar só alguns dados',
        blocks: [
          `Você pode apagar notas, resenhas, listas e a foto a qualquer momento no próprio CineOracle, sem excluir a conta. Para outros pedidos, escreva para ${LEGAL.email}.`,
        ],
      },
    ],
  },

  about: {
    title: 'Sobre e créditos',
    lead: 'O CineOracle é uma rede social de cinema com recomendações e previsões de nota feitas pelos Oráculos: Bogart, Fincher e Cypher.',
    sections: [
      {
        h: 'Dados de filmes e séries',
        blocks: [
          'Este produto usa a API do TMDB, mas não é endossado nem certificado pelo TMDB.',
          'Os dados de onde assistir vêm do JustWatch.',
          'Pôsteres, imagens, nomes e marcas de filmes e séries pertencem aos seus donos.',
        ],
      },
      {
        h: 'Previsão do tempo',
        blocks: [
          'O tempo do lago da Pipoqueira e da Previsão da Semana do jornal usa dados da MET Norway (api.met.no), sob a licença CC BY 4.0 (creativecommons.org/licenses/by/4.0). Os dados foram adaptados: no lago, a previsão de cada hora vira um dos seis céus do jogo; no jornal, cada dia vira um dos nove climas da previsão.',
          'A busca de cidades usa o Nominatim, com dados do OpenStreetMap (© colaboradores do OpenStreetMap, licença ODbL, openstreetmap.org/copyright).',
        ],
      },
      {
        h: 'Contato',
        blocks: [`${LEGAL.controller} · ${LEGAL.email}`],
      },
    ],
  },
};

const en: Record<LegalDocId, LegalDoc> = {
  privacy: {
    title: 'Privacy policy',
    lead: `This policy explains what data CineOracle uses, why, who it is shared with and how you control it. It covers the website ${LEGAL.site} and the CineOracle app. Last updated: ${UPDATED.en}.`,
    sections: [
      {
        h: '1. Who is responsible for your data',
        blocks: [
          `CineOracle is run by ${LEGAL.controller}, the controller of the personal data processed in the service under Brazil’s General Data Protection Law (LGPD, Law 13,709/2018). For any privacy matter, including contacting our data protection officer, write to ${LEGAL.email}.`,
        ],
      },
      {
        h: '2. What we collect',
        blocks: [
          'Data you provide:',
          [
            'account: email, password (stored only as an encrypted hash, never in plain text), username and, if you want, a photo and bio;',
            'film activity: ratings, reviews, watchlist, lists, watched episodes, favorite titles and your persona calibration answers;',
            'social activity: friend requests, friendships, whispers (recommendations and messages to friends), likes and comments on stories, reports and blocks;',
            'games and collection: chips, posters, trades, matches and achievements (tags);',
            'preferences: language, profile visibility and other Settings choices;',
            'the city for the paper’s Week’s Forecast, if you choose one: its name, country and rounded position (about 1 km), and your shelf selection.',
          ],
          'Data generated by the service:',
          [
            'your persona and rating predictions, calculated from your ratings;',
            'Oracle texts generated by artificial intelligence when you use those features;',
            'if you subscribe to Premium on the website: the Stripe customer and subscription IDs, the subscription status and the card brand and last 4 digits (the full card number stays with Stripe);',
            'technical logs: IP address, date and time of access, device and browser type, kept by our hosting providers for security and operation.',
          ],
          'On your device we store your login session and preferences (the browser’s or app’s local storage). We do not use advertising cookies or third-party tracking tools, and we do not sell data.',
        ],
      },
      {
        h: '3. Why we use it and on what legal basis',
        blocks: [
          [
            'Creating and running your account, showing your library, profile, friends, games and recommendations, calculating predictions and your persona: performance of our contract with you (LGPD art. 7, V).',
            'Premium subscription and payments: contract performance and legal obligations (art. 7, II and V).',
            'Security, fraud and abuse prevention, handling reports and defending legal claims: legitimate interest and regular exercise of rights (art. 7, VI and IX).',
            'Improving the service with internal statistics and testing the prediction formula: legitimate interest, always with minimal data.',
            'Account emails (confirmation, password reset) and the Oracle Transmissions: contract performance and legitimate interest. Every Transmission has an unsubscribe link.',
          ],
        ],
      },
      {
        h: '4. What other people can see',
        blocks: [
          'Username, photo, frame and equipped items, bio and active tag are public. Your library, lists and stats follow the profile visibility you choose in Settings (public or friends only). Reviews are visible to signed-in users. Whispers and messages are seen only by the sender and the recipient. People you block no longer see your reviews and comments (and you don’t see theirs).',
        ],
      },
      {
        h: '5. Who we share it with',
        blocks: [
          'Only with the services that make CineOracle work, each for its own part:',
          [
            'Supabase: database, login and files. Data is stored on servers in São Paulo (Brazil);',
            'Netlify: website hosting (USA);',
            'DeepSeek: generates Oracle texts. It receives ratings and review excerpts, without names or emails. Its servers are in China;',
            'Stripe: Premium payments on the website (USA). Card data goes straight to Stripe;',
            'Resend: email delivery (USA);',
            'MET Norway (Norwegian Meteorological Institute): the weather forecast for the Popcorn Cart lake and for the paper’s Week’s Forecast. Our server asks for the weather of the chosen place; your device does not contact them and no personal data is sent;',
            'OpenStreetMap (Nominatim): the city search for the Week’s Forecast. Our server only sends the name you typed; your device does not contact them and no personal data is sent;',
            'TMDB (The Movie Database): the film and TV catalog and poster images. We send no personal data, but your device downloads images from TMDB’s servers, which receive your IP like any website;',
            'Stremio, only if you create the CineOracle add-on: the add-on address carries a key that gives access to your rows (watchlist, library, lists and predictions) to anyone who has the address. You can change or turn off the key at any time.',
          ],
          'We may also share data when required by law or by a competent authority.',
        ],
      },
      {
        h: '6. International transfers',
        blocks: [
          'Some of these services are outside Brazil (USA and China). The transfer happens because it is necessary to provide the service you asked for, under LGPD art. 33, and we use providers that commit to security and confidentiality standards.',
        ],
      },
      {
        h: '7. How long we keep it',
        blocks: [
          [
            'Account data is kept while the account exists. When you delete your account it is erased immediately; anything left in auxiliary tables is removed within 24 hours (see /delete-account).',
            'Reports are kept for moderation, without the reporter’s name once that account is deleted.',
            'Providers’ technical logs are kept for their own retention period (usually days) or as required by law.',
            'Payment records stay with Stripe for the period required by tax laws.',
          ],
        ],
      },
      {
        h: '8. Your rights',
        blocks: [
          `Under the LGPD you can ask for: confirmation that we process your data, access, correction, anonymization, blocking or deletion of unnecessary data, portability, information about who we share it with, and to object to processing. Much of this you can do yourself in CineOracle (edit your profile, delete ratings and reviews, change visibility, delete your account). For anything else, write to ${LEGAL.email}: we reply within 15 days. You can also complain to Brazil’s National Data Protection Authority (ANPD).`,
        ],
      },
      {
        h: '9. Children and teenagers',
        blocks: [
          'CineOracle is not directed at children. You must be at least 13 to create an account; under 18 you need a parent or guardian’s permission. Poster Poker is for adults (18+) only. If you are a parent and believe a child created an account, write to us and the account will be deleted.',
        ],
      },
      {
        h: '10. Security',
        blocks: [
          'We use encrypted connections (HTTPS), hashed passwords, database access rules (each person only reaches their own data) and limits on repeated login attempts. No system is 100% secure: if an incident puts you at risk, we will notify you and the ANPD as the law requires.',
        ],
      },
      {
        h: '11. Changes to this policy',
        blocks: [
          'When this policy changes, the date above changes too. Important changes are announced on the website or by email.',
        ],
      },
    ],
  },

  terms: {
    title: 'Terms of use',
    lead: `These terms are the agreement between you and CineOracle (${LEGAL.controller}). By creating an account or using the website ${LEGAL.site} or the app, you agree to them and to the /privacy policy. Last updated: ${UPDATED.en}.`,
    sections: [
      {
        h: '1. The service',
        blocks: [
          'CineOracle is a film social network: you log and rate films and TV shows, build lists, talk with friends, play and get recommendations and rating predictions from the Oracles. CineOracle does not show or host films and does not point to unauthorized sources.',
        ],
      },
      {
        h: '2. Your account',
        blocks: [
          [
            'You must be at least 13; under 18 you need a parent or guardian’s permission. Poster Poker is for adults (18+) only.',
            'Use true information, one account per person, and keep your password safe. You are responsible for what happens in your account.',
            'You can delete your account whenever you want (see /delete-account).',
          ],
        ],
      },
      {
        h: '3. What you post',
        blocks: [
          'Your reviews, comments, messages, lists, bio and photo remain yours. You give us a free, non-exclusive license to store, display and adapt that content within CineOracle (for example, in a story image), only to run the service. The license ends when you delete the content or your account.',
          'You may not post:',
          [
            'illegal content, hate speech, harassment, threats or incitement to violence;',
            'any sexual content involving minors (zero tolerance, reported to the authorities);',
            'explicit sexual content, spam, scams or unauthorized advertising;',
            'other people’s personal data without permission, or pretend to be someone else;',
            'content that infringes third parties’ copyrights or trademarks;',
            'spoilers without the spoiler mark, when the review offers that option.',
          ],
        ],
      },
      {
        h: '4. Moderation, reports and blocking',
        blocks: [
          `You can report profiles, reviews, comments, messages and Oracle texts with the Report button, and block anyone from their profile. Reports are reviewed by CineOracle moderation, which may remove content, limit features or suspend and delete accounts that break these terms. To appeal a decision or raise an urgent case, write to ${LEGAL.email}.`,
        ],
      },
      {
        h: '5. The Oracle and artificial intelligence',
        blocks: [
          'Rating predictions, recommendations, your persona and the Oracles’ texts are automatic estimates made by formulas and artificial intelligence from your ratings. They can be wrong, are not professional advice and do not guarantee you will like a title. When you use review generation, your previous reviews are used as a style reference.',
        ],
      },
      {
        h: '6. Games, chips and items',
        blocks: [
          'Chips, collection posters, effects, tags, card sets and other CineOracle items:',
          [
            'are earned only by using the service (missions, the daily chip and the weekly trail, events); no chip, spin or poster is sold for money, either individually or as part of Premium (Premium only unlocks visuals such as frames, banners and card sets, with no advantage in the games);',
            'have no cash value and cannot be exchanged for money or sold outside CineOracle;',
            'can be traded between friends only inside the service;',
            'may have their rules, odds and amounts adjusted, and cease to exist when the account is deleted.',
          ],
          'The games involve no real-money betting.',
        ],
      },
      {
        h: '7. Premium',
        blocks: [
          [
            'Premium is a monthly subscription sold only on the website, with payment processed by Stripe. The price is shown before purchase. The app does not sell subscriptions.',
            'The subscription renews automatically every month until you cancel in Premium → Manage subscription, on the website. Once cancelled, benefits last until the end of the month already paid.',
            `Right of withdrawal: within 7 days of your first subscription you can cancel and get a full refund: cancel in Manage subscription and ask for the refund at ${LEGAL.email}.`,
            'Before deleting your account, cancel the subscription (account deletion asks you to).',
          ],
        ],
      },
      {
        h: '8. Third-party content',
        blocks: [
          'Film and TV data and images come from TMDB. This product uses the TMDB API but is not endorsed or certified by TMDB. Where-to-watch data comes from JustWatch. Posters, images, names and trademarks of films and shows belong to their owners and appear here only to identify the works.',
          'Some community accounts are demo profiles run by CineOracle, created to test and showcase recommendations.',
          'The Stremio add-on is an optional integration: CineOracle only sends your rows of titles and provides no video.',
        ],
      },
      {
        h: '9. Availability and changes',
        blocks: [
          'We work to keep CineOracle online, but it may go through maintenance, changes or interruptions. Features may be added, changed or removed. When these terms change, the date above changes; important changes are announced on the website or by email.',
        ],
      },
      {
        h: '10. Liability',
        blocks: [
          'To the extent permitted by law, CineOracle is not responsible for content posted by other people, for decisions made based on predictions, or for third-party services (Stremio, streaming platforms, TMDB). Nothing in these terms limits your rights as a consumer.',
        ],
      },
      {
        h: '11. Law and contact',
        blocks: [
          `These terms are governed by the laws of Brazil. Disputes may be brought in the courts of your place of residence, as provided by the Consumer Protection Code. Questions, requests and complaints: ${LEGAL.email}.`,
        ],
      },
    ],
  },

  delete: {
    title: 'Delete your account',
    lead: 'You can delete your CineOracle account at any time, on the website or app.',
    sections: [
      {
        h: 'On the website or app',
        blocks: [
          [
            'Sign in to your account.',
            'Open your Profile and tap the gear (Settings).',
            'At the bottom of Settings, tap Delete account, follow the confirmation step and confirm.',
          ],
          'Deletion is immediate and cannot be undone.',
        ],
      },
      {
        h: 'What is deleted',
        blocks: [
          [
            'account, email and password;',
            'profile, photo, bio, items and tags;',
            'ratings, reviews, watchlist, lists and watched episodes;',
            'friendships, whispers, likes and comments;',
            'chips, posters, trades and matches;',
            'your persona, stored predictions and the Stremio add-on.',
          ],
          'Anything left in auxiliary tables is removed within 24 hours. Your email leaves the Transmissions list at its next update.',
        ],
      },
      {
        h: 'What may remain',
        blocks: [
          [
            'reports you made stay with moderation, without your name;',
            'providers’ technical logs (such as IP and access time) are kept for their own period or as required by law;',
            'if you subscribed to Premium, Stripe keeps payment records for the period required by tax laws.',
          ],
        ],
      },
      {
        h: 'Premium subscription',
        blocks: [
          'If your subscription still renews, cancel it first in Premium → Manage subscription, on the website. Otherwise, deletion warns you and stops, so you are not charged without an account.',
        ],
      },
      {
        h: 'Deleting only some data',
        blocks: [
          `You can delete ratings, reviews, lists and your photo at any time in CineOracle, without deleting the account. For other requests, write to ${LEGAL.email}.`,
        ],
      },
    ],
  },

  about: {
    title: 'About and credits',
    lead: 'CineOracle is a film social network with recommendations and rating predictions made by the Oracles: Bogart, Fincher and Cypher.',
    sections: [
      {
        h: 'Film and TV data',
        blocks: [
          'This product uses the TMDB API but is not endorsed or certified by TMDB.',
          'Where-to-watch data is provided by JustWatch.',
          'Posters, images, names and trademarks of films and shows belong to their owners.',
        ],
      },
      {
        h: 'Weather forecast',
        blocks: [
          'The Popcorn Cart lake weather and the paper’s Week’s Forecast use data from MET Norway (api.met.no), under the CC BY 4.0 license (creativecommons.org/licenses/by/4.0). The data has been adapted: at the lake, each hour’s forecast becomes one of the game’s six skies; in the paper, each day becomes one of the forecast’s nine weathers.',
          'The city search uses Nominatim, with data from OpenStreetMap (© OpenStreetMap contributors, ODbL license, openstreetmap.org/copyright).',
        ],
      },
      {
        h: 'Contact',
        blocks: [`${LEGAL.controller} · ${LEGAL.email}`],
      },
    ],
  },
};

export function legalDocs(lang: string): Record<LegalDocId, LegalDoc> {
  return lang.startsWith('en') ? en : pt;
}
