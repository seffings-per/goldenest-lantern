import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import NavCards from '../components/NavCards';
import { useWorkspace } from '../context/WorkspaceContext';
import { getTrips, addTrip, getPlacesWithViews } from '../lib/db';
import { STATUS_META } from '../lib/constants';
import { tripPhase, todayISO } from '../lib/tripStatus';
import TripCard from '../components/trips/TripCard';
import TripForm from '../components/trips/TripForm';
import LightTheLanterns from '../components/games/LightTheLanterns';
import styles from './Trips.module.css';

// The Journeys: upcoming trips, an Archived section, and Plan Trip.
// Each trip opens to its own page (TripSummary), where everything is edited.
export default function Trips() {
  const { workspaceId } = useWorkspace();
  const navigate = useNavigate();
  const [trips,  setTrips]   = useState([]);
  const [places, setPlaces]  = useState([]);
  const [showArchive, setShowArchive] = useState(false);
  const [loading, setLoading]= useState(true);
  const [showForm, setShowForm] = useState(false);

  const openTrip = (trip) => navigate(`/trips/${trip.id}/summary`);

  const load = async () => {
    setLoading(true);
    const [t, p] = await Promise.all([getTrips(workspaceId), getPlacesWithViews(workspaceId)]);
    setTrips(t);
    setPlaces(p);
    setLoading(false);
  };

  useEffect(() => { load(); }, [workspaceId]); // eslint-disable-line react-hooks/exhaustive-deps

  // New trip → straight to its page
  const handleSave = async (form) => {
    const ref = await addTrip(workspaceId, form);
    if (ref?.id) navigate(`/trips/${ref.id}/summary`);
    else await load();
  };

  const today = todayISO();
  const upcoming  = trips
    .filter(t => ['upcoming', 'current'].includes(tripPhase(t, today)))
    .sort((a, b) => (a.startDate || '9999').localeCompare(b.startDate || '9999'));
  const archived  = trips
    .filter(t => tripPhase(t, today) === 'past')
    .sort((a, b) => b.startDate.localeCompare(a.startDate));
  const completed = trips.filter(t => t.status === 'completed')
    .sort((a, b) => (b.startDate || '').localeCompare(a.startDate || ''));
  const archive = [...archived, ...completed]
    .sort((a, b) => (b.startDate || '').localeCompare(a.startDate || ''));

  return (
    <div className={styles.page}>

      <NavCards />

      <div className={styles.pageHeader}>
        <div className={styles.titleRow}>
          <div>
            <h1 className={styles.pageTitle}>The Journeys</h1>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
            <button className="btn btn-gold"
              onClick={() => setShowForm(true)}>
              ✦ Plan Trip
            </button>
          </div>
        </div>
      </div>

      {loading ? (
        <div className={styles.loading}><span>🌙</span><p>Charting the course…</p></div>
      ) : trips.length === 0 ? (
        <div className={styles.empty}>
          <span className={styles.emptyIcon}>🌙</span>
          <p className={styles.emptyTitle}>No journeys planned yet.</p>
          <p className={styles.emptySub}>Plan your first NOLA trip and let the lantern guide you.</p>
          <button className="btn btn-gold" onClick={() => setShowForm(true)}>✦ Plan a Trip</button>
        </div>
      ) : (
        <>
          {upcoming.length > 0 ? (
            <div className={`${styles.grid} ${styles.section}`}>
              {upcoming.map((trip, i) => (
                <div key={trip.id} style={{ animationDelay:`${i*40}ms` }} className={styles.cardWrap}>
                  <TripCard trip={trip} onClick={() => openTrip(trip)} />
                </div>
              ))}
            </div>
          ) : (
            <p className={styles.noUpcoming}>No journeys on the horizon yet.</p>
          )}

          {archive.length > 0 && (
            <section className={styles.section}>
              <button type="button" className={styles.archiveToggle}
                aria-expanded={showArchive}
                onClick={() => setShowArchive(v => !v)}>
                🗂 Archived trips <span className={styles.archiveCount}>{archive.length}</span>
                <span className={styles.archiveCaret}>{showArchive ? '▴' : '▾'}</span>
              </button>

              {showArchive && (
                <>
                  {completed[0]?.log?.length > 0 && (
                    <div className={styles.recapCard} onClick={() => openTrip(completed[0])}>
                      <div className={styles.recapLabel}>
                        <span className={styles.recapIcon}>⭐</span>
                        <span className={styles.recapTitle}>Last Time: {completed[0].label}</span>
                      </div>
                      <div className={styles.recapChips}>
                        {completed[0].log.map((entry, i) => (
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
                    {archive.map((trip, i) => (
                      <div key={trip.id} style={{ animationDelay:`${i*40}ms` }} className={styles.cardWrap}>
                        <TripCard trip={trip} onClick={() => openTrip(trip)} />
                      </div>
                    ))}
                  </div>
                </>
              )}
            </section>
          )}
        </>
      )}

      {!loading && <LightTheLanterns />}

      {/* Form */}
      {showForm && (
        <TripForm
          initial={{}}
          places={places}
          onSave={handleSave}
          onClose={() => setShowForm(false)}
        />
      )}

    </div>
  );
}
