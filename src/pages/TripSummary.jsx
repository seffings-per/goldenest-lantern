import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { useWorkspace } from '../context/WorkspaceContext';
import { getTrips, getPlacesWithViews, updateTrip, deleteTrip, uploadPlacePhoto, updatePlace } from '../lib/db';
import { STATUS_META } from '../lib/constants';
import { slotSection, parseTime } from '../lib/itinerary';
import PlaceDetail from '../components/places/PlaceDetail';
import TripPlanner from '../components/trips/TripPlanner';
import TripForm from '../components/trips/TripForm';
import SummaryMap from '../components/trips/SummaryMap';
import CopyTripDialog from '../components/trips/CopyTripDialog';
import styles from './TripSummary.module.css';

const SECTION_ORDER = ['morning', 'afternoon', 'evening'];

const fmtLong  = (d) => d ? new Date(d + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }) : '';
const fmtShort = (d) => d ? new Date(d + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '';
const fmtYear  = (d) => d ? new Date(d + 'T12:00:00').getFullYear() : '';

// The trip's default view: overview + editable day-by-day plan with a map per day.
export default function TripSummary() {
  const { workspaceId, workspaces } = useWorkspace();
  const { tripId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const [trip,     setTrip]     = useState(null);
  const [places,   setPlaces]   = useState([]);
  const [viewingPlace, setViewingPlace] = useState(null);
  const [loading,  setLoading]  = useState(true);
  const [editing,  setEditing]  = useState(false);
  const [copying,  setCopying]  = useState(false);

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

  // Coming back from a place's details: return to the same scroll spot
  useEffect(() => {
    const y = location.state?.scrollY;
    if (!loading && y) requestAnimationFrame(() => window.scrollTo({ top: y }));
  }, [loading]); // eslint-disable-line react-hooks/exhaustive-deps

  const placeById = useMemo(() => Object.fromEntries(places.map(p => [p.id, p])), [places]);

  const saveItinerary = useCallback(async (newDays) => {
    setTrip(t => ({ ...t, itinerary: newDays }));
    try {
      await updateTrip(workspaceId, tripId, { itinerary: newDays });
    } catch (err) {
      console.error('Failed to save itinerary', err);
      alert('Could not save that change — please try again.');
    }
  }, [workspaceId, tripId]);

  const saveTrip = async (form) => {
    await updateTrip(workspaceId, tripId, form);
    setTrip(t => ({ ...t, ...form }));
  };

  const handlePhotoUpload = useCallback(async (placeId, file) => {
    const url = await uploadPlacePhoto(placeId, file);
    await updatePlace(workspaceId, placeId, { photoUrl: url });
    setPlaces(prev => prev.map(p => p.id === placeId ? { ...p, photoUrl: url } : p));
  }, [workspaceId]);

  // Map pins for one day, in Morning → Afternoon → Evening order (by time within each)
  const pinsFor = useCallback((day) => (day.slots || [])
    .map(slot => ({ slot, place: slot.placeId && slot.placeId !== '__custom__' ? placeById[slot.placeId] : null }))
    .filter(x => x.place)
    .sort((a, b) =>
      (SECTION_ORDER.indexOf(slotSection(a.slot)) - SECTION_ORDER.indexOf(slotSection(b.slot))) ||
      (parseTime(a.slot.time) - parseTime(b.slot.time)))
    .map(({ slot, place }) => ({
      name: place.name, section: slotSection(slot), location: place.location, address: place.address,
    })), [placeById]);

  if (loading) return <div className={styles.loading}>Unrolling the scroll…</div>;
  if (!trip) {
    return (
      <div className={styles.page}>
        <p className={styles.loading}>Trip not found.</p>
        <button className="btn" onClick={() => navigate('/trips')}>← Back to trips</button>
      </div>
    );
  }

  const readOnly = trip.status === 'completed';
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
        <button type="button" className={styles.toolBtn} onClick={() => navigate('/trips')}>
          ← Trips
        </button>
        <div className={styles.toolRight}>
          {workspaces.length > 1 && (
            <button type="button" className={styles.toolBtn} onClick={() => setCopying(true)}
              title="Copy this trip to another Lantern">
              ⧉ Copy
            </button>
          )}
          <button type="button" className={styles.toolBtn} onClick={() => window.print()}
            aria-label="Print or save as PDF" title="Print / Save PDF">
            🖨
          </button>
        </div>
      </div>

      <article className={styles.sheet}>
        {/* ── Overview (tap to edit) ── */}
        <header className={styles.header}>
          <button type="button" className={styles.editable} disabled={readOnly}
            onClick={() => setEditing(true)} title={readOnly ? undefined : 'Edit trip name, dates and vibe'}>
            <h1 className={styles.title}>
              {trip.label}
              {!readOnly && <span className={styles.editHint} aria-hidden="true">✎</span>}
            </h1>
            {dateRange
              ? <p className={styles.dates}>{dateRange}</p>
              : !readOnly && <p className={styles.addHint}>+ Add dates</p>}
            {trip.vibe && <p className={styles.vibe}>✦ {trip.vibe}</p>}
          </button>

          <button type="button" className={`${styles.editable} ${styles.staysBtn}`} disabled={readOnly}
            onClick={() => setEditing(true)} title={readOnly ? undefined : 'Edit where you’re staying and travel times'}>
            {stays.length > 0 ? (
              <ul className={styles.stays}>
                {stays.map((a, i) => (
                  <li key={i} className={styles.stay}>
                    <span className={styles.stayIcon}>🏨</span>
                    <span className={styles.stayName}>{a.name}</span>
                    {a.neighborhood && <span className={styles.stayHood}>{a.neighborhood}</span>}
                    {(a.checkIn || a.checkOut) && (
                      <span className={styles.stayDates}>
                        · {fmtShort(a.checkIn)}{a.checkOut ? ` – ${fmtShort(a.checkOut)}` : ''}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              !readOnly && <p className={styles.addHint}>🏨 + Add where you’re staying</p>
            )}
          </button>
        </header>

        {(trip.notes || trip.wishlist?.length > 0) && (
          <section className={styles.extras}>
            {trip.notes && (
              <button type="button" className={styles.editable} disabled={readOnly}
                onClick={() => setEditing(true)} title={readOnly ? undefined : 'Edit trip notes'}>
                <p className={styles.extraLabel}>Notes</p>
                <p className={styles.notesText}>{trip.notes}</p>
              </button>
            )}
            {trip.wishlist?.length > 0 && (
              <button type="button" className={styles.editable} disabled={readOnly}
                onClick={() => setEditing(true)} title={readOnly ? undefined : 'Edit places & ideas'}>
                <p className={styles.extraLabel}>Places &amp; Ideas</p>
                <ul className={styles.ideas}>
                  {trip.wishlist.map((item, i) => (
                    <li key={i} className={styles.idea}>
                      <span className={styles.ideaName}>{item.placeName || '(unnamed place)'}</span>
                      {item.notes && <span className={styles.ideaNotes}>{item.notes}</span>}
                    </li>
                  ))}
                </ul>
              </button>
            )}
          </section>
        )}

        {/* ── Days: editable plan (left) + map (right) ── */}
        <TripPlanner
          trip={trip}
          places={places}
          readOnly={readOnly}
          onChange={saveItinerary}
          onOpenPlace={id => setViewingPlace(places.find(p => p.id === id) || null)}
          onPhotoUpload={handlePhotoUpload}
          renderAside={(day) => <SummaryMap pins={pinsFor(day)} />}
        />

        {trip.log?.length > 0 && (
          <section className={styles.extras}>
            <p className={styles.extraLabel}>What We Did</p>
            <ul className={styles.ideas}>
              {trip.log.map((entry, i) => (
                <li key={i} className={styles.idea}>
                  <span className={styles.ideaName}>{entry.placeName}</span>
                  {entry.rating && (
                    <span className={styles.logRating}>
                      {STATUS_META[entry.rating]?.icon} {STATUS_META[entry.rating]?.label}
                    </span>
                  )}
                  {entry.notes && <span className={styles.ideaNotes}>{entry.notes}</span>}
                </li>
              ))}
            </ul>
          </section>
        )}
      </article>

      {viewingPlace && (
        <PlaceDetail
          place={viewingPlace}
          onClose={() => setViewingPlace(null)}
          onPhotoUpdate={(id, fields) => {
            setPlaces(prev => prev.map(p => p.id === id ? { ...p, ...fields } : p));
            setViewingPlace(v => v ? { ...v, ...fields } : v);
          }}
        />
      )}
      <DeleteTrip label={trip.label}
        onDelete={async () => {
          await deleteTrip(workspaceId, tripId);
          navigate('/trips', { replace: true });
        }} />

      {copying && <CopyTripDialog trip={trip} onClose={() => setCopying(false)} />}

      {editing && (
        <TripForm
          initial={trip}
          places={places}
          onSave={saveTrip}
          onClose={() => setEditing(false)}
        />
      )}
    </div>
  );
}

// Asks before deleting. onDelete leaves the page when it works.
function DeleteTrip({ label, onDelete }) {
  const [asking,   setAsking]   = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error,    setError]    = useState('');

  const confirm = async () => {
    setError('');
    setDeleting(true);
    try {
      if (!navigator.onLine) throw new Error('Offline');
      await onDelete();
    } catch (err) {
      console.error('Failed to delete trip', err);
      setError('Could not delete the trip. Please try again.');
      setDeleting(false);
    }
  };

  if (!asking) {
    return (
      <div className={styles.deleteArea}>
        <button type="button" className="btn btn-danger" onClick={() => setAsking(true)}>✕ Delete trip</button>
      </div>
    );
  }
  return (
    <div className={styles.deleteArea}>
      <p className={styles.deleteText}>
        Delete "{label}" for everyone in this Lantern? This can't be undone.
      </p>
      {error && <p className={styles.deleteError} role="alert">{error}</p>}
      <div className={styles.deleteActions}>
        <button type="button" className="btn btn-danger" onClick={confirm} disabled={deleting}>
          {deleting ? 'Deleting…' : 'Yes, delete'}
        </button>
        <button type="button" className="btn btn-ghost" disabled={deleting}
          onClick={() => { setAsking(false); setError(''); }}>Cancel</button>
      </div>
    </div>
  );
}
