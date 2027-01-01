import { CATEGORIES, STATUS_META, RATED_STATUSES, VIBE_OPTIONS } from '../../lib/constants';
import styles from './PlaceCard.module.css';

export default function PlaceCard({ place, onClick }) {
  const status = STATUS_META[place.status || 'want_to_try'] || STATUS_META.want_to_try;
  const cats = CATEGORIES.filter(c => (place.categories || []).includes(c.id));
  const vibe = VIBE_OPTIONS.find(v => v.id === place.vibe);
  const lastVisit = place.visitHistory?.at(-1);
  const photo = place.photoUrl;   // never Google's: it bills for every photo in the list

  return (
    <article
      className={styles.card}
      onClick={onClick}
      style={{ '--status-color': status.color }}
      role="button"
      tabIndex={0}
      onKeyDown={e => e.key === 'Enter' && onClick?.()}
    >
      {/* Thumbnail */}
      <div className={styles.thumb}>
        {photo
          ? <img src={photo} alt="" className={styles.thumbImg} />
          : <span className={styles.thumbPlaceholder}>📍</span>
        }
      </div>

      {/* Content */}
      <div className={styles.content}>
        <div className={styles.topBar}>
          <span className={styles.cornerGlyph}>✦</span>
          <span className={styles.topLine} />
          <span className={styles.cornerGlyph}>✦</span>
        </div>

        <div className={styles.statusBadge}>
          {place.status === 'want_to_try' ? (
            <>
              <span className={styles.statusIcon}>🔖</span>
              <span className={styles.statusLabel}>Want to Try</span>
            </>
          ) : (
            <>
              <span className={styles.starRow}>
                {RATED_STATUSES.map((key, i) => (
                  <span key={key} className={styles.star} style={{ color: status.color }}>
                    {(i + 1) <= (status.stars ?? 0) ? '★' : '☆'}
                  </span>
                ))}
              </span>
              <span className={styles.statusLabel}>{status.label}</span>
            </>
          )}
        </div>

        <h3 className={styles.name}>{place.name}</h3>

        {place.neighborhood && (
          <p className={styles.neighborhood}>
            <span className={styles.neighborhoodDot}>◆</span>
            {place.neighborhood}
          </p>
        )}

        {(vibe || cats.length > 0) && (
          <div className={styles.cats}>
            {vibe && <span className={styles.catIcon} title={vibe.label}>{vibe.icon}</span>}
            {cats.slice(0, 5).map(c => (
              <span key={c.id} className={styles.catIcon} title={c.label}>{c.icon}</span>
            ))}
            {cats.length > 5 && (
              <span className={styles.catMore}>+{cats.length - 5}</span>
            )}
          </div>
        )}

        {place.notes && (
          <p className={styles.notes}>{place.notes}</p>
        )}

        {place.recommendedBy && (
          <p className={styles.rec}>
            <span className={styles.recIcon}>👁️</span>
            via {place.recommendedBy}
          </p>
        )}

        {lastVisit && (
          <p className={styles.lastVisit}>
            Last visited: {lastVisit.tripLabel || lastVisit.date}
          </p>
        )}

        <div className={styles.bottomBar}>
          <span className={styles.cornerGlyph}>✦</span>
          <span className={styles.bottomDiamond}>◆</span>
          <span className={styles.cornerGlyph}>✦</span>
        </div>
      </div>
    </article>
  );
}
