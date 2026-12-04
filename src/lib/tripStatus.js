// Today's date as YYYY-MM-DD in the user's local time zone.
export function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// Where a trip sits in time: 'completed' (logged), 'past', 'current' or 'upcoming'.
export function tripPhase(trip, today = todayISO()) {
  if (trip.status === 'completed') return 'completed';
  const start = trip.startDate;
  const end   = trip.endDate || trip.startDate;
  if (end && end < today) return 'past';
  if (start && start <= today) return 'current';
  return 'upcoming';
}

export const PHASE_LABEL = {
  completed: '⭐ Completed',
  past:      '🗂 Past',
  current:   '✈️ Happening Now',
  upcoming:  '🌙 Upcoming',
};
