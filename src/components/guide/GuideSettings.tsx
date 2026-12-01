import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useAuth } from '../../lib/auth';
import { FOCUS_RING, MIST, PAPER, PIXEL, VELVET } from '../../lib/oracleTheme';
import { GUIDE_EVENT, markGuide, readGuideEnd, setGuideEnd, writeMirror } from '../../lib/guide/state';

// "Dicas dos oráculos", nos Ajustes do Perfil (01/12/2026; ver
// claude/guia-dos-oraculos.md). É o lugar prometido nas falas de despedida
// ("Se precisar, as dicas ficam no seu Perfil"): desligar as dicas, ou ouvi-las
// de novo (o guia recomeça do zero; quem já tem a Persona não repete a
// formatura). Textos aqui e não no pt.json: o pt.json vai na abertura do site.

const GuideSettings: React.FC = () => {
  const { user } = useAuth();
  const { i18n } = useTranslation();
  const pt = i18n.language.startsWith('pt');
  const [end, setEnd] = useState<string | null>(() => (user ? readGuideEnd(user.id) : null));
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!user) return;
    const sync = () => setEnd(readGuideEnd(user.id));
    window.addEventListener(GUIDE_EVENT, sync);
    return () => window.removeEventListener(GUIDE_EVENT, sync);
  }, [user]);

  if (!user) return null;
  const active = !end;

  const toggle = async () => {
    if (busy) return;
    setBusy(true);
    try {
      if (active) {
        await markGuide([], { off: true });
        setGuideEnd(user.id, 'off');
        toast.success(pt ? 'Dicas desligadas.' : 'Tips turned off.');
      } else {
        // recomeça: o que já foi ouvido sai; "rever" marca o começo (os 30 dias
        // contam de novo) e a formatura não se repete para quem já tem Persona
        await markGuide(['rever', 'formatura'], { reset: true });
        writeMirror(user.id, { seen: ['rever', 'formatura'], homes: 0, ignored: 0 });
        setGuideEnd(user.id, null);
        toast.success(pt ? 'Os oráculos vão dar as dicas de novo.' : 'The oracles will give their tips again.');
      }
    } catch (error) {
      console.error('Dicas dos oráculos:', error);
      toast.error(pt ? 'Não deu para mudar agora. Tente de novo.' : "Couldn't change that now. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const status = active ? (pt ? 'Ligadas' : 'On') : end === 'off' ? (pt ? 'Desligadas' : 'Off') : pt ? 'Você já se formou' : "You've graduated";

  return (
    <section data-guide-settings="">
      <h3 style={{ ...PIXEL, color: PAPER }} className="text-lg leading-none">
        {pt ? 'Dicas dos oráculos' : 'Oracle tips'}
      </h3>
      <p className="mt-2 text-sm leading-relaxed" style={{ color: MIST }}>
        {pt
          ? 'O Sapo, o Raposo e a Cobra dão dicas curtas a quem está chegando: uma por lugar, e só uma vez.'
          : 'The Frog, the Fox and the Snake give short tips to newcomers: one per place, just once.'}
      </p>
      <div className="mt-3 flex items-center gap-3 flex-wrap">
        <button
          type="button"
          onClick={toggle}
          disabled={busy}
          className={`h-12 px-4 rounded-xl text-sm font-semibold ring-1 ring-white/10 hover:ring-white/25 transition ${FOCUS_RING}`}
          style={{ background: VELVET, color: PAPER }}
        >
          {active ? (pt ? 'Desligar as dicas' : 'Turn tips off') : pt ? 'Ouvir as dicas de novo' : 'Hear the tips again'}
        </button>
        <span className="text-xs" style={{ color: MIST }} aria-live="polite">
          {status}
        </span>
      </div>
    </section>
  );
};

export default GuideSettings;
