import { useState, useEffect, useRef } from 'react';
import { CATEGORIES, BEST_FOR, STATUS_META, VIBE_OPTIONS } from '../../lib/constants';
import { uploadPlacePhoto, updatePlace } from '../../lib/db';
import { PHOTO_ACCEPT, PHOTO_FAILED, photoProblem } from '../../lib/photos';
import { findGooglePhoto, MAPS_KEY_SET } from '../../lib/googlePlaces';
import { useWorkspace } from '../../context/WorkspaceContext';
import styles from './PlaceDetail.module.css';

export default function PlaceDetail({ place, onEdit, onDelete, onClose, onPhotoUpdate }) {
  const { workspaceId } = useWorkspace();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [googlePhoto, setGooglePhoto] = useState(null);   // { id, url }, only while this is open
  const [uploading, setUploading] = useState(false);
  const [photoError, setPhotoError] = useState('');
  const fileRef = useRef(null);

  useEffect(() => {
    if (place.photoUrl || !MAPS_KEY_SET) return;
    let closed = false;
    findGooglePhoto(place).then(found => {
      if (closed || !found) return;
      setGooglePhoto({ id: place.id, url: found.url });
      const { googlePlaceId } = found;
      if (!place.canChange || googlePlaceId === place.googlePlaceId) return;
      updatePlace(workspaceId, place.id, { googlePlaceId })
        .catch(err => console.warn('Could not save the Google ID', err));
      onPhotoUpdate?.(place.id, { googlePlaceId });
    });
    return () => { closed = true; };
  }, [place.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const handlePhotoFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';   // so the same photo can be picked again
    if (!file) return;
    const problem = photoProblem(file);
    setPhotoError(problem);
    if (problem) return;
    setUploading(true);
    try {
      const url = await uploadPlacePhoto(place.id, file);
      await updatePlace(workspaceId, place.id, { photoUrl: url });
      onPhotoUpdate?.(place.id, { photoUrl: url });
    } catch (err) {
      console.error('Failed to upload photo', err);
      setPhotoError(PHOTO_FAILED);
    } finally {
      setUploading(false);
    }
  };

  const photo = place.photoUrl || (googlePhoto?.id === place.id ? googlePhoto.url : null);
  const status = STATUS_META[place.status || 'want_to_try'] || STATUS_META.want_to_try;
  const cats = CATEGORIES.filter(c => (place.categories || []).includes(c.id));
  const vibe = VIBE_OPTIONS.find(v => v.id === place.vibe);

  return (
    <div className={styles.overlay} onClick={e => e.target === e.currentTarget && onClose()}>
      <div className={styles.modal}>

        {/* Header */}
        <div className={styles.header} style={{ '--status-color': status.color }}>
          <div className={styles.headerGlow} />
          <div className={styles.headerContent}>
            <div className={styles.statusRow}>
              <span className={styles.statusIcon}>{status.icon}</span>
              <span className={styles.statusLabel}>{status.label}</span>
            </div>
            <h2 className={styles.name}>{place.name}</h2>
            {place.neighborhood && (
              <p className={styles.neighborhood}>◆ {place.neighborhood}</p>
            )}
          </div>
          <button className={styles.closeBtn} onClick={onClose}>✕</button>
        </div>

        {/* Body */}
        <div className={styles.body}>

          {/* Photo: only whoever looks after the place can add or change it */}
          {(photo || place.canChange) && <div className={styles.photoSection}>
            {photo ? (
              <div className={styles.photoWrap}>
                <img src={photo} alt={place.name} className={styles.photo} />
                {place.canChange && <button
                  className={styles.photoChangeBtn}
                  onClick={() => fileRef.current?.click()}
                  disabled={uploading}
                >
                  {uploading ? 'Uploading…' : '📷 Change Photo'}
                </button>}
              </div>
            ) : (
              <button
                className={styles.photoAddBtn}
                onClick={() => fileRef.current?.click()}
                disabled={uploading}
              >
                <span className={styles.photoAddIcon}>📷</span>
                <span>{uploading ? 'Uploading…' : 'Add Photo'}</span>
              </button>
            )}
            <input
              ref={fileRef}
              type="file"
              accept={PHOTO_ACCEPT}
              style={{ display: 'none' }}
              onChange={handlePhotoFile}
            />
            {photoError && <p className={styles.photoError} role="alert">{photoError}</p>}
          </div>}

          {/* Categories */}
          {(vibe || cats.length > 0) && (
            <div className={styles.section}>
              <SectionLabel>Essence</SectionLabel>
              <div className={styles.catList}>
                {vibe && (
                  <span key="vibe" className={`${styles.catChip} ${styles.catChipVibe}`}>
                    {vibe.icon} {vibe.label}
                  </span>
                )}
                {cats.map(c => (
                  <span key={c.id} className={styles.catChip}>
                    {c.icon} {c.label}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Best for */}
          {place.bestFor?.length > 0 && (
            <div className={styles.section}>
              <SectionLabel>Best For</SectionLabel>
              <div className={styles.pillList}>
                {place.bestFor.map(b => (
                  <span key={b} className={styles.pill}>{b}</span>
                ))}
              </div>
            </div>
          )}

          {/* Notes */}
          {place.notes && (
            <div className={styles.section}>
              <SectionLabel>Notes & Vibes</SectionLabel>
              <p className={styles.notes}>{place.notes}</p>
            </div>
          )}

          {/* Who told us */}
          {place.recommendedBy && (
            <div className={styles.section}>
              <SectionLabel>Who Told Us</SectionLabel>
              <div className={styles.recBlock}>
                <span className={styles.recEye}>👁️</span>
                <div>
                  <p className={styles.recBy}>{place.recommendedBy}</p>
                  {place.recommendationContext && (
                    <p className={styles.recContext}>"{place.recommendationContext}"</p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Address / website / hours */}
          {(place.address || place.website || place.hours) && (
            <div className={styles.section}>
              <SectionLabel>Find It</SectionLabel>
              {place.address && <p className={styles.address}>📍 {place.address}</p>}
              {place.website && (
                <a
                  href={place.website}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={styles.website}
                >
                  🔗 {place.website.replace(/^https?:\/\//, '')}
                </a>
              )}
              {place.hours && (
                <div className={styles.hours}>
                  <p className={styles.hoursLabel}>🕐 Hours</p>
                  {place.hours.split('\n').map((line, i) => (
                    <p key={i} className={styles.hourLine}>{line}</p>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Visit history */}
          {place.visitHistory?.length > 0 && (
            <div className={styles.section}>
              <SectionLabel>Visit History</SectionLabel>
              <div className={styles.historyList}>
                {[...place.visitHistory].reverse().map((v, i) => (
                  <div key={i} className={styles.historyItem}>
                    <span className={styles.historyTrip}>{v.tripLabel || v.date}</span>
                    {v.rating && (
                      <span className={styles.historyRating}>
                        {STATUS_META[v.rating]?.icon} {STATUS_META[v.rating]?.label}
                      </span>
                    )}
                    {v.notes && <p className={styles.historyNotes}>{v.notes}</p>}
                  </div>
                ))}
              </div>
            </div>
          )}

        </div>

        {/* Footer actions */}
        {confirmDelete ? (
          <div className={styles.confirmBar}>
            <span className={styles.confirmText}>Remove "{place.name}"?</span>
            <button className="btn btn-danger" onClick={onDelete}>Yes, remove</button>
            <button className="btn btn-ghost" onClick={() => setConfirmDelete(false)}>Cancel</button>
          </div>
        ) : (
          <div className={styles.footer}>
            {onDelete && (
              <button className="btn btn-danger" onClick={() => setConfirmDelete(true)}>
                ✕ Remove
              </button>
            )}
            {onEdit && (
              <button className="btn btn-gold" onClick={onEdit}>
                {place.canChange ? '✦ Edit Place' : '✦ Edit Rating & Notes'}
              </button>
            )}
            {!onEdit && !onDelete && (
              <button className="btn btn-gold" onClick={onClose}>Back to trip</button>
            )}
          </div>
        )}

      </div>
    </div>
  );
}

function SectionLabel({ children }) {
  return (
    <p style={{
      fontFamily: 'var(--font-heading)',
      fontSize: '0.65rem',
      letterSpacing: '0.14em',
      textTransform: 'uppercase',
      color: 'var(--gold)',
      marginBottom: '0.5rem',
    }}>
      {children}
    </p>
  );
}
