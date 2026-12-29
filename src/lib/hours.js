import { parseTime } from './itinerary';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const clean = (s) => s.replace(/[\u202f\u2009\u00a0]/g, ' ').replace(/[–—]/g, '-').replace(/\s+/g, ' ').trim();

const toMin = (h, m, mer) => (Number(h) % 12) + (/pm/i.test(mer) ? 12 : 0) + (m ? Number(m) / 60 : 0);

// "11:00 AM - 9:00 PM" -> [660, 1260]; past-midnight closes come back above 1440
function parseRange(str) {
  const m = clean(str).match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s*-\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)/i);
  if (!m) return null;
  const close = toMin(m[4], m[5], m[6]) * 60;
  let open = toMin(m[1], m[2], m[3] || m[6]) * 60;
  if (!m[3] && open >= close) open = toMin(m[1], m[2], /pm/i.test(m[6]) ? 'am' : 'pm') * 60;
  return [Math.round(open), Math.round(close <= open ? close + 1440 : close)];
}

// Hours for one trip day, with a warning when the stop's time falls outside them.
// Returns { text, level: 'ok' | 'warn' | 'bad' | 'plain' } or null when there is nothing to show.
export function hoursForDay(hours, dateISO, timeStr) {
  if (!hours || !dateISO) return null;
  const lines = hours.split('\n').map(clean).filter(Boolean);
  const byDay = lines.map(l => l.match(/^(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\s*:\s*(.*)$/i)).filter(Boolean);
  if (byDay.length === 0) return { text: lines[0].slice(0, 70), level: 'plain' };

  const dayName = DAYS[new Date(dateISO + 'T12:00:00').getDay()];
  const hit = byDay.find(m => m[1].toLowerCase() === dayName.toLowerCase());
  if (!hit) return null;
  const value = hit[2];

  if (/closed/i.test(value) && !/\d/.test(value)) return { text: `Closed ${dayName}s`, level: 'bad' };
  const ranges = /24 hours/i.test(value) ? [[0, 1440]] : value.split(',').map(parseRange).filter(Boolean);
  if (ranges.length === 0) return { text: value, level: 'plain' };

  const t = timeStr ? parseTime(timeStr) : Infinity;
  if (Number.isFinite(t)) {
    const inside = ranges.some(([o, c]) => (t >= o && t <= c) || (c > 1440 && t + 1440 <= c));
    if (!inside) return { text: `Not open at your ${timeStr} stop (${value})`, level: 'warn' };
  }
  return { text: /24 hours/i.test(value) ? 'Open 24 hours' : `Open ${value}`, level: 'ok' };
}
