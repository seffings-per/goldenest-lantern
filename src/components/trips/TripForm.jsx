import { useState, useEffect, useLayoutEffect, useRef } from 'react';
import { TRIP_VIBES, NEIGHBORHOODS } from '../../lib/constants';
import { slotSection } from '../../lib/itinerary';

const SECTIONS = [
  { id: 'morning',   label: 'Morning',   icon: '☀️' },
  { id: 'afternoon', label: 'Afternoon', icon: '🌤' },
  { id: 'evening',   label: 'Evening',   icon: '🌙' },
];
import AccommodationSearch from './AccommodationSearch';
import styles from './TripForm.module.css';

const MONTHS = [
  'January','February','March','April','May','June',
  'July','August','September','October','November','December'
];

const EMPTY_TRIP = {
  label: '',
  planningMode: 'exact',
  planMonth: '',
  startDate: '',
  endDate: '',
  arrivalTime: '',
  departureTime: '',
  travelTimeFromAirport: '',
  travelTimeToAirport: '',
  accommodations: [],
  vibe: '',
  notes: '',
  itinerary: [],
  wishlist: [],
  status: 'upcoming',
  log: [],
};

export default function TripForm({ initial = {}, places = [], onSave, onClose, focusDay }) {
  const [form, setForm] = useState(() => {
    const base = { ...EMPTY_TRIP, ...initial };
    if (!base.accommodations || base.accommodations.length === 0) {
      if (initial.accommodation) {
        base.accommodations = [{ name: initial.accommodation, neighborhood: initial.accommodationHood || '', checkIn: '', checkOut: '' }];
      } else {
        base.accommodations = [];
      }
    }
    return base;
  });
  const [saving, setSaving] = useState(false);
  const [error, setError]   = useState('');
  const dayRefs  = useRef({});
  const bodyRef  = useRef(null);

  const set = (field, val) => setForm(f => ({ ...f, [field]: val }));

  const setDayRef = (el, idx) => { dayRefs.current[idx] = el; };
  const hasScrolled = useRef(false);

  useLayoutEffect(() => {
    if (focusDay == null || form.itinerary.length === 0 || hasScrolled.current) return;
    const el   = dayRefs.current[focusDay];
    const body = bodyRef.current;
    if (!el || !body) return;
    hasScrolled.current = true;
    const elTop   = el.getBoundingClientRect().top;
    const bodyTop = body.getBoundingClientRect().top;
    body.scrollTop = body.scrollTop + (elTop - bodyTop) - 16;
  });

  // Rebuild day list when date range changes (also runs on mount to fix any stored off-by-one dates)
  useEffect(() => {
    if (!form.startDate || !form.endDate) return;
    const start = new Date(form.startDate + 'T12:00:00');
    const end   = new Date(form.endDate + 'T12:00:00');
    if (end < start) return;
    const days = [];
    const cur  = new Date(start);
    let dayNum = 1;
    while (cur <= end) {
      const iso = cur.toISOString().split('T')[0];
      const existing = form.itinerary.find(d => d.date === iso);
      days.push(existing || { day: dayNum, date: iso, slots: [] });
      cur.setDate(cur.getDate() + 1);
      dayNum++;
    }
    // Skip if itinerary already matches these dates (avoids resetting scroll on open)
    const already = form.itinerary;
    const same = days.length === already.length && days.every((d, i) => d.date === already[i]?.date);
    if (!same) setForm(f => ({ ...f, itinerary: days }));
  }, [form.startDate, form.endDate]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Slot helpers ──────────────────────────────────────────
  const addSlot = (dayIdx, section) => {
    setForm(f => ({
      ...f,
      itinerary: f.itinerary.map((d, i) =>
        i === dayIdx ? { ...d, slots: [...d.slots, { placeId:'', placeName:'', notes:'', time:'', section, reserved: false, suggested: false }] } : d
      )
    }));
  };

  const updateSlot = (dayIdx, slotIdx, field, val) => {
    setForm(f => ({
      ...f,
      itinerary: f.itinerary.map((d, di) =>
        di !== dayIdx ? d : {
          ...d,
          slots: d.slots.map((s, si) => si === slotIdx ? { ...s, [field]: val } : s)
        }
      )
    }));
  };

  const removeSlot = (dayIdx, slotIdx) => {
    setForm(f => ({
      ...f,
      itinerary: f.itinerary.map((d, di) =>
        di !== dayIdx ? d : { ...d, slots: d.slots.filter((_, si) => si !== slotIdx) }
      )
    }));
  };

  const moveSlot = (fromDay, fromSlot, toDay, toSection) => {
    setForm(f => {
      const slot = { ...f.itinerary[fromDay].slots[fromSlot], section: toSection, suggested: false };
      const itinerary = f.itinerary.map((d, di) => {
        if (di === fromDay && di === toDay) {
          const without = d.slots.filter((_, si) => si !== fromSlot);
          return { ...d, slots: [...without, slot] };
        }
        if (di === fromDay) return { ...d, slots: d.slots.filter((_, si) => si !== fromSlot) };
        if (di === toDay)   return { ...d, slots: [...d.slots, slot] };
        return d;
      });
      return { ...f, itinerary };
    });
  };

  // Derive whether a slot is in text-entry mode
  const inTextMode = (slot) => !!slot.textMode || (!slot.placeId && !!slot.placeName);

  // Toggle between dropdown and text-input mode (clears current value)
  const toggleSlotMode = (dayIdx, slotIdx) => {
    setForm(f => ({
      ...f,
      itinerary: f.itinerary.map((d, di) =>
        di !== dayIdx ? d : {
          ...d,
          slots: d.slots.map((s, si) =>
            si !== slotIdx ? s : { ...s, textMode: !inTextMode(s), placeId: '', placeName: '', suggested: false }
          )
        }
      )
    }));
  };

  // Typing a name directly — clears any linked place
  const typeSlotName = (dayIdx, slotIdx, name) => {
    setForm(f => ({
      ...f,
      itinerary: f.itinerary.map((d, di) =>
        di !== dayIdx ? d : {
          ...d,
          slots: d.slots.map((s, si) =>
            si !== slotIdx ? s : { ...s, placeName: name, placeId: '', suggested: false }
          )
        }
      )
    }));
  };

  // Selecting a place manually clears the suggested flag
  const selectPlace = (dayIdx, slotIdx, placeId) => {
    const place = places.find(p => p.id === placeId);
    setForm(f => ({
      ...f,
      itinerary: f.itinerary.map((d, di) =>
        di !== dayIdx ? d : {
          ...d,
          slots: d.slots.map((s, si) =>
            si !== slotIdx ? s : {
              ...s,
              placeId,
              placeName: placeId === '__custom__' ? s.placeName : (place?.name || ''),
              suggested: false,
            }
          )
        }
      )
    }));
  };

  // ── Accommodation helpers ─────────────────────────────────
  const addAccommodation = () => setForm(f => ({
    ...f,
    accommodations: [...f.accommodations, { name: '', neighborhood: '', checkIn: '', checkOut: '' }],
  }));

  const updateAccommodation = (idx, field, val) => setForm(f => {
    const newAccommodations = f.accommodations.map((a, i) => i === idx ? { ...a, [field]: val } : a);
    const result = { ...f, accommodations: newAccommodations };
    // Auto-expand trip dates to encompass all accommodation dates
    const checkIns  = newAccommodations.map(a => a.checkIn).filter(Boolean).sort();
    const checkOuts = newAccommodations.map(a => a.checkOut).filter(Boolean).sort();
    if (checkIns.length  && (!result.startDate || checkIns[0] < result.startDate))
      result.startDate = checkIns[0];
    if (checkOuts.length && (!result.endDate   || checkOuts[checkOuts.length - 1] > result.endDate))
      result.endDate = checkOuts[checkOuts.length - 1];
    return result;
  });

  const removeAccommodation = (idx) => setForm(f => ({
    ...f,
    accommodations: f.accommodations.filter((_, i) => i !== idx),
  }));

  // ── Wishlist helpers ──────────────────────────────────────
  const addWishlistItem = () => setForm(f => ({
    ...f,
    wishlist: [...(f.wishlist || []), { placeId: '', placeName: '', notes: '', section: 'morning', reserved: false, textMode: false }],
  }));

  const updateWishlistItem = (idx, field, val) => setForm(f => ({
    ...f,
    wishlist: (f.wishlist || []).map((item, i) => i === idx ? { ...item, [field]: val } : item),
  }));

  const removeWishlistItem = (idx) => setForm(f => ({
    ...f,
    wishlist: (f.wishlist || []).filter((_, i) => i !== idx),
  }));

  const moveWishlistToDay = (wishIdx, toDayIdx, toSection) => {
    setForm(f => {
      const item = { ...(f.wishlist || [])[wishIdx], section: toSection, suggested: false };
      const { textMode, ...slotData } = item;
      return {
        ...f,
        wishlist: (f.wishlist || []).filter((_, i) => i !== wishIdx),
        itinerary: f.itinerary.map((d, di) =>
          di === toDayIdx ? { ...d, slots: [...d.slots, slotData] } : d
        ),
      };
    });
  };

  const selectWishlistPlace = (idx, placeId) => {
    const place = places.find(p => p.id === placeId);
    updateWishlistItem(idx, 'placeId', placeId);
    if (placeId && place) updateWishlistItem(idx, 'placeName', place.name);
  };

  // ── Save ──────────────────────────────────────────────────
  const handleSave = async () => {
    if (!form.label.trim()) { setError('A trip name is required.'); return; }
    if (form.planningMode !== 'month' && !form.startDate) { setError('A start date is required.'); return; }
    setSaving(true);
    try {
      const accommodations = (form.accommodations || []).filter(a => a.name || a.checkIn || a.checkOut);
      const cleanForm = {
        ...form,
        accommodations,
        accommodation:     accommodations[0]?.name || '',
        accommodationHood: accommodations[0]?.neighborhood || '',
        wishlist: (form.wishlist || []).map(({ textMode, ...rest }) => rest),
        itinerary: form.itinerary.map(day => ({
          ...day,
          slots: day.slots.map(({ textMode, ...rest }) => rest),
        })),
      };
      await onSave(cleanForm);
      onClose();
    } catch (e) {
      setError('Error: ' + (e?.message || String(e)));
      setSaving(false);
    }
  };

  const isEdit  = !!initial.id;
  const fmtDate = (d) => d
    ? new Date(d + 'T12:00:00').toLocaleDateString('en-US', { weekday:'short', month:'short', day:'numeric' })
    : '';

  const hasDays = form.itinerary.length > 0;

  return (
    <div className={styles.overlay} onClick={e => e.target === e.currentTarget && onClose()}>
      <div className={styles.modal}>

        <div className={styles.header}>
          <div className={styles.headerText}><span>🌙</span>
            <h2 className={styles.title}>{isEdit ? 'Edit Trip' : 'Plan a Trip'}</h2>
          </div>
          <button className={styles.closeBtn} onClick={onClose}>✕</button>
        </div>

        <div className={styles.body} ref={bodyRef}>

          <Sec label="The Journey" glyph="✦">
            <Field label="Trip Name *">
              <input className="form-input" value={form.label}
                onChange={e => set('label', e.target.value)}
                placeholder="e.g. Spring NOLA 2025, Southern Decadence…" autoFocus={focusDay == null} />
            </Field>

            {/* Planning mode toggle */}
            <div className={styles.modeToggle}>
              <button type="button"
                className={`${styles.modeBtn} ${form.planningMode !== 'month' ? styles.modeBtnActive : ''}`}
                onClick={() => set('planningMode', 'exact')}>
                📅 Exact Dates
              </button>
              <button type="button"
                className={`${styles.modeBtn} ${form.planningMode === 'month' ? styles.modeBtnActive : ''}`}
                onClick={() => set('planningMode', 'month')}>
                🌙 Know the Month
              </button>
            </div>

            {form.planningMode === 'month' ? (
              <Field label="Which Month?">
                <div className={styles.monthPickerRow}>
                  <select className="form-select"
                    value={form.planMonth ? form.planMonth.split('-')[1] : ''}
                    onChange={e => {
                      const yr = form.planMonth ? form.planMonth.split('-')[0] : new Date().getFullYear();
                      set('planMonth', e.target.value ? `${yr}-${e.target.value}` : '');
                    }}>
                    <option value="">— Month —</option>
                    {MONTHS.map((m, i) => (
                      <option key={m} value={String(i + 1).padStart(2, '0')}>{m}</option>
                    ))}
                  </select>
                  <select className="form-select"
                    value={form.planMonth ? form.planMonth.split('-')[0] : ''}
                    onChange={e => {
                      const mo = form.planMonth ? form.planMonth.split('-')[1] : '';
                      set('planMonth', mo ? `${e.target.value}-${mo}` : '');
                    }}>
                    <option value="">— Year —</option>
                    {[0,1,2].map(offset => {
                      const y = new Date().getFullYear() + offset;
                      return <option key={y} value={y}>{y}</option>;
                    })}
                  </select>
                </div>
                <p className={styles.monthHint}>Exact dates can be added later — your saved places will move right into the itinerary.</p>
              </Field>
            ) : (
              <div className={styles.row2}>
                <Field label="Start Date">
                  <input className="form-input" type="date" value={form.startDate}
                    onChange={e => set('startDate', e.target.value)} />
                </Field>
                <Field label="End Date">
                  <input className="form-input" type="date" value={form.endDate}
                    onChange={e => set('endDate', e.target.value)} />
                </Field>
              </div>
            )}
            {(form.startDate || form.endDate) && (<>
              <div className={styles.travelRow}>
                <Field label="→ Arrival Time">
                  <input className="form-input" type="time" value={form.arrivalTime}
                    onChange={e => set('arrivalTime', e.target.value)} />
                </Field>
                <Field label="Travel from Airport">
                  <div className={styles.minRow}>
                    <input className="form-input" type="number" min="0" step="5"
                      value={form.travelTimeFromAirport}
                      onChange={e => set('travelTimeFromAirport', e.target.value)}
                      placeholder="0" />
                    <span className={styles.minLabel}>min</span>
                  </div>
                </Field>
              </div>
              <div className={styles.travelRow}>
                <Field label="← Departure Time">
                  <input className="form-input" type="time" value={form.departureTime}
                    onChange={e => set('departureTime', e.target.value)} />
                </Field>
                <Field label="Travel to Airport">
                  <div className={styles.minRow}>
                    <input className="form-input" type="number" min="0" step="5"
                      value={form.travelTimeToAirport}
                      onChange={e => set('travelTimeToAirport', e.target.value)}
                      placeholder="0" />
                    <span className={styles.minLabel}>min</span>
                  </div>
                </Field>
              </div>
            </>)}
            {form.accommodations.map((acc, idx) => (
              <div key={idx} className={styles.accEntry}>
                <div className={styles.accEntryHeader}>
                  <span className={styles.accEntryLabel}>
                    {form.accommodations.length > 1 ? `Place ${idx + 1}` : 'Accommodation'}
                  </span>
                  <button type="button" className={styles.accEntryRemove}
                    onClick={() => removeAccommodation(idx)}>✕</button>
                </div>
                <div className={styles.row2}>
                  <Field label="Staying At">
                    <AccommodationSearch
                      value={acc.name || ''}
                      neighborhood={acc.neighborhood || ''}
                      onSelect={data => {
                        if (data.name)         updateAccommodation(idx, 'name',         data.name);
                        if (data.neighborhood) updateAccommodation(idx, 'neighborhood', data.neighborhood);
                      }}
                      onChange={name => updateAccommodation(idx, 'name', name)}
                      onClear={() => {
                        updateAccommodation(idx, 'name', '');
                        updateAccommodation(idx, 'neighborhood', '');
                      }}
                    />
                  </Field>
                  <Field label="Neighborhood">
                    <select className="form-select" value={acc.neighborhood}
                      onChange={e => updateAccommodation(idx, 'neighborhood', e.target.value)}>
                      <option value="">— Neighborhood —</option>
                      {NEIGHBORHOODS.map(n => <option key={n} value={n}>{n}</option>)}
                    </select>
                  </Field>
                </div>
                <div className={styles.row2}>
                  <Field label="Check-in">
                    <input className="form-input" type="date" value={acc.checkIn}
                      onChange={e => updateAccommodation(idx, 'checkIn', e.target.value)} />
                  </Field>
                  <Field label="Check-out">
                    <input className="form-input" type="date" value={acc.checkOut}
                      onChange={e => updateAccommodation(idx, 'checkOut', e.target.value)} />
                  </Field>
                </div>
              </div>
            ))}
            <CoverageStatus
              accommodations={form.accommodations}
              startDate={form.startDate}
              endDate={form.endDate}
            />
            <button type="button" className={styles.addAccBtn} onClick={addAccommodation}>
              + {form.accommodations.length ? 'Add Another Place' : 'Add Accommodation'}
            </button>
          </Sec>

          <Sec label="The Vibe" glyph="☽">
            <div className={styles.vibeGrid}>
              {TRIP_VIBES.map(v => (
                <button key={v} type="button"
                  className={`${styles.vibeBtn} ${form.vibe === v ? styles.vibeBtnOn : ''}`}
                  onClick={() => set('vibe', form.vibe === v ? '' : v)}>
                  {v}
                </button>
              ))}
            </div>
            <Field label="Notes">
              <textarea className="form-textarea" value={form.notes}
                onChange={e => set('notes', e.target.value)}
                placeholder="What are you hoping for this trip? Anything to plan around?"
                rows={2} />
            </Field>
          </Sec>

          {/* ── Month mode: wishlist ── */}
          {form.planningMode === 'month' && (
            <Sec label="Places & Ideas" glyph="📍">
              <p className={styles.wishlistIntro}>Save places you want to hit — no dates needed yet.</p>
              {(form.wishlist || []).map((item, idx) => (
                <div key={idx} className={styles.wishlistItem}>
                  <div className={styles.slotRow}>
                    {item.textMode || (!item.placeId && item.placeName) ? (
                      <input className={`form-input ${styles.slotNameInput}`}
                        value={item.placeName || ''}
                        onChange={e => updateWishlistItem(idx, 'placeName', e.target.value)}
                        placeholder="Type a place name…" />
                    ) : (
                      <select className={`form-select ${styles.slotNameInput}`}
                        value={item.placeId || ''}
                        onChange={e => selectWishlistPlace(idx, e.target.value)}>
                        <option value="">— Pick a place —</option>
                        {places.map(p => (
                          <option key={p.id} value={p.id}>{p.name}{p.neighborhood ? ` · ${p.neighborhood}` : ''}</option>
                        ))}
                      </select>
                    )}
                    <button type="button" className={styles.slotModeToggle}
                      onClick={() => updateWishlistItem(idx, 'textMode', !item.textMode)}>
                      {item.textMode ? '↓ pick' : '✎ type'}
                    </button>
                    <button className={styles.removeSlot} onClick={() => removeWishlistItem(idx)}>✕</button>
                  </div>
                  <input className="form-input"
                    value={item.notes || ''}
                    onChange={e => updateWishlistItem(idx, 'notes', e.target.value)}
                    placeholder="Notes…"
                    style={{ marginTop: '0.4rem' }} />
                </div>
              ))}
              <button type="button" className={styles.addSlot} onClick={addWishlistItem}>
                + Add a Place
              </button>
            </Sec>
          )}

          {hasDays && (
            <Sec label="Day by Day" glyph="🔮">

              {/* ── Unscheduled wishlist items ── */}
              {(form.wishlist || []).length > 0 && (
                <div className={styles.unscheduledBlock}>
                  <div className={styles.unscheduledHeader}>📋 Unscheduled — move to a day</div>
                  {(form.wishlist || []).map((item, idx) => (
                    <div key={idx} className={styles.wishlistItem}>
                      <div className={styles.slotRow}>
                        <span className={styles.unscheduledName}>
                          {item.placeName || '(unnamed place)'}
                        </span>
                        <select className={`form-select ${styles.slotMoveSelect}`}
                          defaultValue=""
                          onChange={e => {
                            if (!e.target.value) return;
                            const [toDayStr, toSec] = e.target.value.split('__');
                            moveWishlistToDay(idx, Number(toDayStr), toSec);
                          }}>
                          <option value="">Move to day…</option>
                          {form.itinerary.map((d, dj) =>
                            SECTIONS.map(s => (
                              <option key={`${dj}__${s.id}`} value={`${dj}__${s.id}`}>
                                Day {d.day} — {s.label}
                              </option>
                            ))
                          )}
                        </select>
                        <button className={styles.removeSlot} onClick={() => removeWishlistItem(idx)}>✕</button>
                      </div>
                      {item.notes && <p className={styles.unscheduledNotes}>{item.notes}</p>}
                    </div>
                  ))}
                </div>
              )}

              {form.itinerary.map((day, di) => (
                <div key={day.date} className={styles.dayBlock} ref={el => setDayRef(el, di)}>
                  <div className={styles.dayHeader}>
                    <span className={styles.dayNum}>Day {day.day}</span>
                    <span className={styles.dayDate}>{fmtDate(day.date)}</span>
                  </div>

                  {SECTIONS.map(sec => {
                    const secSlots = day.slots
                      .map((slot, si) => ({ slot, si }))
                      .filter(({ slot }) => slotSection(slot) === sec.id);
                    return (
                      <div key={sec.id} className={styles.sectionBlock}>
                        <div className={styles.sectionHeader}>
                          <span className={styles.sectionIcon}>{sec.icon}</span>
                          <span className={styles.sectionLabel}>{sec.label}</span>
                        </div>
                        {secSlots.map(({ slot, si }) => (
                          <div key={si} className={styles.slot}>
                            <div className={styles.slotTopRow}>
                              <div className={styles.slotTimeRow}>
                                <span className={styles.slotTimeLabel}>Time</span>
                                <input className={`form-input ${styles.slotTimeInput}`}
                                  type="time"
                                  value={slot.time || ''}
                                  onChange={e => updateSlot(di, si, 'time', e.target.value)} />
                                <span className={styles.slotTimeOptional}>optional</span>
                              </div>
                              <button
                                type="button"
                                className={`${styles.reservedBtn} ${slot.reserved ? styles.reservedBtnOn : ''}`}
                                title={slot.reserved ? 'Reserved — click to unmark' : 'Mark as reserved'}
                                onClick={() => updateSlot(di, si, 'reserved', !slot.reserved)}
                              >📌</button>
                            </div>
                            {inTextMode(slot) ? (
                              <div className={styles.slotRow}>
                                <input className={`form-input ${styles.slotNameInput}`}
                                  value={slot.placeName || ''}
                                  onChange={e => typeSlotName(di, si, e.target.value)}
                                  placeholder="Type a stop name…" />
                                <button type="button" className={styles.slotModeToggle} title="Pick from your places" onClick={() => toggleSlotMode(di, si)}>↓ pick</button>
                                <button className={styles.removeSlot} onClick={() => removeSlot(di, si)}>✕</button>
                              </div>
                            ) : (
                              <div className={styles.slotRow}>
                                <select className={`form-select ${styles.slotNameInput}`}
                                  value={slot.placeId || ''}
                                  onChange={e => selectPlace(di, si, e.target.value)}>
                                  <option value="">— Pick a place —</option>
                                  {places.map(p => (
                                    <option key={p.id} value={p.id}>{p.name}{p.neighborhood ? ` · ${p.neighborhood}` : ''}</option>
                                  ))}
                                </select>
                                <button type="button" className={styles.slotModeToggle} title="Type a custom name" onClick={() => toggleSlotMode(di, si)}>✎ type</button>
                                <button className={styles.removeSlot} onClick={() => removeSlot(di, si)}>✕</button>
                              </div>
                            )}
                            <input className="form-input"
                              value={slot.notes || ''}
                              onChange={e => updateSlot(di, si, 'notes', e.target.value)}
                              placeholder="Notes for this stop…"
                              style={{ marginTop:'0.4rem' }} />
                            <div className={styles.slotMoveRow}>
                              <span className={styles.slotMoveLabel}>Move to:</span>
                              <select className={`form-select ${styles.slotMoveSelect}`}
                                value={`${di}__${sec.id}`}
                                onChange={e => {
                                  const [toDayStr, toSec] = e.target.value.split('__');
                                  moveSlot(di, si, Number(toDayStr), toSec);
                                }}>
                                {form.itinerary.map((d, dj) =>
                                  SECTIONS.map(s => (
                                    <option key={`${dj}__${s.id}`} value={`${dj}__${s.id}`}>
                                      Day {d.day} — {s.label}
                                    </option>
                                  ))
                                )}
                              </select>
                            </div>
                          </div>
                        ))}
                        <button className={styles.addSlot} onClick={() => addSlot(di, sec.id)}>
                          + Add to {sec.label}
                        </button>
                      </div>
                    );
                  })}
                </div>
              ))}
            </Sec>
          )}

        </div>

        {error && <p className={styles.error}>{error}</p>}
        <div className={styles.footer}>
          <button className="btn btn-ghost" onClick={onClose} disabled={saving}>Cancel</button>
          <button className="btn btn-gold" onClick={handleSave} disabled={saving}>
            {saving ? '✦ Saving…' : isEdit ? '✦ Save Changes' : '✦ Plan Trip'}
          </button>
        </div>
      </div>
    </div>
  );
}

function CoverageStatus({ accommodations, startDate, endDate }) {
  if (!startDate || !endDate) return null;
  if (!accommodations.some(a => a.checkIn && a.checkOut)) return null;
  const dates = [];
  const cur = new Date(startDate + 'T12:00:00');
  const end = new Date(endDate + 'T12:00:00');
  while (cur <= end) { dates.push(cur.toISOString().split('T')[0]); cur.setDate(cur.getDate() + 1); }
  const covered = new Set();
  for (const a of accommodations) {
    if (!a.checkIn || !a.checkOut) continue;
    for (const d of dates) { if (d >= a.checkIn && d <= a.checkOut) covered.add(d); }
  }
  const gaps = dates.filter(d => !covered.has(d));
  if (gaps.length === 0) return <p className={styles.coverageOk}>✓ All trip dates covered</p>;
  return <p className={styles.coverageGap}>⚠ {gaps.length} day{gaps.length > 1 ? 's' : ''} not covered — add another accommodation below</p>;
}

function Sec({ label, glyph, children }) {
  return (
    <div className={styles.section}>
      <div className={styles.secHeader}>
        <span className={styles.secGlyph}>{glyph}</span>
        <span className={styles.secLabel}>{label}</span>
        <span className={styles.secLine} />
      </div>
      {children}
    </div>
  );
}

function Field({ label, children }) {
  return (
    <div className={styles.field}>
      <label className="form-label">{label}</label>
      {children}
    </div>
  );
}
