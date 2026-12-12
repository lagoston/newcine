import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import { fetchPopcorn, testPanel } from '../../lib/popcorn';
import { invitePosterUrl } from '../../lib/invitePoster';
import { FOCUS_RING } from '../../lib/oracleTheme';

// O convite de teste nos sussurros da Conta Diretor (12/12/2026).
//
// Pedido do Bruno (12/12/2026): "Permita o diretor entregar um convite fake do
// pipoqueiro e Zima blue para teste". A Conta Diretor não convida ninguém de
// verdade, então o painel de teste da pipoqueira manda este convite para os
// sussurros dela mesma (popcorn_test 'invite', migração 20261212020000). O
// cartão mostra o cartaz e o texto que o amigo recebe, e "Aceitar" liga o robô
// ou o Zima Blue como se o amigo tivesse entrado (popcorn_test 'accept'). Nada
// aqui mexe em convites reais, pipocas ou fichas, e o banco só atende a Conta
// Diretor. 12/12/2026, noite: cada convite dá o seu personagem aos dois, seja
// qual for a ordem dos amigos (migração 20261212030000).

export type InviteTestKind = 'robot' | 'zima';

const COPY = {
  pt: {
    header: (k: InviteTestKind) => (k === 'zima' ? 'Convite de teste: Zima Blue' : 'Convite de teste: Robô Pipoqueiro'),
    title: (k: InviteTestKind) => (k === 'zima' ? 'Um amigo entrou pelo convite do Zima Blue' : 'Um amigo entrou pelo convite do robô'),
    body: (k: InviteTestKind) =>
      k === 'zima'
        ? 'Vocês dois ganham o Zima Blue, que limpa o aquário sozinho.'
        : 'Vocês dois ganham o Robô Pipoqueiro, que trabalha na pipoqueira do estúdio.',
    sent: 'O convite que o amigo recebeu:',
    shared: (k: InviteTestKind) =>
      k === 'zima'
        ? 'Vem pro CineOracle! Criando a conta pelo meu link, você ganha o Zima Blue, e eu também.'
        : 'Vem pro CineOracle! Criando a conta pelo meu link, você ganha o Robô Pipoqueiro, e eu também.',
    accept: 'Aceitar (teste)',
    done: (k: InviteTestKind) => (k === 'zima' ? 'O Zima Blue já está no seu aquário.' : 'O Robô Pipoqueiro já está na sua pipoqueira.'),
    open: (k: InviteTestKind) => (k === 'zima' ? 'Abrir o aquário' : 'Abrir a pipoqueira'),
    fine: 'Teste da Conta Diretor: não dá pipocas nem fichas e não conta nos convites. "Ganhos pelo convite" no painel de teste desfaz.',
    error: 'Não deu para aceitar agora. Tente de novo.',
  },
  en: {
    header: (k: InviteTestKind) => (k === 'zima' ? 'Test invite: Zima Blue' : 'Test invite: Popcorn Robot'),
    title: (k: InviteTestKind) => (k === 'zima' ? 'A friend joined through your Zima Blue invite' : 'A friend joined through your robot invite'),
    body: (k: InviteTestKind) =>
      k === 'zima'
        ? 'You both get Zima Blue, who cleans the tank by itself.'
        : 'You both get the Popcorn Robot, who works the popcorn machine in the studio.',
    sent: 'The invite your friend got:',
    shared: (k: InviteTestKind) =>
      k === 'zima'
        ? 'Join me on CineOracle! Sign up with my link and you get Zima Blue, and so do I.'
        : 'Join me on CineOracle! Sign up with my link and you get the Popcorn Robot, and so do I.',
    accept: 'Accept (test)',
    done: (k: InviteTestKind) => (k === 'zima' ? 'Zima Blue is in your tank.' : 'The Popcorn Robot is at your popcorn machine.'),
    open: (k: InviteTestKind) => (k === 'zima' ? 'Open the tank' : 'Open the popcorn machine'),
    fine: 'Director account test: no popcorn or chips, and it does not count as an invite. "Won through invites" in the test panel undoes it.',
    error: 'Could not accept right now. Try again.',
  },
};

