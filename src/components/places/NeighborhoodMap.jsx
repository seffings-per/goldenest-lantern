import styles from './NeighborhoodMap.module.css';

// Simplified SVG shapes for NOLA neighborhoods.
// ViewBox: 0 0 400 320  (west→east, north→south)
// Rough geographic layout based on actual NOLA geography.
const HOODS = [
  {
    id: 'Mid-City',
    label: 'Mid-City',
    path: 'M 110,60 L 200,60 L 200,115 L 155,115 L 130,130 L 100,120 Z',
    labelX: 147, labelY: 93,
  },
  {
    id: 'Treme',
    label: 'Treme',
    path: 'M 200,60 L 232,60 L 232,100 L 200,115 Z',
    labelX: 216, labelY: 88,
  },
  {
    id: 'French Quarter',
    label: 'French Quarter',
    path: 'M 232,60 L 268,60 L 275,100 L 232,100 Z',
    labelX: 252, labelY: 82,
  },
  {
    id: 'Central Business District (CBD)',
    label: 'CBD',
    path: 'M 185,115 L 220,104 L 232,100 L 240,122 L 222,132 L 205,140 L 188,138 Z',
    labelX: 211, labelY: 122,
  },
  {
    id: 'Warehouse District',
    label: 'Warehouse',
    path: 'M 205,140 L 222,132 L 240,122 L 245,142 L 218,155 L 205,150 Z',
    labelX: 222, labelY: 143,
  },
  {
    id: 'Frenchmen Street',
    label: 'Frenchmen St',
    path: 'M 275,100 L 298,95 L 302,118 L 275,122 Z',
    labelX: 288, labelY: 110,
  },
  {
    id: 'Marigny',
    label: 'Marigny',
    path: 'M 245,130 L 275,122 L 302,118 L 308,148 L 260,155 L 245,148 Z',
    labelX: 277, labelY: 140,
  },
  {
    id: '7th Ward',
    label: '7th Ward',
    path: 'M 298,95 L 340,88 L 345,112 L 302,118 Z',
    labelX: 322, labelY: 107,
  },
  {
    id: 'Bywater',
    label: 'Bywater',
    path: 'M 302,118 L 340,112 L 350,155 L 308,148 Z',
    labelX: 327, labelY: 138,
  },
  {
    id: 'Bayou St. John',
    label: 'Bayou St. John',
    path: 'M 200,115 L 232,100 L 232,60 L 240,30 L 215,25 L 185,60 L 185,115 Z',
    labelX: 214, labelY: 55,
  },
  {
    id: 'Garden District',
    label: 'Garden District',
    path: 'M 130,148 L 185,138 L 188,170 L 155,178 L 125,168 Z',
    labelX: 157, labelY: 160,
  },
  {
    id: 'Irish Channel',
    label: 'Irish Channel',
    path: 'M 185,138 L 210,148 L 215,175 L 188,170 Z',
    labelX: 200, labelY: 159,
  },
  {
    id: 'Uptown',
    label: 'Uptown',
    path: 'M 60,148 L 130,148 L 125,168 L 115,200 L 70,195 L 55,175 Z',
    labelX: 92, labelY: 175,
  },
  {
    id: 'Algiers',
    label: 'Algiers',
    path: 'M 150,252 L 335,252 L 338,290 L 148,290 Z',
    labelX: 245, labelY: 276,
  },
];

export default function NeighborhoodMap({ selected, onToggle, placeCounts }) {
  return (
    <div className={styles.wrap}>
      <svg
        viewBox="0 0 400 305"
        className={styles.svg}
        aria-label="NOLA neighborhood map"
      >
        {/* Mississippi River — band between city and Algiers */}
        <path
          d="M 50,195 Q 180,215 310,205 Q 360,202 380,208 L 380,245 Q 360,240 310,242 Q 180,250 50,235 Z"
          className={styles.river}
        />
        <text x="210" y="228" className={styles.riverLabel}>Mississippi River</text>

        {HOODS.map(h => {
          const isActive = selected.includes(h.id);
          const count = placeCounts?.[h.id] || 0;
          return (
            <g key={h.id} onClick={() => onToggle(h.id)} className={styles.hoodGroup}>
              <path
                d={h.path}
                className={`${styles.hood} ${isActive ? styles.hoodActive : ''}`}
              />
              <text x={h.labelX} y={h.labelY} className={`${styles.hoodLabel} ${isActive ? styles.hoodLabelActive : ''}`}>
                {h.label}
              </text>
              {count > 0 && (
                <text x={h.labelX} y={h.labelY + 10} className={`${styles.hoodCount} ${isActive ? styles.hoodCountActive : ''}`}>
                  {count}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      {selected.length > 0 && (
        <button className={styles.clearBtn} onClick={() => selected.forEach(s => onToggle(s))}>
          Clear map filter
        </button>
      )}
    </div>
  );
}
