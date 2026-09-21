import { useState, useRef, useEffect } from 'react';
import { loadPlacesLib, MAPS_KEY_SET } from '../lib/googlePlaces';
import styles from './LocationSearchInput.module.css';

export default function LocationSearchInput({ onLocation, placeholder = 'Search address or place…', className = '' }) {
  const [query,       setQuery]       = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [ready,       setReady]       = useState(false);
  const libRef      = useRef(null);
  const debounceRef = useRef(null);

  useEffect(() => {
    if (!MAPS_KEY_SET) return;
    loadPlacesLib()
      .then(lib => { libRef.current = lib; setReady(true); })
      .catch(() => {});
  }, []);

  const search = text => {
    setQuery(text);
    clearTimeout(debounceRef.current);
    if (!ready || text.length < 3) { setSuggestions([]); return; }
    debounceRef.current = setTimeout(async () => {
      try {
        const { AutocompleteSuggestion } = libRef.current;
        const { suggestions: results } = await AutocompleteSuggestion.fetchAutocompleteSuggestions({
          input: text,
          locationBias: { lat: 29.9511, lng: -90.0715 },
        });
        setSuggestions(results.slice(0, 5));
      } catch { setSuggestions([]); }
    }, 300);
  };

  const pick = async suggestion => {
    setSuggestions([]);
    setQuery(suggestion.placePrediction.mainText.toString());
    try {
      const place = suggestion.placePrediction.toPlace();
      await place.fetchFields({ fields: ['location'] });
      if (place.location) {
        onLocation({ lat: place.location.lat(), lng: place.location.lng() });
      }
    } catch {}
  };

  return (
    <div className={styles.wrap}>
      <input
        className={`form-input ${styles.input} ${className}`}
        value={query}
        onChange={e => search(e.target.value)}
        placeholder={placeholder}
      />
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
