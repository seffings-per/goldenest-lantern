import { useState, useEffect, useRef, Component } from 'react';
import { loadPlacesLib, MAPS_KEY_SET } from '../../lib/googlePlaces';
import { detectNeighborhood } from '../../lib/constants';
import styles from './AccommodationSearch.module.css';

class ErrorBoundary extends Component {
  state = { crashed: false };
  static getDerivedStateFromError() { return { crashed: true }; }
  render() { return this.state.crashed ? null : this.props.children; }
}

// All-in-one "Staying At" field with embedded Google autocomplete.
// When a name is set, shows it with neighborhood in parens + a clear button.
// When empty (or cleared), shows a search input with autocomplete.
export default function AccommodationSearch({ value, neighborhood, onSelect, onChange, onClear }) {
  if (!MAPS_KEY_SET) {
    return (
      <div className={styles.manualWrap}>
        <input
          className={`form-input ${styles.input}`}
          value={value || ''}
          onChange={e => onChange(e.target.value)}
          placeholder="Hotel, Airbnb…"
        />
      </div>
    );
  }
  return (
    <ErrorBoundary>
      <Inner value={value} neighborhood={neighborhood} onSelect={onSelect} onChange={onChange} onClear={onClear} />
    </ErrorBoundary>
  );
}

function Inner({ value, neighborhood, onSelect, onChange, onClear }) {
  const [query, setQuery]             = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [ready, setReady]             = useState(false);
  const libRef      = useRef(null);
  const debounceRef = useRef(null);

  useEffect(() => {
    loadPlacesLib()
      .then(lib => { libRef.current = lib; setReady(true); })
      .catch(() => {});
  }, []);

  const search = (text) => {
    setQuery(text);
    onChange(text);
    clearTimeout(debounceRef.current);
    if (!ready || text.length < 3) { setSuggestions([]); return; }
    debounceRef.current = setTimeout(async () => {
      try {
        const { AutocompleteSuggestion } = libRef.current;
        const { suggestions: results } = await AutocompleteSuggestion.fetchAutocompleteSuggestions({
          input: text,
          locationBias: { lat: 29.9511, lng: -90.0715 },
          includedPrimaryTypes: ['lodging'],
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
      await place.fetchFields({ fields: ['displayName', 'formattedAddress'] });
      const hood = detectNeighborhood(place.formattedAddress || '');
      onSelect({ name: place.displayName || '', neighborhood: hood });
      setSuggestions([]);
      setQuery('');
    } catch {}
  };

  const handleClear = () => {
    setQuery('');
    setSuggestions([]);
    onClear();
  };

  // Filled state — show name with neighborhood and clear button
  if (value && !query) {
    return (
      <div className={styles.filledWrap}>
        <span className={styles.filledName}>{value}</span>
        {neighborhood && <span className={styles.filledHood}>({neighborhood})</span>}
        <button type="button" className={styles.clearBtn} onClick={handleClear} title="Change place">✕</button>
      </div>
    );
  }

  // Search state
  return (
    <div className={styles.wrap}>
      <div className={styles.inputWrap}>
        <span className={styles.icon}>🔍</span>
        <input
          className={`form-input ${styles.input}`}
          value={query || value || ''}
          onChange={e => search(e.target.value)}
          placeholder="Search or type hotel, Airbnb…"
          autoFocus={!!value}
        />
        {value && (
          <button type="button" className={styles.clearBtnInline} onClick={handleClear}>✕</button>
        )}
      </div>
      {suggestions.length > 0 && (
        <ul className={styles.list}>
          {suggestions.map((s, i) => (
            <li key={i} className={styles.item} onMouseDown={() => pick(s)}>
              <span className={styles.main}>{s.placePrediction.mainText.toString()}</span>
              <span className={styles.sub}>{s.placePrediction.secondaryText?.toString()}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
