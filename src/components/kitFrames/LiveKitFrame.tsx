import React, { useId } from 'react';
import { fishGrid } from '../liveBanners/fish';
import '../../styles/liveKitFrames.css';

// As molduras dos kits Aquário e Pântano Encantado (03/12/2026).
//
//   • Aquário — pedido do Bruno: "a borda do avatar deve ser de vidro". Um aro
//     de vidro grosso com água na metade de baixo (balança devagar) e bolhas
//     subindo por dentro dele; o reflexo do vidro passa por cima da foto. A
//     segunda face (a cada 14 s): o peixe-palhaço do aquário, em pixel, nada
//     por dentro do vidro, na frente da foto, soltando bolhas.
//   • Pântano Encantado — madeira torta com musgo, uma vitória-régia embaixo
//     com um sapinho em pixel e três vaga-lumes rodando o aro. A segunda face
//     (a cada 16 s): um pingo cai na foto, a água ondula e, por um instante, o
//     sapinho aparece de coroa (o segredo do banner, para quem repara).
//
// Toda a animação é CSS (styles/liveKitFrames.css). Com "reduzir movimento",
// só a frente. Abaixo de 48 px (listas, comentários) fica só o aro.

interface Props {
  kit: 'aquarium' | 'swamp';
  src: string;
  alt?: string;
  size?: number;
  className?: string;
}

const useSvgId = () => useId().replace(/[^a-zA-Z0-9_-]/g, '');

// pixels de uma grade em <rect>s (o mesmo peixe do banner)
const Pixels: React.FC<{ rows: (string | null)[]; w: number }> = ({ rows, w }) => (
  <>
    {rows.map((col, i) => (col ? <rect key={i} x={i % w} y={Math.floor(i / w)} width="1.02" height="1.02" fill={col} /> : null))}
  </>
);

const CLOWN = fishGrid('clown', false, 0);

const FROG = ['.kk...kk.', 'kwek.kewk', 'kggkkkggk', 'kglgggglk', 'kgmmmmmgk', 'kgyyyyygk', 'kgggkgggk', 'kkkk.kkkk'];
const FROG_PAL: Record<string, string> = { k: '#14260c', w: '#f6f6e8', e: '#111111', g: '#5aa83a', l: '#8fd45e', m: '#21410f', y: '#d9e88a' };
const CROWN = ['W.Y.Y', 'YYYYY', 'YRYRY'];
const CROWN_PAL: Record<string, string> = { Y: '#f4c454', W: '#fff4c2', R: '#e8344a' };
const rowsToCells = (rows: string[], pal: Record<string, string>) => rows.flatMap((r) => [...r].map((ch) => pal[ch] ?? null));
const FROG_CELLS = rowsToCells(FROG, FROG_PAL);
const CROWN_CELLS = rowsToCells(CROWN, CROWN_PAL);

