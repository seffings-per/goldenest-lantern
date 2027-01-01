// Finds one Google photo for a place that has just been opened. Google bills each
// photo that loads, and its links expire and mustn't be saved, so only the place's
// Google ID is kept. Searching for an ID alone, and asking a known ID for its list
// of photos, are both free. `Place` is passed in so the tests can use a stand-in.
// Returns { googlePlaceId, url }, or null if Google doesn't know the place.
export async function lookUpPhoto(Place, { googlePlaceId, textQuery }) {
  const photoOf = async (id) => {
    const place = new Place({ id });
    await place.fetchFields({ fields: ['photos'] });
    return { googlePlaceId: id, url: place.photos?.[0]?.getURI({ maxWidth: 600 }) || null };
  };

  if (googlePlaceId) {
    try {
      return await photoOf(googlePlaceId);
    } catch {
      // IDs can be retired, so look it up again below
    }
  }
  const { places } = await Place.searchByText({ textQuery, fields: ['id'], maxResultCount: 1 });
  return places?.[0] ? photoOf(places[0].id) : null;
}
