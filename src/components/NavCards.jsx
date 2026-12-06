import { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import styles from './NavCards.module.css';

const PAGES = [
  { path: '/',       label: 'The Oracle',   icon: '✨', rot: -7 },
  { path: '/trips',  label: 'The Journeys', icon: '🌙', rot: 0  },
  { path: '/places', label: 'The Haunts',   icon: '📍', rot: 7  },
];

export default function NavCards() {
  const navigate = useNavigate();
  const location = useLocation();
  const [hovered, setHovered] = useState(null);

  return (
    <div className={styles.fanWrap}>
      {PAGES.map((page, i) => {
        const isActive = page.path === '/'
          ? location.pathname === '/'
          : location.pathname.startsWith(page.path);
        return (
          <button
            key={page.path}
            className={`${styles.fanCard} ${isActive ? styles.fanCardActive : ''} ${!isActive && hovered === i ? styles.fanCardHovered : ''}`}
            style={{ '--rot': `${page.rot}deg` }}
            onMouseEnter={() => setHovered(i)}
            onMouseLeave={() => setHovered(null)}
            onClick={() => !isActive && navigate(page.path)}
          >
            <div className={styles.fanCardInner}>
              <span className={styles.fanCardIcon}>{page.icon}</span>
              <span className={styles.fanCardTitle}>{page.label}</span>
              {isActive
                ? <span className={styles.fanCardHere}>◆ you are here</span>
                : <span className={styles.fanCardGlyph}>✦</span>
              }
            </div>
          </button>
        );
      })}
    </div>
  );
}
