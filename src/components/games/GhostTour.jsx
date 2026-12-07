import { useEffect, useId, useRef, useState } from 'react';
import { Wisp } from '../GhostLayer';
import styles from './Game.module.css';

// Ghosts peek out of French Quarter windows. Tap them before they vanish.
// Leave the black cats alone.
// Score (0–100%) = % of ghosts caught − a quarter of the % of cats spooked.

const WINDOWS = 6;
const ROUND = 30;            // seconds
const BEST_KEY = 'gl_game_ghosttour_best_pct';
const CAT_WEIGHT = 0.25;     // how much each % of spooked cats costs
const CAT_CHANCE = 0.18;

// A copy of the game for drawing (the live game lives in a ref)
const snap = (s) => ({ ...s, peeks: { ...s.peeks }, puffs: { ...s.puffs } });

function BlackCat() {
  return (
    <svg viewBox="0 0 50 40" aria-hidden="true" style={{ display: 'block', width: '100%', height: 'auto' }}>
      <path d="M7 40 C7 24 10 16 12 5 L20 13 C23 12 27 12 30 13 L38 5 C40 16 43 24 43 40 Z" fill="#0d0b14" />
      <ellipse cx="18.5" cy="24" rx="3.6" ry="4" fill="#f8d44c" />
      <ellipse cx="31.5" cy="24" rx="3.6" ry="4" fill="#f8d44c" />
      <rect x="17.8" y="20.6" width="1.4" height="6.8" rx="0.7" fill="#0d0b14" />
      <rect x="30.8" y="20.6" width="1.4" height="6.8" rx="0.7" fill="#0d0b14" />
      <path d="M23.5 30 L26.5 30 L25 31.8 Z" fill="#e58aa0" />
    </svg>
  );
}

// Only ghosts and cats that have come and gone count toward the totals
const scoreOf = (s) => {
  const ghostPct = s.ghosts ? s.caught / s.ghosts : 0;
  const catPct   = s.cats ? s.spooked / s.cats : 0;
  return Math.max(0, Math.round(100 * (ghostPct - CAT_WEIGHT * catPct)));
};

const lerp = (a, b, t) => a + (b - a) * Math.min(1, Math.max(0, t));

const freshGame = () => ({
  peeks: {},             // window index → { kind: 'ghost' | 'cat', left: seconds }
  puffs: {},             // window index → puff emoji, briefly
  ghosts: 0, caught: 0,  // ghosts that appeared / were tapped
  cats: 0, spooked: 0,   // cats that appeared / were tapped
  t: 0, score: 0, nextPeek: 0.6,
});

export default function GhostTour() {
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

      for (const i of Object.keys(s.peeks)) {
        s.peeks[i].left -= dt;
        if (s.peeks[i].left <= 0) {
          if (s.peeks[i].kind === 'ghost') s.ghosts += 1; else s.cats += 1;   // got away / left in peace
          delete s.peeks[i];
          s.score = scoreOf(s);
        }
      }

      s.nextPeek -= dt;
      if (s.nextPeek <= 0) {
        const empty = [...Array(WINDOWS).keys()].filter(i => !(i in s.peeks) && !(i in s.puffs));
        if (empty.length) {
          const i = empty[Math.floor(Math.random() * empty.length)];
          s.peeks[i] = { kind: Math.random() < CAT_CHANCE ? 'cat' : 'ghost', left: lerp(1.25, 0.6, k) };
        }
        s.nextPeek = lerp(0.95, 0.42, k) * (0.7 + Math.random() * 0.6);
      }

      if (s.t >= ROUND) {
        clearInterval(id);
        s.peeks = {};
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
    const peek = s.peeks[i];
    if (!peek) return;
    delete s.peeks[i];
    if (peek.kind === 'ghost') { s.ghosts += 1; s.caught += 1; pop(i, 'Boo!'); s.puffs[i] = '✨'; }
    else { s.cats += 1; s.spooked += 1; pop(i, 'Oops!', true); s.puffs[i] = '💢'; }
    s.score = scoreOf(s);
    setTimeout(() => { delete g.current.puffs[i]; }, 450);
    setView(snap(g.current));
  };

  const s = view;
  const timeLeft = Math.max(0, Math.ceil(ROUND - s.t));
  const popPos = (i) => ({ left: `${((i % 3) + 0.5) / 3 * 100}%`, top: i < 3 ? '14%' : '58%' });

  const windowEl = (i) => {
    const peek = phase === 'play' ? s.peeks[i] : null;
    return (
      <button key={i} type="button" className={`${styles.window} ${peek ? styles.windowLit : ''}`}
        onPointerDown={() => tap(i)} aria-label={peek ? (peek.kind === 'cat' ? 'A black cat' : 'A ghost!') : 'Window'}>
        {peek?.kind === 'ghost' && <div className={styles.peeker}><Wisp id={`${uid}w${i}`} /></div>}
        {peek?.kind === 'cat' && <div className={styles.peeker}><BlackCat /></div>}
        {s.puffs[i] && <div className={styles.puff}>{s.puffs[i]}</div>}
      </button>
    );
  };

  return (
    <section className={styles.game} aria-label="Ghost Tour game">
      <div className={styles.head}>
        <h2 className={styles.title}>Ghost Tour</h2>
        <div className={styles.stats}>
          {phase === 'play' && <span>⏳ <b>{timeLeft}s</b></span>}
          <span>Score <b>{phase === 'idle' ? 0 : s.score}%</b></span>
          <span>Best <b>{best}%</b></span>
        </div>
      </div>
      <p className={styles.how}>Spook the ghosts, not the cats!</p>

      <div className={`${styles.stage} ${styles.facade}`}>
        {[0, 1, 2].map(windowEl)}
        <div className={styles.balcony} />
        {[3, 4, 5].map(windowEl)}
        {pops.map(p => (
          <span key={p.id} className={`${styles.pop} ${p.bad ? styles.popBad : ''}`} style={popPos(p.i)}>{p.text}</span>
        ))}

        {phase !== 'play' && (
          <div className={styles.veil}>
            {phase === 'over' ? (
              <>
                <p className={styles.veilText}>Score <b>{s.score}%</b></p>
                <p className={styles.veilSub}>👻 Ghosts spooked: {s.caught} of {s.ghosts}</p>
                <p className={styles.veilSub}>🐈 Cats spooked: {s.spooked} of {s.cats}</p>
                <p className={styles.veilSub}>{s.score > (s.prevBest || 0) ? '✦ A new best!' : `Best: ${best}%`}</p>
              </>
            ) : (
              null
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
