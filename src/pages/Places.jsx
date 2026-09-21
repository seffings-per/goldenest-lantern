import { useState, useEffect, useMemo } from 'react';
import { useLocation } from 'react-router-dom';
import { useWorkspace } from '../context/WorkspaceContext';
import { getPlaces, addPlace, updatePlace, deletePlace } from '../lib/db';
import { CATEGORIES, NEIGHBORHOODS, STATUS_META, RATED_STATUSES } from '../lib/constants';
import { geocodeAddress, MAPS_KEY_SET } from '../lib/googlePlaces';
import { distanceMiles, formatRadius } from '../lib/geo';
import NavCards from '../components/NavCards';
import LocationSearchInput from '../components/LocationSearchInput';
import PlaceCard from '../components/places/PlaceCard';
import PlaceForm from '../components/places/PlaceForm';
import PlaceDetail from '../components/places/PlaceDetail';
import PlacesMap from '../components/places/PlacesMap';
import LanternIcon from '../components/LanternIcon';
import styles from './Places.module.css';

const ALL = 'all';

export default function Places() {
  const { workspaceId } = useWorkspace();
  const location = useLocation();
  const [places, setPlaces]         = useState([]);
  const [loading, setLoading]       = useState(true);
  const [showForm, setShowForm]     = useState(false);
  const [editing, setEditing]       = useState(null);
  const [viewing, setViewing]       = useState(null);
  const [search, setSearch]         = useState('');
  const [filterStatus, setFilterStatus]           = useState(ALL);
  const [filterCats, setFilterCats]               = useState([]);
  const [filterNeighborhoods, setFilterNeighborhoods] = useState([]);
  const [viewMode, setViewMode]     = useState('list');

  const [nearMeOn,       setNearMeOn]       = useState(false);
  const [nearMeCenter,   setNearMeCenter]   = useState(null);
  const [nearMeRadius,   setNearMeRadius]   = useState(1);
  const [nearMeLocating, setNearMeLocating] = useState(false);
  const [nearMeError,    setNearMeError]    = useState('');

  // ── Load ──────────────────────────────────────────────────
  const load = async () => {
    setLoading(true);
    const data = await getPlaces(workspaceId);
    setPlaces(data);
    setLoading(false);
  };

  useEffect(() => { load(); }, [workspaceId]);

  // Apply any filter/open state passed via navigation (e.g. from OracleBoard)
  useEffect(() => {
    if (!location.state) return;
    if (location.state.filterStatus)       setFilterStatus(location.state.filterStatus);
    if (location.state.filterNeighborhood) setFilterNeighborhoods([location.state.filterNeighborhood]);
    window.scrollTo({ top: 0 });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Open a specific place once places are loaded (navigation from OracleBoard)
  useEffect(() => {
    if (!location.state?.openPlaceId || places.length === 0) return;
    const place = places.find(p => p.id === location.state.openPlaceId);
    if (place) setViewing(place);
  }, [places]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── CRUD ──────────────────────────────────────────────────
  const handleAdd = async (form) => {
    await addPlace(workspaceId, form);
    await load();
  };

  const handleUpdate = async (form) => {
    await updatePlace(workspaceId, editing.id, form);
    await load();
    setViewing(null);
  };

  const handleDelete = async () => {
    await deletePlace(workspaceId, viewing.id);
    setViewing(null);
    await load();
  };

  const handleLocationUpdate = async (placeId, loc) => {
    await updatePlace(workspaceId, placeId, { location: loc });
    setPlaces(prev => prev.map(p => p.id === placeId ? { ...p, location: loc } : p));
  };


  const clearFilters = () => {
    setSearch('');
    setFilterStatus(ALL);
    setFilterCats([]);
    setFilterNeighborhoods([]);
    setNearMeOn(false);
    setNearMeCenter(null);
    setNearMeError('');
  };

  const RADIUS_PRESETS = [
    { value: 0.25, label: '¼ mi' },
    { value: 0.5,  label: '½ mi' },
    { value: 1,    label: '1 mi' },
    { value: 2,    label: '2 mi' },
    { value: 5,    label: '5 mi' },
  ];

  const locateMe = () => {
    setNearMeLocating(true); setNearMeError('');
    if (!navigator.geolocation) {
      setNearMeLocating(false);
      setNearMeError('Location not supported. Enter an address.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      pos => { setNearMeCenter({ lat: pos.coords.latitude, lng: pos.coords.longitude }); setNearMeLocating(false); },
      ()  => { setNearMeLocating(false); setNearMeError('Could not detect location. Enter an address.'); },
      { timeout: 8000 }
    );
  };

  const toggleNearMe = () => {
    if (nearMeOn) { setNearMeOn(false); setNearMeCenter(null); setNearMeError(''); }
    else          { setNearMeOn(true); locateMe(); }
  };


  // ── Filter + search ───────────────────────────────────────
  const filtered = useMemo(() => {
    let list = places;
    if (filterStatus !== ALL)
      list = list.filter(p => p.status === filterStatus);
    if (filterCats.length > 0)
      list = list.filter(p => filterCats.some(c => (p.categories || []).includes(c)));
    if (filterNeighborhoods.length > 0)
      list = list.filter(p => filterNeighborhoods.includes(p.neighborhood));
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(p =>
        p.name?.toLowerCase().includes(q) ||
        p.neighborhood?.toLowerCase().includes(q) ||
        p.notes?.toLowerCase().includes(q) ||
        p.recommendedBy?.toLowerCase().includes(q)
      );
    }
    if (nearMeOn && nearMeCenter) {
      list = list.filter(p => {
        if (!p.location?.lat) return false;
        return distanceMiles(nearMeCenter.lat, nearMeCenter.lng, p.location.lat, p.location.lng) <= nearMeRadius;
      });
    }
    return [...list].sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  }, [places, filterStatus, filterCats, filterNeighborhoods, search, nearMeOn, nearMeCenter, nearMeRadius]);

  // ── Counts per status ─────────────────────────────────────
  const counts = useMemo(() => {
    const c = {};
    for (const s of Object.keys(STATUS_META)) c[s] = 0;
    places.forEach(p => { if (c[p.status] !== undefined) c[p.status]++; });
    return c;
  }, [places]);

  const activeFilterCount = [
    filterStatus !== ALL,
    filterCats.length > 0,
    filterNeighborhoods.length > 0,
    !!search.trim(),
    nearMeOn,
  ].filter(Boolean).length;

  return (
    <div className={styles.page}>

      <NavCards />

      {/* ── Page header ── */}
      <div className={styles.pageHeader}>
        <div className={styles.pageTitleRow}>
          <div>
            <h1 className={styles.pageTitle}>The Haunts</h1>
            <p className={styles.pageSub}>
              {places.length} place{places.length !== 1 ? 's' : ''} in the lantern
            </p>
          </div>
          <div className={styles.headerActions}>
<button className="btn btn-gold" onClick={() => { setEditing(null); setShowForm(true); }}>
              ✦ Add Place
            </button>
          </div>
        </div>

        {/* Status summary chips */}
        <div className={styles.statusSummary}>
          {/* Want to Try first */}
          {(['want_to_try', ...RATED_STATUSES]).map(key => {
            const meta = STATUS_META[key];
            return (
              <button
                key={key}
                className={`${styles.summaryChip} ${filterStatus === key ? styles.summaryChipActive : ''}`}
                style={{ '--chip-color': meta.color }}
                onClick={() => setFilterStatus(filterStatus === key ? ALL : key)}
              >
                {key === 'want_to_try' ? (
                  <><span>🔖</span> Want to Try</>
                ) : (
                  <>{Array.from({length: meta.stars}, (_, i) => <span key={i}>★</span>)} {meta.label}</>
                )}
                <span className={styles.summaryCount}>{counts[key] ?? 0}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ── Toolbar ── */}
      <div className={styles.toolbar}>
        <div className={styles.searchRow}>
          <div className={styles.searchWrap}>
            <span className={styles.searchIcon}>✦</span>
            <input
              className={styles.searchInput}
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search places, neighborhoods, notes…"
            />
            {search && (
              <button className={styles.searchClear} onClick={() => setSearch('')}>✕</button>
            )}
          </div>

          <div className={styles.viewToggle}>
            <button
              className={`${styles.viewBtn} ${viewMode === 'list' ? styles.viewBtnActive : ''}`}
              onClick={() => setViewMode('list')}
            >
              ☰ List
            </button>
            <button
              className={`${styles.viewBtn} ${viewMode === 'map' ? styles.viewBtnActive : ''}`}
              onClick={() => setViewMode('map')}
            >
              🗺 Map
            </button>
          </div>
        </div>

        {/* Neighborhood chips */}
        <div className={styles.hoodChips}>
          {NEIGHBORHOODS.map(n => (
            <button
              key={n}
              className={`${styles.hoodChip} ${filterNeighborhoods.includes(n) ? styles.hoodChipActive : ''}`}
              onClick={() => setFilterNeighborhoods(prev =>
                prev.includes(n) ? prev.filter(x => x !== n) : [...prev, n]
              )}
            >
              {n}
            </button>
          ))}
        </div>

        {/* Category chips */}
        <div className={styles.hoodChips}>
          {CATEGORIES.map(c => (
            <button
              key={c.id}
              className={`${styles.hoodChip} ${filterCats.includes(c.id) ? styles.hoodChipActive : ''}`}
              onClick={() => setFilterCats(prev =>
                prev.includes(c.id) ? prev.filter(x => x !== c.id) : [...prev, c.id]
              )}
            >
              {c.icon} {c.label}
            </button>
          ))}
        </div>

        <div className={styles.filterRow}>
          {activeFilterCount > 0 && (
            <button className={styles.clearBtn} onClick={clearFilters}>
              ✕ Clear {activeFilterCount > 1 ? `(${activeFilterCount})` : ''}
            </button>
          )}
        </div>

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
                  onClick={() => setNearMeRadius(r.value)}>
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
              <button className={styles.nearMeLocBtn} onClick={locateMe} title="Use my current location">📍</button>
            </div>
            {nearMeLocating && <p className={styles.nearMeStatus}>Detecting location…</p>}
            {nearMeError    && <p className={styles.nearMeError}>{nearMeError}</p>}
            {nearMeCenter && !nearMeLocating && (
              <p className={styles.nearMeInfo}>
                Showing places within {formatRadius(nearMeRadius)}
                {places.filter(p => !p.location?.lat).length > 0 &&
                  ` · ${places.filter(p => !p.location?.lat).length} without coordinates hidden`}
              </p>
            )}
          </div>
        )}
      </div>

      {/* ── Content ── */}
      {loading ? (
        <div className={styles.loading}>
          <LanternIcon className={styles.loadingLantern} />
          <p>Reading the cards…</p>
        </div>
      ) : viewMode === 'map' ? (
        <PlacesMap
          places={filtered}
          onPlaceClick={setViewing}
          onLocationUpdate={handleLocationUpdate}
        />
      ) : filtered.length === 0 ? (
        <div className={styles.empty}>
          <span className={styles.emptyIcon}>🔮</span>
          {places.length === 0 ? (
            <>
              <p className={styles.emptyTitle}>The lantern awaits its first light.</p>
              <p className={styles.emptySub}>Add your first NOLA place to begin.</p>
              <button className="btn btn-gold" onClick={() => setShowForm(true)}>✦ Add a Place</button>
            </>
          ) : (
            <>
              <p className={styles.emptyTitle}>No places match your filters.</p>
              <button className="btn btn-outline" onClick={clearFilters}>Clear Filters</button>
            </>
          )}
        </div>
      ) : (
        <div className={styles.grid}>
          {filtered.map((place, i) => (
            <div key={place.id} style={{ animationDelay: `${i * 40}ms` }} className={styles.cardWrap}>
              <PlaceCard place={place} onClick={() => setViewing(place)} />
            </div>
          ))}
        </div>
      )}

      {/* ── Modals ── */}
      {showForm && (
        <PlaceForm
          initial={editing || {}}
          onSave={editing ? handleUpdate : handleAdd}
          onClose={() => { setShowForm(false); setEditing(null); }}
        />
      )}

      {viewing && !showForm && (
        <PlaceDetail
          place={viewing}
          onEdit={() => { setEditing(viewing); setShowForm(true); }}
          onDelete={handleDelete}
          onClose={() => setViewing(null)}
        />
      )}

    </div>
  );
}
