import { useState, useMemo, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useWorkspace } from '../context/WorkspaceContext';
import { getPlaces, getTrips, submitFeedback } from '../lib/db';
import { useAuth } from '../context/AuthContext';
import { useEffect } from 'react';
import { CATEGORIES, NEIGHBORHOODS, STATUS_META, RATED_STATUSES } from '../lib/constants';
import { distanceMiles } from '../lib/geo';
import NavCards from '../components/NavCards';
import LanternIcon from '../components/LanternIcon';
import Updates from '../components/Updates';
import GhostLayer from '../components/GhostLayer';
import styles from './OracleBoard.module.css';

export default function OracleBoard() {
  const { workspaceId } = useWorkspace();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [places, setPlaces] = useState([]);
  const [trips,  setTrips]  = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      const [pl, tr] = await Promise.all([getPlaces(workspaceId), getTrips(workspaceId)]);
      setPlaces(pl);
      setTrips(tr);
      setLoading(false);
    }
    load();
  }, [workspaceId]);

  const isEmpty = places.length === 0 && trips.length === 0;

  if (loading) {
    return (
      <div className={styles.loading}>
        <LanternIcon className={styles.loadingLantern} />
        <p>The lantern is reading the cards…</p>
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <NavCards />
      <div className={styles.hero}>
        <div>
          <h1 className={styles.heroTitle}>The Goldenest Lantern</h1>
          <p className={styles.heroSub}>Crescent City Guide</p>
        </div>
        <LanternIcon className={styles.heroLantern} />
      </div>

      {isEmpty ? (
        <>
          <EmptyWelcome navigate={navigate} />
          <Planchette user={user} />
          <Updates />
        </>
      ) : (
        <>
          <DayPlanner places={places} />
          <Planchette user={user} />
          <Updates />
        </>
      )}
    </div>
  );
}

const DAY_PRIORITY = { must_go: 10, loved: 8, want_to_try: 6, liked: 4, meh: 1 };

function pickDayPlaces(pool, count) {
  const sorted = [...pool].sort((a, b) =>
    (DAY_PRIORITY[b.status] || 0) + Math.random() * 2.5 -
    (DAY_PRIORITY[a.status] || 0) - Math.random() * 2.5
  );
  const picked = [], usedCats = new Set();
  for (const p of sorted) {
    if (picked.length >= count) break;
    const cats = p.categories || [];
    if (cats.some(c => !usedCats.has(c)) || picked.length < count) {
      picked.push(p);
      cats.forEach(c => usedCats.add(c));
    }
  }
  for (const p of sorted) {
    if (picked.length >= count) break;
    if (!picked.includes(p)) picked.push(p);
  }
  return picked;
}

const NEAR_RADIUS_MI = 1;
const MIN_STOPS = 1;
const MAX_STOPS = 13;
const HOOD_OPTIONS = [
  ...NEIGHBORHOODS.filter(n => n !== 'Other').sort((x, y) => x.localeCompare(y)),
  ...(NEIGHBORHOODS.includes('Other') ? ['Other'] : []),
];

// Ask the browser for the user's position (resolves null if unavailable/denied).
function getPosition() {
  return new Promise(resolve => {
    if (!navigator.geolocation) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      pos => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      ()  => resolve(null),
      { timeout: 8000, maximumAge: 60000 }
    );
  });
}

