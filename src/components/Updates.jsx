import { useState } from 'react';
import styles from './Updates.module.css';

// Newest first. Add a new entry at the top when something changes.
const ANNOUNCEMENTS = [
  {
    date: 'January 1, 2027',
    items: [
      'Photos from Google now show when you open a place, not in lists or on trip pages. Photos you upload still show everywhere.',
    ],
  },
  {
    date: 'December 30, 2026',
    items: [
      'Lanterns are more private: only members can see a Lantern, and joining needs its current invite code.',
      'Every Lantern has a new invite code. Old codes no longer work; everyone already in a Lantern stays in.',
      'New code button: tap the lantern at the top to replace your invite code any time.',
      'Trips can be deleted again: open a trip and tap Delete trip at the bottom.',
      'Places can have photos, and each trip stop shows that day’s opening hours, with a warning if the place is closed at that time.',
      'Only the Lantern that added a place can change its details or photo, or remove it. Everyone can still see it, rate it and add their own notes.',
    ],
  },
  {
    date: 'December 6, 2026',
    items: [
      'Trips open to a one-page view: title, dates and where you’re staying at the top, then each day’s Morning, Afternoon and Evening with a map of that day’s spots beside it (☀️ morning, 🌤 afternoon, 🌙 evening pins). Tap the title or hotels to edit; 🖨 prints or saves a PDF.',
      'Each trip day is split into Morning, Afternoon and Evening. Tap + or “Open” to add a place; tap a place to view it, reorder it with ↑ Up / ↓ Down, move it to another day, or remove it.',
      'Days are labeled by weekday and date (no more Day 1, Day 2), including in the Move to list.',
      'Day notes start as one line and grow to show the whole note.',
      'Closing a place you opened from a trip takes you back to the trip.',
      'Logistics is now Accommodations, and it saves properly. The check-out date fits on phones.',
      'The Journeys shows upcoming trips only; past and completed trips are under Archived trips at the bottom. Trip cards show the year, and trips are labeled correctly by their dates.',
      'The Haunts: tags are now called Essence. Essence, Ratings and Neighborhood filters stay folded until you tap them, with Near Me on the same row.',
      'The Haunts: the map view appears once you pick a neighborhood. The place count is gone.',
      'The Oracle: Read the Cards comes first. Use − / + to pick 1–13 stops, and one Where dropdown with Near Me (within 1 mile) as the default and neighborhoods A–Z. If nothing is nearby, it opens the dropdown for you.',
      'Spirit Board: sun under YES, moon under NO.',
      'What’s New is now Updates, here under the Spirit Board.',
      'Cleaner, simpler font throughout the app, a “Crescent City Guide” sub-heading, and simpler page cards with ✨ on the Oracle.',
      'Brighter app icon: gold lantern, orange flame, blue background.',
    ],
  },
  {
    date: 'September 22, 2026',
    items: [
      'Spirit Board: always open now, no collapse button. Letters, numbers & Goodbye centered inside the text box.',
      'Spirit Board: darker text and a much more visible Send Message button.',
      'Spirit Board: sun ☀ and moon ☽ moved to opposite corners so they no longer cover the title.',
      'Header: "The Goldenest Lantern" is now centered in the top bar. Page name and subtitle removed for a cleaner look.',
      'The Haunts: page reordered — categories → rating filter → search bar → places list.',
      'The Haunts: neighborhood buttons now appear right below the search bar for quick filtering.',
      'The Haunts: "Back to Top" button at the very bottom of the page.',
      'The Haunts: place count no longer says "in the lantern."',
      'Trips: new "Know the Month" planning mode — save places and notes before you have exact dates. When dates are added, unscheduled places can be moved into specific days.',
      'Trips: pencil icon on each day card to jump straight to editing that day.',
      'Trip detail modal is now near-fullscreen.',
      'Logistics & itinerary cards are now lavender.',
      'Accommodation dates and travel times are now hidden behind toggles inside the accommodation card.',
      'Vending Machine Art added as a place category.',
      'Algiers neighborhood fixed on the map — it was appearing inside the river.',
      'Add Place moved inline with the search bar. "Add it to the lantern?" prompt appears when a search returns no results.',
      'Filters are now preserved when you open and close a place detail.',
      'All italic text removed site-wide for easier reading.',
      'Scrollbars are now wider and lavender-colored.',
    ],
  },
];


const LATEST_DATE = ANNOUNCEMENTS[0].date;
const SEEN_KEY = 'gl_whatsNew_seen';

// "Updates" link (with a dot when there's something unread) and its pop-up.
export default function Updates() {
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(() => {
    try { return localStorage.getItem(SEEN_KEY) !== LATEST_DATE; } catch { return false; }
  });

  const show = () => {
    setOpen(true);
    setUnread(false);
    try { localStorage.setItem(SEEN_KEY, LATEST_DATE); } catch {}
  };

  return (
    <>
      <div className={styles.linkRow}>
        <button type="button" className={styles.link} onClick={show}>
          {unread && <span className={styles.dot} aria-label="New" />}
          ✦ Updates
        </button>
      </div>

      {open && (
        <div className={styles.wnOverlay} onClick={() => setOpen(false)}>
          <div className={styles.wnModal} onClick={e => e.stopPropagation()}>
            <div className={styles.wnHeader}>
              <span className={styles.wnTitle}>Updates</span>
              <button className={styles.wnClose} onClick={() => setOpen(false)} aria-label="Close">✕</button>
            </div>
            <div className={styles.wnBody}>
              {ANNOUNCEMENTS.map(ann => (
                <div key={ann.date} className={styles.wnEntry}>
                  <h3 className={styles.wnDate}>{ann.date}</h3>
                  <ul className={styles.wnList}>
                    {ann.items.map((item, i) => (
                      <li key={i} className={styles.wnItem}>{item}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
