import { useEffect, useId, useRef, useState } from 'react';
import { Wisp } from '../GhostLayer';
import styles from './Game.module.css';

// Keep the gas lamps burning. Each second every lit lamp adds a point.
// Ghosts drift onto lit lamps: tap the lamp to shoo the ghost (+2) before
// it blows the flame out. Tap a dark lamp to relight it.

const LAMPS = 5;
const ROUND = 30;            // seconds
const BEST_KEY = 'gl_game_lanterns_best';

// A copy of the game for drawing (the live game lives in a ref)
const snap = (s) => ({ ...s, lit: [...s.lit], haunts: { ...s.haunts } });

const lerp = (a, b, t) => a + (b - a) * Math.min(1, Math.max(0, t));

function GasLamp({ lit }) {
  return (
    <svg viewBox="0 0 40 100" aria-hidden="true">
      <rect x="18.5" y="40" width="3" height="54" fill="#141428" />
      <rect x="13" y="93" width="14" height="6" rx="1" fill="#141428" />
      <rect x="15" y="40" width="10" height="3" fill="#141428" />
      <path d="M11 15 L29 15 L24 7 L16 7 Z" fill="#1d1d36" />
      <rect x="19" y="3" width="2" height="5" fill="#1d1d36" />
      <path d="M12.5 15 L27.5 15 L25 39 L15 39 Z"
        fill={lit ? 'rgba(255,220,130,0.92)' : 'rgba(110,125,170,0.28)'}
        stroke="#1d1d36" strokeWidth="1.6" />
      <line x1="20" y1="15" x2="20" y2="39" stroke="#1d1d36" strokeWidth="0.8" opacity="0.5" />
      {lit && (
        <g className={styles.flame}>
          <ellipse cx="20" cy="27" rx="3.6" ry="6" fill="#ff9a2e" />
          <ellipse cx="20" cy="28.5" rx="1.8" ry="3.2" fill="#fff1b0" />
        </g>
      )}
    </svg>
  );
}

const freshGame = () => ({
  lit: Array(LAMPS).fill(true),
  haunts: {},            // lamp index → seconds left before it blows out
  t: 0, score: 0, tick: 0, nextGhost: 1.2,
});

export default function LightTheLanterns() {
  const uid = useId().replace(/:/g, '');
  const [phase, setPhase] = useState('idle');   // idle | play | over
  const [view, setView] = useState(freshGame);
  const [best, setBest] = useState(() => Number(localStorage.getItem(BEST_KEY)) || 0);
  const [pops, setPops] = useState([]);
  const g = useRef(freshGame());
  const popSeq = useRef(0);

  useEffect(() => {
    if (phase !== 'play') return;
    let last = performance.now();
    const id = setInterval(() => {
      const now = performance.now();
      const dt = Math.min(0.25, (now - last) / 1000);
      last = now;
      const s = g.current;
      s.t += dt;
      const k = s.t / ROUND;   // 0 → 1, the round speeds up

      // a point per lit lamp, every second
      s.tick += dt;
      while (s.tick >= 1) { s.tick -= 1; s.score += s.lit.filter(Boolean).length; }

      // ghosts that weren't shooed blow their lamp out
      for (const i of Object.keys(s.haunts)) {
        s.haunts[i] -= dt;
        if (s.haunts[i] <= 0) { delete s.haunts[i]; s.lit[i] = false; }
      }

      // a new ghost drifts onto a lit lamp
      s.nextGhost -= dt;
      if (s.nextGhost <= 0) {
        const open = s.lit.map((on, i) => (on && !(i in s.haunts) ? i : -1)).filter(i => i >= 0);
        if (open.length) s.haunts[open[Math.floor(Math.random() * open.length)]] = lerp(1.3, 0.65, k);
        s.nextGhost = lerp(1.5, 0.55, k) * (0.75 + Math.random() * 0.5);
      }

      if (s.t >= ROUND) {
        clearInterval(id);
        s.haunts = {};
        setBest(b => {
          const nb = Math.max(b, s.score);
          localStorage.setItem(BEST_KEY, String(nb));
          return nb;
        });
        setPhase('over');
      }
      setView(snap(g.current));
    }, 50);
    return () => clearInterval(id);
  }, [phase]);

  const start = () => { g.current = { ...freshGame(), prevBest: best }; setView(snap(g.current)); setPops([]); setPhase('play'); };

  const pop = (i, text, bad) => {
    const id = ++popSeq.current;
    setPops(p => [...p, { id, i, text, bad }]);
    setTimeout(() => setPops(p => p.filter(x => x.id !== id)), 700);
  };

  const tap = (i) => {
    if (phase !== 'play') return;
    const s = g.current;
    if (i in s.haunts) { delete s.haunts[i]; s.score += 2; pop(i, '+2'); }
    else if (!s.lit[i]) { s.lit[i] = true; }
    setView(snap(g.current));
  };

  const s = view;
  const timeLeft = Math.max(0, Math.ceil(ROUND - s.t));
  const lampX = (i) => `${((i + 0.5) / LAMPS) * 100}%`;

  return (
    <section className={styles.game} aria-label="Light the Lanterns game">
      <div className={styles.head}>
        <h2 className={styles.title}>Light the Lanterns</h2>
        <div className={styles.stats}>
          {phase === 'play' && <span>⏳ <b>{timeLeft}s</b></span>}
          <span>Glow <b>{phase === 'idle' ? 0 : s.score}</b></span>
          <span>Best <b>{best}</b></span>
        </div>
      </div>
      <p className={styles.how}>Tap a lamp to shoo its ghost before the flame goes out. Tap dark lamps to relight them.</p>

      <div className={`${styles.stage} ${styles.street}`}>
        <div className={styles.moon} />
        {s.lit.map((on, i) => (
          <button key={i} type="button" className={styles.lamp} onPointerDown={() => tap(i)}
            aria-label={`Lamp ${i + 1}${on ? '' : ', dark'}`}>
            <div className={styles.glow} style={{ opacity: on ? 1 : 0 }} />
            <GasLamp lit={on} />
            {phase === 'play' && i in s.haunts && (
              <div className={styles.lampGhost}><Wisp id={`${uid}l${i}`} /></div>
            )}
          </button>
        ))}
        {pops.map(p => (
          <span key={p.id} className={`${styles.pop} ${p.bad ? styles.popBad : ''}`}
            style={{ left: lampX(p.i), top: '18%' }}>{p.text}</span>
        ))}

        {phase !== 'play' && (
          <div className={styles.veil}>
            {phase === 'over' ? (
              <>
                <p className={styles.veilText}>The street glowed for <b>{s.score}</b>.</p>
                <p className={styles.veilSub}>{s.score > (s.prevBest || 0) ? '✦ A new best!' : `Best: ${best}`}</p>
              </>
            ) : (
              <p className={styles.veilText}>Keep Bourbon Street lit for {ROUND} seconds.</p>
            )}
            <button type="button" className={styles.playBtn} onClick={start}>
              {phase === 'over' ? 'Play again' : 'Play'}
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
