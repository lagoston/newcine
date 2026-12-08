import { useCallback, useEffect, useState } from 'react';
import { Loader2, RotateCw } from 'lucide-react';
import DirectorPage from '../components/director/DirectorPage';
import { BRASS, PANEL, useDirectorLang } from '../lib/directorUi';
import { useDirector } from '../contexts/DirectorContext';
import { PAPER, MIST, FOCUS_RING } from '../lib/oracleTheme';
import { directorErrorText, fetchAccountsReport, type AccountsReport } from '../lib/directorTools';

// Contas e origens (/diretor/contas, 08/12/2026).
//
// Pedido do Bruno: "vamos remover \"90 membros na comunidade\" para que usuários
// não tenham noção do tamanho do projeto, e adicionar esse dado apenas para a
// conta diretor, bem como um histórico de criação de contas, e advindas de
// origem definida, seja por convite de amigos, pelo link do instragram etc,
// para conseguirmos traquear os desempenhos".
//
// Só leitura (director_accounts_report). Quatro blocos: quantas contas de
// gente (sem bots); de onde vieram (convite, porta de um reel com o canal,
// link com ?r=, direto); o funil das portas dos reels (chegaram, 1ª nota,
// personagem, conta), por origem; e as últimas contas criadas.
//
// A origem de uma conta só existe a partir de quando o cadastro passou a
// gravar: convites desde 31/10/2026, portas dos reels desde 05/12, link com
// ?r= no cadastro normal desde 08/12. As contas antigas aparecem como
// "Direto no site".

const COPY = {
  pt: {
    title: 'Contas e origens',
    lead: 'Quantas pessoas têm conta, de onde vieram e como as portas dos reels estão convertendo. Só a Conta Diretor vê estes números.',
    members: 'Pessoas com conta',
    membersNote: (bots: number) => `sem contar os ${bots} bots`,
    last7: (n: number) => `+${n} nos últimos 7 dias`,
    last30: (n: number) => `+${n} nos últimos 30 dias`,
    sourcesTitle: 'De onde vieram',
    sourcesLead: 'A origem fica gravada no cadastro. Contas de antes de cada origem existir contam como "Direto no site".',
    total: 'Total',
    last30Col: '30 dias',
    doorsTitle: 'Portas dos reels',
    doorsLead: 'Cada visita conta uma vez em cada etapa. "Conta" inclui quem já tinha conta e entrou pela porta.',
    door: 'Porta',
    arrived: 'Chegaram',
    firstRating: '1ª nota',
    persona: 'Personagem',
    saved: 'Conta',
    noDoors: 'Ninguém passou por uma porta ainda.',
    recentTitle: 'Contas novas',
    recentLead: 'As mais recentes primeiro (sem bots).',
    invitedBy: (name: string) => `convite de @${name}`,
    unconfirmed: 'e-mail não confirmado',
    noName: '(sem perfil)',
    loadFail: 'Não consegui ler os números.',
    retry: 'Tentar de novo',
    reload: 'Atualizar',
    more: 'Mostrar mais',
    sources: {
      direto: 'Direto no site',
      convite: 'Convite de amigo',
      link: 'Link com origem',
      porta: (word: string) => `Reel · cineoracle.com/${word}`,
      campanha: (code: string) => `Convite especial · ${code.toUpperCase()}`,
    },
    channel: (ref: string) => {
      const r = ref.toLowerCase();
      if (r === 'dm' || r === 'ig-dm') return 'DM do Instagram';
      if (r === 'ig-ads') return 'anúncio no Instagram';
      if (r === 'story') return 'story do Instagram';
      if (r === 'bio' || r === 'ig-bio') return 'bio do Instagram';
      if (r.startsWith('ig')) return `Instagram (${ref})`;
      if (r.startsWith('tt')) return `TikTok (${ref})`;
      return ref;
    },
  },
  en: {
    title: 'Accounts and sources',
    lead: 'How many people have an account, where they came from and how the reel doors are converting. Only the Director account sees these numbers.',
    members: 'People with an account',
    membersNote: (bots: number) => `not counting the ${bots} bots`,
    last7: (n: number) => `+${n} in the last 7 days`,
    last30: (n: number) => `+${n} in the last 30 days`,
    sourcesTitle: 'Where they came from',
    sourcesLead: 'The source is saved at sign-up. Accounts from before a source existed count as "Straight to the site".',
    total: 'Total',
    last30Col: '30 days',
    doorsTitle: 'Reel doors',
    doorsLead: 'Each visit counts once per step. "Account" includes people who already had one and came in through the door.',
    door: 'Door',
    arrived: 'Arrived',
    firstRating: '1st rating',
    persona: 'Character',
    saved: 'Account',
    noDoors: 'Nobody has gone through a door yet.',
    recentTitle: 'New accounts',
    recentLead: 'Most recent first (no bots).',
    invitedBy: (name: string) => `invited by @${name}`,
    unconfirmed: 'e-mail not confirmed',
    noName: '(no profile)',
    loadFail: "Couldn't read the numbers.",
    retry: 'Try again',
    reload: 'Refresh',
    more: 'Show more',
    sources: {
      direto: 'Straight to the site',
      convite: 'Friend invite',
      link: 'Link with a source',
      porta: (word: string) => `Reel · cineoracle.com/${word}`,
      campanha: (code: string) => `Special invite · ${code.toUpperCase()}`,
    },
    channel: (ref: string) => {
      const r = ref.toLowerCase();
      if (r === 'dm' || r === 'ig-dm') return 'Instagram DM';
      if (r === 'ig-ads') return 'Instagram ad';
      if (r === 'story') return 'Instagram story';
      if (r === 'bio' || r === 'ig-bio') return 'Instagram bio';
      if (r.startsWith('ig')) return `Instagram (${ref})`;
      if (r.startsWith('tt')) return `TikTok (${ref})`;
      return ref;
    },
  },
};

