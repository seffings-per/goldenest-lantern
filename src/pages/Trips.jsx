import { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import NavCards from '../components/NavCards';
import { useWorkspace } from '../context/WorkspaceContext';
import { getTrips, addTrip, updateTrip, deleteTrip, getPlacesWithViews } from '../lib/db';
import { STATUS_META, NEIGHBORHOODS } from '../lib/constants';
import AccommodationSearch from '../components/trips/AccommodationSearch';
import { generateItinerary, swapSuggestion, slotSection, parseTime } from '../lib/itinerary';

const SECTIONS = [
  { id: 'morning',   label: 'Morning',   icon: '☀️' },
  { id: 'afternoon', label: 'Afternoon', icon: '🌤' },
  { id: 'evening',   label: 'Evening',   icon: '🌙' },
];
import TripCard from '../components/trips/TripCard';
import TripForm from '../components/trips/TripForm';
import TripCalendar from '../components/trips/TripCalendar';
import styles from './Trips.module.css';

function LogCoverageStatus({ accommodations, startDate, endDate }) {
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
  if (gaps.length === 0) return <p className={styles.logCoverageOk}>✓ All trip dates covered</p>;
  return <p className={styles.logCoverageGap}>⚠ {gaps.length} day{gaps.length > 1 ? 's' : ''} not covered — add another accommodation below</p>;
}

export default function Trips() {
  const { workspaceId } = useWorkspace();
  const location = useLocation();
  const [trips,  setTrips]   = useState([]);
  const [places, setPlaces]  = useState([]);
  const [loading, setLoading]= useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editing,  setEditing]  = useState(null);
  const [viewing,  setViewing]  = useState(null);
  const [logisticsEdit, setLogisticsEdit]   = useState({});
  const [logisticsDirty, setLogisticsDirty] = useState(false);
  const [expandedSlot, setExpandedSlot]     = useState(null);
  const [viewMode,     setViewMode]         = useState('list');

  const load = async () => {
    setLoading(true);
    const [t, p] = await Promise.all([getTrips(workspaceId), getPlacesWithViews(workspaceId)]);
    setTrips(t);
    setPlaces(p);
    setLoading(false);
  };

  useEffect(() => { load(); }, [workspaceId]);

  // Auto-open a trip when navigated here with state (e.g. from Oracle Board)
  useEffect(() => {
    if (!location.state?.openTripId || trips.length === 0) return;
    const trip = trips.find(t => t.id === location.state.openTripId);
    if (trip) setViewing(trip);
  }, [trips]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSave = async (form) => {
    if (editing) await updateTrip(workspaceId, editing.id, form);
    else         await addTrip(workspaceId, form);
    await load();
  };

  const handleDelete = async () => {
    await deleteTrip(workspaceId, viewing.id);
    setViewing(null);
    await load();
  };

  const handleSuggestDetail = async () => {
    const newItinerary = generateItinerary(places, viewing);
    setViewing(v => ({ ...v, itinerary: newItinerary }));
    await updateTrip(workspaceId, viewing.id, { itinerary: newItinerary });
    load();
  };

  // Sync logistics form when a different trip is opened
  useEffect(() => {
    if (!viewing) return;
    setLogisticsEdit({
      accommodations: viewing.accommodations?.length
        ? viewing.accommodations
        : (viewing.accommodation ? [{ name: viewing.accommodation, neighborhood: viewing.accommodationHood || '', checkIn: '', checkOut: '' }] : []),
      arrivalTime:           viewing.arrivalTime           || '',
      departureTime:         viewing.departureTime         || '',
      travelTimeFromAirport: viewing.travelTimeFromAirport || '',
      travelTimeToAirport:   viewing.travelTimeToAirport   || '',
    });
    setLogisticsDirty(false);
    setExpandedSlot(null);
  }, [viewing?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const setLog = (field, val) => {
    setLogisticsEdit(l => ({ ...l, [field]: val }));
    setLogisticsDirty(true);
  };

  const handleSaveLogistics = async () => {
    await updateTrip(workspaceId, viewing.id, logisticsEdit);
    setViewing(v => ({ ...v, ...logisticsEdit }));
    setLogisticsDirty(false);
  };

  const handleSlotChangePlace = async (dayIdx, origIdx, placeId) => {
    const place = places.find(p => p.id === placeId);
    const newItinerary = viewing.itinerary.map((day, di) =>
      di !== dayIdx ? day : {
        ...day,
        slots: day.slots.map((s, si) =>
          si !== origIdx ? s : { ...s, placeId, placeName: place?.name || '', suggested: false }
        )
      }
    );
    setViewing(v => ({ ...v, itinerary: newItinerary }));
    setExpandedSlot(null);
    await updateTrip(workspaceId, viewing.id, { itinerary: newItinerary });
  };

  const handleSlotSuggest = async (dayIdx, origIdx) => {
    const updated = swapSuggestion(places, viewing, dayIdx, origIdx);
    setViewing(updated);
    setExpandedSlot(null);
    await updateTrip(workspaceId, viewing.id, { itinerary: updated.itinerary });
  };

  const handleSlotRemove = async (dayIdx, origIdx) => {
    const newItinerary = viewing.itinerary.map((day, di) =>
      di !== dayIdx ? day : { ...day, slots: day.slots.filter((_, si) => si !== origIdx) }
    );
    setViewing(v => ({ ...v, itinerary: newItinerary }));
    setExpandedSlot(null);
    await updateTrip(workspaceId, viewing.id, { itinerary: newItinerary });
  };

  const handleSlotReschedule = async (fromDay, fromOrig, toDay, toSection) => {
    const srcSlot = viewing.itinerary[fromDay].slots[fromOrig];
    if (fromDay === toDay && slotSection(srcSlot) === toSection) { setExpandedSlot(null); return; }
    const movedSlot = { ...srcSlot, section: toSection };
    const newItinerary = viewing.itinerary.map((day, di) => {
      if (di === fromDay && di === toDay) {
        return { ...day, slots: day.slots.map((s, si) => si === fromOrig ? movedSlot : s) };
      }
      if (di === fromDay) return { ...day, slots: day.slots.filter((_, si) => si !== fromOrig) };
      if (di === toDay)   return { ...day, slots: [...day.slots, movedSlot] };
      return day;
    });
    setViewing(v => ({ ...v, itinerary: newItinerary }));
    setExpandedSlot(null);
    await updateTrip(workspaceId, viewing.id, { itinerary: newItinerary });
  };

  const upcoming  = trips.filter(t => t.status !== 'completed')
    .sort((a, b) => (a.startDate || '').localeCompare(b.startDate || ''));
  const completed = trips.filter(t => t.status === 'completed')
    .sort((a, b) => (b.startDate || '').localeCompare(a.startDate || ''));

  const fmtDate = (d) => d
    ? new Date(d + 'T12:00:00').toLocaleDateString('en-US', { weekday:'short', month:'short', day:'numeric' })
    : '';

  const fmtTime = (t) => {
    if (!t) return '';
    const [h, mi] = t.split(':').map(Number);
    const ampm = h >= 12 ? 'PM' : 'AM';
    const h12 = h % 12 || 12;
    return `${h12}:${String(mi).padStart(2, '0')} ${ampm}`;
  };

  const placeName = (slot) =>
    slot.placeId && slot.placeId !== '__custom__'
      ? (places.find(p => p.id === slot.placeId)?.name || slot.placeName)
      : slot.placeName;

  const placeNeighborhood = (slot) =>
    slot.placeId && slot.placeId !== '__custom__'
      ? (places.find(p => p.id === slot.placeId)?.neighborhood || '')
      : '';

  return (
    <div className={styles.page}>

      <NavCards />

      <div className={styles.pageHeader}>
        <div className={styles.titleRow}>
          <div>
            <h1 className={styles.pageTitle}>The Journeys</h1>
            <p className={styles.pageSub}>
              {upcoming.length} upcoming · {completed.length} completed
            </p>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
            <div className={styles.viewToggle}>
              <button
                className={`${styles.viewBtn} ${viewMode === 'list' ? styles.viewBtnActive : ''}`}
                onClick={() => setViewMode('list')}
              >☰ List</button>
              <button
                className={`${styles.viewBtn} ${viewMode === 'calendar' ? styles.viewBtnActive : ''}`}
                onClick={() => setViewMode('calendar')}
              >📅 Calendar</button>
            </div>
            <button className="btn btn-gold"
              onClick={() => { setEditing(null); setShowForm(true); }}>
              ✦ Plan Trip
            </button>
          </div>
        </div>
      </div>

      {loading ? (
        <div className={styles.loading}><span>🌙</span><p>Charting the course…</p></div>
      ) : viewMode === 'calendar' ? (
        <TripCalendar trips={trips} onTripClick={setViewing} workspaceId={workspaceId} />
      ) : trips.length === 0 ? (
        <div className={styles.empty}>
          <span className={styles.emptyIcon}>🌙</span>
          <p className={styles.emptyTitle}>No journeys planned yet.</p>
          <p className={styles.emptySub}>Plan your first NOLA trip and let the lantern guide you.</p>
          <button className="btn btn-gold" onClick={() => setShowForm(true)}>✦ Plan a Trip</button>
        </div>
      ) : (
        <>
          {upcoming.length > 0 && (
            <section className={styles.section}>
              <h2 className={styles.sectionTitle}>
                <span>🌙</span> Upcoming
              </h2>
              <div className={styles.grid}>
                {upcoming.map((trip, i) => (
                  <div key={trip.id} style={{ animationDelay:`${i*40}ms` }} className={styles.cardWrap}>
                    <TripCard trip={trip} onClick={() => setViewing(trip)} />
                  </div>
                ))}
              </div>
            </section>
          )}

          {completed.length > 0 && (() => {
            const lastTrip = completed[0];
            return (
              <section className={styles.section}>
                <h2 className={styles.sectionTitle}>
                  <span>⭐</span> Past Journeys
                </h2>
                {lastTrip.log?.length > 0 && (
                  <div className={styles.recapCard} onClick={() => setViewing(lastTrip)}>
                    <div className={styles.recapLabel}>
                      <span className={styles.recapIcon}>⭐</span>
                      <span className={styles.recapTitle}>Last Time: {lastTrip.label}</span>
                    </div>
                    <div className={styles.recapChips}>
                      {lastTrip.log.map((entry, i) => (
                        <div key={i} className={styles.recapChip}>
                          <span className={styles.recapChipName}>{entry.placeName}</span>
                          {entry.rating && <span className={styles.recapChipRating}>{STATUS_META[entry.rating]?.icon}</span>}
                        </div>
                      ))}
                    </div>
                    <span className={styles.recapLink}>See full trip log ✦</span>
                  </div>
                )}
                <div className={styles.grid}>
                  {completed.map((trip, i) => (
                    <div key={trip.id} style={{ animationDelay:`${i*40}ms` }} className={styles.cardWrap}>
                      <TripCard trip={trip} onClick={() => setViewing(trip)} />
                    </div>
                  ))}
                </div>
              </section>
            );
          })()}
        </>
      )}

      {/* ── Trip Detail ── */}
      {viewing && !showForm && (
        <div className={styles.detailOverlay}
          onClick={e => e.target === e.currentTarget && setViewing(null)}>
          <div className={styles.detail}>

            <div className={styles.detailHeader}>
              <div>
                <span className={styles.detailStatus}>
                  {viewing.status === 'completed' ? '⭐ Completed' : '🌙 Upcoming'}
                </span>
                <h2 className={styles.detailName}>{viewing.label}</h2>
                {(viewing.startDate || viewing.endDate) && (
                  <p className={styles.detailDates}>
                    {fmtDate(viewing.startDate)}
                    {viewing.endDate && viewing.endDate !== viewing.startDate
                      && ` — ${fmtDate(viewing.endDate)}`}
                  </p>
                )}
                {viewing.vibe && <p className={styles.detailVibe}>✦ {viewing.vibe}</p>}
              </div>
              <button className={styles.closeBtn} onClick={() => setViewing(null)}>✕</button>
            </div>

            <div className={styles.detailBody}>

              {/* ── Logistics (always editable) ── */}
              <div className={styles.detailSection}>
                <p className={styles.detailSectionLabel}>Logistics</p>
                <div className={styles.logisticsForm}>

                  {(logisticsEdit.accommodations || []).map((acc, idx) => (
                    <div key={idx} className={styles.logAccEntry}>
                      <div className={styles.logAccHeader}>
                        <span className={styles.logAccLabel}>
                          {(logisticsEdit.accommodations.length > 1) ? `Place ${idx + 1}` : '🏨 Accommodation'}
                        </span>
                        <button type="button" className={styles.logAccRemove}
                          onClick={() => setLog('accommodations', logisticsEdit.accommodations.filter((_, i) => i !== idx))}>
                          ✕
                        </button>
                      </div>
                      <AccommodationSearch key={idx} onSelect={data => {
                        const updated = (logisticsEdit.accommodations || []).map((a, i) =>
                          i === idx ? { ...a, ...(data.name ? { name: data.name } : {}), ...(data.neighborhood ? { neighborhood: data.neighborhood } : {}) } : a
                        );
                        setLog('accommodations', updated);
                      }} />
                      <div className={styles.logRow2}>
                        <div className={styles.logField}>
                          <label className={styles.logLabel}>Staying At</label>
                          <input className={`form-input ${styles.logInput}`}
                            value={acc.name || ''}
                            onChange={e => setLog('accommodations', logisticsEdit.accommodations.map((a, i) => i === idx ? { ...a, name: e.target.value } : a))}
                            placeholder="Hotel, Airbnb…" />
                        </div>
                        <div className={styles.logField}>
                          <label className={styles.logLabel}>Neighborhood</label>
                          <select className={`form-select ${styles.logInput}`}
                            value={acc.neighborhood || ''}
                            onChange={e => setLog('accommodations', logisticsEdit.accommodations.map((a, i) => i === idx ? { ...a, neighborhood: e.target.value } : a))}>
                            <option value="">— Select —</option>
                            {NEIGHBORHOODS.map(n => <option key={n} value={n}>{n}</option>)}
                          </select>
                        </div>
                      </div>
                      <div className={styles.logRow2}>
                        <div className={styles.logField}>
                          <label className={styles.logLabel}>Check-in</label>
                          <input className={`form-input ${styles.logInput}`} type="date"
                            value={acc.checkIn || ''}
                            onChange={e => setLog('accommodations', logisticsEdit.accommodations.map((a, i) => i === idx ? { ...a, checkIn: e.target.value } : a))} />
                        </div>
                        <div className={styles.logField}>
                          <label className={styles.logLabel}>Check-out</label>
                          <input className={`form-input ${styles.logInput}`} type="date"
                            value={acc.checkOut || ''}
                            onChange={e => setLog('accommodations', logisticsEdit.accommodations.map((a, i) => i === idx ? { ...a, checkOut: e.target.value } : a))} />
                        </div>
                      </div>
                    </div>
                  ))}
                  <LogCoverageStatus
                    accommodations={logisticsEdit.accommodations || []}
                    startDate={viewing.startDate}
                    endDate={viewing.endDate}
                  />
                  <button type="button" className={styles.logAddAccBtn}
                    onClick={() => setLog('accommodations', [...(logisticsEdit.accommodations || []), { name: '', neighborhood: '', checkIn: '', checkOut: '' }])}>
                    + {(logisticsEdit.accommodations?.length) ? 'Add Another Place' : 'Add Accommodation'}
                  </button>

                  <div className={styles.logRow2}>
                    <div className={styles.logField}>
                      <label className={styles.logLabel}>→ Arrival Time</label>
                      <input className={`form-input ${styles.logInput}`} type="time"
                        value={logisticsEdit.arrivalTime || ''}
                        onChange={e => setLog('arrivalTime', e.target.value)} />
                    </div>
                    <div className={styles.logField}>
                      <label className={styles.logLabel}>Travel from Airport</label>
                      <div className={styles.logMinRow}>
                        <input className={`form-input ${styles.logMinInput}`} type="number" min="0" step="5"
                          value={logisticsEdit.travelTimeFromAirport || ''}
                          onChange={e => setLog('travelTimeFromAirport', e.target.value)}
                          placeholder="0" />
                        <span className={styles.logMinLabel}>min</span>
                      </div>
                    </div>
                  </div>

                  <div className={styles.logRow2}>
                    <div className={styles.logField}>
                      <label className={styles.logLabel}>← Departure Time</label>
                      <input className={`form-input ${styles.logInput}`} type="time"
                        value={logisticsEdit.departureTime || ''}
                        onChange={e => setLog('departureTime', e.target.value)} />
                    </div>
                    <div className={styles.logField}>
                      <label className={styles.logLabel}>Travel to Airport</label>
                      <div className={styles.logMinRow}>
                        <input className={`form-input ${styles.logMinInput}`} type="number" min="0" step="5"
                          value={logisticsEdit.travelTimeToAirport || ''}
                          onChange={e => setLog('travelTimeToAirport', e.target.value)}
                          placeholder="0" />
                        <span className={styles.logMinLabel}>min</span>
                      </div>
                    </div>
                  </div>

                  {logisticsDirty && (
                    <button className="btn btn-gold" style={{ width:'100%', marginTop:'0.5rem' }}
                      onClick={handleSaveLogistics}>
                      ✦ Save Logistics
                    </button>
                  )}
                </div>
              </div>

              {/* Notes */}
              {viewing.notes && (
                <div className={styles.detailSection}>
                  <p className={styles.detailSectionLabel}>Notes</p>
                  <p className={styles.detailNotes}>{viewing.notes}</p>
                </div>
              )}

              {/* Itinerary */}
              {viewing.itinerary?.some(d => d.slots?.length > 0) && (() => {
                const daysWithSlots = viewing.itinerary
                  .map((d, i) => ({ d, i }))
                  .filter(({ d }) => d.slots?.length > 0);
                const firstIdx = daysWithSlots[0]?.i;
                const lastIdx  = daysWithSlots[daysWithSlots.length - 1]?.i;
                return (
                  <div className={styles.detailSection}>
                    <p className={styles.detailSectionLabel}>Itinerary</p>
                    {viewing.itinerary.map((day, dayIdx) => {
                      if (!day.slots?.length) return null;
                      const isFirst = dayIdx === firstIdx;
                      const isLast  = dayIdx === lastIdx;
                      const slotsWithIdx = day.slots.map((slot, origIdx) => ({ slot, origIdx }));
                      return (
                        <div key={day.date} className={styles.detailDay}>
                          <p className={styles.detailDayTitle}>
                            Day {day.day} · {fmtDate(day.date)}
                          </p>
                          {isFirst && viewing.arrivalTime && (
                            <div className={styles.travelNote}>✈️ Arriving {fmtTime(viewing.arrivalTime)}</div>
                          )}
                          {SECTIONS.map(sec => {
                            const secSlots = slotsWithIdx
                              .filter(({ slot }) => slotSection(slot) === sec.id)
                              .sort((a, b) => parseTime(a.slot.time) - parseTime(b.slot.time));
                            if (!secSlots.length) return null;
                            return (
                              <div key={sec.id} className={styles.detailSecBlock}>
                                <div className={styles.detailSecHeader}>
                                  <span className={styles.detailSecIcon}>{sec.icon}</span>
                                  <span className={styles.detailSecLabel}>{sec.label}</span>
                                </div>
                                {secSlots.map(({ slot, origIdx }) => {
                                  const isExpanded = expandedSlot?.dayIdx === dayIdx && expandedSlot?.origIdx === origIdx;
                                  return (
                                    <div key={origIdx} className={`${styles.detailSlot} ${slot.suggested ? styles.detailSlotSuggested : ''} ${isExpanded ? styles.detailSlotExpanded : ''}`}>
                                      {!isExpanded ? (
                                        <div className={styles.slotClickable}
                                          onClick={() => setExpandedSlot({ dayIdx, origIdx })}>
                                          {slot.reserved && <span className={styles.slotPin}>📌</span>}
                                          {slot.time && <span className={styles.slotTime}>{slot.time}</span>}
                                          <span className={styles.slotNameGroup}>
                                            <span className={styles.slotName}>{placeName(slot) || '—'}</span>
                                            {placeNeighborhood(slot) && <span className={styles.slotHood}>{placeNeighborhood(slot)}</span>}
                                          </span>
                                          {slot.suggested && <span className={styles.slotSuggestedMark}>✦</span>}
                                          {slot.notes && <span className={styles.slotNotes}>{slot.notes}</span>}
                                          <span className={styles.slotEditHint}>✎</span>
                                        </div>
                                      ) : (
                                        <div className={styles.slotEditor}>
                                          <div className={styles.slotEditorTop}>
                                            {slot.reserved && <span className={styles.slotPin}>📌</span>}
                                            <span className={styles.slotNameGroup}>
                                              <span className={styles.slotName}>{placeName(slot) || '—'}</span>
                                              {placeNeighborhood(slot) && <span className={styles.slotHood}>{placeNeighborhood(slot)}</span>}
                                            </span>
                                            <button type="button" className={styles.slotEditorCancel}
                                              onClick={() => setExpandedSlot(null)}>✕</button>
                                          </div>
                                          <div className={styles.rescheduleRow}>
                                            <span className={styles.rescheduleLabel}>Move to:</span>
                                            <select className={`form-select ${styles.rescheduleSelect}`}
                                              defaultValue={`${dayIdx}__${sec.id}`}
                                              onChange={e => {
                                                const [toDayStr, toSec] = e.target.value.split('__');
                                                handleSlotReschedule(dayIdx, origIdx, Number(toDayStr), toSec);
                                              }}>
                                              {viewing.itinerary.map((d, di) =>
                                                SECTIONS.map(s => (
                                                  <option key={`${di}__${s.id}`} value={`${di}__${s.id}`}>
                                                    Day {d.day} — {s.label}
                                                  </option>
                                                ))
                                              )}
                                            </select>
                                          </div>
                                          <div className={styles.slotEditorActions}>
                                            <button type="button" className={`${styles.slotEditorBtn} ${styles.slotEditorDelete}`}
                                              onClick={() => handleSlotRemove(dayIdx, origIdx)}>
                                              🗑 Remove
                                            </button>
                                          </div>
                                        </div>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            );
                          })}
                          {isLast && viewing.departureTime && (
                            <div className={styles.travelNote}>✈️ Departing {fmtTime(viewing.departureTime)}</div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                );
              })()}

              {/* Past log */}
              {viewing.log?.length > 0 && (
                <div className={styles.detailSection}>
                  <p className={styles.detailSectionLabel}>What We Did</p>
                  {viewing.log.map((entry, i) => (
                    <div key={i} className={styles.logEntry}>
                      <span className={styles.logEntryName}>{entry.placeName}</span>
                      {entry.rating && (
                        <span className={styles.logEntryRating}>
                          {STATUS_META[entry.rating]?.icon} {STATUS_META[entry.rating]?.label}
                        </span>
                      )}
                      {entry.notes && <p className={styles.logEntryNotes}>{entry.notes}</p>}
                    </div>
                  ))}
                </div>
              )}

            </div>

            <div className={styles.detailFooter}>
              <button className="btn btn-danger"
                onClick={() => { if(confirm('Delete this trip?')) handleDelete(); }}>
                ✕ Delete
              </button>
              <div style={{ display:'flex', gap:'0.5rem' }}>
                {viewing.status !== 'completed' && viewing.itinerary?.length > 0 && places.length > 0 && (
                  <button className="btn btn-outline" onClick={handleSuggestDetail}>
                    ✨ Suggest
                  </button>
                )}
                <button className="btn btn-gold"
                  onClick={() => { setEditing(viewing); setShowForm(true); }}>
                  ✦ Edit
                </button>
              </div>
            </div>

          </div>
        </div>
      )}

      {/* Form */}
      {showForm && (
        <TripForm
          initial={editing || {}}
          places={places}
          onSave={handleSave}
          onClose={() => { setShowForm(false); setEditing(null); }}
        />
      )}

    </div>
  );
}
