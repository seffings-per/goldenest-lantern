import { useState } from 'react';
import { hoursForDay } from '../../lib/hours';
import styles from './SlotLine.module.css';

const ICON = { ok: '🕐', plain: '🕐', warn: '⚠️', bad: '⛔' };

// Under each stop: that day's opening hours (with a warning if the stop clashes) and a one-line note.
export default function SlotLine({ slot, place, date, readOnly, onNote }) {
  const info = hoursForDay(place?.hours, date, slot.time);
  const [note, setNote] = useState(slot.notes || '');
  const commit = () => { if (note !== (slot.notes || '')) onNote(note.trim()); };

  return (
    <div className={styles.wrap}>
      {info && (
        <p className={`${styles.hours} ${info.level === 'bad' ? styles.bad : info.level === 'warn' ? styles.warn : ''}`}>
          {ICON[info.level]} {info.text}
        </p>
      )}
      {readOnly ? (
        <p className={styles.noteText}>{slot.notes || <span className={styles.blank} />}</p>
      ) : (
        <input className={styles.note} value={note} maxLength={160} placeholder="Add a note…"
          aria-label="Note for this stop" onChange={e => setNote(e.target.value)} onBlur={commit}
          onKeyDown={e => e.key === 'Enter' && e.target.blur()} />
      )}
    </div>
  );
}
