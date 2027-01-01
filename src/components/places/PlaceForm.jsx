import { useState, useEffect, useRef, useLayoutEffect, Component } from 'react';
import { CATEGORIES, BEST_FOR, NEIGHBORHOODS, STATUS_META, RATED_STATUSES, VIBE_OPTIONS, detectNeighborhood } from '../../lib/constants';
import { EMPTY_PLACE } from '../../lib/placeSchema';
import { loadPlacesLib, MAPS_KEY_SET } from '../../lib/googlePlaces';
import styles from './PlaceForm.module.css';

class SearchErrorBoundary extends Component {
  state = { crashed: false };
  static getDerivedStateFromError() { return { crashed: true }; }
  render() { return this.state.crashed ? null : this.props.children; }
}

function findDuplicates(name, existingPlaces) {
  if (!name || !existingPlaces?.length) return [];
  const q = name.trim().toLowerCase();
  return existingPlaces.filter(p => {
    const n = (p.name || '').toLowerCase();
    return n === q || n.includes(q) || q.includes(n);
  });
}

export default function PlaceForm({ initial = {}, existingPlaces = [], onSave, onUpdateExisting, onClose }) {
  const [form, setForm] = useState({ ...EMPTY_PLACE, ...initial });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [dupes, setDupes] = useState([]);
  const [dupeDismissed, setDupeDismissed] = useState(false);

  const checkDupes = (name) => {
    setDupeDismissed(false);
    setDupes(findDuplicates(name, existingPlaces));
  };

  const set = (field, value) => {
    // A new name or address may be a different place to Google
    const forget = field === 'name' || field === 'address' ? { googlePlaceId: '' } : {};
    setForm(f => ({ ...f, [field]: value, ...forget }));
    if (field === 'name') checkDupes(value);
  };

  const toggleArray = (field, value) => {
    setForm(f => ({
      ...f,
      [field]: f[field].includes(value)
        ? f[field].filter(v => v !== value)
        : [...f[field], value],
    }));
  };

  const handleSave = async () => {
    if (!form.name.trim()) { setError('A name is required.'); return; }
    setSaving(true);
    try {
      await onSave(form);
      onClose();
    } catch (e) {
      setError('Something went wrong. Please try again.');
      setSaving(false);
    }
  };

  const isEdit = !!initial.id;
  // Another Lantern added this place: only our own rating and notes can change
  const opinionOnly = isEdit && !initial.canChange;
  const bodyRef = useRef(null);
  const statusRef = useRef(null);

  useLayoutEffect(() => {
    if (!isEdit || opinionOnly) return;
    const body = bodyRef.current;
    const el   = statusRef.current;
    if (body && el) body.scrollTop = el.getBoundingClientRect().top - body.getBoundingClientRect().top + body.scrollTop - 12;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className={styles.overlay} onClick={e => e.target === e.currentTarget && onClose()}>
      <div className={styles.modal}>

        {/* ── Header ── */}
        <div className={styles.header}>
          <div className={styles.headerText}>
            <span className={styles.headerIcon}>📍</span>
            <h2 className={styles.title}>{opinionOnly ? initial.name : isEdit ? 'Edit Place' : 'Add a Place'}</h2>
          </div>
          <button className={styles.closeBtn} onClick={onClose} aria-label="Close">✕</button>
        </div>

        <div className={styles.body} ref={bodyRef}>

          {opinionOnly && (
            <p className={styles.opinionHint}>Another Lantern added this place. You can change your own rating and notes.</p>
          )}

          {/* ── Section: The Place ── */}
          {!opinionOnly && <Section label="The Place" glyph="✦">
            {MAPS_KEY_SET && !isEdit && (
              <SearchErrorBoundary>
                <GooglePlaceSearch onSelect={data => {
                  setForm(f => ({
                    ...f,
                    ...(data.name         ? { name:         data.name }         : {}),
                    ...(data.address      ? { address:      data.address }      : {}),
                    ...(data.website      ? { website:      data.website }      : {}),
                    ...(data.hours        ? { hours:        data.hours }        : {}),
                    ...(data.location     ? { location:     data.location }     : {}),
                    googlePlaceId: data.googlePlaceId,
                    ...(data.neighborhood ? { neighborhood: data.neighborhood } : {}),
                  }));
                  if (data.name) checkDupes(data.name);
                }} />
              </SearchErrorBoundary>
            )}
            <div className={styles.row}>
              <FormField label={MAPS_KEY_SET ? 'Name * (or fill from search above)' : 'Name *'}>
                <input
                  className="form-input"
                  value={form.name}
                  onChange={e => set('name', e.target.value)}
                  placeholder="e.g. Cure, Bacchanal, Café Du Monde"
                />
              </FormField>
            </div>
            <div className={styles.row2}>
              <FormField label="Address">
                <input
                  className="form-input"
                  value={form.address}
                  onChange={e => set('address', e.target.value)}
                  placeholder="Street address"
                />
              </FormField>
              <FormField label="Neighborhood">
                <select
                  className="form-select"
                  value={form.neighborhood}
                  onChange={e => set('neighborhood', e.target.value)}
                >
                  <option value="">— Select —</option>
                  {NEIGHBORHOODS.map(n => <option key={n} value={n}>{n}</option>)}
                </select>
              </FormField>
            </div>
            <FormField label="Website">
              <input
                className="form-input"
                value={form.website}
                onChange={e => set('website', e.target.value)}
                placeholder="https://..."
                type="url"
              />
            </FormField>
            <FormField label="Hours">
              <textarea
                className="form-textarea"
                value={form.hours}
                onChange={e => set('hours', e.target.value)}
                placeholder={"Monday: 11:00 AM – 11:00 PM\nTuesday: …"}
                rows={3}
              />
            </FormField>
          </Section>}

          {/* ── Section: Status ── */}
          <Section label="Our Relationship" glyph="☽" sectionRef={statusRef}>
            {/* Want to Try toggle */}
            <button
              type="button"
              className={`${styles.wantToTryBtn} ${form.status === 'want_to_try' ? styles.wantToTryActive : ''}`}
              onClick={() => set('status', form.status === 'want_to_try' ? 'liked' : 'want_to_try')}
            >
              <span>🔖</span>
              <span>Want to Try</span>
              {form.status === 'want_to_try' && <span className={styles.wantToTryCheck}>✓</span>}
            </button>

            {/* 5-star rating (only shown when not want_to_try) */}
            {form.status !== 'want_to_try' && (
              <div className={styles.starRating}>
                {RATED_STATUSES.map((key, i) => {
                  const meta = STATUS_META[key];
                  const currentStars = STATUS_META[form.status]?.stars ?? 0;
                  const filled = (i + 1) <= currentStars;
                  return (
                    <button
                      key={key}
                      type="button"
                      className={`${styles.starBtn} ${form.status === key ? styles.starBtnActive : ''}`}
                      style={{ '--star-color': meta.color }}
                      onClick={() => set('status', key)}
                      title={meta.label}
                    >
                      <span className={styles.starIcon}>{filled ? '★' : '☆'}</span>
                    </button>
                  );
                })}
                <span className={styles.starLabel}>{STATUS_META[form.status]?.label}</span>
              </div>
            )}
          </Section>

          {/* ── Section: Vibe ── */}
          {!opinionOnly && <Section label="Vibe" glyph="✦">
            <div className={styles.vibeRow}>
              {VIBE_OPTIONS.map(v => (
                <button
                  key={v.id}
                  type="button"
                  className={`${styles.vibeBtn} ${form.vibe === v.id ? styles.vibeBtnOn : ''}`}
                  onClick={() => setForm(f => ({ ...f, vibe: f.vibe === v.id ? '' : v.id }))}
                >
                  <span className={styles.vibeIcon}>{v.icon}</span>
                  <span className={styles.vibeLabel}>{v.label}</span>
                </button>
              ))}
            </div>
          </Section>}

          {/* ── Section: Categories ── */}
          {!opinionOnly && <Section label="Essence" glyph="🔮">
            <div className={styles.checkGrid}>
              {CATEGORIES.map(cat => (
                <label
                  key={cat.id}
                  className={`${styles.checkItem} ${form.categories.includes(cat.id) ? styles.checkItemOn : ''}`}
                >
                  <input
                    type="checkbox"
                    checked={form.categories.includes(cat.id)}
                    onChange={() => toggleArray('categories', cat.id)}
                  />
                  <span>{cat.icon}</span>
                  <span>{cat.label}</span>
                </label>
              ))}
            </div>
          </Section>}

          {/* ── Section: Best For ── */}
          <Section label="Best For" glyph="✦">
            <div className={styles.pillGrid}>
              {BEST_FOR.map(b => (
                <button
                  key={b}
                  type="button"
                  className={`${styles.pill} ${form.bestFor.includes(b) ? styles.pillOn : ''}`}
                  onClick={() => toggleArray('bestFor', b)}
                >
                  {b}
                </button>
              ))}
            </div>
          </Section>

          {/* ── Section: Who Told Us ── */}
          <Section label="Who Told Us" glyph="👁️">
            <div className={styles.row2}>
              <FormField label="Recommended By">
                <input
                  className="form-input"
                  value={form.recommendedBy}
                  onChange={e => set('recommendedBy', e.target.value)}
                  placeholder="Person, handle, publication…"
                />
              </FormField>
              <FormField label="What They Said">
                <input
                  className="form-input"
                  value={form.recommendationContext}
                  onChange={e => set('recommendationContext', e.target.value)}
                  placeholder='e.g. "Get the frozen daiquiri"'
                />
              </FormField>
            </div>
          </Section>

          {/* ── Section: Notes ── */}
          <Section label="Notes & Vibes" glyph="🕯️">
            <FormField label="Notes">
              <textarea
                className="form-textarea"
                value={form.notes}
                onChange={e => set('notes', e.target.value)}
                placeholder="Vibes, what to order, when to go, who to ask for…"
                rows={4}
              />
            </FormField>
          </Section>

        </div>

        {/* ── Duplicate warning ── */}
        {!dupeDismissed && dupes.length > 0 && (
          <div className={styles.dupeWarn}>
            <div className={styles.dupeHeader}>
              <span className={styles.dupeIcon}>⚠️</span>
              <span className={styles.dupeTitle}>
                Possible duplicate{dupes.length > 1 ? 's' : ''} already in your list
              </span>
            </div>
            {dupes.map(d => (
              <div key={d.id} className={styles.dupeEntry}>
                <span className={styles.dupeName}>{d.name}</span>
                {d.neighborhood && <span className={styles.dupeHood}>{d.neighborhood}</span>}
                <div className={styles.dupeActions}>
                  <button type="button" className={styles.dupeBtn}
                    onClick={async () => {
                      if (!form.name.trim()) { setError('A name is required.'); return; }
                      setSaving(true);
                      try { await onUpdateExisting(d.id, form); } catch { setError('Something went wrong.'); setSaving(false); }
                    }}>
                    {d.canChange ? 'Update that place' : 'Save our rating and notes there'}
                  </button>
                  <button type="button" className={`${styles.dupeBtn} ${styles.dupeBtnSecondary}`}
                    onClick={() => setDupeDismissed(true)}>
                    Still add as new
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* ── Footer ── */}
        {error && <p className={styles.error}>{error}</p>}
        <div className={styles.footer}>
          <button className="btn btn-ghost" onClick={onClose} disabled={saving}>Cancel</button>
          <button className="btn btn-gold" onClick={handleSave} disabled={saving}>
            {saving ? '✦ Saving…' : isEdit ? '✦ Save Changes' : '✦ Add Place'}
          </button>
        </div>

      </div>
    </div>
  );
}

function GooglePlaceSearch({ onSelect }) {
  const [query, setQuery]             = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [mapsReady, setMapsReady]     = useState(false);
  const [filled, setFilled]           = useState(false);
  const placesLibRef = useRef(null);
  const debounceRef  = useRef(null);

  useEffect(() => {
    loadPlacesLib()
      .then(lib => { placesLibRef.current = lib; setMapsReady(true); })
      .catch(() => {});
  }, []);

  const search = (text) => {
    setQuery(text);
    setFilled(false);
    clearTimeout(debounceRef.current);
    if (!mapsReady || text.length < 3) { setSuggestions([]); return; }
    debounceRef.current = setTimeout(async () => {
      try {
        const { AutocompleteSuggestion } = placesLibRef.current;
        const { suggestions: results } = await AutocompleteSuggestion.fetchAutocompleteSuggestions({
          input: text,
          locationBias: { lat: 29.9511, lng: -90.0715 },
          includedPrimaryTypes: ['establishment'],
        });
        setSuggestions(results.slice(0, 6));
      } catch {
        setSuggestions([]);
      }
    }, 300);
  };

  const pick = async (suggestion) => {
    try {
      const place = suggestion.placePrediction.toPlace();
      await place.fetchFields({
        fields: ['displayName', 'formattedAddress', 'websiteURI', 'regularOpeningHours', 'location'],
      });
      onSelect({
        googlePlaceId: place.id || '',
        name:         place.displayName || '',
        address:      place.formattedAddress || '',
        website:      place.websiteURI || '',
        hours:        place.regularOpeningHours?.weekdayDescriptions?.join('\n') || '',
        location:     place.location ? { lat: place.location.lat(), lng: place.location.lng() } : null,
        neighborhood: detectNeighborhood(
          place.formattedAddress || '',
          place.location ? { lat: place.location.lat(), lng: place.location.lng() } : null
        ),
      });
      setSuggestions([]);
      setQuery('');
      setFilled(true);
    } catch {
      // silently fail
    }
  };

  return (
    <div className={styles.googleSearch}>
      <label className="form-label">Search Google Places</label>
      <div className={styles.searchWrap}>
        <span className={styles.searchIcon}>🔍</span>
        <input
          className={`form-input ${styles.searchInput}`}
          value={query}
          onChange={e => search(e.target.value)}
          placeholder="Type a place name to auto-fill address, hours & website…"
          autoFocus
        />
        {filled && <span className={styles.searchFilled}>✓ Filled</span>}
      </div>
      {suggestions.length > 0 && (
        <ul className={styles.suggestions}>
          {suggestions.map((s, i) => (
            <li key={i} className={styles.suggestion} onMouseDown={() => pick(s)}>
              <span className={styles.sugMain}>{s.placePrediction.mainText.toString()}</span>
              <span className={styles.sugSub}>{s.placePrediction.secondaryText?.toString()}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Section({ label, glyph, children, sectionRef }) {
  return (
    <div className={styles.section} ref={sectionRef}>
      <div className={styles.sectionHeader}>
        <span className={styles.sectionGlyph}>{glyph}</span>
        <span className={styles.sectionLabel}>{label}</span>
        <span className={styles.sectionLine} />
      </div>
      {children}
    </div>
  );
}

function FormField({ label, children }) {
  return (
    <div className={styles.formField}>
      <label className="form-label">{label}</label>
      {children}
    </div>
  );
}
