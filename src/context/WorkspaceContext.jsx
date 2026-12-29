import { createContext, useContext, useEffect, useState } from 'react';
import { useAuth } from './AuthContext';
import {
  getUserWorkspaces, createWorkspace, joinWorkspace, getWorkspaceInfo, replaceInviteCode,
  watchWorkspace,
} from '../lib/db';

const WorkspaceContext = createContext(null);

// A workspace's info, first swapping an invite code from before codes were
// checked for a new one. If that fails, carry on with the code it has.
async function loadWorkspace(wsId) {
  let info;
  try {
    info = await getWorkspaceInfo(wsId);
  } catch (e) {
    if (e.code === 'permission-denied') return null; // no longer a member: skip it
    throw e;
  }
  if (!info || info.codeVersion === 2) return info;
  try {
    return { ...info, inviteCode: await replaceInviteCode(wsId, { onlyIfOld: true }) };
  } catch (e) {
    console.error('Could not renew the invite code', e);
    return info;
  }
}

export function WorkspaceProvider({ children }) {
  const { user } = useAuth();
  const [workspaceId,   setWorkspaceId]   = useState(undefined); // undefined = loading
  const [workspaceInfo, setWorkspaceInfo] = useState(null);
  const [workspaces,    setWorkspaces]    = useState([]);         // all workspaces for this user
  const [error,         setError]         = useState('');

  useEffect(() => {
    if (!user) { setWorkspaceId(null); setWorkspaces([]); setWorkspaceInfo(null); return; }

    getUserWorkspaces(user.uid).then(async (wsIds) => {
      if (wsIds.length === 0) {
        setWorkspaces([]);
        setWorkspaceId(null);
        return;
      }
      const infos = await Promise.all(wsIds.map(loadWorkspace));
      const valid = infos
        .map((info, i) => info ? { ...info, id: wsIds[i] } : null)
        .filter(Boolean);
      setWorkspaces(valid);

      // Restore last selected workspace from localStorage
      const saved  = localStorage.getItem(`lantern_ws_${user.uid}`);
      const target = valid.find(w => w.id === saved) || (valid.length === 1 ? valid[0] : null);
      if (target) {
        setWorkspaceId(target.id);
        setWorkspaceInfo(target);
      } else {
        // Multiple workspaces and no saved choice → show picker
        setWorkspaceId(null);
      }
    });
  }, [user]);

  // Keep members and invite code current while the app is open
  useEffect(() => {
    if (!workspaceId) return;
    return watchWorkspace(workspaceId, (info) => {
      setWorkspaceInfo(info);
      setWorkspaces(prev => prev.map(w => w.id === info.id ? info : w));
    });
  }, [workspaceId]);

  const selectWorkspace = (wsId) => {
    const info = workspaces.find(w => w.id === wsId);
    if (!info) return;
    localStorage.setItem(`lantern_ws_${user.uid}`, wsId);
    setWorkspaceId(wsId);
    setWorkspaceInfo(info);
  };

  const clearSelection = () => {
    if (user) localStorage.removeItem(`lantern_ws_${user.uid}`);
    setWorkspaceId(null);
    setWorkspaceInfo(null);
  };

  const handleCreate = async () => {
    setError('');
    try {
      const wsId = await createWorkspace(user.uid, user.displayName);
      const info = await getWorkspaceInfo(wsId);
      const entry = { ...info, id: wsId };
      setWorkspaces(prev => [...prev, entry]);
      localStorage.setItem(`lantern_ws_${user.uid}`, wsId);
      setWorkspaceId(wsId);
      setWorkspaceInfo(info);
    } catch (e) {
      setError(e.message || 'Could not create workspace.');
    }
  };

  const handleJoin = async (code) => {
    setError('');
    try {
      const wsId = await joinWorkspace(user.uid, user.displayName, code);
      const info = await getWorkspaceInfo(wsId);
      const entry = { ...info, id: wsId };
      setWorkspaces(prev => prev.find(w => w.id === wsId) ? prev : [...prev, entry]);
      localStorage.setItem(`lantern_ws_${user.uid}`, wsId);
      setWorkspaceId(wsId);
      setWorkspaceInfo(info);
    } catch (e) {
      setError(e.message || 'Could not join workspace.');
      throw e; // re-throw so callers can show their own error UI
    }
  };

  // Replace the current workspace's invite code (callers show any error).
  // The new code arrives through watchWorkspace.
  const handleNewCode = () => replaceInviteCode(workspaceId);

  return (
    <WorkspaceContext.Provider value={{
      workspaceId,
      workspaceInfo,
      workspaces,
      error,
      onCreate:       handleCreate,
      onJoin:         handleJoin,
      onNewCode:      handleNewCode,
      onSwitch:       selectWorkspace,
      onShowPicker:   clearSelection,
    }}>
      {children}
    </WorkspaceContext.Provider>
  );
}

export const useWorkspace = () => useContext(WorkspaceContext);
