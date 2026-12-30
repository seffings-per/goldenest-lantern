import { useState, useEffect, useMemo } from 'react';
import { useLocation, useParams, useNavigate } from 'react-router-dom';
import { useWorkspace } from '../context/WorkspaceContext';
import { getPlaces, addPlace, updatePlace, deletePlace } from '../lib/db';
import { CATEGORIES, NEIGHBORHOODS, STATUS_META, RATED_STATUSES } from '../lib/constants';
import { geocodeAddress, fetchGooglePlacePhoto, MAPS_KEY_SET } from '../lib/googlePlaces';
import { distanceMiles, formatRadius } from '../lib/geo';
import NavCards from '../components/NavCards';
import LocationSearchInput from '../components/LocationSearchInput';
import PlaceCard from '../components/places/PlaceCard';
import PlaceForm from '../components/places/PlaceForm';
import PlaceDetail from '../components/places/PlaceDetail';
import PlacesMap from '../components/places/PlacesMap';
import LanternIcon from '../components/LanternIcon';
import GhostTour from '../components/games/GhostTour';
import styles from './Places.module.css';

const ALL = 'all';

export default function Places() {
  const { workspaceId } = useWorkspace();
  const location = useLocation();
  const { placeId } = useParams();
  const navigate = useNavigate();
  const [places, setPlaces]         = useState([]);
  const [loading, setLoading]       = useState(true);
  const [showForm, setShowForm]     = useState(false);
  const [editing, setEditing]       = useState(null);
  const [newPlaceName, setNewPlaceName] = useState('');
  const [viewing, setViewing]       = useState(null);
  const [search, setSearch]         = useState('');
  const [filterStatus, setFilterStatus]           = useState(ALL);
  const [filterCats, setFilterCats]               = useState([]);
  const [filterNeighborhoods, setFilterNeighborhoods] = useState([]);
  const [openFilter, setOpenFilter] = useState(null); // 'essence' | 'ratings' | 'hoods'
  const [viewMode, setViewMode]     = useState('list');
  // The full list starts folded; remembered for this visit so coming back from a place keeps it open
  const [listOpen, setListOpen] = useState(() => sessionStorage.getItem('gl_hauntsListOpen') === '1');
  const toggleList = () => setListOpen(o => {
    sessionStorage.setItem('gl_hauntsListOpen', o ? '0' : '1');
    return !o;
  });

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
    // Background: fetch Google photos for any place we look after that has neither photo
    if (MAPS_KEY_SET) {
      const missing = data.filter(p => p.canChange && !p.photoUrl && !p.googlePhotoUrl);
      for (const p of missing) {
        fetchGooglePlacePhoto(p.name, p.address).then(url => {
          if (!url) return;
          updatePlace(workspaceId, p.id, { googlePhotoUrl: url });
          setPlaces(prev => prev.map(x => x.id === p.id ? { ...x, googlePhotoUrl: url } : x));
        });
      }
    }
  };

  useEffect(() => { load(); }, [workspaceId]);

  // Restore filter state when returning from a place detail, or apply state from navigation
  useEffect(() => {
    const raw = sessionStorage.getItem('gl_placesState');
    if (raw) {
      sessionStorage.removeItem('gl_placesState');
      const s = JSON.parse(raw);
      if (s.filterStatus)              setFilterStatus(s.filterStatus);
      if (s.filterCats?.length)        setFilterCats(s.filterCats);
      if (s.filterNeighborhoods?.length) setFilterNeighborhoods(s.filterNeighborhoods);
      if (s.search)                    setSearch(s.search);
      if (s.viewMode)                  setViewMode(s.viewMode);
      return;
    }
    if (!location.state) return;
    if (location.state.filterStatus)       setFilterStatus(location.state.filterStatus);
    if (location.state.filterNeighborhood) setFilterNeighborhoods([location.state.filterNeighborhood]);
    window.scrollTo({ top: 0 });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const openPlace = (place) => {
    sessionStorage.setItem('gl_placesState', JSON.stringify({
      filterStatus, filterCats, filterNeighborhoods, search, viewMode,
    }));
    setViewing(place);
    navigate(`/places/${place.id}`);
  };
  // Opened from somewhere else (e.g. a trip)? Go back there, to the same scroll spot.
  const closePlace = () => {
    setViewing(null);
    const back = location.state?.returnTo;
    if (back?.path) navigate(back.path, { state: { scrollY: back.scrollY } });
    else navigate('/places');
  };

  // Restore from URL or navigation state once places are loaded
  useEffect(() => {
    if (places.length === 0) return;
    const targetId = placeId || location.state?.openPlaceId;
    if (!targetId) return;
    const place = places.find(p => p.id === targetId);
    if (place) setViewing(place);
  }, [places]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── CRUD ──────────────────────────────────────────────────
  const handleAdd = async (form) => {
    await addPlace(workspaceId, form);
    await load();
  };

  const handleUpdate = async (form) => {
    await updatePlace(workspaceId, editing.id, form, { opinionOnly: !editing.canChange });
    setPlaces(prev => prev.map(p => p.id === editing.id ? { ...p, ...form } : p));
    closePlace();
  };

  const handleDelete = async () => {
    try {
      await deletePlace(workspaceId, viewing.id);
      closePlace();
      await load();
    } catch (e) {
      alert('Could not remove place: ' + (e.message || e));
    }
  };

  const handleLocationUpdate = async (placeId, loc) => {
    // Another Lantern's place: show the spot, but it isn't ours to save
    if (places.find(p => p.id === placeId)?.canChange) await updatePlace(workspaceId, placeId, { location: loc });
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
      const q = search.trim().toLowerCase();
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

  // The map is only offered with a neighborhood picked; back to the list when none are
  useEffect(() => {
    if (filterNeighborhoods.length === 0 && viewMode === 'map') setViewMode('list');
  }, [filterNeighborhoods, viewMode]);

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
          </div>
        </div>
      </div>

      {/* ── Search + Add Place ── */}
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
          <button className="btn btn-gold" onClick={() => { setEditing(null); setNewPlaceName(''); setShowForm(true); }}>
            ✦ Add Place
          </button>
        </div>
        {search.trim() && filtered.length === 0 && (
          <div className={styles.searchNoResults}>
            <span>No results for "{search.trim()}" —</span>
            <button className={styles.searchAddLink} onClick={() => { setEditing(null); setNewPlaceName(search.trim()); setShowForm(true); }}>
              Add it to the lantern?
            </button>
          </div>
        )}

        {/* ── Collapsible filters: Essence / Ratings / Neighborhoods ── */}
        <div className={styles.filterToggles}>
          {[
            { id: 'essence', label: '✦ Essence',       n: filterCats.length },
            { id: 'ratings', label: '★ Ratings',       n: filterStatus !== ALL ? 1 : 0 },
            { id: 'hoods',   label: '🏘 Neighborhood',  n: filterNeighborhoods.length },
          ].map(t => (
            <button key={t.id} type="button"
              className={`${styles.filterToggle} ${openFilter === t.id ? styles.filterToggleOpen : ''} ${t.n ? styles.filterToggleActive : ''}`}
              aria-expanded={openFilter === t.id}
              onClick={() => setOpenFilter(o => o === t.id ? null : t.id)}>
              {t.label}
              {t.n > 0 && <span className={styles.filterToggleCount}>{t.n}</span>}
              <span className={styles.filterToggleCaret}>{openFilter === t.id ? '▴' : '▾'}</span>
            </button>
          ))}
          <button type="button"
            className={`${styles.filterToggle} ${nearMeOn ? styles.filterToggleOpen : ''}`}
            aria-pressed={nearMeOn}
            onClick={toggleNearMe}>
            📍 {nearMeOn ? 'Near Me: On' : 'Near Me'}
          </button>
        </div>

        {openFilter === 'essence' && (
          <div className={`${styles.hoodChips} ${styles.filterPanel}`}>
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
        )}

        {openFilter === 'ratings' && (
          <div className={`${styles.statusSummary} ${styles.filterPanel}`}>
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
        )}

        {openFilter === 'hoods' && (
          <div className={`${styles.nearMeRow} ${styles.filterPanel}`}>
            {NEIGHBORHOODS.filter(n => n !== 'Other').map(n => (
              <button
                key={n}
                className={`${styles.nearMeBtn} ${filterNeighborhoods.includes(n) ? styles.nearMeBtnActive : ''}`}
                onClick={() => setFilterNeighborhoods(prev =>
                  prev.includes(n) ? prev.filter(x => x !== n) : [...prev, n]
                )}
              >
                {n}
              </button>
            ))}
          </div>
        )}

        {/* Near Me radius (shown when Near Me is on) */}
        {nearMeOn && (
          <div className={styles.nearMeRow}>
            <div className={styles.radiusPresets}>
              {RADIUS_PRESETS.map(r => (
                <button key={r.value}
                  className={`${styles.radiusBtn} ${nearMeRadius === r.value ? styles.radiusBtnActive : ''}`}
                  onClick={() => setNearMeRadius(r.value)}>
                  {r.label}
                </button>
              ))}
            </div>
          </div>
        )}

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

        <div className={styles.filterRow}>
          {activeFilterCount > 0 && (
            <button className={styles.clearBtn} onClick={clearFilters}>
              ✕ Clear {activeFilterCount > 1 ? `(${activeFilterCount})` : ''}
            </button>
          )}
        </div>

        {filterNeighborhoods.length > 0 && (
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
        )}
      </div>

      {/* ── Places list ── */}
      {loading ? (
        <div className={styles.loading}>
          <LanternIcon className={styles.loadingLantern} />
          <p>Reading the cards…</p>
        </div>
      ) : viewMode === 'map' && filterNeighborhoods.length > 0 ? (
        <PlacesMap
          places={filtered}
          onPlaceClick={openPlace}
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
        <>
          {/* Searching or filtering always shows the results */}
          {activeFilterCount === 0 && (
            <button type="button" className={styles.listToggle}
              aria-expanded={listOpen} onClick={toggleList}>
              📜 All places
              <span className={styles.listCaret}>{listOpen ? '▴' : '▾'}</span>
            </button>
          )}
          {(listOpen || activeFilterCount > 0) && (
            <div className={styles.grid}>
              {filtered.map((place, i) => (
                <div key={place.id} style={{ animationDelay: `${i * 40}ms` }} className={styles.cardWrap}>
                  <PlaceCard place={place} onClick={() => openPlace(place)} />
                </div>
              ))}
            </div>
          )}
        </>
      )}

      <GhostTour />

      <div className={styles.backToTop}>
        <button className={styles.backToTopBtn} onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>
          ↑ Back to Top
        </button>
      </div>

      {/* ── Modals ── */}
      {showForm && (
        <PlaceForm
          initial={editing || (newPlaceName ? { name: newPlaceName } : {})}
          existingPlaces={editing ? [] : places}
          onSave={editing ? handleUpdate : handleAdd}
          onUpdateExisting={async (id, data) => {
            await updatePlace(workspaceId, id, data, { opinionOnly: !places.find(p => p.id === id)?.canChange });
            await load();
            setShowForm(false);
            setEditing(null);
          }}
          onClose={() => { setShowForm(false); setEditing(null); setNewPlaceName(''); }}
        />
      )}

      {viewing && !showForm && (
        <PlaceDetail
          place={viewing}
          onEdit={() => { setEditing(viewing); setShowForm(true); }}
          onDelete={viewing.canChange ? handleDelete : undefined}
          onClose={closePlace}
          onPhotoUpdate={(id, fields) => {
            setPlaces(prev => prev.map(p => p.id === id ? { ...p, ...fields } : p));
            setViewing(v => v ? { ...v, ...fields } : v);
          }}
        />
      )}

    </div>
  );
}
