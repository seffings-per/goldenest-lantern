import { useEffect, useRef, useState } from 'react';
import { loadCoreLib, loadMapsLib, loadMarkerLib, MAPS_KEY_SET } from '../../lib/googlePlaces';
import styles from './DayMap.module.css';

const NOLA = { lat: 29.9511, lng: -90.0715 };

const SECTION_COLOR = {
  morning:   '#f5a623',
  afternoon: '#4a90d9',
  evening:   '#7b5ea7',
};

export default function DayMap({ slots, allPlaces, height = 260 }) {
  const containerRef = useRef(null);
  const mapRef       = useRef(null);
  const coreLibRef   = useRef(null);
  const mapsLibRef   = useRef(null);
  const markerLibRef = useRef(null);
  const markersRef   = useRef([]);
  const [mapReady, setMapReady] = useState(false);
  const [error, setError]       = useState(null);

  useEffect(() => {
    if (!MAPS_KEY_SET) { setError('no-key'); return; }
    let cancelled = false;
    (async () => {
      try {
        const cl  = await loadCoreLib();
        const ml  = await loadMapsLib();
        const mkl = await loadMarkerLib();
        if (cancelled) return;
        coreLibRef.current   = cl;
        mapsLibRef.current   = ml;
        markerLibRef.current = mkl;
        const { Map } = ml;
        mapRef.current = new Map(containerRef.current, {
          center: NOLA, zoom: 14, mapId: 'DEMO_MAP_ID', clickableIcons: false,
        });
        setMapReady(true);
      } catch (e) {
        if (!cancelled) setError(e?.message || 'load-failed');
      }
    })();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!mapReady) return;
    placeMarkers();
  }, [mapReady, slots, allPlaces]); // eslint-disable-line react-hooks/exhaustive-deps

  function placeMarkers() {
    const { AdvancedMarkerElement } = markerLibRef.current;
    const { LatLngBounds }          = coreLibRef.current;
    markersRef.current.forEach(m => { m.map = null; });
    markersRef.current = [];

    const bounds = new LatLngBounds();
    let pinCount = 0;

    // Track order per section for sequence numbers
    const secCounts = {};

    for (const slot of slots) {
      if (!slot.placeId) continue;
      const place = allPlaces.find(p => p.id === slot.placeId);
      if (!place?.location?.lat) continue;

      const sec = slot.section || 'morning';
      secCounts[sec] = (secCounts[sec] || 0) + 1;
      const num = secCounts[sec];
      const color = SECTION_COLOR[sec] || '#C9A84C';

      const ICONS = { morning: '☀️', afternoon: '🌤', evening: '🌙' };
      const icon = ICONS[sec] || '📍';

      const el = document.createElement('div');
      el.className = styles.marker;
      el.style.setProperty('--mc', color);
      el.innerHTML = `
        <span class="${styles.markerIcon}">${icon}</span>
        <span class="${styles.markerNum}">${num}</span>
      `;
      el.title = place.name;

      const marker = new AdvancedMarkerElement({
        map: mapRef.current,
        position: { lat: place.location.lat, lng: place.location.lng },
        content: el,
        title: place.name,
      });
      markersRef.current.push(marker);
      bounds.extend({ lat: place.location.lat, lng: place.location.lng });
      pinCount++;
    }

    if (pinCount > 1) mapRef.current.fitBounds(bounds, 48);
    else if (pinCount === 1) { mapRef.current.setCenter(bounds.getCenter()); mapRef.current.setZoom(15); }
  }

  if (error === 'no-key') return <div className={styles.noKey}>No Maps API key — map unavailable.</div>;
  if (error) return <div className={styles.noKey}>Map could not load.</div>;

  return (
    <div className={styles.wrapper} style={{ height }}>
      {!mapReady && <div className={styles.loading}>Loading map…</div>}
      <div ref={containerRef} className={styles.map} />
    </div>
  );
}
