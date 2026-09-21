import { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useWorkspace } from '../context/WorkspaceContext';
import { getPlaces, getTrips, updatePlace, submitFeedback } from '../lib/db';
import { useAuth } from '../context/AuthContext';
import { CATEGORIES, NEIGHBORHOODS, STATUS_META, RATED_STATUSES } from '../lib/constants';
import { geocodeAddress, MAPS_KEY_SET } from '../lib/googlePlaces';
import { distanceMiles, formatRadius } from '../lib/geo';
import NavCards from '../components/NavCards';
import LocationSearchInput from '../components/LocationSearchInput';
import LanternIcon from '../components/LanternIcon';
import PlacesMap from '../components/places/PlacesMap';
import styles from './OracleBoard.module.css';

const QUICK_CATS = [
  { id: 'bars',      label: 'Cocktails',  icon: '🍸' },
  { id: 'dive',      label: 'Dive Bar',   icon: '🍺' },
  { id: 'latenight', label: 'Late Night', icon: '🌙' },
  { id: 'brunch',    label: 'Brunch',     icon: '🥂' },
  { id: 'music',     label: 'Live Music', icon: '🎶' },
  { id: 'dinner',    label: 'Dinner',     icon: '🕯️' },
  { id: 'coffee',    label: 'Coffee',     icon: '☕' },
  { id: 'fancy',     label: 'Fancy',      icon: '💎' },
];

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

  const [drawnCard,    setDrawnCard]    = useState(null);
  const [cardFlipped,  setCardFlipped]  = useState(false);
  const [filterStatus, setFilterStatus] = useState('all');
  const [filterCats,   setFilterCats]   = useState([]);
  const [filterHood,   setFilterHood]   = useState('all');
  const [filtersOpen,  setFiltersOpen]  = useState(true);
  const [oracleOpen,   setOracleOpen]   = useState(true);

  const [nearMeOn,       setNearMeOn]       = useState(false);
  const [nearMeCenter,   setNearMeCenter]   = useState(null);
  const [nearMeRadius,   setNearMeRadius]   = useState(1);
  const [nearMeLocating, setNearMeLocating] = useState(false);
  const [nearMeError,    setNearMeError]    = useState('');

  useEffect(() => {
    async function load() {
      const [pl, tr] = await Promise.all([getPlaces(workspaceId), getTrips(workspaceId)]);
      setPlaces(pl);
      setTrips(tr);
      setLoading(false);
    }
    load();
  }, [workspaceId]);


