import { useState, useRef, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useWorkspace } from '../context/WorkspaceContext';
import LanternIcon from './LanternIcon';
import styles from './AppShell.module.css';

const NAV_ITEMS = [
  { path: '/',        label: 'Oracle Board', icon: null,  title: 'The Oracle' },
  { path: '/places',  label: 'Places',       icon: '📍',  title: 'The Haunts' },
  { path: '/trips',   label: 'Trips',        icon: '🌙',  title: 'The Journeys' },
];

const ANNOUNCEMENTS = [
  {
    date: 'September 22, 2026',
    items: [
      'Spirit Board: always open now, no collapse button. Letters, numbers & Goodbye centered inside the text box.',
      'Spirit Board: darker text and a much more visible Send Message button.',
      'Spirit Board: sun ☀ and moon ☽ moved to opposite corners so they no longer cover the title.',
      'Header: "The Goldenest Lantern" is now centered in the top bar. Page name and subtitle removed for a cleaner look.',
      'The Haunts: page reordered — categories → rating filter → search bar → places list → neighborhood map.',
      'The Haunts: neighborhood buttons now appear right below the search bar for quick filtering.',
      'The Haunts: "Select via neighborhood map" button jumps you down to the SVG map.',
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

export default function AppShell({ children }) {
  const { user, logout } = useAuth();
  const { workspaceInfo, workspaces, onJoin, onShowPicker } = useWorkspace();
  const location = useLocation();
  const [showCode,      setShowCode]      = useState(false);
  const [showProfile,   setShowProfile]   = useState(false);
  const [copied,        setCopied]        = useState(false);
  const [copiedUrl,     setCopiedUrl]     = useState(false);
  const [joiningCode,   setJoiningCode]   = useState('');
  const [joinError,     setJoinError]     = useState('');
  const [joining,       setJoining]       = useState(false);
  const [installPrompt, setInstallPrompt] = useState(null);
  const [showWhatsNew,  setShowWhatsNew]  = useState(false);

  const seenKey = 'gl_whatsNew_seen';
  const hasUnread = (() => { try { return localStorage.getItem(seenKey) !== LATEST_DATE; } catch { return false; } })();
  const markSeen = () => { try { localStorage.setItem(seenKey, LATEST_DATE); } catch {} };

  const APP_URL = 'https://goldenest-lantern.web.app';
  const isStandalone = window.matchMedia('(display-mode: standalone)').matches
    || window.navigator.standalone === true;
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) && !isStandalone;

  useEffect(() => {
    const handler = (e) => { e.preventDefault(); setInstallPrompt(e); };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const profileRef = useRef(null);
  const codeRef    = useRef(null);

  const closeAll = () => { setShowCode(false); setShowProfile(false); };

  // Close popovers on outside click — avoids z-index stacking context issues
  useEffect(() => {
    if (!showProfile && !showCode) return;
    const handler = (e) => {
      if (profileRef.current && !profileRef.current.contains(e.target)) setShowProfile(false);
      if (codeRef.current    && !codeRef.current.contains(e.target))    setShowCode(false);
    };
    document.addEventListener('mousedown', handler);
    document.addEventListener('touchstart', handler);
    return () => {
      document.removeEventListener('mousedown', handler);
      document.removeEventListener('touchstart', handler);
    };
  }, [showProfile, showCode]);

  const currentPage = NAV_ITEMS.find(n =>
    n.path === '/' ? location.pathname === '/' : location.pathname.startsWith(n.path)
  );

  const copyCode = () => {
    navigator.clipboard.writeText(workspaceInfo?.inviteCode || '');
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const copyUrl = () => {
    navigator.clipboard.writeText(APP_URL);
    setCopiedUrl(true);
    setTimeout(() => setCopiedUrl(false), 2000);
  };

  const handleInstall = async () => {
    if (!installPrompt) return;
    installPrompt.prompt();
    const { outcome } = await installPrompt.userChoice;
    if (outcome === 'accepted') setInstallPrompt(null);
  };

  const shareInvite = async () => {
    const code = workspaceInfo?.inviteCode || '';
    const url  = 'https://goldenest-lantern.web.app';
    const text = `Join me on The Goldenest Lantern — a NOLA trip planner!\n\nDownload the app: ${url}\nThen use invite code: ${code}`;
    if (navigator.share) {
      try { await navigator.share({ title: 'The Goldenest Lantern', text }); } catch {}
    } else {
      navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleJoinOther = async () => {
    setJoinError('');
    if (!joiningCode.trim()) return;
    setJoining(true);
    try {
      await onJoin(joiningCode.trim());
      setJoiningCode('');
      setShowCode(false);
    } catch (e) {
      setJoinError(e.message || 'Invalid code.');
    } finally {
      setJoining(false);
    }
  };

  const memberCount = workspaceInfo?.members?.length || 1;

  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <div className={styles.headerInner}>

          <div className={styles.brand}>
            <LanternIcon className={styles.brandLantern} />
            <div className={styles.brandText}>
              <span className={styles.brandTitle}>The Goldenest Lantern</span>
            </div>
          </div>


          <div className={styles.userArea}>
            {/* What's New link */}
            <button
              className={`${styles.whatsNewLink} ${hasUnread ? styles.whatsNewUnread : ''}`}
              onClick={() => { setShowWhatsNew(true); markSeen(); }}
            >
              {hasUnread && <span className={styles.whatsNewDot} />}
              What's New
            </button>

            {/* Invite code / members badge */}
            {workspaceInfo && (
              <div className={styles.workspaceBadge} ref={codeRef}>
                <button
                  className={styles.membersBtn}
                  onClick={() => { setShowProfile(false); setShowCode(s => !s); }}
                  title="Lantern members & invite code"
                >
                  <LanternIcon className={styles.membersIcon} />
                  <span className={styles.membersCount}>{memberCount}</span>
                </button>

                {showCode && (
                  <div className={styles.codePopover}>
                    <div className={styles.codePopoverArrow} />
                    <p className={styles.codeLabel}>Invite Code</p>
                    <div className={styles.codeRow}>
                      <span className={styles.codeValue}>{workspaceInfo.inviteCode}</span>
                      <button className={styles.copyBtn} onClick={copyCode} title="Copy invite code">
                        {copied ? '✓' : '⧉'}
                      </button>
                    </div>

                    <div className={styles.shareRow}>
                      <button className={styles.shareBtn} onClick={shareInvite}>
                        ↑ Share Invite
                      </button>
                      <button className={styles.copyUrlBtn} onClick={copyUrl}>
                        {copiedUrl ? '✓ Copied!' : '⧉ Copy App Link'}
                      </button>
                    </div>

                    {/* Install prompt — only show when not already installed */}
                    {!isStandalone && (
                      isIOS ? (
                        <p className={styles.installHint}>
                          📲 On iOS: tap <strong>Share</strong> → <strong>Add to Home Screen</strong>
                        </p>
                      ) : installPrompt ? (
                        <button className={styles.installBtn} onClick={handleInstall}>
                          ⬇ Install App
                        </button>
                      ) : null
                    )}

                    {workspaceInfo.memberNames && (
                      <div className={styles.memberList}>
                        {Object.values(workspaceInfo.memberNames).map((name, i) => (
                          <span key={i} className={styles.memberName}>
                            {name === user.displayName ? `${name} (you)` : name}
                          </span>
                        ))}
                      </div>
                    )}

                    {workspaces.length > 1 && (
                      <button className={styles.switchLanternBtn} onClick={() => { closeAll(); onShowPicker(); }}>
                        ⇄ Switch Lantern
                      </button>
                    )}

                    <div className={styles.joinOther}>
                      <p className={styles.joinOtherLabel}>Join a different lantern</p>
                      <div className={styles.joinOtherRow}>
                        <input
                          className={`form-input ${styles.joinOtherInput}`}
                          placeholder="Code"
                          value={joiningCode}
                          onChange={e => { setJoiningCode(e.target.value.toUpperCase()); setJoinError(''); }}
                          onKeyDown={e => e.key === 'Enter' && handleJoinOther()}
                          maxLength={6}
                        />
                        <button className={styles.joinOtherBtn} onClick={handleJoinOther} disabled={joining}>
                          {joining ? '…' : 'Join'}
                        </button>
                      </div>
                      {joinError && <p className={styles.joinOtherError}>{joinError}</p>}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Profile button + popover */}
            <div className={styles.profileBadge} ref={profileRef}>
              <button
                className={styles.avatarBtn}
                onClick={() => { setShowCode(false); setShowProfile(s => !s); }}
                title={user?.displayName}
              >
                {user?.photoURL
                  ? <img src={user.photoURL} alt={user.displayName} className={styles.avatar} />
                  : <span className={styles.avatarFallback}>✦</span>
                }
              </button>

              {showProfile && (
                <div className={styles.profilePopover}>
                  <div className={styles.codePopoverArrow} />
                  {user?.displayName && (
                    <p className={styles.profileName}>{user.displayName}</p>
                  )}
                  {user?.email && (
                    <p className={styles.profileEmail}>{user.email}</p>
                  )}
                  <button
                    className={styles.signOutPopover}
                    onClick={logout}
                  >
                    ✦ Sign Out
                  </button>
                </div>
              )}
            </div>

            <button className={styles.signOutBtn} onClick={logout} title="Sign out">
              ✦ Sign Out
            </button>
          </div>
        </div>
      </header>


      <main className={styles.main}>{children}</main>

      {/* ── What's New modal ── */}
      {showWhatsNew && (
        <div className={styles.wnOverlay} onClick={() => setShowWhatsNew(false)}>
          <div className={styles.wnModal} onClick={e => e.stopPropagation()}>
            <div className={styles.wnHeader}>
              <span className={styles.wnTitle}>What's New</span>
              <button className={styles.wnClose} onClick={() => setShowWhatsNew(false)}>✕</button>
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
    </div>
  );
}
