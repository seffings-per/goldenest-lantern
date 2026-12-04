import { useState, useEffect } from 'react';
import { useLocation, useParams, useNavigate } from 'react-router-dom';
import NavCards from '../components/NavCards';
import { useWorkspace } from '../context/WorkspaceContext';
import { getTrips, addTrip, updateTrip, getPlacesWithViews } from '../lib/db';
import { STATUS_META, NEIGHBORHOODS } from '../lib/constants';
import AccommodationSearch from '../components/trips/AccommodationSearch';
import { slotSection, parseTime } from '../lib/itinerary';

const SECTIONS = [
  { id: 'morning',   label: 'Morning',   icon: '☀️' },
  { id: 'afternoon', label: 'Afternoon', icon: '🌤' },
  { id: 'evening',   label: 'Evening',   icon: '🌙' },
];
import TripCard from '../components/trips/TripCard';
import TripForm from '../components/trips/TripForm';
import TripCalendar from '../components/trips/TripCalendar';
import DayMap from '../components/trips/DayMap';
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
  const { tripId } = useParams();
  const navigate = useNavigate();
  const [trips,  setTrips]   = useState([]);
  const [places, setPlaces]  = useState([]);
  const [loading, setLoading]= useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editing,  setEditing]  = useState(null);
  const [editFocusDay, setEditFocusDay] = useState(null);

  const openEdit = (trip, dayIdx = null) => { setEditing(trip); setEditFocusDay(dayIdx); setShowForm(true); };
  const [viewing,  setViewing]  = useState(null);

  const openTrip = (trip) => { setViewing(trip); navigate(`/trips/${trip.id}`, { replace: true }); };
  const closeTrip = () => { setViewing(null); navigate('/trips', { replace: true }); };
  const [logisticsEdit, setLogisticsEdit]   = useState({});
  const [logisticsDirty, setLogisticsDirty] = useState(false);
  const [expandedSlot, setExpandedSlot]     = useState(null);
  const [expandedAccs, setExpandedAccs]         = useState(new Set());
  const [expandedDayMaps, setExpandedDayMaps]   = useState(new Set());
  const [travelTimesOpen, setTravelTimesOpen]   = useState(false);
  const [viewMode,     setViewMode]         = useState('list');

  const load = async () => {
    setLoading(true);
    const [t, p] = await Promise.all([getTrips(workspaceId), getPlacesWithViews(workspaceId)]);
    setTrips(t);
    setPlaces(p);
    setLoading(false);
  };

  useEffect(() => { load(); }, [workspaceId]);

  // Restore viewing trip from URL or navigation state after trips load
  useEffect(() => {
    if (trips.length === 0) return;
    const targetId = tripId || location.state?.openTripId;
    if (!targetId) return;
    const trip = trips.find(t => t.id === targetId);
    if (trip) setViewing(trip);
  }, [trips]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSave = async (form) => {
    if (editing) await updateTrip(workspaceId, editing.id, form);
    else         await addTrip(workspaceId, form);
    await load();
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
    // Drop blank accommodation rows so empty entries don't get persisted
    const accommodations = (logisticsEdit.accommodations || [])
      .filter(a => a.name || a.checkIn || a.checkOut);
    const data = {
      ...logisticsEdit,
      accommodations,
      // keep legacy single-accommodation fields in sync (itinerary engine uses accommodationHood)
      accommodation:     accommodations[0]?.name || '',
      accommodationHood: accommodations[0]?.neighborhood || '',
    };
    try {
      await updateTrip(workspaceId, viewing.id, data);
    } catch (err) {
      console.error('Failed to save logistics', err);
      alert('Could not save logistics — please try again.');
      return;
    }
    setViewing(v => ({ ...v, ...data }));
    // Also update the trips list so reopening the trip shows the saved data
    setTrips(ts => ts.map(t => t.id === viewing.id ? { ...t, ...data } : t));
    setLogisticsEdit(l => ({ ...l, accommodations }));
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

  const today = new Date().toISOString().split('T')[0];
  const upcoming  = trips
    .filter(t => t.status !== 'completed' && (!t.startDate || t.startDate >= today))
    .sort((a, b) => (a.startDate || '9999').localeCompare(b.startDate || '9999'));
  const archived  = trips
    .filter(t => t.status !== 'completed' && t.startDate && t.startDate < today)
    .sort((a, b) => b.startDate.localeCompare(a.startDate));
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
              {upcoming.length} upcoming{archived.length > 0 ? ` · ${archived.length} archived` : ''} · {completed.length} completed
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
        <TripCalendar trips={trips} onTripClick={openTrip} workspaceId={workspaceId} />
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
                    <TripCard trip={trip} onClick={() => openTrip(trip)} />
                  </div>
                ))}
              </div>
            </section>
          )}

          {archived.length > 0 && (
            <section className={styles.section}>
              <h2 className={styles.sectionTitle}>
                <span>🗂</span> Archived
              </h2>
              <div className={styles.grid}>
                {archived.map((trip, i) => (
                  <div key={trip.id} style={{ animationDelay:`${i*40}ms` }} className={styles.cardWrap}>
                    <TripCard trip={trip} onClick={() => openTrip(trip)} />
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
                  <div className={styles.recapCard} onClick={() => openTrip(lastTrip)}>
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
                      <TripCard trip={trip} onClick={() => openTrip(trip)} />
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
          onClick={e => e.target === e.currentTarget && closeTrip()}>
          <div className={styles.detail}>

            <div className={styles.detailHeader}>
              <div>
                <span className={styles.detailStatus}>
                  {viewing.status === 'completed' ? '⭐ Completed' : '🌙 Upcoming'}
                </span>
                <h2 className={styles.detailName}>{viewing.label}</h2>
                {viewing.planningMode === 'month' && viewing.planMonth && !viewing.startDate && (
                  <p className={styles.detailDates}>
                    {(() => {
                      const [yr, mo] = viewing.planMonth.split('-');
                      const months = ['January','February','March','April','May','June','July','August','September','October','November','December'];
                      return `${months[parseInt(mo,10)-1]} ${yr}`;
                    })()}
                  </p>
                )}
                {(viewing.startDate || viewing.endDate) && (
                  <p className={styles.detailDates}>
                    {fmtDate(viewing.startDate)}
                    {viewing.endDate && viewing.endDate !== viewing.startDate
                      && ` — ${fmtDate(viewing.endDate)}`}
                  </p>
                )}
                {viewing.vibe && <p className={styles.detailVibe}>✦ {viewing.vibe}</p>}
              </div>
              <div className={styles.headerActions}>
                <button type="button" className={styles.editTripBtn}
                  onClick={() => openEdit(viewing)}>✎ Edit Trip</button>
                <button className={styles.closeBtn} onClick={closeTrip}>✕</button>
              </div>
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
                      <div className={styles.logField}>
                        <label className={styles.logLabel}>Staying At</label>
                        <AccommodationSearch
                          value={acc.name || ''}
                          neighborhood={acc.neighborhood || ''}
                          onSelect={data => setLog('accommodations', logisticsEdit.accommodations.map((a, i) =>
                            i === idx ? { ...a, name: data.name || a.name, neighborhood: data.neighborhood || a.neighborhood } : a
                          ))}
                          onChange={name => setLog('accommodations', logisticsEdit.accommodations.map((a, i) =>
                            i === idx ? { ...a, name } : a
                          ))}
                          onClear={() => setLog('accommodations', logisticsEdit.accommodations.map((a, i) =>
                            i === idx ? { ...a, name: '', neighborhood: '' } : a
                          ))}
                        />
                      </div>
                      <div className={styles.logAccToggles}>
                        <button type="button" className={styles.logAccToggle}
                          onClick={() => setExpandedAccs(prev => {
                            const next = new Set(prev);
                            next.has(idx) ? next.delete(idx) : next.add(idx);
                            return next;
                          })}>
                          {expandedAccs.has(idx) ? '▲ Dates' : '▼ Dates'}
                        </button>
                        {idx === 0 && (
                          <button type="button" className={styles.logAccToggle}
                            onClick={() => setTravelTimesOpen(o => !o)}>
                            {travelTimesOpen ? '▲ Travel Times' : '▼ Travel Times'}
                          </button>
                        )}
                      </div>
                      {expandedAccs.has(idx) && (
                        <div className={styles.logDateRow}>
                          <div className={styles.logDateField}>
                            <label className={styles.logLabel}>Check-in</label>
                            <input className={`form-input ${styles.logInput}`} type="date"
                              value={acc.checkIn || ''}
                              onChange={e => setLog('accommodations', logisticsEdit.accommodations.map((a, i) => i === idx ? { ...a, checkIn: e.target.value } : a))} />
                          </div>
                          <span className={styles.logDateArrow}>→</span>
                          <div className={styles.logDateField}>
                            <label className={styles.logLabel}>Check-out</label>
                            <input className={`form-input ${styles.logInput}`} type="date"
                              value={acc.checkOut || ''}
                              onChange={e => setLog('accommodations', logisticsEdit.accommodations.map((a, i) => i === idx ? { ...a, checkOut: e.target.value } : a))} />
                          </div>
                        </div>
                      )}
                      {idx === 0 && travelTimesOpen && (
                        <>
                          <div className={styles.logTimeRow}>
                            <div className={styles.logField}>
                              <label className={styles.logLabel}>→ Arrival Time</label>
                              <input className={`form-input ${styles.logInput}`} type="time"
                                value={logisticsEdit.arrivalTime || ''}
                                onChange={e => setLog('arrivalTime', e.target.value)} />
                            </div>
                            <div className={styles.logField}>
                              <label className={styles.logLabel}>Travel from Airport</label>
                              <div className={styles.logMinRow}>
                                <input className={`form-input ${styles.logMinInput}`} type="number" min="0" max="23"
                                  value={Math.floor(Number(logisticsEdit.travelTimeFromAirport || 0) / 60)}
                                  onChange={e => {
                                    const h = Math.min(23, Math.max(0, Number(e.target.value) || 0));
                                    const m = Number(logisticsEdit.travelTimeFromAirport || 0) % 60;
                                    setLog('travelTimeFromAirport', h * 60 + m);
                                  }} />
                                <span className={styles.logMinLabel}>h</span>
                                <input className={`form-input ${styles.logMinInput}`} type="number" min="0" max="59"
                                  value={Number(logisticsEdit.travelTimeFromAirport || 0) % 60}
                                  onChange={e => {
                                    const m = Math.min(59, Math.max(0, Number(e.target.value) || 0));
                                    const h = Math.floor(Number(logisticsEdit.travelTimeFromAirport || 0) / 60);
                                    setLog('travelTimeFromAirport', h * 60 + m);
                                  }} />
                                <span className={styles.logMinLabel}>m</span>
                              </div>
                            </div>
                          </div>
                          <div className={styles.logTimeRow}>
                            <div className={styles.logField}>
                              <label className={styles.logLabel}>← Departure Time</label>
                              <input className={`form-input ${styles.logInput}`} type="time"
                                value={logisticsEdit.departureTime || ''}
                                onChange={e => setLog('departureTime', e.target.value)} />
                            </div>
                            <div className={styles.logField}>
                              <label className={styles.logLabel}>Travel to Airport</label>
                              <div className={styles.logMinRow}>
                                <input className={`form-input ${styles.logMinInput}`} type="number" min="0" max="23"
                                  value={Math.floor(Number(logisticsEdit.travelTimeToAirport || 0) / 60)}
                                  onChange={e => {
                                    const h = Math.min(23, Math.max(0, Number(e.target.value) || 0));
                                    const m = Number(logisticsEdit.travelTimeToAirport || 0) % 60;
                                    setLog('travelTimeToAirport', h * 60 + m);
                                  }} />
                                <span className={styles.logMinLabel}>h</span>
                                <input className={`form-input ${styles.logMinInput}`} type="number" min="0" max="59"
                                  value={Number(logisticsEdit.travelTimeToAirport || 0) % 60}
                                  onChange={e => {
                                    const m = Math.min(59, Math.max(0, Number(e.target.value) || 0));
                                    const h = Math.floor(Number(logisticsEdit.travelTimeToAirport || 0) / 60);
                                    setLog('travelTimeToAirport', h * 60 + m);
                                  }} />
                                <span className={styles.logMinLabel}>m</span>
                              </div>
                            </div>
                          </div>
                        </>
                      )}
                    </div>
                  ))}
                  <LogCoverageStatus
                    accommodations={logisticsEdit.accommodations || []}
                    startDate={viewing.startDate}
                    endDate={viewing.endDate}
                  />
                  {(() => {
                    if (!viewing.startDate || !viewing.endDate) return (
                      <button type="button" className={styles.logAddAccBtn}
                        onClick={() => setLog('accommodations', [...(logisticsEdit.accommodations || []), { name: '', neighborhood: '', checkIn: '', checkOut: '' }])}>
                        + {(logisticsEdit.accommodations?.length) ? 'Add Another Place' : 'Add Accommodation'}
                      </button>
                    );
                    const dates = [];
                    const cur = new Date(viewing.startDate + 'T12:00:00');
                    const end = new Date(viewing.endDate + 'T12:00:00');
                    while (cur <= end) { dates.push(cur.toISOString().split('T')[0]); cur.setDate(cur.getDate() + 1); }
                    const covered = new Set();
                    for (const a of (logisticsEdit.accommodations || [])) {
                      if (!a.checkIn || !a.checkOut) continue;
                      for (const d of dates) { if (d >= a.checkIn && d <= a.checkOut) covered.add(d); }
                    }
                    if (dates.every(d => covered.has(d))) return null;
                    return (
                      <button type="button" className={styles.logAddAccBtn}
                        onClick={() => setLog('accommodations', [...(logisticsEdit.accommodations || []), { name: '', neighborhood: '', checkIn: '', checkOut: '' }])}>
                        + {(logisticsEdit.accommodations?.length) ? 'Add Another Place' : 'Add Accommodation'}
                      </button>
                    );
                  })()}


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

              {/* Wishlist (month-mode or unscheduled items) */}
              {(viewing.wishlist?.length > 0) && (
                <div className={styles.detailSection}>
                  <p className={styles.detailSectionLabel}>
                    {viewing.planningMode === 'month' ? 'Places & Ideas' : 'Unscheduled'}
                  </p>
                  {viewing.wishlist.map((item, i) => (
                    <div key={i} className={styles.detailDay} style={{padding:'0.6rem 0.85rem'}}>
                      <p className={styles.detailSlotName}>{item.placeName || '(unnamed place)'}</p>
                      {item.notes && <p className={styles.detailSlotNotes}>{item.notes}</p>}
                    </div>
                  ))}
                </div>
              )}

              {/* Itinerary empty state — clear entry point to add activities */}
              {viewing.status !== 'completed' && !viewing.itinerary?.some(d => d.slots?.length > 0) && (
                <div className={`${styles.detailSection} ${styles.planCta}`}>
                  <p className={styles.detailSectionLabel}>Itinerary</p>
                  <p className={styles.planCtaText}>No activities yet. Add places to each day, or let the lantern suggest some.</p>
                  <button type="button" className="btn btn-gold" style={{ width:'100%' }}
                    onClick={() => openEdit(viewing, 0)}>
                    ✦ Plan Activities
                  </button>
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
                    <div className={styles.itinHeaderRow}>
                      <p className={styles.detailSectionLabel}>Itinerary</p>
                      {viewing.status !== 'completed' && (
                        <button type="button" className={styles.editTripBtn}
                          onClick={() => openEdit(viewing, firstIdx)}>
                          + Add Activities
                        </button>
                      )}
                    </div>
                    {viewing.itinerary.map((day, dayIdx) => {
                      if (!day.slots?.length) return null;
                      const isFirst = dayIdx === firstIdx;
                      const isLast  = dayIdx === lastIdx;
                      const slotsWithIdx = day.slots.map((slot, origIdx) => ({ slot, origIdx }));
                      return (
                        <div key={day.date} className={styles.detailDay}>
                          <div className={styles.detailDayTitleRow}>
                            <p className={styles.detailDayTitle}>
                              Day {day.day} · {fmtDate(day.date)}
                            </p>
                            <div style={{display:'flex',gap:'0.4rem',alignItems:'center'}}>
                              {day.slots?.some(s => s.placeId && places.find(p => p.id === s.placeId)?.location?.lat) && (
                                <button type="button" className={styles.dayMapToggle}
                                  onClick={() => setExpandedDayMaps(prev => {
                                    const next = new Set(prev);
                                    next.has(dayIdx) ? next.delete(dayIdx) : next.add(dayIdx);
                                    return next;
                                  })}>
                                  {expandedDayMaps.has(dayIdx) ? '▲ Map' : '🗺 Map'}
                                </button>
                              )}
                              <button type="button" className={styles.dayEditBtn}
                                title="Edit this day"
                                onClick={() => openEdit(viewing, dayIdx)}>✎</button>
                            </div>
                          </div>
                          {isFirst && (viewing.arrivalTime || viewing.travelTimeFromAirport) && (
                            <div className={styles.travelNote}>
                              ✈️ Arriving{viewing.arrivalTime ? ` ${fmtTime(viewing.arrivalTime)}` : ''}
                              {viewing.travelTimeFromAirport > 0 && (() => {
                                const t = Number(viewing.travelTimeFromAirport);
                                const h = Math.floor(t / 60); const m = t % 60;
                                return ` · ${h > 0 ? `${h}h ` : ''}${m > 0 ? `${m}m` : h > 0 ? '' : ''}`.trimEnd() + ' from airport';
                              })()}
                            </div>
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
                                {secSlots.map(({ slot, origIdx }) => (
                                  <div key={origIdx} className={styles.detailSlot}>
                                    <div className={styles.slotTopLine}>
                                      {slot.reserved && <span className={styles.slotPin}>📌</span>}
                                      {slot.placeId ? (
                                        <button type="button" className={styles.slotNameLink}
                                          onClick={() => navigate(`/places/${slot.placeId}`)}>
                                          {placeName(slot)}
                                        </button>
                                      ) : (
                                        <span className={styles.slotName}>{placeName(slot) || '—'}</span>
                                      )}
                                    </div>
                                    {(placeNeighborhood(slot) || slot.time) && (
                                      <div className={styles.slotSubLine}>
                                        <span className={styles.slotHood}>{placeNeighborhood(slot)}</span>
                                        {slot.time && <span className={styles.slotTime}>{slot.time}</span>}
                                      </div>
                                    )}
                                    {slot.notes && <span className={styles.slotNotes}>{slot.notes}</span>}
                                  </div>
                                ))}
                              </div>
                            );
                          })}
                          {expandedDayMaps.has(dayIdx) && (
                            <DayMap slots={day.slots || []} allPlaces={places} />
                          )}
                          <div className={styles.dayNotesArea}>
                            <textarea
                              className={styles.dayNotesInput}
                              placeholder="Notes for this day…"
                              defaultValue={day.notes || ''}
                              onBlur={async e => {
                                const val = e.target.value;
                                if (val === (day.notes || '')) return;
                                const newItinerary = viewing.itinerary.map((d, i) =>
                                  i === dayIdx ? { ...d, notes: val } : d
                                );
                                setViewing(v => ({ ...v, itinerary: newItinerary }));
                                await updateTrip(workspaceId, viewing.id, { itinerary: newItinerary });
                              }}
                            />
                          </div>
                          {isLast && (viewing.departureTime || viewing.travelTimeToAirport) && (
                            <div className={styles.travelNote}>
                              ✈️ Departing{viewing.departureTime ? ` ${fmtTime(viewing.departureTime)}` : ''}
                              {viewing.travelTimeToAirport > 0 && (() => {
                                const t = Number(viewing.travelTimeToAirport);
                                const h = Math.floor(t / 60); const m = t % 60;
                                return ` · ${h > 0 ? `${h}h ` : ''}${m > 0 ? `${m}m` : h > 0 ? '' : ''}`.trimEnd() + ' to airport';
                              })()}
                            </div>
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


          </div>
        </div>
      )}

      {/* Form */}
      {showForm && (
        <TripForm
          initial={editing || {}}
          places={places}
          onSave={handleSave}
          focusDay={editFocusDay}
          onClose={() => { setShowForm(false); setEditing(null); setEditFocusDay(null); }}
        />
      )}

    </div>
  );
}
