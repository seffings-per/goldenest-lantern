import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useWorkspace } from '../context/WorkspaceContext';
import LanternIcon from '../components/LanternIcon';
import styles from './WorkspaceSetup.module.css';

export default function WorkspaceSetup() {
  const { user, logout } = useAuth();
  const { onCreate, onJoin, error } = useWorkspace();
  const [mode,       setMode]       = useState(null); // 'create' | 'join'
  const [code,       setCode]       = useState('');
  const [working,    setWorking]    = useState(false);

  const handleCreate = async () => {
    setWorking(true);
    await onCreate();
    setWorking(false);
  };

  const handleJoin = async () => {
    if (!code.trim()) return;
    setWorking(true);
    try {
      await onJoin(code);
    } catch {
      // the message is already in `error`
    } finally {
      setWorking(false);
    }
  };

  return (
    <div className={styles.wrapper}>
      <div className={styles.glow} />

      <div className={styles.card}>
        <div className={styles.ornament}>
          <span className={styles.star}>✦</span>
          <span className={styles.line} />
          <span className={styles.moon}>☽</span>
          <span className={styles.line} />
          <span className={styles.star}>✦</span>
        </div>

        <div className={styles.lantern}><LanternIcon className={styles.lanternIcon} /></div>
        <h1 className={styles.title}>The Goldenest Lantern</h1>

        <div className={styles.greeting}>
          <img src={user.photoURL} alt="" className={styles.avatar} />
          <p className={styles.greetingText}>
            Welcome, <strong>{user.displayName?.split(' ')[0]}</strong>.
            <br />
            <span>Set up your shared lantern to get started.</span>
          </p>
        </div>

        <div className={styles.divider}>
          <span>✦ Your Lantern ✦</span>
        </div>

        {!mode && (
          <div className={styles.choices}>
            <button className={styles.choiceBtn} onClick={() => setMode('create')}>
              <LanternIcon className={styles.choiceIcon} />
              <span className={styles.choiceLabel}>Create a New Lantern</span>
              <span className={styles.choiceSub}>Start fresh — you'll get an invite code to share with anyone you'd like to invite</span>
            </button>
            <button className={styles.choiceBtn} onClick={() => setMode('join')}>
              <span className={styles.choiceIcon}>🔮</span>
              <span className={styles.choiceLabel}>Join an Existing Lantern</span>
              <span className={styles.choiceSub}>Choose this if you have an invite code</span>
            </button>
          </div>
        )}

        {mode === 'create' && (
          <div className={styles.modePanel}>
            <p className={styles.modeDesc}>
              This creates your lantern. Once it's set up, you'll find an invite code on the
              home screen — share it with anyone you'd like to invite.
            </p>
            {error && <p className={styles.error}>{error}</p>}
            <div className={styles.btnRow}>
              <button className="btn btn-ghost" onClick={() => setMode(null)} disabled={working}>
                ← Back
              </button>
              <button className="btn btn-gold" onClick={handleCreate} disabled={working}>
                {working ? '✦ Creating…' : '✦ Light the Lantern'}
              </button>
            </div>
          </div>
        )}

        {mode === 'join' && (
          <div className={styles.modePanel}>
            <p className={styles.modeDesc}>
              Enter the 6-character invite code from an existing lantern.
            </p>
            <input
              className={`form-input ${styles.codeInput}`}
              value={code}
              onChange={e => setCode(e.target.value.toUpperCase())}
              placeholder="e.g. ABC123"
              maxLength={6}
              autoFocus
              onKeyDown={e => e.key === 'Enter' && handleJoin()}
            />
            {error && <p className={styles.error}>{error}</p>}
            <div className={styles.btnRow}>
              <button className="btn btn-ghost" onClick={() => setMode(null)} disabled={working}>
                ← Back
              </button>
              <button className="btn btn-gold" onClick={handleJoin}
                disabled={working || code.trim().length < 6}>
                {working ? '✦ Joining…' : '✦ Enter the Lantern'}
              </button>
            </div>
          </div>
        )}

        <button className={styles.signOut} onClick={logout}>Sign out</button>
      </div>
    </div>
  );
}
