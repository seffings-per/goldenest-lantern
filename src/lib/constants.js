import { detectNeighborhoodByCoords } from './neighborhoods.js';

export const CATEGORIES = [
  { id: 'art',       label: 'Art & Culture',       icon: '🎨' },
  { id: 'bars',      label: 'Bars & Cocktails',     icon: '🍸' },
  { id: 'brunch',    label: 'Brunch',               icon: '🥂' },
  { id: 'coffee',    label: 'Coffee & Bakeries',    icon: '☕' },
  { id: 'dinner',    label: 'Dinner',               icon: '🕯️' },
  { id: 'drag',      label: 'Drag & Nightlife',     icon: '💫' },
  { id: 'dresscode', label: 'Dress Code',           icon: '👔' },
  { id: 'hotel',     label: 'Hotel / Home Base',    icon: '🏩' },
  { id: 'latenight', label: 'Late Night Eats',      icon: '🌙' },
  { id: 'music',     label: 'Live Music',           icon: '🎶' },
  { id: 'lunch',     label: 'Lunch',                icon: '🥪' },
  { id: 'outdoors',  label: 'Outdoors & Walking',   icon: '🌿' },
  { id: 'shopping',  label: 'Shopping',             icon: '🛍️' },
  { id: 'spiritual', label: 'Spiritual & Mystical', icon: '🔮' },
  { id: 'vending',   label: 'Vending Machine Art',  icon: '🎰' },
];

export const VIBE_OPTIONS = [
  { id: 'dice',     label: 'Dive / Casual', icon: '🎲' },
  { id: 'sparkle',  label: 'Nice Vibes',    icon: '✨' },
  { id: 'diamond',  label: 'Fancy',         icon: '💎' },
];

export const BEST_FOR = [
  'Date Night', 'Just Us', 'Large Group', 'Late Night', 'Quick Stop',
  'Rainy Day', 'Solo', 'Special Occasion', 'Sunday Brunch',
];

export const NEIGHBORHOODS = [
  'Algiers', 'Bayou St. John', 'Bywater', 'Central Business District (CBD)', 'French Quarter',
  'Frenchmen Street', 'Garden District', 'Irish Channel', 'Marigny',
  'Mid-City', 'Treme', '7th Ward', 'Uptown', 'Warehouse District', 'Other',
];

// Infer NOLA neighborhood from coordinates (preferred) or address string (fallback).
// location is optional: { lat, lng }
export function detectNeighborhood(address, location) {
  if (location?.lat && location?.lng) {
    const byCoords = detectNeighborhoodByCoords(location.lat, location.lng);
    if (byCoords) return byCoords;
  }
  const a = address || '';
  const checks = [
    ['French Quarter',  'French Quarter'],
    ['Frenchmen',       'Frenchmen Street'],
    ['Faubourg Marigny','Marigny'],
    ['Marigny',         'Marigny'],
    ['Bywater',         'Bywater'],
    ['Bayou St. John',  'Bayou St. John'],
    ['Bayou Saint John','Bayou St. John'],
    ['Garden District', 'Garden District'],
    ['Irish Channel',   'Irish Channel'],
    ['Mid-City',        'Mid-City'],
    ['Tremé',           'Treme'],
    ['Treme',           'Treme'],
    ['Warehouse',       'Central Business District (CBD)'],
    ['Central Business','Central Business District (CBD)'],
    ['Uptown',          'Uptown'],
    ['Algiers',         'Algiers'],
  ];
  for (const [key, label] of checks) {
    if (a.includes(key)) return label;
  }
  return '';
}

export const PLACE_STATUS = {
  WANT_TO_TRY: 'want_to_try',
  NEVER_AGAIN: 'never_again',
  MEH: 'meh',
  LIKED: 'liked',
  LOVED: 'loved',
  MUST_GO: 'must_go',
};

// stars: 0 = wishlist (not a rating), 1–5 = visit rating
export const STATUS_META = {
  want_to_try: { label: 'Want to Try', icon: '🔖', color: '#6B7FD4', stars: 0 },
  never_again: { label: 'Not For Me', icon: '✗',  color: '#9B2335', stars: 1 },
  meh:         { label: 'Meh',         icon: '〜',  color: '#8B7DA8', stars: 2 },
  liked:       { label: 'Liked',       icon: '♥',  color: '#E8A030', stars: 3 },
  loved:       { label: 'Loved',       icon: '★',  color: '#2A9D8F', stars: 4 },
  must_go:     { label: 'Must Always Go', icon: '⭐', color: '#C9A84C', stars: 5 },
};

// Ordered list for star-rating UI (excludes want_to_try)
export const RATED_STATUSES = ['never_again', 'meh', 'liked', 'loved', 'must_go'];

export const TRIP_VIBES = [
  'Chill & Eat', 'Culture & Art', 'Festival Mode',
  'Full Send Nightlife', 'Mix of Everything', 'Romantic Getaway',
];
