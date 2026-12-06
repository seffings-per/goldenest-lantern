import styles from './TripCard.module.css';
import { tripPhase, PHASE_LABEL } from '../../lib/tripStatus';

export default function TripCard({ trip, onClick }) {
  const fmtDate = (d, withYear) => d
    ? new Date(d + 'T12:00:00').toLocaleDateString('en-US', { month:'short', day:'numeric', ...(withYear && { year:'numeric' }) })
    : '';
  // Year shown once at the end when both dates share it, otherwise after each date
  const hasRange = trip.startDate && trip.endDate && trip.endDate !== trip.startDate;
  const sameYear = hasRange && trip.startDate.slice(0, 4) === trip.endDate.slice(0, 4);
  const dateText = hasRange
    ? `${fmtDate(trip.startDate, !sameYear)} — ${fmtDate(trip.endDate, true)}`
    : fmtDate(trip.startDate || trip.endDate, true);

  const totalStops = trip.itinerary?.reduce((acc, d) => acc + (d.slots?.length || 0), 0) || 0;
  const phase = tripPhase(trip);
  const isCompleted = phase === 'completed';

  return (
    <article className={`${styles.card} ${isCompleted ? styles.completed : phase === 'past' ? styles.past : styles.upcoming}`}
      onClick={onClick} role="button" tabIndex={0}
      onKeyDown={e => e.key === 'Enter' && onClick?.()}>

      <div className={styles.topBar}>
        <span className={styles.glyph}>✦</span>
        <span className={styles.line} />
        <span className={styles.glyph}>✦</span>
      </div>

      {phase !== 'upcoming' && (
        <div className={styles.statusBadge}>
          {PHASE_LABEL[phase]}
        </div>
      )}

      <h3 className={styles.name}>{trip.label}</h3>

      {(trip.startDate || trip.endDate) && (
        <p className={styles.dates}>{dateText}</p>
      )}

      {trip.vibe && <p className={styles.vibe}>✦ {trip.vibe}</p>}

      {totalStops > 0 && (
        <p className={styles.stops}>
          {trip.itinerary?.length} day{trip.itinerary?.length !== 1 ? 's' : ''} · {totalStops} haunt{totalStops !== 1 ? 's' : ''}
        </p>
      )}

      {trip.notes && <p className={styles.notes}>{trip.notes}</p>}

      <div className={styles.bottomBar}>
        <span className={styles.glyph}>✦</span>
        <span className={styles.diamond}>◆</span>
        <span className={styles.glyph}>✦</span>
      </div>

    </article>
  );
}
