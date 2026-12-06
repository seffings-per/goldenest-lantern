import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useWorkspace } from '../../context/WorkspaceContext';
import { copyTripToWorkspace } from '../../lib/db';
import styles from './CopyTripDialog.module.css';

// Pick another Lantern and put a copy of this trip there.
export default function CopyTripDialog({ trip, onClose }) {
  const { user } = useAuth();
  const { workspaceId, workspaces, onSwitch } = useWorkspace();
  const navigate = useNavigate();
  const [busyId, setBusyId] = useState(null);
  const [done,   setDone]   = useState(null);   // { wsId, tripId, code }
  const [error,  setError]  = useState('');

  const others = workspaces.filter(w => w.id !== workspaceId);

  const names = (ws) => Object.entries(ws.memberNames || {})
    .map(([uid, name]) => uid === user?.uid ? 'you' : name)
    .join(', ');

  const copyTo = async (ws) => {
    setBusyId(ws.id);
    setError('');
    try {
      const ref = await copyTripToWorkspace(trip, ws.id);
      setDone({ wsId: ws.id, tripId: ref.id, code: ws.inviteCode });
    } catch (err) {
      console.error('Copy trip failed', err);
      setError('Could not copy the trip — please try again.');
    } finally {
      setBusyId(null);
    }
  };

  const openCopy = () => {
    onSwitch(done.wsId);
    navigate(`/trips/${done.tripId}/summary`);
    onClose();
  };

  return (
    <div className={styles.overlay} onClick={onClose}>
      <div className={styles.dialog} role="dialog" aria-label="Copy trip to another Lantern"
        onClick={e => e.stopPropagation()}>
        <div className={styles.head}>
          <span className={styles.title}>Copy to another Lantern</span>
          <button type="button" className={styles.close} onClick={onClose} aria-label="Close">✕</button>
        </div>

        {done ? (
          <div className={styles.body}>
            <p className={styles.doneMsg}>✦ “{trip.label}” is now in Lantern {done.code}.</p>
            <div className={styles.actions}>
              <button type="button" className="btn btn-gold" onClick={openCopy}>Open it there</button>
              <button type="button" className="btn btn-outline" onClick={onClose}>Stay here</button>
            </div>
          </div>
        ) : (
          <div className={styles.body}>
            <p className={styles.hint}>
              Copies the dates, stays, day plans and notes. Places keep that Lantern’s own ratings.
            </p>
            {others.length === 0 ? (
              <p className={styles.hint}>You’re only in this Lantern. Join or create another to copy trips to it.</p>
            ) : (
              <div className={styles.list}>
                {others.map(ws => (
                  <button key={ws.id} type="button" className={styles.lantern}
                    disabled={!!busyId} onClick={() => copyTo(ws)}>
                    <span className={styles.code}>{ws.inviteCode}</span>
                    <span className={styles.members}>{names(ws)}</span>
                    <span className={styles.go}>{busyId === ws.id ? 'Copying…' : 'Copy →'}</span>
                  </button>
                ))}
              </div>
            )}
            {error && <p className={styles.error}>{error}</p>}
          </div>
        )}
      </div>
    </div>
  );
}