const pct = (part: number, whole: number) => (whole > 0 ? `${Math.round((part / whole) * 100)}%` : '–');

export default function DirectorAccounts() {
  const lang = useDirectorLang();
  const c = COPY[lang];
  const director = useDirector();
  const [report, setReport] = useState<AccountsReport | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [limit, setLimit] = useState(60);

  const load = useCallback(
    async (size: number) => {
      setLoading(true);
      setFailed(null);
      try {
        setReport(await fetchAccountsReport(size));
      } catch (error) {
        console.error('Director accounts:', error);
        setFailed(directorErrorText(error, lang) || c.loadFail);
      } finally {
        setLoading(false);
      }
    },
    [lang, c.loadFail],
  );
  useEffect(() => {
    if (director.isDirector) void load(limit);
  }, [director.isDirector, load, limit]);

  const sourceLabel = (source: string, ref: string | null) => {
    const base = source.startsWith('porta:')
      ? c.sources.porta(source.slice(6))
      : source.startsWith('campanha:')
        ? c.sources.campanha(source.slice(9))
        : (c.sources as Record<string, unknown>)[source];
    const name = typeof base === 'string' ? base : source;
    return ref ? `${name} · ${c.channel(ref)}` : name;
  };
  const when = (iso: string) =>
    iso
      ? new Date(iso).toLocaleString(lang === 'pt' ? 'pt-BR' : 'en-US', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' })
      : '';

  const box = 'rounded-2xl p-4 sm:p-5';
  const h2 = 'text-lg font-semibold';
  const th = 'py-2 pr-3 text-left text-[12px] font-medium uppercase tracking-wide';
  const td = 'py-2.5 pr-3 align-top';

  return (
    <DirectorPage title={c.title} lead={c.lead}>
      <div className="mt-2 flex justify-end">
        <button
          type="button"
          onClick={() => void load(limit)}
          disabled={loading}
          className={`inline-flex items-center gap-2 min-h-[40px] px-3 rounded-lg text-sm disabled:opacity-60 ${FOCUS_RING}`}
          style={{ color: MIST }}
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden /> : <RotateCw className="w-4 h-4" aria-hidden />}
          {c.reload}
        </button>
      </div>

      {failed && !report && (
        <div className={`${box} mt-3`} style={PANEL} role="alert">
          <p style={{ color: PAPER }}>{failed}</p>
          <button type="button" onClick={() => void load(limit)} className={`mt-3 text-sm underline underline-offset-4 ${FOCUS_RING}`} style={{ color: BRASS }}>
            {c.retry}
          </button>
        </div>
      )}

      {!report && !failed && (
        <div className="py-16 grid place-items-center">
          <Loader2 className="w-6 h-6 animate-spin" style={{ color: MIST }} aria-label="…" />
        </div>
      )}

      {report && (
        <div className="mt-3 space-y-5" data-director-accounts>
          {/* quantas contas */}
          <section className={box} style={PANEL} aria-label={c.members}>
            <p className="text-sm" style={{ color: MIST }}>
              {c.members}
            </p>
            <p className="mt-1 text-4xl font-semibold tabular-nums" style={{ color: PAPER }} data-director-members>
              {report.members}
            </p>
            <p className="mt-1 text-sm" style={{ color: MIST }}>
              {c.membersNote(report.bots)}
            </p>
            <p className="mt-3 text-sm" style={{ color: BRASS }}>
              {c.last7(report.last7)} · {c.last30(report.last30)}
            </p>
          </section>

          {/* de onde vieram */}
          <section className={box} style={PANEL} aria-labelledby="da-sources">
            <h2 id="da-sources" className={h2} style={{ color: PAPER }}>
              {c.sourcesTitle}
            </h2>
            <p className="mt-1 text-sm" style={{ color: MIST }}>
              {c.sourcesLead}
            </p>
            <table className="mt-3 w-full text-sm">
              <thead>
                <tr style={{ color: MIST }}>
                  <th className={th} />
                  <th className={`${th} text-right`}>{c.total}</th>
                  <th className={`${th} text-right`}>{c.last30Col}</th>
                </tr>
              </thead>
              <tbody>
                {report.sources.map((s) => (
                  <tr key={`${s.source}|${s.ref ?? ''}`} className="border-t border-white/[0.06]" style={{ color: PAPER }}>
                    <td className={td}>{sourceLabel(s.source, s.ref)}</td>
                    <td className={`${td} text-right tabular-nums`}>{s.total}</td>
                    <td className={`${td} text-right tabular-nums`} style={{ color: s.last30 > 0 ? BRASS : MIST }}>
                      {s.last30}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          {/* as portas dos reels */}
          <section className={box} style={PANEL} aria-labelledby="da-doors">
            <h2 id="da-doors" className={h2} style={{ color: PAPER }}>
              {c.doorsTitle}
            </h2>
            <p className="mt-1 text-sm" style={{ color: MIST }}>
              {c.doorsLead}
            </p>
            {report.doors.length === 0 ? (
              <p className="mt-3 text-sm" style={{ color: MIST }}>
                {c.noDoors}
              </p>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full min-w-[520px] text-sm">
                  <thead>
                    <tr style={{ color: MIST }}>
                      <th className={th}>{c.door}</th>
                      <th className={`${th} text-right`}>{c.arrived}</th>
                      <th className={`${th} text-right`}>{c.firstRating}</th>
                      <th className={`${th} text-right`}>{c.persona}</th>
                      <th className={`${th} text-right`}>{c.saved}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.doors.map((d) => (
                      <tr key={`${d.slug}|${d.ref}`} className="border-t border-white/[0.06]" style={{ color: PAPER }}>
                        <td className={td}>
                          /{d.slug}
                          <span className="block text-xs" style={{ color: MIST }}>
                            {d.ref ? c.channel(d.ref) : '—'}
                          </span>
                        </td>
                        <td className={`${td} text-right tabular-nums`}>{d.arrived}</td>
                        <td className={`${td} text-right tabular-nums`}>
                          {d.firstRating}
                          <span className="block text-xs" style={{ color: MIST }}>
                            {pct(d.firstRating, d.arrived)}
                          </span>
                        </td>
                        <td className={`${td} text-right tabular-nums`}>
                          {d.persona}
                          <span className="block text-xs" style={{ color: MIST }}>
                            {pct(d.persona, d.arrived)}
                          </span>
                        </td>
                        <td className={`${td} text-right tabular-nums`} style={{ color: d.saved > 0 ? BRASS : PAPER }}>
                          {d.saved}
                          <span className="block text-xs" style={{ color: MIST }}>
                            {pct(d.saved, d.arrived)}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* as últimas contas */}
          <section className={box} style={PANEL} aria-labelledby="da-recent">
            <h2 id="da-recent" className={h2} style={{ color: PAPER }}>
              {c.recentTitle}
            </h2>
            <p className="mt-1 text-sm" style={{ color: MIST }}>
              {c.recentLead}
            </p>
            <ul className="mt-3">
              {report.recent.map((r) => (
                <li key={`${r.createdAt}|${r.username ?? ''}`} className="py-2.5 border-t border-white/[0.06] text-sm">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                    <span className="font-semibold" style={{ color: PAPER }}>
                      {r.username ? `@${r.username}` : c.noName}
                    </span>
                    <span className="text-xs tabular-nums" style={{ color: MIST }}>
                      {when(r.createdAt)}
                    </span>
                  </div>
                  <p className="mt-0.5" style={{ color: MIST }}>
                    {sourceLabel(r.source, r.ref)}
                    {r.inviter ? ` · ${c.invitedBy(r.inviter)}` : ''}
                    {!r.confirmed && (
                      <span className="ml-2 text-xs" style={{ color: '#FDA4AF' }}>
                        {c.unconfirmed}
                      </span>
                    )}
                  </p>
                </li>
              ))}
            </ul>
            {report.recent.length >= limit && limit < 300 && (
              <button
                type="button"
                onClick={() => setLimit((n) => Math.min(300, n + 60))}
                disabled={loading}
                className={`mt-3 text-sm underline underline-offset-4 disabled:opacity-60 ${FOCUS_RING}`}
                style={{ color: BRASS }}
              >
                {c.more}
              </button>
            )}
          </section>
        </div>
      )}
    </DirectorPage>
  );
}
