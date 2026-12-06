import { useEffect, useId, useRef, useState } from 'react';
import styles from './GhostLayer.module.css';

// Misty spirits that drift across in a wavy path.
// Shown while `active` is true (e.g. someone is writing on the Spirit Board).

const WISP = 'M25 2 C40 2 49 14 48 28 C47 40 40 46 36 52 C32 58 33 66 40 72 C30 72 22 66 21 58 C12 56 3 46 3 32 C3 14 12 2 25 2 Z';

// Each ghost: seconds to cross, start offset, height on the board (0–1),
// wave height (px), waves per crossing, size (px), direction (1 = left→right)
const GHOSTS = [
  { dur: 9,  offset: 0,   y: 0.62, amp: 18, waves: 2.5, size: 54, dir:  1 },
  { dur: 12, offset: 5.5, y: 0.45, amp: 14, waves: 2,   size: 42, dir: -1 },
];

function Wisp({ id }) {
  return (
    <svg viewBox="-8 -8 66 92" className={styles.wisp} aria-hidden="true">
      <defs>
        <radialGradient id={`${id}g`} cx="0.5" cy="0.35" r="0.65">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.95"/>
          <stop offset="0.6" stopColor="#f3ecff" stopOpacity="0.6"/>
          <stop offset="1" stopColor="#e6dcff" stopOpacity="0"/>
        </radialGradient>
        <filter id={`${id}b`}><feGaussianBlur stdDeviation="1.6"/></filter>
      </defs>
      <path d={WISP} fill={`url(#${id}g)`} filter={`url(#${id}b)`}/>
      <path d={WISP} fill="none" stroke="rgba(140,110,200,0.35)" strokeWidth="1"/>
      <ellipse cx="18" cy="24" rx="3" ry="4.5" fill="#3b2a5a" opacity="0.75"/>
      <ellipse cx="31" cy="24" rx="3" ry="4.5" fill="#3b2a5a" opacity="0.75"/>
      <path d="M20 35 Q25 39 30 35" stroke="#3b2a5a" strokeWidth="1.4" fill="none" opacity="0.55" strokeLinecap="round"/>
    </svg>
  );
}

export default function GhostLayer({ active }) {
  const uid = useId().replace(/:/g, '');
  const layerRef  = useRef(null);
  const ghostRefs = useRef([]);
  const [running, setRunning] = useState(false);

  // Start when active; keep running briefly after so the fade-out is smooth
  useEffect(() => {
    if (active) { setRunning(true); return; }
    const t = setTimeout(() => setRunning(false), 700);
    return () => clearTimeout(t);
  }, [active]);

  useEffect(() => {
    if (!running) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const layer = layerRef.current;
    let raf, start = null;

    const frame = (now) => {
      if (start === null) start = now;
      const t = (now - start) / 1000;
      const W = layer.clientWidth, H = layer.clientHeight;
      GHOSTS.forEach((g, i) => {
        const el = ghostRefs.current[i];
        if (!el) return;
        const p = ((t + g.offset) % g.dur) / g.dur;              // 0 → 1 across the board
        const span = W + g.size * 2;
        const x = g.dir > 0 ? -g.size + p * span : W - p * span;
        const wave = Math.sin(p * Math.PI * 2 * g.waves);
        const y = g.y * H + g.amp * wave - g.size / 2;
        const tilt = Math.cos(p * Math.PI * 2 * g.waves) * 10 * g.dir;
        const edge = Math.min(1, p / 0.08, (1 - p) / 0.08);      // fade at the edges
        el.style.transform = `translate(${x}px, ${y}px) rotate(${tilt}deg) scaleX(${-g.dir})`;
        el.style.opacity = String(Math.max(0, edge));
      });
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [running]);

  if (!running) return null;
  return (
    <div ref={layerRef} className={`${styles.layer} ${active ? styles.on : ''}`} aria-hidden="true">
      {GHOSTS.map((g, i) => (
        <div key={i} ref={el => { ghostRefs.current[i] = el; }} className={styles.ghost}
          style={{ width: g.size, opacity: 0 }}>
          <Wisp id={`${uid}${i}`} />
        </div>
      ))}
    </div>
  );
}
