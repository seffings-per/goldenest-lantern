import {
  collection, doc, addDoc, updateDoc, deleteDoc,
  getDocs, query, orderBy, serverTimestamp,
  getDoc, setDoc, where, writeBatch, arrayUnion
} from 'firebase/firestore';
import { ref as storageRef, uploadBytes, getDownloadURL } from 'firebase/storage';
import { db, storage } from '../firebase';

// ── Firestore path helpers ────────────────────────────────────────────────────
// All shared data now lives under workspaces/{workspaceId}/...
// User→workspace mapping lives under userProfiles/{uid}
// Places are split: global facts in places/{id}, workspace opinions in
// workspaces/{wsId}/placeViews/{id}

const wsCol = (wsId, col) => collection(db, 'workspaces', wsId, col);
const wsDoc = (wsId, col, id) => doc(db, 'workspaces', wsId, col, id);

// Fields that describe the place itself (shared globally across all workspaces)
const GLOBAL_FIELDS = ['name', 'address', 'neighborhood', 'website', 'hours', 'location', 'categories', 'vibe', 'photoUrl', 'googlePhotoUrl'];
// Fields that represent a workspace's opinion of a place
const VIEW_FIELDS   = ['status', 'notes', 'bestFor', 'recommendedBy', 'recommendationContext', 'visitHistory'];

// ── WORKSPACE MANAGEMENT ─────────────────────────────────────────────────────

// Generate a random 6-char uppercase invite code
function genCode() {
  return Math.random().toString(36).substring(2, 8).toUpperCase();
}

// Look up all workspaces a user belongs to (migrates old single-workspace profiles)
export async function getUserWorkspaces(uid) {
  const ref  = doc(db, 'userProfiles', uid);
  const snap = await getDoc(ref);
  if (!snap.exists()) return [];
  const data = snap.data();
  if (data.workspaceId && !data.workspaceIds) {
    await updateDoc(ref, { workspaceIds: [data.workspaceId] });
    return [data.workspaceId];
  }
  return data.workspaceIds || [];
}

// Legacy single-workspace lookup — kept for any callers not yet updated
export async function getUserWorkspace(uid) {
  const ids = await getUserWorkspaces(uid);
  return ids[0] || null;
}

// Create a new workspace, register the creator, return workspaceId
export async function createWorkspace(uid, displayName) {
  const inviteCode = genCode();
  const wsRef = doc(collection(db, 'workspaces')); // auto-id
  await setDoc(wsRef, {
    createdBy:   uid,
    members:     [uid],
    memberNames: { [uid]: displayName || 'You' },
    inviteCode,
    createdAt:   serverTimestamp(),
  });
  // Register user → workspace mapping
  await setDoc(doc(db, 'userProfiles', uid), {
    workspaceIds: arrayUnion(wsRef.id),
    joinedAt:     serverTimestamp(),
  }, { merge: true });
  return wsRef.id;
}

// Join an existing workspace by invite code
export async function joinWorkspace(uid, displayName, inviteCode) {
  const upper = inviteCode.trim().toUpperCase();
  // Find workspace with this code
  const q    = query(collection(db, 'workspaces'), where('inviteCode', '==', upper));
  const snap = await getDocs(q);
  if (snap.empty) throw new Error('Invalid invite code. Check with your lantern partner.');

  const wsDoc2 = snap.docs[0];
  const wsId   = wsDoc2.id;
  const data   = wsDoc2.data();

  if (data.members.includes(uid)) {
    // Already a member — just ensure userProfile is set
    await setDoc(doc(db, 'userProfiles', uid), {
      workspaceIds: arrayUnion(wsId),
      joinedAt:     serverTimestamp(),
    }, { merge: true });
    return wsId;
  }

  if (data.members.length >= 10) throw new Error('This lantern is full (10 members maximum).');

  // Add user to workspace members
  const updatedNames = { ...(data.memberNames || {}), [uid]: displayName || 'Partner' };
  await updateDoc(doc(db, 'workspaces', wsId), {
    members:     [...data.members, uid],
    memberNames: updatedNames,
  });
  // Register user → workspace mapping
  await setDoc(doc(db, 'userProfiles', uid), {
    workspaceIds: arrayUnion(wsId),
    joinedAt:     serverTimestamp(),
  }, { merge: true });
  return wsId;
}

// Get workspace info (members, invite code)
export async function getWorkspaceInfo(wsId) {
  const snap = await getDoc(doc(db, 'workspaces', wsId));
  if (!snap.exists()) return null;
  return { id: snap.id, ...snap.data() };
}

