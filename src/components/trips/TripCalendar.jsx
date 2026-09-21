import { useState, useEffect, useRef } from 'react';
import { getCalendarNotes, saveCalendarNote } from '../../lib/db';
import styles from './TripCalendar.module.css';

const TRIP_COLORS = [
  '#c9a84c', '#7b68ee', '#e07b6a', '#5cb8a0', '#d4a0d4', '#e0a86a', '#6aabe0', '#a0d45c',
];

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function ymd(date) {
  return date.toISOString().split('T')[0];
}

function fmtDayHeading(dateStr) {
  return new Date(dateStr + 'T12:00:00').toLocaleDateString('en-US', {
    weekday: 'long', month: 'long', day: 'numeric', year: 'numeric',
  });
}

export default function TripCalendar({ trips, onTripClick, workspaceId }) {
  const today = new Date();
  const [year,        setYear]        = useState(today.getFullYear());
  const [month,       setMonth]       = useState(today.getMonth());
  const [notes,       setNotes]       = useState({});
  const [selectedDay, setSelectedDay] = useState(null); // YYYY-MM-DD
  const [draftNote,   setDraftNote]   = useState('');
  const [saving,      setSaving]      = useState(false);
  const textareaRef = useRef(null);

  useEffect(() => {
    if (workspaceId) getCalendarNotes(workspaceId).then(setNotes);
  }, [workspaceId]);

  useEffect(() => {
    if (selectedDay && textareaRef.current) textareaRef.current.focus();
  }, [selectedDay]);

  const prevMonth = () => { if (month === 0) { setMonth(11); setYear(y => y - 1); } else setMonth(m => m - 1); };
  const nextMonth = () => { if (month === 11) { setMonth(0); setYear(y => y + 1); } else setMonth(m => m + 1); };
  const goToday   = () => { setYear(today.getFullYear()); setMonth(today.getMonth()); };

  const openDay = (ds) => {
    setSelectedDay(ds);
    setDraftNote(notes[ds] || '');
  };

  const closeDay = () => { setSelectedDay(null); setDraftNote(''); };

  const handleSave = async () => {
    setSaving(true);
    await saveCalendarNote(workspaceId, selectedDay, draftNote);
    setNotes(prev => {
      const next = { ...prev };
      if (draftNote.trim()) next[selectedDay] = draftNote.trim();
      else delete next[selectedDay];
      return next;
    });
    setSaving(false);
    closeDay();
  };

  // Build calendar grid
  const firstDay   = new Date(year, month, 1);
  const lastDay    = new Date(year, month + 1, 0);
  const startPad   = firstDay.getDay();
  const totalCells = Math.ceil((startPad + lastDay.getDate()) / 7) * 7;
  const cells = [];
  for (let i = 0; i < totalCells; i++) {
    const dayNum = i - startPad + 1;
    cells.push(dayNum >= 1 && dayNum <= lastDay.getDate() ? new Date(year, month, dayNum) : null);
  }

  const tripColors = {};
  trips.forEach((t, i) => { tripColors[t.id] = TRIP_COLORS[i % TRIP_COLORS.length]; });

  const tripsOnDay = (date) => {
    const d = ymd(date);
    return trips.filter(t => {
      if (!t.startDate) return false;
      return d >= t.startDate && d <= (t.endDate || t.startDate);
    });
  };

  const todayStr   = ymd(today);
  const monthName  = firstDay.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  const sortedTrips = [...trips].sort((a, b) => (a.startDate || '').localeCompare(b.startDate || ''));

  // Trips on selected day
  const selectedDayTrips = selectedDay ? tripsOnDay(new Date(selectedDay + 'T12:00:00')) : [];

  return (
    <div className={styles.cal}>
      {/* Header */}
      <div className={styles.calHeader}>
        <button className={styles.navBtn} onClick={prevMonth}>‹</button>
        <div className={styles.monthTitle}>
          <span>{monthName}</span>
          <button className={styles.todayBtn} onClick={goToday}>Today</button>
        </div>
        <button className={styles.navBtn} onClick={nextMonth}>›</button>
      </div>

      {/* Day labels */}
      <div className={styles.dayLabels}>
        {DAYS.map(d => <span key={d} className={styles.dayLabel}>{d}</span>)}
      </div>

      {/* Grid */}
      <div className={styles.grid}>
        {cells.map((date, i) => {
          if (!date) return <div key={`empty-${i}`} className={styles.emptyCell} />;
          const ds        = ymd(date);
          const isToday   = ds === todayStr;
          const isSelected = ds === selectedDay;
          const dayTrips  = tripsOnDay(date);
          const visible   = dayTrips.slice(0, 2);
          const overflow  = dayTrips.length - 2;
          const hasNote   = !!notes[ds];

          return (
            <div
              key={ds}
              className={`${styles.cell} ${isToday ? styles.cellToday : ''} ${isSelected ? styles.cellSelected : ''}`}
              onClick={() => openDay(ds)}
            >
              <div className={styles.cellTop}>
                <span className={`${styles.dayNum} ${isToday ? styles.dayNumToday : ''}`}>
                  {date.getDate()}
                </span>
                {hasNote && <span className={styles.noteIndicator} title="Has note">✦</span>}
              </div>
              <div className={styles.tripBars}>
                {visible.map(t => {
                  const isStart = ds === t.startDate;
                  return (
                    <div
                      key={t.id}
                      className={`${styles.tripBar} ${isStart ? styles.tripBarStart : ''}`}
                      style={{ '--trip-color': tripColors[t.id] }}
                    >
                      {isStart ? <span className={styles.tripBarLabel}>{t.label}</span> : null}
                    </div>
                  );
                })}
                {overflow > 0 && <span className={styles.overflow}>+{overflow}</span>}
              </div>
              {notes[ds] && (
                <p className={styles.cellNote}>{notes[ds]}</p>
              )}
            </div>
          );
        })}
      </div>

      {/* Day detail panel */}
      {selectedDay && (
        <div className={styles.dayPanel}>
          <div className={styles.dayPanelHeader}>
            <span className={styles.dayPanelDate}>{fmtDayHeading(selectedDay)}</span>
            <button className={styles.dayPanelClose} onClick={closeDay}>✕</button>
          </div>

          {selectedDayTrips.length > 0 && (
            <div className={styles.dayPanelTrips}>
              {selectedDayTrips.map(t => (
                <button
                  key={t.id}
                  className={styles.dayPanelTrip}
                  style={{ '--trip-color': tripColors[t.id] }}
                  onClick={() => { closeDay(); onTripClick(t); }}
                >
                  <span className={styles.dayPanelTripDot} />
                  {t.label}
                </button>
              ))}
            </div>
          )}

          <div className={styles.noteWrap}>
            <textarea
              ref={textareaRef}
              className={styles.dayNoteInput}
              value={draftNote}
              onChange={e => setDraftNote(e.target.value.slice(0, 120))}
              placeholder="Add a note for this day…"
              rows={3}
              maxLength={120}
            />
            <span className={`${styles.charCount} ${draftNote.length >= 110 ? styles.charCountWarn : ''}`}>
              {draftNote.length}/120
            </span>
          </div>

          <div className={styles.dayPanelActions}>
            <button className="btn btn-ghost" onClick={closeDay}>Cancel</button>
            <button className="btn btn-gold" onClick={handleSave} disabled={saving}>
              {saving ? 'Saving…' : '✦ Save Note'}
            </button>
          </div>
        </div>
      )}

      {/* Legend */}
      {sortedTrips.length > 0 && (
        <div className={styles.legend}>
          {sortedTrips.map(t => (
            <button
              key={t.id}
              className={styles.legendItem}
              style={{ '--trip-color': tripColors[t.id] }}
              onClick={() => onTripClick(t)}
            >
              <span className={styles.legendDot} />
              <span className={styles.legendLabel}>{t.label}</span>
              {t.startDate && (
                <span className={styles.legendDates}>
                  {new Date(t.startDate + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                  {t.endDate && t.endDate !== t.startDate && ` – ${new Date(t.endDate + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`}
                </span>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