function DayPlanner({ places }) {
  const [open,      setOpen]      = useState(true);
  const [count,     setCount]     = useState(3);
  const [where,     setWhere]     = useState('near');   // 'near' | neighborhood name
  const [openOpt,   setOpenOpt]   = useState(null);     // 'where' | null
  const [locating,  setLocating]  = useState(false);
  const [notNear,   setNotNear]   = useState(false);    // show pink "pick a neighborhood" message
  const [emptyHood, setEmptyHood] = useState('');
  const [reading,   setReading]   = useState(null);
  const whereRef = useRef(null);

  // When we can't find anything nearby, bring the neighborhood dropdown into view and focus it
  useEffect(() => {
    if (!notNear || openOpt !== 'where') return;
    whereRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    whereRef.current?.focus({ preventScroll: true });
  }, [notNear, openOpt]);

  const available = useMemo(() => places.filter(p => p.status !== 'never_again'), [places]);

  const generate = useCallback(async () => {
    setEmptyHood('');
    if (where === 'near') {
      setLocating(true);
      const here = await getPosition();
      setLocating(false);
      const nearby = here
        ? available.filter(p => p.location?.lat &&
            distanceMiles(here.lat, here.lng, p.location.lat, p.location.lng) <= NEAR_RADIUS_MI)
        : [];
      if (nearby.length === 0) {
        setReading(null);
        setNotNear(true);
        setOpenOpt('where');
        return;
      }
      setNotNear(false);
      setReading(pickDayPlaces(nearby, count));
      return;
    }
    const inHood = available.filter(p => p.neighborhood === where);
    if (inHood.length === 0) { setReading(null); setEmptyHood(where); return; }
    setNotNear(false);
    setReading(pickDayPlaces(inHood, count));
  }, [where, count, available]);

  const toggleOpt = (id) => setOpenOpt(o => o === id ? null : id);
  const whereLabel = where === 'near' ? '📍 Near Me' : `🏘 ${where}`;

  return (
    <div className={`${styles.panel} ${styles.panelMystic} ${styles.dayPlannerPanel}`}>
      <button className={styles.dayPlannerToggle} onClick={() => setOpen(o => !o)}>
        <div className={styles.dpLeft}>
          <span className={styles.dpIcon}>🔮</span>
          <div className={styles.dayPlannerHeading}>
            <span className={styles.dayPlannerTitle}>The Oracle</span>
            <span className={styles.dayPlannerSub}>Let the lantern decide your fate.</span>
          </div>
        </div>
        <span className={styles.planchetteChevron}>{open ? '▲' : '▼'}</span>
      </button>

      {open && (
        <div className={styles.dayPlannerBody}>
          {/* Tarot card "Read the Cards" trigger */}
          <div
            className={`${styles.readCardsWrap} ${locating ? styles.readCardsBusy : ''} ${!reading && !locating ? styles.readCardsInvite : ''}`}
            onClick={locating ? undefined : generate}
            role="button"
            tabIndex={0}
            onKeyDown={e => { if ((e.key === 'Enter' || e.key === ' ') && !locating) generate(); }}
          >
            <div className={styles.rcBack2} />
            <div className={styles.rcBack1} />
            <div className={styles.rcCard}>
              <div className={styles.rcMoonRow}>
                <span className={styles.rcMoon}>☽</span>
                <span className={styles.rcStar}>✦</span>
                <span className={styles.rcStar}>✦</span>
                <span className={styles.rcStar}>✦</span>
                <span className={styles.rcMoon}>☾</span>
              </div>
              <div className={styles.rcDivider} />
              <svg className={styles.rcLanternSvg} viewBox="0 0 80 130" fill="none" xmlns="http://www.w3.org/2000/svg">
                <defs>
                  <linearGradient id="rcFlame" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor="#fff3c4"/>
                    <stop offset="0.45" stopColor="#f7c04a"/>
                    <stop offset="1" stopColor="#e8722a"/>
                  </linearGradient>
                  <radialGradient id="rcGlow">
                    <stop offset="0" stopColor="#f7c04a" stopOpacity="0.45"/>
                    <stop offset="1" stopColor="#f7c04a" stopOpacity="0"/>
                  </radialGradient>
                </defs>
                {/* French Quarter gas lamp hanging from a wall bracket */}
                <g stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round">
                  {/* Bracket and hook */}
                  <path d="M14 6 L40 6 M14 6 C14 12 18 14 22 12"/>
                  <path d="M40 6 L40 15"/>
                  <circle cx="40" cy="17" r="2"/>
                  {/* Peaked roof and brim */}
                  <path d="M24 31 L40 19 L56 31 Z"/>
                  <rect x="19" y="31" width="42" height="4" rx="1"/>
                  {/* Tapered glass body with panes */}
                  <path d="M21 35 L59 35 L53 92 L27 92 Z"/>
                  <path d="M34 35 L36.5 92 M46 35 L43.5 92" opacity="0.45" strokeWidth="1"/>
                  {/* Bottom, neck and drop finial */}
                  <path d="M24 92 L56 92 L50 100 L30 100 Z"/>
                  <rect x="35" y="100" width="10" height="7" rx="1"/>
                  <path d="M36 107 L44 107 L40 116 Z"/>
                </g>
                {/* Glowing flame */}
                <circle className={styles.rcGlowPulse} cx="40" cy="67" r="22" fill="url(#rcGlow)"/>
                <g className={styles.rcFlameFlicker}>
                <path d="M40 48 C42.8 57.6 48 64 48 72 C48 77.44 44.4 80 40 80 C35.6 80 32 77.44 32 72 C32 64 37.2 57.6 40 48Z" fill="url(#rcFlame)"/>
                <path d="M40 61.44 C41.26 66.41 43.6 69.72 43.6 73.86 C43.6 76.68 41.98 78 40 78 C38.02 78 36.4 76.68 36.4 73.86 C36.4 69.72 38.74 66.41 40 61.44Z" fill="#fff6d8" opacity="0.85"/>
                </g>
              </svg>
              <div className={styles.rcDivider} />
              <div className={styles.rcLabel}>
                {locating ? '✦ Finding you…' : reading ? '✦ New Reading' : '✦ Read the Cards'}
              </div>
              <div className={styles.rcMoonRow}>
                <span className={styles.rcMoon}>☽</span>
                <span className={styles.rcStar}>✦</span>
                <span className={styles.rcStar}>✦</span>
                <span className={styles.rcStar}>✦</span>
                <span className={styles.rcMoon}>☾</span>
              </div>
            </div>
          </div>


          {/* Options — collapsed until tapped */}
          <div className={styles.dpOptToggles}>
            <div className={styles.dpStepper} role="group" aria-label="Number of stops">
              <button type="button" className={styles.dpStepBtn} aria-label="Fewer stops"
                disabled={count <= MIN_STOPS}
                onClick={() => { setCount(c => Math.max(MIN_STOPS, c - 1)); setReading(null); }}>−</button>
              <span className={styles.dpStepValue} aria-live="polite">✦ {count} {count === 1 ? 'Stop' : 'Stops'}</span>
              <button type="button" className={styles.dpStepBtn} aria-label="More stops"
                disabled={count >= MAX_STOPS}
                onClick={() => { setCount(c => Math.min(MAX_STOPS, c + 1)); setReading(null); }}>+</button>
            </div>
            <button type="button"
              className={`${styles.dpOptToggle} ${openOpt === 'where' ? styles.dpOptToggleOpen : ''}`}
              aria-expanded={openOpt === 'where'}
              onClick={() => toggleOpt('where')}>
              {whereLabel} <span className={styles.dpOptCaret}>{openOpt === 'where' ? '▴' : '▾'}</span>
            </button>
          </div>

          {openOpt === 'where' && (
            <div className={styles.dpOptPanel}>
              <label className={styles.dpLabel} htmlFor="oracle-where">Where?</label>
              <select id="oracle-where" ref={whereRef}
                className={`form-select ${styles.dpSelect} ${styles.dpWhereSelect} ${notNear ? styles.dpSelectAlert : ''}`} value={where}
                onChange={e => { setWhere(e.target.value); setReading(null); setNotNear(false); setEmptyHood(''); }}>
                <option value="near">📍 Near Me (within 1 mile)</option>
                {HOOD_OPTIONS.map(n => <option key={n} value={n}>{n}</option>)}
              </select>
            </div>
          )}

          {notNear && (
            <p className={styles.dpPinkMsg} role="alert">
              Not in the realm yet? Please pick a neighborhood.
            </p>
          )}
          {emptyHood && (
            <p className={styles.dpPinkMsg} role="alert">
              No haunts in {emptyHood} yet. Please pick another neighborhood.
            </p>
          )}

          {reading && (
            <div className={styles.dpTarotRow}>
              {reading.map((place, i) => {
                const meta  = STATUS_META[place.status];
                const stars = meta?.stars ?? 0;
                const cats  = CATEGORIES.filter(c => (place.categories || []).includes(c.id));
                const ROMAN = ['I','II','III','IV','V','VI','VII','VIII','IX','X'];
                return (
                  <div key={place.id} className={styles.dpTarotCard}>
                    <div className={styles.tarotBar}>
                      <span className={styles.tarotGlyph}>✦</span>
                      <span className={styles.tarotLine} />
                      <span className={styles.tarotGlyph}>✦</span>
                    </div>
                    <span className={styles.tarotNum}>{ROMAN[i]}</span>
                    <h4 className={styles.tarotName}>{place.name}</h4>
                    <div className={styles.tarotArt}>
                      {cats.slice(0,4).map(c => <span key={c.id} className={styles.tarotCatIcon}>{c.icon}</span>)}
                      {cats.length === 0 && <span className={styles.tarotCatIcon} style={{opacity:0.25}}>✦</span>}
                    </div>
                    {place.neighborhood && <p className={styles.tarotHood}>◆ {place.neighborhood}</p>}
                    <div className={styles.tarotRating}>
                      {place.status === 'want_to_try'
                        ? <span style={{fontSize:'0.75rem'}}>🔖</span>
                        : RATED_STATUSES.map((k, j) => (
                            <span key={k} style={{ color: meta?.color, fontSize:'0.65rem' }}>
                              {(j+1) <= stars ? '★' : '☆'}
                            </span>
                          ))
                      }
                    </div>
                    <div className={styles.tarotBar}>
                      <span className={styles.tarotGlyph}>✦</span>
                      <span className={styles.tarotLine} />
                      <span className={styles.tarotGlyph}>✦</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function Planchette({ user }) {
  const [message,    setMessage]    = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sent,       setSent]       = useState(false);
  // Ghosts drift across whenever the board is on screen (paused when scrolled away)
  const boardRef = useRef(null);
  const [onScreen, setOnScreen] = useState(false);
  useEffect(() => {
    const el = boardRef.current;
    if (!el || !('IntersectionObserver' in window)) { setOnScreen(true); return; }
    const io = new IntersectionObserver(([entry]) => setOnScreen(entry.isIntersecting), { threshold: 0.15 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const submit = async () => {
    if (!message.trim()) return;
    setSubmitting(true);
    try {
      await submitFeedback(user.uid, user.displayName, message);
      setMessage('');
      setSent(true);
      setTimeout(() => setSent(false), 2500);
    } catch {
      // silently fail
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className={styles.planchette} ref={boardRef}>
      <GhostLayer active={onScreen} />
      <div className={styles.spiritBoard} aria-hidden="true">
        <div className={styles.sbTop}>
          <div className={styles.sbTopLeft}>
            <span className={styles.sbYesNo}>YES</span>
            <span className={styles.sbSun}>☀</span>
          </div>
          <div className={styles.sbTopRight}>
            <span className={styles.sbYesNo}>NO</span>
            <span className={styles.sbMoon}>☽</span>
          </div>
        </div>
        <div className={styles.sbBottom}>
          <div className={styles.sbLetters}>A · B · C · D · E · F · G · H · I · J · K · L · M</div>
          <div className={styles.sbLetters}>N · O · P · Q · R · S · T · U · V · W · X · Y · Z</div>
          <div className={styles.sbNumbers}>1 · 2 · 3 · 4 · 5 · 6 · 7 · 8 · 9 · 0</div>
          <div className={styles.sbGoodbye}>GOODBYE</div>
        </div>
      </div>
      <div className={styles.planchetteHeader}>
        <span className={styles.planchetteTitle}>Spirit Board</span>
        <span className={styles.planchetteSub}>feedback welcome</span>
      </div>
      <div className={styles.planchetteBody}>
        {sent ? (
          <p className={styles.planchetteSent}>✦ The oracle has received your message.</p>
        ) : (
          <>
            <textarea
              className={`form-textarea ${styles.planchetteInput}`}
              rows={5}
              placeholder=""
              value={message}
              onChange={e => setMessage(e.target.value)}
            />
            <button
              className={styles.planchetteSubmit}
              onClick={submit}
              disabled={submitting || !message.trim()}
            >
              {submitting ? 'Sending…' : (
                <>
                  <svg viewBox="0 0 44 54" width="18" height="22" fill="none" xmlns="http://www.w3.org/2000/svg" style={{flexShrink:0}}>
                    <path d="M22 3 C13 3 6 11 6 21 C6 33 13 43 22 51 C31 43 38 33 38 21 C38 11 31 3 22 3Z"
                      fill="rgba(248,232,192,0.25)" stroke="#f8e8c0" strokeWidth="2"/>
                    <circle cx="22" cy="19" r="7" fill="rgba(248,232,192,0.5)" stroke="#f8e8c0" strokeWidth="1.5"/>
                    <circle cx="22" cy="19" r="2.5" fill="#f8e8c0"/>
                    <circle cx="13" cy="44" r="2.8" fill="rgba(248,232,192,0.7)" stroke="#f8e8c0" strokeWidth="1.2"/>
                    <circle cx="31" cy="44" r="2.8" fill="rgba(248,232,192,0.7)" stroke="#f8e8c0" strokeWidth="1.2"/>
                    <circle cx="22" cy="49" r="2.8" fill="rgba(248,232,192,0.7)" stroke="#f8e8c0" strokeWidth="1.2"/>
                  </svg>
                  Send Message
                </>
              )}
            </button>
          </>
        )}
      </div>
    </div>
  );
}

function EmptyWelcome({ navigate }) {
  return (
    <div className={styles.welcomeGrid}>
      <WelcomeCard icon="📍" title="Start with Places"
        body="Add the spots you love, the ones you need to try, and your NOLA anchors."
        action="Add a Place" onAction={() => navigate('/places')} />
      <WelcomeCard icon="🌙" title="Plan a Journey"
        body="Plan your next trip with dates, vibes, and a day-by-day itinerary."
        action="Plan a Trip" onAction={() => navigate('/trips')} />
    </div>
  );
}

function WelcomeCard({ icon, title, body, action, onAction }) {
  return (
    <div className={styles.welcomeCard}>
      <span className={styles.welcomeIcon}>{icon}</span>
      <h3 className={styles.welcomeTitle}>{title}</h3>
      <p className={styles.welcomeBody}>{body}</p>
      <button className="btn btn-gold" onClick={onAction}>{action}</button>
    </div>
  );
}