const GlassRim: React.FC = () => {
  const id = useSvgId();
  return (
    <svg viewBox="0 0 100 100" className="lkf-rim" aria-hidden>
      <defs>
        <linearGradient id={`${id}w`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#7fd0ff" stopOpacity="0.75" />
          <stop offset="1" stopColor="#1f6fb8" stopOpacity="0.8" />
        </linearGradient>
      </defs>
      {/* o vidro */}
      <circle cx="50" cy="50" r="46.6" fill="none" stroke="rgba(196,236,255,0.30)" strokeWidth="6.6" />
      {/* a água na metade de baixo do aro, balançando */}
      <g className="lkf-slosh">
        <circle cx="50" cy="50" r="46.6" fill="none" stroke={`url(#${id}w)`} strokeWidth="6.2" pathLength={360} strokeDasharray="150 210" strokeDashoffset={-15} />
        <circle cx="50" cy="50" r="43.9" fill="none" stroke="#bfeaff" strokeOpacity="0.8" strokeWidth="0.7" pathLength={360} strokeDasharray="150 210" strokeDashoffset={-15} />
      </g>
      {/* bolhas subindo por dentro do vidro */}
      <g className="lkf-bub lkf-bub--a">
        <circle cx="50" cy="3.4" r="1.5" fill="none" stroke="#e8f8ff" strokeWidth="0.6" />
      </g>
      <g className="lkf-bub lkf-bub--b">
        <circle cx="50" cy="3.6" r="1" fill="#e8f8ff" fillOpacity="0.8" />
      </g>
      <g className="lkf-bub lkf-bub--c">
        <circle cx="50" cy="3.4" r="1.2" fill="none" stroke="#e8f8ff" strokeWidth="0.5" />
      </g>
      {/* as bordas e os reflexos */}
      <circle cx="50" cy="50" r="49.6" fill="none" stroke="#eaf9ff" strokeOpacity="0.85" strokeWidth="0.9" />
      <circle cx="50" cy="50" r="43.3" fill="none" stroke="#6fb6dc" strokeOpacity="0.75" strokeWidth="0.8" />
      <path d="M12.5 33 A41 41 0 0 1 33 12.5" fill="none" stroke="#ffffff" strokeOpacity="0.95" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M9.8 41 A41 41 0 0 1 10.6 38.6" fill="none" stroke="#ffffff" strokeOpacity="0.9" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M86 69 A40 40 0 0 1 69 86" fill="none" stroke="#ffffff" strokeOpacity="0.35" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
};

const WoodRim: React.FC<{ small: boolean }> = ({ small }) => {
  // musgo: tufos em volta do aro (fixos, para a moldura ser sempre a mesma)
  const tufts = [
    [200, 3.4],
    [218, 2.6],
    [236, 3.8],
    [256, 2.8],
    [272, 3.2],
    [290, 2.4],
    [312, 3.6],
    [330, 2.6],
    [140, 2.4],
    [24, 2.2],
  ];
  return (
    <svg viewBox="0 0 100 100" className="lkf-rim lkf-rim--wood" aria-hidden>
      <circle cx="50" cy="50" r="46.6" fill="none" stroke="#5b3f24" strokeWidth="6.8" />
      <circle cx="50" cy="50" r="48.4" fill="none" stroke="#3e2a17" strokeWidth="0.9" strokeDasharray="7 3 12 4 5 6" />
      <circle cx="50" cy="50" r="45.2" fill="none" stroke="#3e2a17" strokeWidth="0.8" strokeDasharray="4 6 9 3 14 5" />
      <circle cx="50" cy="50" r="49.7" fill="none" stroke="#24170c" strokeWidth="0.8" />
      <circle cx="50" cy="50" r="43.1" fill="none" stroke="#24170c" strokeWidth="0.8" />
      <path d="M13 32 A41 41 0 0 1 30 14" fill="none" stroke="#8a6440" strokeWidth="1.4" strokeLinecap="round" />
      {tufts.map(([deg, r], i) => {
        const a = (deg * Math.PI) / 180;
        const x = 50 + Math.cos(a) * 46.4;
        const y = 50 + Math.sin(a) * 46.4;
        return (
          <g key={i}>
            <circle cx={x} cy={y} r={r} fill={i % 2 ? '#4f7a32' : '#6b9a3e'} />
            <circle cx={x - r * 0.3} cy={y - r * 0.35} r={r * 0.45} fill="#8fbf55" />
          </g>
        );
      })}
      {/* a vitória-régia, embaixo, e o sapinho */}
      {!small && (
        <>
          <path d="M50 95.5 L62.7 97.1 A13.5 4.8 0 1 0 60.3 98.6 Z" fill="#3f7d2c" stroke="#13280f" strokeWidth="0.8" strokeLinejoin="round" />
          <ellipse cx="45.5" cy="94.1" rx="6.5" ry="1.7" fill="#5fa443" opacity="0.85" />
          <g transform="translate(44.4 82.6) scale(1.25)" shapeRendering="crispEdges">
            <Pixels rows={FROG_CELLS} w={9} />
            <g transform="translate(2 -3.4)">
              <g className="lkf-crown">
                <Pixels rows={CROWN_CELLS} w={5} />
              </g>
            </g>
          </g>
        </>
      )}
    </svg>
  );
};

const LiveKitFrame: React.FC<Props> = ({ kit, src, alt = '', size = 120, className = '' }) => {
  const small = size < 48;
  return (
    <div className={`lkf lkf--${kit} ${small ? 'lkf--sm' : ''} ${className}`} style={{ width: size, height: size }}>
      <span className="lkf-photo">
        <img src={src || '/placeholder.svg'} alt={alt} loading="lazy" decoding="async" />
      </span>
      {kit === 'aquarium' ? (
        <>
          <span className="lkf-glare" aria-hidden />
          {!small && (
            <span className="lkf-swim" aria-hidden>
              <svg viewBox={`0 0 ${CLOWN.w} ${CLOWN.h}`} className="lkf-fish" shapeRendering="crispEdges">
                <Pixels rows={CLOWN.cells} w={CLOWN.w} />
              </svg>
              <span className="lkf-trail lkf-trail--a" />
              <span className="lkf-trail lkf-trail--b" />
            </span>
          )}
          <GlassRim />
        </>
      ) : (
        <>
          {!small && (
            <span className="lkf-pond" aria-hidden>
              <span className="lkf-drop" />
              <span className="lkf-ripple lkf-ripple--a" />
              <span className="lkf-ripple lkf-ripple--b" />
            </span>
          )}
          <WoodRim small={small} />
          {!small && (
            <span className="lkf-flies" aria-hidden>
              <span className="lkf-fly lkf-fly--a" />
              <span className="lkf-fly lkf-fly--b" />
              <span className="lkf-fly lkf-fly--c" />
            </span>
          )}
        </>
      )}
    </div>
  );
};

export default LiveKitFrame;
