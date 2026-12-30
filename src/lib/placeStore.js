import { collection, doc, getDoc, serverTimestamp, setDoc, updateDoc, writeBatch } from 'firebase/firestore';

// Saving places. Every Lantern sees every place, but only the one that added a
// place (its addedBy) can change or remove it. Places from before addedBy existed
// are looked after by the Lantern named in settings/places. firestore.rules
// checks all of this. `db` is passed in so the tests can use a local database.

// Fields that describe the place itself (shared by every Lantern)
const GLOBAL_FIELDS = ['name', 'address', 'neighborhood', 'website', 'hours', 'location', 'categories', 'vibe', 'photoUrl', 'googlePhotoUrl'];
// Fields that hold one Lantern's opinion of a place
const VIEW_FIELDS   = ['status', 'notes', 'bestFor', 'recommendedBy', 'recommendationContext', 'visitHistory'];

const pick = (data, fields) => Object.fromEntries(Object.entries(data).filter(([k]) => fields.includes(k)));

export const splitPlaceData = (data) => ({ global: pick(data, GLOBAL_FIELDS), view: pick(data, VIEW_FIELDS) });

const viewDoc = (db, wsId, id) => doc(db, 'workspaces', wsId, 'placeViews', id);

// The Lantern that looks after places with no addedBy, or null if that can't be read
export async function getCaretaker(db) {
  try {
    return (await getDoc(doc(db, 'settings', 'places'))).data()?.caretaker || null;
  } catch {
    return null;
  }
}

// Whether to offer editing and removing. With no known caretaker, offer it: the
// database has the final say.
export function canChangePlace(place, wsId, caretaker) {
  const owner = place.addedBy || caretaker;
  return !owner || owner === wsId;
}

export async function createPlace(db, wsId, place) {
  const { global, view } = splitPlaceData(place);
  const placeRef = doc(collection(db, 'places'));
  const times = { createdAt: serverTimestamp(), updatedAt: serverTimestamp() };
  const batch = writeBatch(db);
  batch.set(placeRef, { ...global, addedBy: wsId, ...times });
  batch.set(viewDoc(db, wsId, placeRef.id), { ...view, ...times });
  await batch.commit();
  return placeRef;
}

// opinionOnly: save this Lantern's rating and notes, and leave the shared facts alone
export async function savePlace(db, wsId, id, data, { opinionOnly = false } = {}) {
  const { global, view } = splitPlaceData(data);
  const updates = [];
  if (!opinionOnly && Object.keys(global).length)
    updates.push(updateDoc(doc(db, 'places', id), { ...global, updatedAt: serverTimestamp() }));
  if (Object.keys(view).length)
    updates.push(setDoc(viewDoc(db, wsId, id), { ...view, updatedAt: serverTimestamp() }, { merge: true }));
  return Promise.all(updates);
}

export async function removePlace(db, wsId, id) {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'places', id));
  batch.delete(viewDoc(db, wsId, id));
  return batch.commit();
}
