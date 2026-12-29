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

export default function AppShell({ children }) {
  const { user, logout } = useAuth();
  const { workspaceInfo, workspaces, onJoin, onNewCode, onShowPicker } = useWorkspace();
  const location = useLocation();
  const [showCode,      setShowCode]      = useState(false);
  const [showProfile,   setShowProfile]   = useState(false);
  const [copied,        setCopied]        = useState(false);
  const [copiedUrl,     setCopiedUrl]     = useState(false);
  const [joiningCode,   setJoiningCode]   = useState('');
  const [joinError,     setJoinError]     = useState('');
  const [joining,       setJoining]       = useState(false);
  const [renewing,      setRenewing]      = useState(false);
  const [renewError,    setRenewError]    = useState('');
  const [installPrompt, setInstallPrompt] = useState(null);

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

  const makeNewCode = async () => {
    if (!window.confirm('Make a new invite code? The old one will stop working. Everyone already here stays.')) return;
    setRenewError('');
    setRenewing(true);
    try {
      await onNewCode();
    } catch (e) {
      console.error('Could not make a new invite code', e);
      setRenewError('Could not make a new code. Please try again.');
    } finally {
      setRenewing(false);
    }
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

                    <button className={styles.newCodeBtn} onClick={makeNewCode} disabled={renewing}>
                      {renewing ? '↻ Making a new code…' : '↻ New code'}
                    </button>
                    {renewError && <p className={styles.joinOtherError}>{renewError}</p>}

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

    </div>
  );
}