const fmtDate = d => d
    ? new Date(d + 'T12:00:00').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })
    : '';

  const cardPool = useMemo(() => {
    let list = places.filter(p => p.status !== 'never_again');
    if (filterStatus !== 'all') list = list.filter(p => p.status === filterStatus);
    if (filterCats.length > 0)  list = list.filter(p => filterCats.every(c => (p.categories || []).includes(c)));
    if (filterHood !== 'all')   list = list.filter(p => p.neighborhood === filterHood);
    return list;
  }, [places, filterStatus, filterCats, filterHood]);

  const activePool = useMemo(() => {
    if (!nearMeOn || !nearMeCenter) return cardPool;
    return cardPool.filter(p => {
      if (!p.location?.lat) return false;
      return distanceMiles(nearMeCenter.lat, nearMeCenter.lng, p.location.lat, p.location.lng) <= nearMeRadius;
    });
  }, [cardPool, nearMeOn, nearMeCenter, nearMeRadius]);

  const catIcons = place =>
    CATEGORIES.filter(c => (place.categories || []).includes(c.id)).slice(0, 4).map(c => c.icon).join(' ');

  const pullCard = () => {
    if (!activePool.length) return;
    const pick = activePool[Math.floor(Math.random() * activePool.length)];
    setDrawnCard(pick);
    setCardFlipped(false);
    setTimeout(() => setCardFlipped(true), 80);
  };

  const toggleCat = id => {
    setFilterCats(prev => prev.includes(id) ? prev.filter(c => c !== id) : [...prev, id]);
    setDrawnCard(null);
  };

  const locateMe = () => {
    setNearMeLocating(true);
    setNearMeError('');
    if (!navigator.geolocation) {
      setNearMeLocating(false);
      setNearMeError('Location not supported. Enter an address below.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      pos => { setNearMeCenter({ lat: pos.coords.latitude, lng: pos.coords.longitude }); setNearMeLocating(false); },
      ()  => { setNearMeLocating(false); setNearMeError('Could not detect location. Enter an address below.'); },
      { timeout: 8000 }
    );
  };

  const toggleNearMe = () => {
    if (nearMeOn) { setNearMeOn(false); setNearMeCenter(null); setNearMeError(''); setDrawnCard(null); }
    else          { setNearMeOn(true); locateMe(); }
  };


  const handleNearMeLocUpdate = async (placeId, loc) => {
    await updatePlace(workspaceId, placeId, { location: loc });
    setPlaces(prev => prev.map(p => p.id === placeId ? { ...p, location: loc } : p));
  };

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
<div className={`${styles.panel} ${styles.panelMystic} ${styles.oraclePanel}`}>
            <button className={styles.oracleToggle} onClick={() => setOracleOpen(o => !o)}>
              <div className={styles.oracleHeader}>
                <LanternIcon className={styles.oracleLantern} />
                <div>
                  <h2 className={styles.oracleTitle}>Consult the Oracle</h2>
                  <p className={styles.oracleSub}>Let the lantern decide your fate.</p>
                </div>
              </div>
              <span className={styles.planchetteChevron}>{oracleOpen ? '▲' : '▼'}</span>
            </button>

            {oracleOpen && (<><div className={styles.filtersSection}>
              {/* Row 1: collapsible toggle + neighborhood */}
              <div className={styles.filtersHeader}>
                <button className={styles.filtersToggle} onClick={() => setFiltersOpen(o => !o)}>
                  <span>✦ Filter the cards</span>
                  <span className={styles.filtersChevron}>{filtersOpen ? '▲' : '▼'}</span>
                  {(filterStatus !== 'all' || filterCats.length > 0) && <span className={styles.filtersBadge} />}
                </button>
                <select className={`form-select ${styles.hoodSelect}`} value={filterHood}
                  onChange={e => { setFilterHood(e.target.value); setDrawnCard(null); }}>
                  <option value="all">Any Neighborhood</option>
                  {NEIGHBORHOODS.map(n => <option key={n} value={n}>{n}</option>)}
                </select>
              </div>

              {filtersOpen && (
                <>
                  <div className={styles.filterPills}>
                    {[
                      { id: 'all',         label: 'Any Place',   icon: '✦' },
                      { id: 'must_go',     label: 'Must Go',     icon: STATUS_META.must_go.icon },
                      { id: 'want_to_try', label: 'Want to Try', icon: STATUS_META.want_to_try.icon },
                      { id: 'liked',       label: 'Liked',       icon: STATUS_META.liked.icon },
                      { id: 'loved',       label: 'Loved',       icon: STATUS_META.loved.icon },
                    ].map(s => (
                      <button key={s.id}
                        className={`${styles.filterPill} ${filterStatus === s.id ? styles.filterPillActive : ''}`}
                        onClick={() => { setFilterStatus(s.id); setDrawnCard(null); }}>
                        {s.icon} {s.label}
                      </button>
                    ))}
                  </div>
                  <div className={styles.filterPills}>
                    {QUICK_CATS.map(c => (
                      <button key={c.id}
                        className={`${styles.filterPill} ${filterCats.includes(c.id) ? styles.filterPillActive : ''}`}
                        onClick={() => toggleCat(c.id)}>
                        {c.icon} {c.label}
                      </button>
                    ))}
                  </div>
                </>
              )}

              {/* Near Me row */}
              <div className={styles.nearMeRow}>
                <button
                  className={`${styles.nearMeBtn} ${nearMeOn ? styles.nearMeBtnActive : ''}`}
                  onClick={toggleNearMe}
                >
                  📍 {nearMeOn ? 'Near Me: ON' : 'Near Me'}
                </button>
                {nearMeOn && (
                  <div className={styles.radiusPresets}>
                    {RADIUS_PRESETS.map(r => (
                      <button key={r.value}
                        className={`${styles.radiusBtn} ${nearMeRadius === r.value ? styles.radiusBtnActive : ''}`}
                        onClick={() => { setNearMeRadius(r.value); setDrawnCard(null); }}>
                        {r.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {nearMeOn && (
                <div className={styles.nearMeBody}>
                  <div className={styles.nearMeLocRow}>
                    <LocationSearchInput
                      placeholder="Search address or place…"
                      onLocation={loc => { setNearMeCenter(loc); setNearMeError(''); }}
                    />
                    <button className={styles.nearMeLocBtn} onClick={locateMe} title="Use my current location">
                      📍
                    </button>
                  </div>
                  {nearMeLocating && <p className={styles.nearMeStatus}>Detecting location…</p>}
                  {nearMeError   && <p className={styles.nearMeError}>{nearMeError}</p>}
                  {nearMeCenter && !nearMeLocating && (
                    <>
                      <p className={styles.nearMeInfo}>
                        {activePool.length} place{activePool.length !== 1 ? 's' : ''} within {formatRadius(nearMeRadius)}
                        {cardPool.filter(p => !p.location?.lat).length > 0 &&
                          ` · ${cardPool.filter(p => !p.location?.lat).length} without coordinates hidden`}
                      </p>
                      <div className={styles.nearMeMap}>
                        <PlacesMap
                          places={activePool}
                          onPlaceClick={place => { setDrawnCard(place); setCardFlipped(false); setTimeout(() => setCardFlipped(true), 80); }}
                          onLocationUpdate={handleNearMeLocUpdate}
                          height={260}
                        />
                      </div>
                    </>
                  )}
                </div>
              )}

              <p className={styles.poolCount}>
                {activePool.length} place{activePool.length !== 1 ? 's' : ''} in the deck
              </p>
            </div>

            {drawnCard ? (
              <div className={`${styles.drawnCard} ${cardFlipped ? styles.drawnCardVisible : ''}`}>
                <div className={styles.tarotCard}>
                  <div className={styles.tarotBar}>
                    <span className={styles.tarotGlyph}>✦</span>
                    <span className={styles.tarotLine} />
                    <span className={styles.tarotGlyph}>✦</span>
                  </div>
                  <div className={styles.tarotRating}>
                    {drawnCard.status === 'want_to_try' ? (
                      <span style={{fontSize:'0.9rem'}}>🔖</span>
                    ) : (
                      RATED_STATUSES.map((k, j) => (
                        <span key={k} style={{ color: STATUS_META[drawnCard.status]?.color, fontSize:'0.85rem' }}>
                          {(j+1) <= (STATUS_META[drawnCard.status]?.stars ?? 0) ? '★' : '☆'}
                        </span>
                      ))
                    )}
                  </div>
                  <h3 className={styles.tarotName}>{drawnCard.name}</h3>
                  <div className={styles.tarotArt}>
                    {CATEGORIES.filter(c => (drawnCard.categories||[]).includes(c.id)).slice(0,6).map(c => (
                      <span key={c.id} className={styles.tarotCatIcon}>{c.icon}</span>
                    ))}
                    {!drawnCard.categories?.length && <span className={styles.tarotCatIcon} style={{opacity:0.25}}>✦</span>}
                  </div>
                  {drawnCard.neighborhood && <p className={styles.tarotHood}>◆ {drawnCard.neighborhood}</p>}
                  {drawnCard.notes && <p className={styles.tarotNotes}>{drawnCard.notes}</p>}
                  <div className={styles.tarotBar}>
                    <span className={styles.tarotGlyph}>✦</span>
                    <span className={styles.tarotLine} />
                    <span className={styles.tarotGlyph}>✦</span>
                  </div>
                </div>
              </div>
            ) : (
              <div className={styles.cardBack}>
                <div className={styles.cardBackPattern}>
                  <span className={styles.cardBackGlyph}>✦</span>
                  <span className={styles.cardBackStar}>☽</span>
                  <span className={styles.cardBackGlyph}>✦</span>
                </div>
              </div>
            )}

            <button
              className={`${styles.pullBtn} ${!activePool.length ? styles.pullBtnDisabled : ''}`}
              onClick={pullCard}
              disabled={!activePool.length}
            >
              {activePool.length === 0 ? '✦ No places match' : drawnCard ? '✦ Pull Again' : '✦ Pull a Card'}
            </button>
          </>)}
          </div>

          <DayPlanner places={places} />

          <Planchette user={user} />

        </>
      )}
    </div>
  );
}

const DAY_PRIORITY = { must_go: 10, loved: 8, want_to_try: 6, liked: 4, meh: 1 };

function pickDayPlaces(pool, count) {
  // Sort by priority + small random nudge so re-rolls vary
  const sorted = [...pool].sort((a, b) =>
    (DAY_PRIORITY[b.status] || 0) + Math.random() * 2.5 -
    (DAY_PRIORITY[a.status] || 0) - Math.random() * 2.5
  );
  // Greedily pick; prefer category variety
  const picked = [], usedCats = new Set();
  for (const p of sorted) {
    if (picked.length >= count) break;
    const cats = p.categories || [];
    if (cats.some(c => !usedCats.has(c)) || picked.length < count) {
      picked.push(p);
      cats.forEach(c => usedCats.add(c));
    }
  }
  // Fill remainder if variety ran out
  for (const p of sorted) {
    if (picked.length >= count) break;
    if (!picked.includes(p)) picked.push(p);
  }
  return picked;
}

function DayPlanner({ places }) {
  const [open,        setOpen]        = useState(true);
  const [count,       setCount]       = useState(3);
  const [hood,        setHood]        = useState('all');
  const [nearOn,      setNearOn]      = useState(false);
  const [nearCenter,  setNearCenter]  = useState(null);
  const [nearRadius,  setNearRadius]  = useState(1);
  const [locating,    setLocating]    = useState(false);
  const [locError,    setLocError]    = useState('');
  const [reading,     setReading]     = useState(null);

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
            <span className={styles.dayPlannerTitle}>Extended Reading</span>
            <span className={styles.dayPlannerSub}>Let the lantern plan your journey.</span>
          </div>
        </div>
        <span className={styles.planchetteChevron}>{open ? '▲' : '▼'}</span>
      </button>

      {open && (
        <div className={styles.dayPlannerBody}>
          {/* Count */}
          <div className={styles.dpRow}>
            <span className={styles.dpLabel}>How many stops?</span>
            <div className={styles.dpChips}>
              {[3,4,5,6,7].map(n => (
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
                📍 {nearOn ? 'Near Me' : 'Near Me'}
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

          <button
            className={styles.dpGenBtn}
            onClick={generate}
            disabled={pool.length === 0}
          >
            {reading ? '✦ New Reading' : '✦ Read the Cards'}
          </button>

          {reading && (
            <div className={styles.dpTarotRow}>
              {reading.map((place, i) => {
                const meta  = STATUS_META[place.status];
                const stars = meta?.stars ?? 0;
                const cats  = CATEGORIES.filter(c => (place.categories || []).includes(c.id));
                const ROMAN = ['I','II','III','IV','V','VI','VII'];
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
  const [open,       setOpen]       = useState(true);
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
      setTimeout(() => { setSent(false); setOpen(false); }, 2500);
    } catch {
      // silently fail
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className={styles.planchette}>
      {/* Spirit board background decoration */}
      <div className={styles.spiritBoard} aria-hidden="true">
        <div className={styles.sbTop}>
          <span className={styles.sbYesNo}>YES</span>
          <span className={styles.sbSun}>☀</span>
          <span className={styles.sbMoon}>☽</span>
          <span className={styles.sbYesNo}>NO</span>
        </div>
        <div className={styles.sbBottom}>
          <div className={styles.sbLetters}>A · B · C · D · E · F · G · H · I · J · K · L · M</div>
          <div className={styles.sbLetters}>N · O · P · Q · R · S · T · U · V · W · X · Y · Z</div>
          <div className={styles.sbNumbers}>1 · 2 · 3 · 4 · 5 · 6 · 7 · 8 · 9 · 0</div>
          <div className={styles.sbGoodbye}>GOODBYE</div>
        </div>
      </div>
      <button className={styles.planchetteToggle} onClick={() => { setOpen(o => !o); setSent(false); }}>
        <div className={styles.planchetteHeading}>
          <span className={styles.planchetteTitle}>Spirit Board</span>
          <span className={styles.planchetteSub}>Share what's working, what's missing, or what you'd like the lantern to know.</span>
        </div>
        <span className={styles.planchetteChevron}>{open ? '▲' : '▼'}</span>
      </button>

      {open && (
        <div className={styles.planchetteBody}>
          {sent ? (
            <p className={styles.planchetteSent}>✦ The oracle has received your message.</p>
          ) : (
            <>
              <textarea
                className={`form-textarea ${styles.planchetteInput}`}
                rows={4}
                placeholder="Speak freely…"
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
                        fill="rgba(201,168,76,0.22)" stroke="#c9a84c" strokeWidth="2"/>
                      <circle cx="22" cy="19" r="7" fill="rgba(10,5,25,0.85)" stroke="#c9a84c" strokeWidth="1.5"/>
                      <circle cx="22" cy="19" r="2.5" fill="rgba(201,168,76,0.35)"/>
                      <circle cx="13" cy="44" r="2.8" fill="rgba(10,5,25,0.9)" stroke="#c9a84c" strokeWidth="1.2"/>
                      <circle cx="31" cy="44" r="2.8" fill="rgba(10,5,25,0.9)" stroke="#c9a84c" strokeWidth="1.2"/>
                      <circle cx="22" cy="49" r="2.8" fill="rgba(10,5,25,0.9)" stroke="#c9a84c" strokeWidth="1.2"/>
                    </svg>
                    Send Message
                  </>
                )}
              </button>
            </>
          )}
        </div>
      )}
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
