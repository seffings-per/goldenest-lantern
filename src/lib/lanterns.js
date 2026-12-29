import {
  arrayUnion, collection, doc, getDoc, runTransaction, serverTimestamp, writeBatch,
} from 'firebase/firestore';

// Creating, joining and re-coding a Lantern (workspace).
// A code only works through invites/{CODE} → { workspaceId }; firestore.rules
// checks it against the Lantern's current inviteCode. `db` is passed in so the
// tests can run these against a local database.

// Lanterns without this were made when codes were visible to any account.
const CODE_VERSION = 2;

const CODE_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
const CODE_SHAPE = /^[A-Z0-9]{6}$/;

export function genCode() {
  const random = crypto.getRandomValues(new Uint32Array(6));
  return Array.from(random, n => CODE_CHARS[n % CODE_CHARS.length]).join('');
}

// Remember the Lantern on the user's own profile
function addToProfile(batch, db, uid, wsId) {
  batch.set(doc(db, 'userProfiles', uid), {
    workspaceIds: arrayUnion(wsId),
    joinedAt:     serverTimestamp(),
  }, { merge: true });
}

// Create a Lantern and return its id
export async function createLantern(db, uid, displayName) {
  const wsRef = doc(collection(db, 'workspaces')); // auto-id
  const inviteCode = genCode();
  const batch = writeBatch(db);
  batch.set(wsRef, {
    createdBy:   uid,
    members:     [uid],
    memberNames: { [uid]: displayName || 'You' },
    inviteCode,
    codeVersion: CODE_VERSION,
    createdAt:   serverTimestamp(),
  });
  batch.set(doc(db, 'invites', inviteCode), { workspaceId: wsRef.id });
  addToProfile(batch, db, uid, wsRef.id);
  await batch.commit();
  return wsRef.id;
}

// Join with an invite code and return the Lantern's id
export async function joinLantern(db, uid, displayName, inviteCode) {
  const code   = inviteCode.trim().toUpperCase();
  const invite = CODE_SHAPE.test(code) ? await getDoc(doc(db, 'invites', code)) : null;
  if (!invite?.exists()) throw new Error('Invalid invite code. Check with your lantern partner.');

  const { workspaceId } = invite.data();
  const wsRef = doc(db, 'workspaces', workspaceId);
  const batch = writeBatch(db);
  batch.set(doc(wsRef, 'joins', uid), { code });
  // The Lantern can't be read before joining, so add to it without looking
  batch.update(wsRef, {
    members: arrayUnion(uid),
    [`memberNames.${uid}`]: displayName || 'Partner',
  });
  addToProfile(batch, db, uid, workspaceId);
  try {
    await batch.commit();
  } catch (e) {
    if (e.code !== 'permission-denied') throw e;
    throw new Error('Could not join. This lantern may be full (10 members maximum).', { cause: e });
  }
  return workspaceId;
}

// Give a Lantern a new code and return it; the old code stops working.
// onlyIfOld: keep the code if it has already been renewed.
export async function replaceCode(db, wsId, { onlyIfOld = false } = {}) {
  const wsRef = doc(db, 'workspaces', wsId);
  return runTransaction(db, async (tx) => {
    const lantern = (await tx.get(wsRef)).data();
    if (onlyIfOld && lantern.codeVersion === CODE_VERSION) return lantern.inviteCode;

    const oldInvite = lantern.inviteCode ? await tx.get(doc(db, 'invites', lantern.inviteCode)) : null;
    const inviteCode = genCode();
    // An old code may have been claimed by another Lantern; leave theirs alone
    if (oldInvite?.data()?.workspaceId === wsId) tx.delete(oldInvite.ref);
    tx.set(doc(db, 'invites', inviteCode), { workspaceId: wsId });
    tx.update(wsRef, { inviteCode, codeVersion: CODE_VERSION });
    return inviteCode;
  });
}
