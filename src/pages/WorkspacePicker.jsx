import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useWorkspace } from '../context/WorkspaceContext';
import LanternIcon from '../components/LanternIcon';
import styles from './WorkspacePicker.module.css';

export default function WorkspacePicker() {
  const { user, logout } = useAuth();
  const { workspaces, onSwitch, onCreate, onJoin, error } = useWorkspace();
  const [mode,    setMode]    = useState(null); // 'create' | 'join'
  const [code,    setCode]    = useState('');
  const [working, setWorking] = useState(false);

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

  const memberLine = (ws) => {
    if (!ws.memberNames) return '';
    const names = Object.entries(ws.memberNames)
      .map(([uid, name]) => uid === user.uid ? `${name} (you)` : name);
    return names.join(' · ');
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
            Welcome back, <strong>{user.displayName?.split(' ')[0]}</strong>.
            <br />
            <span>Choose a lantern to enter.</span>
          </p>
        </div>

        <div className={styles.divider}><span>✦ Your Lanterns ✦</span></div>

        {!mode && (
          <>
            <div className={styles.lanternList}>
              {workspaces.map(ws => (
                <button
                  key={ws.id}
                  className={styles.lanternBtn}
                  onClick={() => onSwitch(ws.id)}
                >
                  <LanternIcon className={styles.lanternBtnIcon} />
                  <div className={styles.lanternBtnInfo}>
                    <span className={styles.lanternBtnMembers}>{memberLine(ws)}</span>
                    <span className={styles.lanternBtnSub}>
                      {ws.members?.length || 1} member{(ws.members?.length || 1) !== 1 ? 's' : ''}
                      {' · '}code: <span className={styles.lanternCode}>{ws.inviteCode}</span>
                    </span>
                  </div>
                  <span className={styles.lanternBtnArrow}>→</span>
                </button>
              ))}
            </div>

            <div className={styles.addDivider}><span>✦ Add Another ✦</span></div>

            <div className={styles.addRow}>
              <button className={styles.addBtn} onClick={() => setMode('create')}>
                ✦ Create New Lantern
              </button>
              <button className={styles.addBtn} onClick={() => setMode('join')}>
                🔮 Join with Code
              </button>
            </div>
          </>
        )}

        {mode === 'create' && (
          <div className={styles.modePanel}>
            <p className={styles.modeDesc}>
              This creates a new lantern. You'll get an invite code to share.
            </p>
            {error && <p className={styles.error}>{error}</p>}
            <div className={styles.btnRow}>
              <button className="btn btn-ghost" onClick={() => setMode(null)} disabled={working}>← Back</button>
              <button className="btn btn-gold" onClick={handleCreate} disabled={working}>
                {working ? '✦ Creating…' : '✦ Light the Lantern'}
              </button>
            </div>
          </div>
        )}

        {mode === 'join' && (
          <div className={styles.modePanel}>
            <p className={styles.modeDesc}>Enter the 6-character invite code.</p>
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
              <button className="btn btn-ghost" onClick={() => setMode(null)} disabled={working}>← Back</button>
              <button className="btn btn-gold" onClick={handleJoin} disabled={working || code.trim().length < 6}>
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
