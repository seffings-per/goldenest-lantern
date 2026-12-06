import { useEffect, useRef, useState } from 'react';
import { loadCoreLib, loadMapsLib, geocodeAddress, MAPS_KEY_SET } from '../../lib/googlePlaces';
import styles from './SummaryMap.module.css';

const NOLA = { lat: 29.9511, lng: -90.0715 };
const ICONS = { morning: '☀️', afternoon: '🌤', evening: '🌙' };

// A pared-back map: no businesses, transit or minor labels — just main roads,
// water and parks, so the day's own spots stand out.
const BASIC_STYLE = [
  { elementType: 'geometry', stylers: [{ color: '#f3efe6' }] },
  { elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#6b6457' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#f3efe6' }] },
  { featureType: 'poi', stylers: [{ visibility: 'off' }] },
  { featureType: 'poi.park', elementType: 'geometry', stylers: [{ visibility: 'on' }, { color: '#dfe8d0' }] },
  { featureType: 'transit', stylers: [{ visibility: 'off' }] },
  { featureType: 'administrative.land_parcel', stylers: [{ visibility: 'off' }] },
  { featureType: 'administrative.neighborhood', elementType: 'labels.text.fill', stylers: [{ color: '#9a8f7a' }] },
  { featureType: 'road.local', stylers: [{ visibility: 'simplified' }, { color: '#ffffff' }] },
  { featureType: 'road.local', elementType: 'labels', stylers: [{ visibility: 'off' }] },
  { featureType: 'road.arterial', elementType: 'geometry', stylers: [{ color: '#ffffff' }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#e8d9a8' }] },
  { featureType: 'road.highway', elementType: 'geometry.stroke', stylers: [{ color: '#c9a84c' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#b9d3e3' }] },
  { featureType: 'water', elementType: 'labels.text.fill', stylers: [{ color: '#5b7f95' }] },
];

// pins: [{ name, section, location?, address? }]
export default function SummaryMap({ pins, height = 300 }) {
  const containerRef = useRef(null);
  const mapRef       = useRef(null);
  const overlaysRef  = useRef([]);
  const libsRef      = useRef(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState(null);
  const [missing, setMissing] = useState(0);
  // Only redraw when the pins actually change (not on every parent render)
  const pinsKey = JSON.stringify(pins.map(p => [p.name, p.section, p.location?.lat, p.location?.lng, p.address]));

  useEffect(() => {
    if (!MAPS_KEY_SET) { setError('no-key'); return; }
    let cancelled = false;
    (async () => {
      try {
        const core = await loadCoreLib();
        const maps = await loadMapsLib();
        if (cancelled) return;
        libsRef.current = { core, maps };
        mapRef.current = new maps.Map(containerRef.current, {
          center: NOLA, zoom: 14,
          styles: BASIC_STYLE,
          disableDefaultUI: true, zoomControl: true,
          clickableIcons: false, gestureHandling: 'cooperative',
        });
        setReady(true);
      } catch (e) {
        if (!cancelled) setError(e?.message || 'load-failed');
      }
    })();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    (async () => {
      // Resolve coordinates (geocode by address when a place has none saved)
      const located = [];
      let notFound = 0;
      for (const pin of pins) {
        let loc = pin.location?.lat ? pin.location : null;
        if (!loc && pin.address) loc = await geocodeAddress(pin.address);
        if (loc) located.push({ ...pin, location: loc });
        else notFound++;
      }
      if (cancelled) return;
      setMissing(notFound);
      drawPins(located);
    })();
    return () => { cancelled = true; };
  }, [ready, pinsKey]); // eslint-disable-line react-hooks/exhaustive-deps

  function drawPins(located) {
    const { core, maps } = libsRef.current;
    overlaysRef.current.forEach(o => o.setMap(null));
    overlaysRef.current = [];
    if (!located.length) return;

    const bounds = new core.LatLngBounds();
    const items = located.map(pin => {
      const el = document.createElement('div');
      el.className = `${styles.pin} ${styles[pin.section] || ''}`;
      const icon = document.createElement('span');
      icon.className = styles.pinIcon;
      icon.textContent = ICONS[pin.section] || '📍';
      const name = document.createElement('span');
      name.className = styles.pinName;
      name.textContent = pin.name;
      el.append(icon, name);
      el.title = pin.name;
      const pos = new core.LatLng(pin.location.lat, pin.location.lng);
      bounds.extend(pos);
      return { el, pos };
    });

    // One overlay draws every label so nearby labels can stack instead of overlapping.
    const overlay = new maps.OverlayView();
    overlay.onAdd = function () {
      const pane = this.getPanes().floatPane;
      items.forEach(it => pane.appendChild(it.el));
    };
    overlay.draw = function () {
      const proj = this.getProjection();
      const placed = [];
      const pts = items
        .map(it => ({ it, pt: proj.fromLatLngToDivPixel(it.pos) }))
        .filter(x => x.pt)
        .sort((a, b) => b.pt.y - a.pt.y); // lowest on screen first
      for (const { it, pt } of pts) {
        const w = it.el.offsetWidth || 100;
        const h = it.el.offsetHeight || 24;
        let lift = 0;
        const box = () => ({ l: pt.x - w / 2, r: pt.x + w / 2, t: pt.y - h - 7 - lift, b: pt.y - 7 - lift });
        let r = box();
        let guard = 0;
        while (placed.some(q => r.l < q.r && r.r > q.l && r.t < q.b && r.b > q.t) && guard++ < 8) {
          lift += h + 4;
          r = box();
        }
        placed.push(r);
        it.el.style.left = `${pt.x}px`;
        it.el.style.top  = `${pt.y}px`;
        it.el.style.setProperty('--lift', `${lift}px`);
        it.el.classList.toggle(styles.lifted, lift > 0);
      }
    };
    overlay.onRemove = function () { items.forEach(it => it.el.remove()); };
    overlay.setMap(mapRef.current);
    overlaysRef.current.push(overlay);

    if (located.length > 1) {
      mapRef.current.fitBounds(bounds, { top: 70, right: 70, bottom: 30, left: 70 });
    } else {
      mapRef.current.setCenter(bounds.getCenter());
      mapRef.current.setZoom(15);
    }
  }

  if (!pins.length) return <div className={styles.empty}>No places planned this day</div>;
  if (error === 'no-key') return <div className={styles.empty}>Map unavailable (no Maps key)</div>;
  if (error) return <div className={styles.empty}>Map could not load</div>;

  return (
    <div className={styles.wrap} style={{ height }}>
      {!ready && <div className={styles.loading}>Loading map…</div>}
      <div ref={containerRef} className={styles.map} />
      {missing > 0 && (
        <div className={styles.missing}>{missing} spot{missing > 1 ? 's' : ''} not on map</div>
      )}
    </div>
  );
}
