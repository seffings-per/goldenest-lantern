import { useState, useMemo, useRef } from 'react';
import { slotSection, parseTime } from '../../lib/itinerary';
import { CATEGORIES, STATUS_META, RATED_STATUSES, VIBE_OPTIONS } from '../../lib/constants';
import DayMap from './DayMap';
import SlotLine from './SlotLine';
import styles from './TripPlanner.module.css';
import { PHOTO_ACCEPT, PHOTO_FAILED, photoProblem } from '../../lib/photos';

const SECTIONS = [
  { id: 'morning',   label: 'Morning',   icon: '☀️' },
  { id: 'afternoon', label: 'Afternoon', icon: '🌤' },
  { id: 'evening',   label: 'Evening',   icon: '🌙' },
];

const STATUS_RANK = { must_go: 10, want_to_try: 9, loved: 8, tried_liked: 5, meh: 1 };

// Build one day object per date in the trip range, keeping any existing day data.
export function buildDays(trip) {
  const existing = trip.itinerary || [];
  if (!trip.startDate || !trip.endDate) return existing;
  const start = new Date(trip.startDate + 'T12:00:00');
  const end   = new Date(trip.endDate + 'T12:00:00');
  if (end < start) return existing;
  const days = [];
  const cur = new Date(start);
  let n = 1;
  while (cur <= end) {
    const iso = cur.toISOString().split('T')[0];
    const found = existing.find(d => d.date === iso);
    days.push(found ? { ...found, day: n, slots: found.slots || [] } : { day: n, date: iso, slots: [] });
    cur.setDate(cur.getDate() + 1);
    n++;
  }
  return days;
}

const fmtDay = (d) => new Date(d + 'T12:00:00')
  .toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });

const fmtTime = (t) => {
  if (!t) return '';
  const [h, mi] = t.split(':').map(Number);
  return `${h % 12 || 12}:${String(mi).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`;
};

// Grow a textarea to show all of its text (one line when empty).
function fitToText(el) {
  if (!el) return;
  el.style.height = 'auto';
  el.style.height = `${el.scrollHeight + el.offsetHeight - el.clientHeight}px`; // include border
}

