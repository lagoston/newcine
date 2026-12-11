// As páginas legais (10/12/2026; claude/loja-android.md): /privacidade,
// /termos, /excluir-conta e /sobre (e /privacy, /terms, /delete-account,
// /about). Públicas: a Play Store e quem não tem conta precisam abrir.
// Os textos estão em legal/legalCopy.ts.
import { Fragment, useEffect, useMemo } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, Settings } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../lib/auth';
import { NIGHT_BACKGROUND, PAPER, MIST, VELVET, FOCUS_RING } from '../lib/oracleTheme';
import { LEGAL, legalDocs, type LegalBlock, type LegalDocId } from './legal/legalCopy';
import TmdbCredit from '../components/TmdbCredit';

const PATHS: Record<LegalDocId, { pt: string; en: string }> = {
  privacy: { pt: '/privacidade', en: '/privacy' },
  terms: { pt: '/termos', en: '/terms' },
  delete: { pt: '/excluir-conta', en: '/delete-account' },
  about: { pt: '/sobre', en: '/about' },
};

const ORDER: LegalDocId[] = ['privacy', 'terms', 'delete', 'about'];

function docFromPath(pathname: string): LegalDocId {
  const path = pathname.replace(/\/+$/, '').toLowerCase();
  for (const id of ORDER) {
    if (path === PATHS[id].pt || path === PATHS[id].en) return id;
  }
  return 'privacy';
}

// support@cineoracle.com vira mailto; /privacidade, /termos… viram links.
// (inline e sem o mínimo de 44 px: a regra global de button/a em index.css
// faria o link quebrar a linha do parágrafo)
const TOKEN = /(support@cineoracle\.com|\/(?:privacidade|privacy|termos|terms|excluir-conta|delete-account|sobre|about)\b)/g;

function Rich({ text }: { text: string }) {
  const parts = text.split(TOKEN);
  return (
    <>
      {parts.map((part, index) => {
        if (part === LEGAL.email) {
          return (
            <a key={index} href={`mailto:${LEGAL.email}`} className={`inline min-h-0 min-w-0 underline decoration-fuchsia-300/60 underline-offset-2 hover:text-fuchsia-200 ${FOCUS_RING}`}>
              {part}
            </a>
          );
        }
        if (/^\/[a-z-]+$/.test(part)) {
          return (
            <Link key={index} to={part} className={`inline min-h-0 min-w-0 underline decoration-fuchsia-300/60 underline-offset-2 hover:text-fuchsia-200 ${FOCUS_RING}`}>
              {part.slice(1)}
            </Link>
          );
        }
        return <Fragment key={index}>{part}</Fragment>;
      })}
    </>
  );
}

function Block({ block }: { block: LegalBlock }) {
  if (Array.isArray(block)) {
    return (
      <ul className="mt-3 space-y-2 pl-5 list-disc marker:text-fuchsia-300/70">
        {block.map((item, index) => (
          <li key={index} className="text-[15px] leading-relaxed" style={{ color: MIST }}>
            <Rich text={item} />
          </li>
        ))}
      </ul>
    );
  }
  return (
    <p className="mt-3 text-[15px] leading-relaxed" style={{ color: MIST }}>
      <Rich text={block} />
    </p>
  );
}

export default function Legal() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { session } = useAuth();
  const { t, i18n } = useTranslation();
  const lang = (i18n.resolvedLanguage || i18n.language || 'pt').startsWith('en') ? 'en' : 'pt';
  const docs = useMemo(() => legalDocs(lang), [lang]);
  const id = docFromPath(pathname);
  const doc = docs[id];

  useEffect(() => {
    document.title = `${doc.title} · CineOracle`;
    window.scrollTo(0, 0);
  }, [doc.title]);

  const goBack = () => {
    if (window.history.length > 1) navigate(-1);
    else navigate('/');
  };

  return (
    <div className="min-h-screen pb-20" style={{ background: NIGHT_BACKGROUND }}>
      <div className="mx-auto max-w-3xl px-5 sm:px-8 pt-4 sm:pt-8">
        <button
          onClick={goBack}
          className={`inline-flex items-center gap-2 h-11 px-3 -ml-3 rounded-xl text-sm font-medium hover:bg-white/5 transition ${FOCUS_RING}`}
          style={{ color: MIST }}
        >
          <ArrowLeft className="w-4 h-4" aria-hidden />
          {t('common.back')}
        </button>

        {/* 11/12/2026: a página de excluir a conta não entra no menu das outras
            (o Bruno pediu menos caminhos para excluir); ela segue no endereço
            próprio, que a Play Store pede, e no texto da política. */}
        <nav aria-label="CineOracle" className="mt-3 flex flex-wrap gap-2">
          {ORDER.filter((docId) => docId !== 'delete' || docId === id).map((docId) => {
            const active = docId === id;
            return (
              <Link
                key={docId}
                to={PATHS[docId][lang]}
                aria-current={active ? 'page' : undefined}
                className={`inline-flex items-center min-h-[40px] px-3.5 rounded-lg text-sm font-medium ring-1 transition ${
                  active ? 'bg-fuchsia-500/15 ring-fuchsia-300/50' : 'ring-white/10 hover:ring-white/30'
                } ${FOCUS_RING}`}
                style={{ color: active ? PAPER : MIST }}
              >
                {docs[docId].title}
              </Link>
            );
          })}
        </nav>

        <article className="mt-6 rounded-3xl ring-1 ring-white/10 p-6 sm:p-9" style={{ background: VELVET }}>
          <h1 className="text-2xl sm:text-3xl font-semibold" style={{ color: PAPER }}>
            {doc.title}
          </h1>
          <p className="mt-3 text-[15px] leading-relaxed" style={{ color: MIST }}>
            <Rich text={doc.lead} />
          </p>

          {id === 'delete' && session && (
            <Link
              to="/profile?settings=1"
              className={`mt-5 inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:brightness-110 transition ${FOCUS_RING}`}
            >
              <Settings className="w-4 h-4" aria-hidden />
              {lang === 'en' ? 'Open my Settings' : 'Abrir minhas Configurações'}
            </Link>
          )}

          {id === 'about' && (
            <div className="mt-6">
              <TmdbCredit size="lg" />
            </div>
          )}

          {doc.sections.map((section) => (
            <section key={section.h} className="mt-8">
              <h2 className="text-lg font-semibold" style={{ color: PAPER }}>
                {section.h}
              </h2>
              {section.blocks.map((block, index) => (
                <Block key={index} block={block} />
              ))}
            </section>
          ))}
        </article>

        {id !== 'about' && (
          <footer className="mt-8">
            <TmdbCredit />
          </footer>
        )}
      </div>
    </div>
  );
}