export const inviteTestKind = (message: string | null | undefined): InviteTestKind => (message === 'zima' ? 'zima' : 'robot');
export const inviteTestTitle = (lang: string | undefined, message: string | null | undefined) =>
  (lang?.startsWith('pt') ? COPY.pt : COPY.en).header(inviteTestKind(message));

const InviteTestCard: React.FC<{ message?: string | null; onOpen: (tab: 'machine' | 'tank') => void }> = ({ message, onOpen }) => {
  const { i18n } = useTranslation();
  const lang = i18n.language || 'pt';
  const copy = lang.startsWith('pt') ? COPY.pt : COPY.en;
  const kind = inviteTestKind(message);
  // null = ainda perguntando ao banco se o robô (ou o Zima Blue) já está ligado
  const [on, setOn] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    fetchPopcorn()
      .then((state) => alive && setOn(kind === 'zima' ? !!state.zima : !!state.robot))
      .catch(() => alive && setOn(false));
    return () => {
      alive = false;
    };
  }, [kind]);

  const accept = async () => {
    setBusy(true);
    try {
      const state = await testPanel('accept', kind === 'zima' ? 2 : 1);
      setOn(kind === 'zima' ? !!state.zima : !!state.robot);
    } catch (error) {
      console.error('Convite de teste:', error);
      toast.error(copy.error);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="mt-3 rounded-2xl px-4 pt-4 pb-4 text-center"
      style={{ background: 'radial-gradient(90% 120% at 100% 0%, rgba(255,122,217,0.22), transparent 60%), linear-gradient(135deg, #1c2a78, #0a0e2c 55%, #4b1f7a)', boxShadow: 'inset 0 0 0 1.5px rgba(244,196,84,0.5)' }}
    >
      <p className="text-[18px] font-black leading-tight" style={{ color: '#F3E7C9' }}>
        {copy.title(kind)}
      </p>
      <p className="mt-1.5 mx-auto max-w-sm text-[13.5px] leading-relaxed" style={{ color: '#E4DDF7' }}>
        {copy.body(kind)}
      </p>
      <p className="mt-3 text-[12.5px] font-semibold" style={{ color: '#FFE8A3' }}>
        {copy.sent}
      </p>
      <img
        src={invitePosterUrl(lang, false, kind)}
        alt=""
        loading="lazy"
        width={1080}
        height={1350}
        className="mt-2 mx-auto w-full max-w-[260px] h-auto rounded-lg"
        style={{ boxShadow: '0 0 0 2px #F4C454, 0 10px 24px rgba(0,0,0,0.55)' }}
      />
      <p className="mt-2.5 mx-auto max-w-sm text-[13px] leading-relaxed italic" style={{ color: '#D9D2F2' }}>
        “{copy.shared(kind)}”
      </p>
      {on ? (
        <>
          <p className="mt-3 text-[13.5px] font-semibold" style={{ color: '#BFF0C4' }}>
            {copy.done(kind)}
          </p>
          <button
            type="button"
            onClick={() => onOpen(kind === 'zima' ? 'tank' : 'machine')}
            className={`mt-3 inline-flex items-center justify-center h-11 px-6 rounded-full text-[15px] font-bold transition ${FOCUS_RING}`}
            style={{ background: '#F3E7C9', color: '#1a1206' }}
          >
            {copy.open(kind)}
          </button>
        </>
      ) : (
        <button
          type="button"
          onClick={accept}
          disabled={on === null || busy}
          className={`mt-4 inline-flex items-center justify-center h-11 px-6 rounded-full text-[15px] font-bold transition disabled:opacity-60 ${FOCUS_RING}`}
          style={{ background: '#F4C454', color: '#1a1206' }}
        >
          {copy.accept}
        </button>
      )}
      <p className="mt-3 mx-auto max-w-sm text-[11.5px] leading-relaxed" style={{ color: '#B9B2D2' }}>
        {copy.fine}
      </p>
    </div>
  );
};

export default InviteTestCard;