// renderAside(day, dayIdx): optional — when given, each day is laid out as a row
// with the plan on the left and the returned element (e.g. a map) on the right.
export default function TripPlanner({ trip, places, readOnly, onChange, onOpenPlace, onPhotoUpload, renderAside }) {
  const days = useMemo(() => buildDays(trip), [trip]);
  const [adding,     setAdding]     = useState(null);   // { dayIdx, section }
  const [query,      setQuery]      = useState('');
  const [selected,   setSelected]   = useState(null);   // { dayIdx, origIdx }
  const [maps,       setMaps]       = useState(new Set());
  const [uploading,  setUploading]  = useState(null);   // origIdx being uploaded
  const [photoError, setPhotoError] = useState(null);   // { slotKey, text }
  const fileRefs = useRef({});

  const placeById = useMemo(() => Object.fromEntries(places.map(p => [p.id, p])), [places]);
  const nameOf  = (s) => (s.placeId && s.placeId !== '__custom__' ? placeById[s.placeId]?.name : null) || s.placeName || '—';
  const hoodOf  = (s) => (s.placeId && s.placeId !== '__custom__' ? placeById[s.placeId]?.neighborhood : '') || '';
  const placeOf = (s) => (s.placeId && s.placeId !== '__custom__') ? placeById[s.placeId] : null;

  const handlePhotoFile = async (slotKey, origIdx, placeId, input) => {
    const file = input.files?.[0];
    input.value = '';   // so the same photo can be picked again
    if (!file || !onPhotoUpload) return;
    const problem = photoProblem(file);
    setPhotoError(problem ? { slotKey, text: problem } : null);
    if (problem) return;
    setUploading(origIdx);
    try { await onPhotoUpload(placeId, file); }
    catch (err) {
      console.error('Failed to upload photo', err);
      setPhotoError({ slotKey, text: PHOTO_FAILED });
    }
    finally { setUploading(null); }
  };

  const save = (newDays) => onChange(newDays);

  const usedIds = new Set(days.flatMap(d => d.slots.map(s => s.placeId)).filter(Boolean));

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    return places
      .filter(p => p.status !== 'never_again')
      .filter(p => !q || p.name?.toLowerCase().includes(q) || p.neighborhood?.toLowerCase().includes(q))
      .sort((a, b) => (usedIds.has(a.id) - usedIds.has(b.id)) || ((STATUS_RANK[b.status] || 0) - (STATUS_RANK[a.status] || 0)))
      .slice(0, 8);
  }, [places, query]); // eslint-disable-line react-hooks/exhaustive-deps

  const openAdd = (dayIdx, section) => {
    setSelected(null);
    setQuery('');
    setAdding(a => (a && a.dayIdx === dayIdx && a.section === section) ? null : { dayIdx, section });
  };

  const addSlot = (slot) => {
    const { dayIdx, section } = adding;
    const newDays = days.map((d, i) => i === dayIdx
      ? { ...d, slots: [...d.slots, { notes: '', time: '', reserved: false, ...slot, section, suggested: false }] }
      : d);
    setAdding(null);
    setQuery('');
    save(newDays);
  };

  const removeSlot = (dayIdx, origIdx) => {
    setSelected(null);
    save(days.map((d, i) => i === dayIdx ? { ...d, slots: d.slots.filter((_, si) => si !== origIdx) } : d));
  };

  const moveSlot = (dayIdx, origIdx, value) => {
    const [toDay, toSection] = value.split('|');
    const to = Number(toDay);
    const slot = { ...days[dayIdx].slots[origIdx], section: toSection, time: '', suggested: false };
    setSelected(null);
    save(days.map((d, i) => {
      let slots = d.slots;
      if (i === dayIdx) slots = slots.filter((_, si) => si !== origIdx);
      if (i === to)     slots = [...slots, slot];
      return slots === d.slots ? d : { ...d, slots };
    }));
  };

  // Reorder within a section: swap places with the neighbour above/below.
  // Times swap too, so the new order holds even when the stops have times.
  const reorderSlot = (dayIdx, origIdx, otherIdx) => {
    setSelected({ dayIdx, origIdx: otherIdx }); // keep the moved stop's actions open
    save(days.map((d, i) => {
      if (i !== dayIdx) return d;
      const slots = [...d.slots];
      const a = slots[origIdx], b = slots[otherIdx];
      slots[origIdx]  = { ...b, time: a.time };
      slots[otherIdx] = { ...a, time: b.time };
      return { ...d, slots };
    }));
  };

  const setNote = (dayIdx, origIdx, notes) => {
    save(days.map((d, i) => i === dayIdx
      ? { ...d, slots: d.slots.map((s, si) => si === origIdx ? { ...s, notes } : s) }
      : d));
  };

  const keepSlot = (dayIdx, origIdx) => {
    setSelected(null);
    save(days.map((d, i) => i === dayIdx
      ? { ...d, slots: d.slots.map((s, si) => si === origIdx ? { ...s, suggested: false } : s) }
      : d));
  };

  const saveNotes = (dayIdx, val) => {
    if (val === (days[dayIdx].notes || '')) return;
    save(days.map((d, i) => i === dayIdx ? { ...d, notes: val } : d));
  };

  if (!days.length) {
    return (
      <div className={styles.noDates}>
        Add trip dates (✎ Edit Trip) to get a day-by-day planner.
      </div>
    );
  }

  return (
    <div className={`${styles.planner} ${renderAside ? styles.rows : ''}`}>
      <div className={styles.grid}>
        {days.map((day, dayIdx) => {
          const withIdx = day.slots.map((slot, origIdx) => ({ slot, origIdx }));
          const isFirst = dayIdx === 0;
          const isLast  = dayIdx === days.length - 1;
          const hasPins = day.slots.some(s => placeById[s.placeId]?.location?.lat);
          return (
            <div key={day.date} className={`${styles.day} ${renderAside ? styles.dayRow : ''}`}>
              <div className={styles.dayMain}>
              <div className={styles.dayHead}>
                <span className={styles.dayDate}>{fmtDay(day.date)}</span>
                {hasPins && !renderAside && (
                  <button type="button" className={styles.mapBtn}
                    onClick={() => setMaps(prev => {
                      const next = new Set(prev);
                      next.has(dayIdx) ? next.delete(dayIdx) : next.add(dayIdx);
                      return next;
                    })}>
                    {maps.has(dayIdx) ? '▲ Map' : '🗺 Map'}
                  </button>
                )}
              </div>

              {isFirst && trip.arrivalTime && (
                <div className={styles.travel}>✈️ Arrive {fmtTime(trip.arrivalTime)}</div>
              )}

              {SECTIONS.map(sec => {
                const items = withIdx
                  .filter(({ slot }) => slotSection(slot) === sec.id)
                  .sort((a, b) => parseTime(a.slot.time) - parseTime(b.slot.time));
                const isAdding = adding && adding.dayIdx === dayIdx && adding.section === sec.id;
                return (
                  <div key={sec.id} className={`${styles.band} ${styles[sec.id]}`}>
                    <div className={styles.bandHead}>
                      <span className={styles.bandLabel}>{sec.icon} {sec.label}</span>
                      {!readOnly && (
                        <button type="button" className={styles.addBtn}
                          aria-label={`Add to ${sec.label}`}
                          onClick={() => openAdd(dayIdx, sec.id)}>
                          {isAdding ? '✕' : '+'}
                        </button>
                      )}
                    </div>

                    {items.length === 0 && !isAdding && (
                      readOnly ? null : (
                        <button type="button" className={styles.emptyBand}
                          onClick={() => openAdd(dayIdx, sec.id)}>
                          Open
                        </button>
                      )
                    )}

                    {items.map(({ slot, origIdx }, pos) => {
                      const isSel = selected && selected.dayIdx === dayIdx && selected.origIdx === origIdx;
                      const place = placeOf(slot);
                      const photo = place?.photoUrl || place?.googlePhotoUrl;
                      const status = place ? (STATUS_META[place.status || 'want_to_try'] || STATUS_META.want_to_try) : null;
                      const cats = place ? CATEGORIES.filter(c => (place.categories || []).includes(c.id)).slice(0, 4) : [];
                      const vibe = place ? VIBE_OPTIONS.find(v => v.id === place.vibe) : null;
                      return (
                        <div key={origIdx}>
                          <button type="button"
                            className={`${styles.item} ${slot.suggested ? styles.itemSuggested : ''} ${isSel ? styles.itemSel : ''}`}
                            style={status ? { '--sl-color': status.color } : undefined}
                            onClick={() => readOnly
                              ? (slot.placeId && slot.placeId !== '__custom__' && onOpenPlace(slot.placeId))
                              : setSelected(isSel ? null : { dayIdx, origIdx })}>
                            {/* Thumbnail */}
                            <div className={styles.itemThumb}>
                              {photo
                                ? <img src={photo} alt="" className={styles.itemThumbImg} />
                                : <span className={styles.itemThumbPlaceholder}>📍</span>
                              }
                            </div>
                            {/* Info */}
                            <div className={styles.itemInfo}>
                              {status && (
                                <div className={styles.itemStatus}>
                                  {place.status === 'want_to_try' ? (
                                    <span className={styles.itemStatusLabel}>Want to try</span>
                                  ) : (
                                    <>
                                      <span className={styles.itemStars}>
                                        {RATED_STATUSES.map((key, i) => (
                                          <span key={key} style={{ color: status.color }}>
                                            {(i + 1) <= (status.stars ?? 0) ? '★' : '☆'}
                                          </span>
                                        ))}
                                      </span>
                                      <span className={styles.itemStatusLabel}>{status.label}</span>
                                    </>
                                  )}
                                </div>
                              )}
                              <span className={styles.itemName}>
                                {slot.reserved && '📌 '}{nameOf(slot)}
                              </span>
                              <div className={styles.itemMeta}>
                                {hoodOf(slot) && <span className={styles.itemHood}>{hoodOf(slot)}</span>}
                                {(vibe || cats.length > 0) && (
                                  <span className={styles.itemCats}>
                                    {vibe && <span>{vibe.icon}</span>}
                                    {cats.map(c => <span key={c.id}>{c.icon}</span>)}
                                  </span>
                                )}
                              </div>
                              {slot.time && <span className={styles.itemTime}>{slot.time}</span>}
                            </div>
                          </button>
                          <SlotLine key={`${slot.placeId}|${slot.placeName}|${slot.notes || ""}`} slot={slot} place={place} date={day.date} readOnly={readOnly}
                            onNote={n => setNote(dayIdx, origIdx, n)} />
                          {isSel && (
                            <div className={styles.itemActions}>
                              {items.length > 1 && (
                                <>
                                  <button type="button" className={styles.actBtn} disabled={pos === 0}
                                    aria-label="Move up"
                                    onClick={() => reorderSlot(dayIdx, origIdx, items[pos - 1].origIdx)}>↑ Up</button>
                                  <button type="button" className={styles.actBtn} disabled={pos === items.length - 1}
                                    aria-label="Move down"
                                    onClick={() => reorderSlot(dayIdx, origIdx, items[pos + 1].origIdx)}>↓ Down</button>
                                </>
                              )}
                              {slot.placeId && slot.placeId !== '__custom__' && (
                                <button type="button" className={styles.actBtn}
                                  onClick={() => onOpenPlace(slot.placeId)}>View</button>
                              )}
                              {slot.placeId && slot.placeId !== '__custom__' && onPhotoUpload && (
                                <>
                                  <button type="button" className={styles.actBtn}
                                    disabled={uploading === origIdx}
                                    onClick={() => fileRefs.current[origIdx]?.click()}>
                                    {uploading === origIdx ? '…' : '📷 Photo'}
                                  </button>
                                  <input
                                    ref={el => { fileRefs.current[origIdx] = el; }}
                                    type="file" accept={PHOTO_ACCEPT}
                                    style={{ display: 'none' }}
                                    onChange={e => handlePhotoFile(`${dayIdx}-${origIdx}`, origIdx, slot.placeId, e.target)}
                                  />
                                  {photoError?.slotKey === `${dayIdx}-${origIdx}` && (
                                    <p className={styles.photoError} role="alert">{photoError.text}</p>
                                  )}
                                </>
                              )}
                              {slot.suggested && (
                                <button type="button" className={styles.actBtn}
                                  onClick={() => keepSlot(dayIdx, origIdx)}>✓ Keep</button>
                              )}
                              <select className={styles.moveSelect} value=""
                                onChange={e => e.target.value && moveSlot(dayIdx, origIdx, e.target.value)}>
                                <option value="">Move to…</option>
                                {days.map((d, di) => SECTIONS.map(s => (
                                  (di === dayIdx && s.id === sec.id) ? null : (
                                    <option key={`${di}|${s.id}`} value={`${di}|${s.id}`}>
                                      {fmtDay(d.date)} · {s.label}
                                    </option>
                                  )
                                )))}
                              </select>
                              <button type="button" className={`${styles.actBtn} ${styles.actRemove}`}
                                onClick={() => removeSlot(dayIdx, origIdx)}>Remove</button>
                            </div>
                          )}
                        </div>
                      );
                    })}

                    {isAdding && (
                      <div className={styles.picker}>
                        <input className={`form-input ${styles.pickerInput}`} autoFocus
                          placeholder="Search your places, or type anything…"
                          value={query} onChange={e => setQuery(e.target.value)} />
                        <div className={styles.pickerList}>
                          {query.trim() && (
                            <button type="button" className={styles.pickerCustom}
                              onClick={() => addSlot({ placeId: '__custom__', placeName: query.trim() })}>
                              + Add “{query.trim()}”
                            </button>
                          )}
                          {matches.map(p => (
                            <button type="button" key={p.id} className={styles.pickerItem}
                              onClick={() => addSlot({ placeId: p.id, placeName: p.name })}>
                              <span>{p.name}</span>
                              <span className={styles.pickerHood}>
                                {usedIds.has(p.id) ? 'already planned · ' : ''}{p.neighborhood}
                              </span>
                            </button>
                          ))}
                          {!matches.length && !query.trim() && (
                            <p className={styles.pickerEmpty}>No saved places yet — type a name to add one.</p>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}

              {isLast && trip.departureTime && (
                <div className={styles.travel}>✈️ Depart {fmtTime(trip.departureTime)}</div>
              )}

              {maps.has(dayIdx) && <DayMap slots={day.slots} allPlaces={places} />}

              {(!readOnly || day.notes) && (
                <textarea className={styles.notes} rows={1}
                  ref={fitToText}
                  onInput={e => fitToText(e.target)}
                  readOnly={readOnly}
                  placeholder="Notes for this day…"
                  defaultValue={day.notes || ''}
                  onBlur={e => !readOnly && saveNotes(dayIdx, e.target.value)} />
              )}
              </div>
              {renderAside && <div className={styles.dayAside}>{renderAside(day, dayIdx)}</div>}
            </div>
          );
        })}
      </div>
    </div>
  );
}
