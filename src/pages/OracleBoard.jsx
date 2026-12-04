import { useState, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useWorkspace } from '../context/WorkspaceContext';
import { getPlaces, getTrips, submitFeedback } from '../lib/db';
import { useAuth } from '../context/AuthContext';
import { useEffect } from 'react';
import { CATEGORIES, NEIGHBORHOODS, STATUS_META, RATED_STATUSES } from '../lib/constants';
import { distanceMiles, formatRadius } from '../lib/geo';
import NavCards from '../components/NavCards';
import LocationSearchInput from '../components/LocationSearchInput';
import LanternIcon from '../components/LanternIcon';
import styles from './OracleBoard.module.css';

const RADIUS_PRESETS = [
  { value: 0.25, label: '¼ mi' },
  { value: 0.5,  label: '½ mi' },
  { value: 1,    label: '1 mi' },
  { value: 2,    label: '2 mi' },
  { value: 5,    label: '5 mi' },
];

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
          <p className={styles.heroSub}>Your oracle for the Crescent City</p>
        </div>
        <LanternIcon className={styles.heroLantern} />
      </div>

      {isEmpty ? (
        <>
          <EmptyWelcome navigate={navigate} />
          <Planchette user={user} />
        </>
      ) : (
        <>
          <DayPlanner places={places} />
          <Planchette user={user} />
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

function DayPlanner({ places }) {
  const [open,       setOpen]       = useState(true);
  const [count,      setCount]      = useState(3);
  const [hood,       setHood]       = useState('all');
  const [nearOn,     setNearOn]     = useState(false);
  const [nearCenter, setNearCenter] = useState(null);
  const [nearRadius, setNearRadius] = useState(1);
  const [locating,   setLocating]   = useState(false);
  const [locError,   setLocError]   = useState('');
  const [reading,    setReading]    = useState(null);

  const locateMe = () => {
    setLocating(true); setLocError('');
    if (!navigator.geolocation) { setLocating(false); setLocError('Location not supported.'); return; }
    navigator.geolocation.getCurrentPosition(
      pos => { setNearCenter({ lat: pos.coords.latitude, lng: pos.coords.longitude }); setLocating(false); },
      ()  => { setLocating(false); setLocError('Could not detect location. Enter an address.'); },
      { timeout: 8000 }
    );
  };

  const toggleNear = () => {
    if (nearOn) { setNearOn(false); setNearCenter(null); setLocError(''); }
    else        { setNearOn(true); setHood('all'); locateMe(); }
  };

  const pool = useMemo(() => {
    let list = places.filter(p => p.status !== 'never_again');
    if (!nearOn && hood !== 'all') list = list.filter(p => p.neighborhood === hood);
    if (nearOn && nearCenter) {
      list = list.filter(p => p.location?.lat &&
        distanceMiles(nearCenter.lat, nearCenter.lng, p.location.lat, p.location.lng) <= nearRadius);
    }
    return list;
  }, [places, hood, nearOn, nearCenter, nearRadius]);

  const generate = useCallback(() => {
    setReading(pickDayPlaces(pool, count));
  }, [pool, count]);

  return (
    <div className={`${styles.panel} ${styles.panelMystic} ${styles.dayPlannerPanel}`}>
      <button className={styles.dayPlannerToggle} onClick={() => setOpen(o => !o)}>
        <div className={styles.dpLeft}>
          <span className={styles.dpIcon}>🔮</span>
          <div className={styles.dayPlannerHeading}>
            <span className={styles.dayPlannerTitle}>Consult the Oracle</span>
            <span className={styles.dayPlannerSub}>Let the lantern decide your fate.</span>
          </div>
        </div>
        <span className={styles.planchetteChevron}>{open ? '▲' : '▼'}</span>
      </button>

      {open && (
        <div className={styles.dayPlannerBody}>
          {/* Stop count */}
          <div className={styles.dpRow}>
            <span className={styles.dpLabel}>How many stops?</span>
            <div className={styles.dpChips}>
              {[3,4,5,6,7,8,9,10,11,12,13].map(n => (
                <button key={n}
                  className={`${styles.dpChip} ${count === n ? styles.dpChipActive : ''}`}
                  onClick={() => { setCount(n); setReading(null); }}>
                  {n}
                </button>
              ))}
            </div>
          </div>

          {/* Neighborhood or near me */}
          <div className={styles.dpRow}>
            <span className={styles.dpLabel}>Where?</span>
            <div className={styles.dpChips}>
              <button
                className={`${styles.dpChip} ${nearOn ? styles.dpChipActive : ''}`}
                onClick={toggleNear}>
                📍 {nearOn ? 'Near Me: ON' : 'Near Me'}
              </button>
              {!nearOn && (
                <select className={`form-select ${styles.dpSelect}`} value={hood}
                  onChange={e => { setHood(e.target.value); setReading(null); }}>
                  <option value="all">Any Neighborhood</option>
                  {NEIGHBORHOODS.map(n => <option key={n} value={n}>{n}</option>)}
                </select>
              )}
            </div>
          </div>

          {nearOn && (
            <div className={styles.dpNearRow}>
              <div className={styles.dpChips}>
                {RADIUS_PRESETS.map(r => (
                  <button key={r.value}
                    className={`${styles.dpChip} ${nearRadius === r.value ? styles.dpChipActive : ''}`}
                    onClick={() => { setNearRadius(r.value); setReading(null); }}>
                    {r.label}
                  </button>
                ))}
              </div>
              <div className={styles.nearMeLocRow}>
                <LocationSearchInput
                  placeholder="Search address or place…"
                  onLocation={loc => { setNearCenter(loc); setLocError(''); setReading(null); }}
                />
                <button className={styles.nearMeLocBtn} onClick={locateMe} title="Use my location">📍</button>
              </div>
              {locating && <p className={styles.nearMeStatus}>Detecting location…</p>}
              {locError  && <p className={styles.nearMeError}>{locError}</p>}
            </div>
          )}

          <p className={styles.dpPoolCount}>
            {pool.length} place{pool.length !== 1 ? 's' : ''} available
          </p>

          {/* Tarot card "Read the Cards" trigger */}
          <div
            className={`${styles.readCardsWrap} ${pool.length === 0 ? styles.readCardsDisabled : ''}`}
            onClick={pool.length > 0 ? generate : undefined}
            role="button"
            tabIndex={pool.length > 0 ? 0 : -1}
            onKeyDown={e => { if ((e.key === 'Enter' || e.key === ' ') && pool.length > 0) generate(); }}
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
                {/* Handle arch */}
                <path d="M40 10 C28 10 24 22 24 28" stroke="currentColor" strokeWidth="2" strokeLinecap="round" fill="none"/>
                <path d="M40 10 C52 10 56 22 56 28" stroke="currentColor" strokeWidth="2" strokeLinecap="round" fill="none"/>
                {/* Top cap */}
                <path d="M20 28 L60 28 L56 36 L24 36 Z" stroke="currentColor" strokeWidth="1.5" fill="none"/>
                {/* Body frame */}
                <rect x="20" y="36" width="40" height="58" rx="3" stroke="currentColor" strokeWidth="1.5" fill="none"/>
                {/* Side bars */}
                <line x1="40" y1="36" x2="40" y2="94" stroke="currentColor" strokeWidth="0.75" strokeDasharray="3,4" opacity="0.4"/>
                {/* Flame */}
                <path d="M40 70 C37 63 34 58 36 52 C37.5 47 40 45 40 45 C40 45 42.5 47 44 52 C46 58 43 63 40 70Z"
                  stroke="currentColor" strokeWidth="1.5" fill="none"/>
                {/* Flame inner */}
                <path d="M40 66 C38.5 62 37.5 59 38.5 55 C39 52.5 40 51 40 51 C40 51 41 52.5 41.5 55 C42.5 59 41.5 62 40 66Z"
                  stroke="currentColor" strokeWidth="1" fill="none" opacity="0.5"/>
                {/* Bottom cap */}
                <path d="M20 94 L24 102 L56 102 L60 94" stroke="currentColor" strokeWidth="1.5" fill="none"/>
                {/* Base */}
                <rect x="26" y="102" width="28" height="8" rx="2" stroke="currentColor" strokeWidth="1.5" fill="none"/>
              </svg>
              <div className={styles.rcDivider} />
              <div className={styles.rcLabel}>
                {reading ? '✦ New Reading' : '✦ Read the Cards'}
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
    <div className={styles.planchette}>
      <div className={styles.spiritBoard} aria-hidden="true">
        <div className={styles.sbTop}>
          <div className={styles.sbTopLeft}>
            <span className={styles.sbYesNo}>YES</span>
            <span className={styles.sbSun}>☀</span>
          </div>
          <div className={styles.sbTopRight}>
            <span className={styles.sbMoon}>☽</span>
            <span className={styles.sbYesNo}>NO</span>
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