// ── PLACES ───────────────────────────────────────────────────────────────────

function splitPlaceData(data) {
  const global = {}, view = {};
  for (const [k, v] of Object.entries(data)) {
    if (GLOBAL_FIELDS.includes(k))      global[k] = v;
    else if (VIEW_FIELDS.includes(k))   view[k] = v;
  }
  return { global, view };
}

const VIBE_FROM_CAT = { dive: 'dice', cheap: 'dice', nice: 'sparkle', fancy: 'diamond' };

function mergePlaceDoc(id, globalData, viewData) {
  const merged = { id, ...globalData, ...(viewData || {}) };
  if (!merged.vibe) {
    const cats = merged.categories || [];
    for (const [cat, vibe] of Object.entries(VIBE_FROM_CAT)) {
      if (cats.includes(cat)) { merged.vibe = vibe; break; }
    }
  }
  merged.categories = (merged.categories || []).filter(c => !Object.keys(VIBE_FROM_CAT).includes(c));
  return merged;
}

// All global places merged with this workspace's views.
// Places without a workspace view appear unrated — any workspace can rate them.
// Auto-migrates legacy workspaces/{wsId}/places/ data on first call.
export async function getPlaces(wsId) {
  // Migrate legacy data if present
  const oldSnap = await getDocs(wsCol(wsId, 'places'));
  if (!oldSnap.empty) await _migrateOldPlaces(wsId, oldSnap.docs);

  const [globalSnap, viewSnap] = await Promise.all([
    getDocs(collection(db, 'places')),
    getDocs(wsCol(wsId, 'placeViews')),
  ]);
  const viewMap = {};
  viewSnap.docs.forEach(d => { viewMap[d.id] = d.data(); });
  return globalSnap.docs
    .map(d => mergePlaceDoc(d.id, d.data(), viewMap[d.id]))
    .sort((a, b) => (a.name || '').localeCompare(b.name || ''));
}

// All global places merged with this workspace's views — used by trip pages
// so the itinerary engine and trip slot dropdown see every place anyone has added.
export async function getPlacesWithViews(wsId) {
  const [globalSnap, viewSnap] = await Promise.all([
    getDocs(query(collection(db, 'places'), orderBy('name', 'asc'))),
    getDocs(wsCol(wsId, 'placeViews')),
  ]);
  const viewMap = {};
  viewSnap.docs.forEach(d => { viewMap[d.id] = d.data(); });
  return globalSnap.docs.map(d => mergePlaceDoc(d.id, d.data(), viewMap[d.id]));
}

