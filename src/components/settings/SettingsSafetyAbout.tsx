// Duas seções das Configurações (10/12/2026): as contas bloqueadas (com
// Desbloquear) e "Sobre e privacidade" (política, termos, créditos do TMDB).
// 11/12/2026 (Bruno: "Tem muitas opções de 'Excluir Conta' [...] Precisamos
// dificultar ao máximo respeitando o limite mínimo permitido"): o link "Como
// excluir a conta" saiu daqui. No app fica só o Excluir conta do fim das
// Configurações (a App Store exige que ele exista no app, nas configurações da
// conta); a página /excluir-conta continua na web, que a Play Store exige. Os textos de bloqueio vêm de safety/safetyCopy; os
// rótulos dos links ficam aqui (curtos, para não puxar legal/legalCopy).
import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { FileText, Loader2, ScrollText, ShieldCheck, Info } from 'lucide-react';
import toast from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../lib/auth';
import { MIST, PAPER, VELVET, FOCUS_RING } from '../../lib/oracleTheme';
import { getMyBlocks, onBlocksChanged, unblockUser, type BlockedUser } from '../../lib/safety';
import { useSafetyCopy } from '../safety/safetyCopy';
import TmdbCredit from '../TmdbCredit';

interface SectionProps {
  renderTitle: (text: string) => ReactNode;
}

export function BlockedAccountsSection({ renderTitle }: SectionProps) {
  const { session } = useAuth();
  const c = useSafetyCopy();
  const me = session?.user?.id ?? null;
  const [list, setList] = useState<BlockedUser[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    if (!me) return;
    let alive = true;
    const load = (force = false) => {
      getMyBlocks(me, force)
        .then((rows) => {
          if (alive) setList(rows);
        })
        .catch(() => {
          if (alive) setList([]);
        });
    };
    load(true);
    const off = onBlocksChanged(() => load());
    return () => {
      alive = false;
      off();
    };
  }, [me]);

  const unblock = async (user: BlockedUser) => {
    setBusy(user.id);
    const ok = await unblockUser(user.id);
    setBusy(null);
    if (!ok) {
      toast.error(c.blockError);
      return;
    }
    toast.success(c.unblockDone(user.username ?? ''));
  };

  if (!me) return null;
  return (
    <section>
      {renderTitle(c.blockedListTitle)}
      <p className="mt-2 text-sm leading-relaxed" style={{ color: MIST }}>{c.blockedListHint}</p>
      {list === null ? (
        <p className="mt-3 inline-flex items-center gap-2 text-sm" style={{ color: MIST }}>
          <Loader2 className="w-4 h-4 animate-spin" aria-hidden />
        </p>
      ) : list.length === 0 ? (
        <p className="mt-3 text-sm" style={{ color: MIST }}>{c.blockedListEmpty}</p>
      ) : (
        <ul className="mt-3 space-y-2">
          {list.map((user) => (
            <li key={user.id} className="flex items-center gap-3 rounded-xl px-3 py-2 ring-1 ring-white/10" style={{ background: VELVET }}>
              <span className="grid place-items-center w-9 h-9 shrink-0 rounded-full overflow-hidden bg-white/10">
                {user.avatar_url ? (
                  <img src={user.avatar_url} alt="" width={36} height={36} className="w-full h-full object-cover" loading="lazy" />
                ) : (
                  <span className="text-sm font-semibold" style={{ color: PAPER }}>{(user.username ?? '?').slice(0, 1).toUpperCase()}</span>
                )}
              </span>
              <span className="flex-1 min-w-0 truncate text-sm font-medium" style={{ color: PAPER }}>@{user.username ?? '—'}</span>
              <button
                type="button"
                onClick={() => unblock(user)}
                disabled={busy === user.id}
                className={`inline-flex items-center gap-1.5 px-3 rounded-lg text-sm font-medium border border-white/15 hover:border-white/35 hover:bg-white/5 transition disabled:opacity-50 ${FOCUS_RING}`}
                style={{ color: PAPER }}
              >
                {busy === user.id ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden /> : <ShieldCheck className="w-4 h-4 text-emerald-300" aria-hidden />}
                {c.unblock}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

const LINKS = {
  pt: {
    title: 'Sobre e privacidade',
    privacy: ['/privacidade', 'Política de privacidade'],
    terms: ['/termos', 'Termos de uso'],
    about: ['/sobre', 'Sobre e créditos'],
  },
  en: {
    title: 'About and privacy',
    privacy: ['/privacy', 'Privacy policy'],
    terms: ['/terms', 'Terms of use'],
    about: ['/about', 'About and credits'],
  },
} as const;

export function AboutPrivacySection({ renderTitle, onNavigate }: SectionProps & { onNavigate?: () => void }) {
  const { i18n } = useTranslation();
  const l = (i18n.resolvedLanguage || i18n.language || 'pt').startsWith('en') ? LINKS.en : LINKS.pt;
  const items = [
    { link: l.privacy, Icon: ShieldCheck },
    { link: l.terms, Icon: ScrollText },
    { link: l.about, Icon: Info },
  ];
  return (
    <section>
      {renderTitle(l.title)}
      <ul className="mt-3 grid sm:grid-cols-2 gap-2">
        {items.map(({ link, Icon }) => (
          <li key={link[0]}>
            <Link
              to={link[0]}
              onClick={onNavigate}
              className={`justify-start gap-2.5 w-full px-3.5 rounded-xl text-sm font-medium ring-1 ring-white/10 hover:ring-white/30 transition ${FOCUS_RING}`}
              style={{ background: VELVET, color: PAPER }}
            >
              <Icon className="w-4 h-4 shrink-0 text-violet-300" aria-hidden />
              {link[1]}
              <FileText className="ml-auto w-3.5 h-3.5 shrink-0 opacity-40" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
      <TmdbCredit className="mt-4" />
    </section>
  );
}
