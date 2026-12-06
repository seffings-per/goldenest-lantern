import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useWorkspace } from '../context/WorkspaceContext';
import { getTrips, getPlacesWithViews } from '../lib/db';
import { slotSection, parseTime } from '../lib/itinerary';
import { buildDays } from '../components/trips/TripPlanner';
import SummaryMap from '../components/trips/SummaryMap';
import styles from './TripSummary.module.css';

const SECTIONS = [
  { id: 'morning',   label: 'Morning',   icon: '☀️' },
  { id: 'afternoon', label: 'Afternoon', icon: '🌤' },
  { id: 'evening',   label: 'Evening',   icon: '🌙' },
];

const fmtLong  = (d) => d ? new Date(d + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }) : '';
const fmtShort = (d) => d ? new Date(d + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '';
const fmtYear  = (d) => d ? new Date(d + 'T12:00:00').getFullYear() : '';

export default function TripSummary() {
  const { workspaceId } = useWorkspace();
  const { tripId } = useParams();
  const navigate = useNavigate();
  const [trip,    setTrip]    = useState(null);
  const [places,  setPlaces]  = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [trips, pl] = await Promise.all([getTrips(workspaceId), getPlacesWithViews(workspaceId)]);
      if (cancelled) return;
      setTrip(trips.find(t => t.id === tripId) || null);
      setPlaces(pl);
      setLoading(false);
    })();
    return () => { cancelled = true; };
  }, [workspaceId, tripId]);

  const placeById = useMemo(() => Object.fromEntries(places.map(p => [p.id, p])), [places]);
  const days = useMemo(() => (trip ? buildDays(trip) : []), [trip]);

  // Per-day: slots grouped by section (sorted by time) + map pins
  const dayData = useMemo(() => days.map(day => {
    const bySection = Object.fromEntries(SECTIONS.map(s => [s.id, []]));
    for (const slot of day.slots || []) {
      const place = slot.placeId && slot.placeId !== '__custom__' ? placeById[slot.placeId] : null;
      bySection[slotSection(slot)]?.push({
        slot,
        name: place?.name || slot.placeName || '—',
        hood: place?.neighborhood || '',
        place,
      });
    }
    for (const s of SECTIONS) bySection[s.id].sort((a, b) => parseTime(a.slot.time) - parseTime(b.slot.time));
    const pins = SECTIONS.flatMap(s => bySection[s.id]
      .filter(x => x.place)
      .map(x => ({ name: x.name, section: s.id, location: x.place.location, address: x.place.address })));
    return { day, bySection, pins };
  }), [days, placeById]);

  if (loading) return <div className={styles.loading}>Unrolling the scroll…</div>;
  if (!trip) {
    return (
      <div className={styles.page}>
        <p className={styles.loading}>Trip not found.</p>
        <button className="btn" onClick={() => navigate('/trips')}>← Back to trips</button>
      </div>
    );
  }

  const stays = (trip.accommodations?.length
    ? trip.accommodations
    : (trip.accommodation ? [{ name: trip.accommodation, neighborhood: trip.accommodationHood }] : [])
  ).filter(a => a.name);

  const sameYear = fmtYear(trip.startDate) === fmtYear(trip.endDate);
  const dateRange = trip.startDate
    ? `${fmtLong(trip.startDate)}${trip.endDate && trip.endDate !== trip.startDate ? ` – ${fmtLong(trip.endDate)}` : ''}${sameYear ? `, ${fmtYear(trip.startDate)}` : ''}`
    : '';

  return (
    <div className={styles.page}>
      <div className={styles.toolbar}>
        <button type="button" className={styles.toolBtn} onClick={() => navigate(`/trips/${trip.id}`)}>
          ← Back to trip
        </button>
        <button type="button" className={styles.toolBtn} onClick={() => window.print()}>
          🖨 Print / Save PDF
        </button>
      </div>

      <article className={styles.sheet}>
        {/* ── Overview ── */}
        <header className={styles.header}>
          <h1 className={styles.title}>{trip.label}</h1>
          {dateRange && <p className={styles.dates}>{dateRange}</p>}
          {trip.vibe && <p className={styles.vibe}>✦ {trip.vibe}</p>}
          {stays.length > 0 && (
            <ul className={styles.stays}>
              {stays.map((a, i) => (
                <li key={i} className={styles.stay}>
                  <span className={styles.stayIcon}>🏨</span>
                  <span className={styles.stayName}>{a.name}</span>
                  {a.neighborhood && <span className={styles.stayHood}>{a.neighborhood}</span>}
                  {(a.checkIn || a.checkOut) && (
                    <span className={styles.stayDates}>
                      {fmtShort(a.checkIn)}{a.checkOut ? ` – ${fmtShort(a.checkOut)}` : ''}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </header>

        {/* ── Days ── */}
        {dayData.length === 0 && (
          <p className={styles.noDays}>Add trip dates to see a day-by-day summary.</p>
        )}
        {dayData.map(({ day, bySection, pins }) => (
          <section key={day.date} className={styles.day}>
            <div className={styles.dayPlan}>
              <h2 className={styles.dayTitle}>
                <span className={styles.dayDate}>{fmtLong(day.date)}</span>
                <span className={styles.dayNum}>Day {day.day}</span>
              </h2>
              {SECTIONS.map(sec => (
                <div key={sec.id} className={`${styles.sec} ${styles[sec.id]}`}>
                  <div className={styles.secHead}>{sec.icon} {sec.label}</div>
                  {bySection[sec.id].length === 0 ? (
                    <p className={styles.secEmpty}>—</p>
                  ) : (
                    <ul className={styles.items}>
                      {bySection[sec.id].map(({ slot, name, hood }, i) => (
                        <li key={i} className={styles.item}>
                          <span className={styles.itemName}>{slot.reserved && '📌 '}{name}</span>
                          {(slot.time || hood) && (
                            <span className={styles.itemMeta}>{[slot.time, hood].filter(Boolean).join(' · ')}</span>
                          )}
                          {slot.notes && <span className={styles.itemNotes}>{slot.notes}</span>}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
              {day.notes && <p className={styles.dayNotes}>{day.notes}</p>}
            </div>
            <div className={styles.dayMap}>
              <SummaryMap pins={pins} />
            </div>
          </section>
        ))}
      </article>
    </div>
  );
}