export async function addPlace(wsId, place) {
  const { global: globalData, view: viewData } = splitPlaceData(place);
  const placeRef = doc(collection(db, 'places'));
  const batch = writeBatch(db);
  batch.set(placeRef, { ...globalData, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
  batch.set(wsDoc(wsId, 'placeViews', placeRef.id), {
    ...viewData,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  await batch.commit();
  return placeRef;
}

export async function updatePlace(wsId, id, data) {
  const { global: globalData, view: viewData } = splitPlaceData(data);
  const updates = [];
  if (Object.keys(globalData).length)
    updates.push(updateDoc(doc(db, 'places', id), { ...globalData, updatedAt: serverTimestamp() }));
  if (Object.keys(viewData).length)
    updates.push(setDoc(wsDoc(wsId, 'placeViews', id), { ...viewData, updatedAt: serverTimestamp() }, { merge: true }));
  return Promise.all(updates);
}

export async function uploadPlacePhoto(placeId, file) {
  const ext = file.type.includes('png') ? 'png' : 'jpg';
  const r = storageRef(storage, `place-photos/${placeId}.${ext}`);
  await uploadBytes(r, file, { contentType: file.type });
  return getDownloadURL(r);
}

export async function deletePlace(wsId, id) {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'places', id));
  batch.delete(wsDoc(wsId, 'placeViews', id));
  return batch.commit();
}

// One-time migration: re-detect neighborhood from coordinates for all global places.
// Places without coordinates are geocoded first using their address.
export async function redetectAllNeighborhoods() {
  const { detectNeighborhoodByCoords } = await import('./neighborhoods.js');
  const { geocodeAddress } = await import('./googlePlaces.js');
  const snap = await getDocs(collection(db, 'places'));
  const batch = writeBatch(db);
  let count = 0;
  for (const d of snap.docs) {
    let { location, address } = d.data();
    if (!location?.lat || !location?.lng) {
      if (!address) continue;
      try { location = await geocodeAddress(address); } catch { continue; }
      if (!location?.lat) continue;
    }
    const hood = detectNeighborhoodByCoords(location.lat, location.lng);
    if (hood) {
      batch.update(d.ref, { location, neighborhood: hood, updatedAt: serverTimestamp() });
      count++;
    }
  }
  if (count > 0) await batch.commit();
  return count;
}

// One-time migration: moves legacy workspaces/{wsId}/places/* into the new
// global places + placeViews structure, then deletes the old documents.
async function _migrateOldPlaces(wsId, oldDocs) {
  const batch = writeBatch(db);
  for (const oldDoc of oldDocs) {
    const data = oldDoc.data();
    const { global: globalData, view: viewData } = splitPlaceData(data);
    const newPlaceRef = doc(db, 'places', oldDoc.id);
    batch.set(newPlaceRef, {
      ...globalData,
      createdAt: data.createdAt || serverTimestamp(),
      updatedAt: data.updatedAt || serverTimestamp(),
    });
    batch.set(wsDoc(wsId, 'placeViews', oldDoc.id), {
      ...viewData,
      createdAt: data.createdAt || serverTimestamp(),
      updatedAt: data.updatedAt || serverTimestamp(),
    });
    batch.delete(oldDoc.ref);
  }
  await batch.commit();
}

// ── PEOPLE ───────────────────────────────────────────────────────────────────

export async function getPeople(wsId) {
  const q = query(wsCol(wsId, 'people'), orderBy('name', 'asc'));
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

export async function addPerson(wsId, person) {
  return addDoc(wsCol(wsId, 'people'), {
    ...person,
    createdAt: serverTimestamp(),
  });
}

export async function updatePerson(wsId, id, data) {
  return updateDoc(wsDoc(wsId, 'people', id), data);
}

export async function deletePerson(wsId, id) {
  return deleteDoc(wsDoc(wsId, 'people', id));
}

// ── FEEDBACK ─────────────────────────────────────────────────────────────────

export async function submitFeedback(uid, displayName, message) {
  return addDoc(collection(db, 'feedback'), {
    message: message.trim(),
    submittedBy: displayName || uid,
    uid,
    submittedAt: serverTimestamp(),
  });
}

// Rename tried_liked → liked in all placeViews for a workspace.
// Safe to run multiple times — only touches docs with the old value.
export async function migrateStatuses(wsId) {
  const snap = await getDocs(wsCol(wsId, 'placeViews'));
  const batch = writeBatch(db);
  let count = 0;
  for (const d of snap.docs) {
    if (d.data().status === 'tried_liked') {
      batch.update(d.ref, { status: 'liked', updatedAt: serverTimestamp() });
      count++;
    }
  }
  if (count > 0) await batch.commit();
  return count;
}

// ── CALENDAR NOTES ───────────────────────────────────────────────────────────

export async function getCalendarNotes(wsId) {
  const snap = await getDoc(wsDoc(wsId, 'calendarNotes', 'index'));
  return snap.exists() ? (snap.data().notes || {}) : {};
}

export async function saveCalendarNote(wsId, date, text) {
  const ref = wsDoc(wsId, 'calendarNotes', 'index');
  if (text.trim()) {
    await setDoc(ref, { notes: { [date]: text.trim() } }, { merge: true });
  } else {
    // Delete the key by rebuilding without it
    const snap = await getDoc(ref);
    const notes = snap.exists() ? { ...(snap.data().notes || {}) } : {};
    delete notes[date];
    await setDoc(ref, { notes }, { merge: false });
  }
}

// ── TRIPS ────────────────────────────────────────────────────────────────────

export async function getTrips(wsId) {
  const q = query(wsCol(wsId, 'trips'), orderBy('startDate', 'desc'));
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

export async function addTrip(wsId, trip) {
  return addDoc(wsCol(wsId, 'trips'), {
    ...trip,
    createdAt: serverTimestamp(),
  });
}

export async function updateTrip(wsId, id, data) {
  return updateDoc(wsDoc(wsId, 'trips', id), {
    ...data,
    updatedAt: serverTimestamp(),
  });
}

// Duplicate a trip into another Lantern (workspace). Places are global, so the
// itinerary's place links work there too; that Lantern's own ratings apply.
export async function copyTripToWorkspace(trip, toWsId) {
  const { id, createdAt, updatedAt, ...data } = trip; // eslint-disable-line no-unused-vars
  return addDoc(wsCol(toWsId, 'trips'), {
    ...data,
    createdAt: serverTimestamp(),
  });
}

export async function deleteTrip(wsId, id) {
  return deleteDoc(wsDoc(wsId, 'trips', id));
}
