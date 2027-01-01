import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import { lookUpPhoto } from '../src/lib/googlePhoto.js';
import { splitPlaceData } from '../src/lib/placeStore.js';

// Google bills every photo that loads, so lists must never show Google's photos.
// These need no database and never contact Google.

const GOOGLE = 'https://places.googleapis.com/v1/places/abc/photos/xyz/media?key=fake';
const UPLOADED = 'https://storage.example/mine.jpg';

let vite;
before(async () => {
  vite = await createServer({
    envDir: 'tests', logLevel: 'error', appType: 'custom',
    server: { middlewareMode: true, hmr: false, ws: false, watch: null }, optimizeDeps: { noDiscovery: true },
    ssr: { noExternal: ['@googlemaps/js-api-loader'] },
  });
});
after(() => vite.close());

const render = async (file, props) =>
  renderToStaticMarkup(createElement((await vite.ssrLoadModule(file)).default, props));

const place = (photos) => ({ id: 'p1', name: 'Test Cafe', status: 'loved', categories: [], ...photos });

const screens = {
  'a place card': (p) => render('/src/components/places/PlaceCard.jsx', { place: p }),
  'a trip page': (p) => render('/src/components/trips/TripPlanner.jsx', {
    trip: {
      startDate: '2027-02-01', endDate: '2027-02-01',
      itinerary: [{ day: 1, date: '2027-02-01', slots: [{ placeId: 'p1', placeName: 'Test Cafe', section: 'morning' }] }],
    },
    places: [p], onChange() {}, onOpenPlace() {}, renderAside: () => null,
  }),
};

for (const [name, show] of Object.entries(screens)) {
  test(`${name} never loads a Google photo, even one saved earlier`, async () => {
    const html = await show(place({ googlePhotoUrl: GOOGLE }));
    assert.match(html, /Test Cafe/);
    assert.doesNotMatch(html, /googleapis/);
  });

  test(`${name} still shows an uploaded photo`, async () => {
    assert.match(await show(place({ photoUrl: UPLOADED, googlePhotoUrl: GOOGLE })), /storage\.example\/mine\.jpg/);
  });
}

// Stands in for Google's Place class and records what it was asked for
function fakeGoogle({ found = 'id-1', photos = 1, gone = [] } = {}) {
  const calls = [];
  class Place {
    constructor({ id }) { this.id = id; }
    async fetchFields({ fields }) {
      calls.push(['details', this.id, fields]);
      if (gone.includes(this.id)) throw new Error('NOT_FOUND');
      this.photos = Array.from({ length: photos }, () => ({ getURI: () => `photo-of-${this.id}` }));
    }
    static async searchByText({ textQuery, fields }) {
      calls.push(['search', textQuery, fields]);
      return { places: found ? [new Place({ id: found })] : [] };
    }
  }
  return { Place, calls };
}

test('a place with a saved Google ID is not searched for again', async () => {
  const { Place, calls } = fakeGoogle();
  assert.deepEqual(await lookUpPhoto(Place, { googlePlaceId: 'saved', textQuery: 'Cafe' }),
    { googlePlaceId: 'saved', url: 'photo-of-saved' });
  assert.deepEqual(calls, [['details', 'saved', ['photos']]]);
});

test('without an ID it searches for the ID only, which Google does not charge for', async () => {
  const { Place, calls } = fakeGoogle();
  assert.deepEqual(await lookUpPhoto(Place, { textQuery: 'Cafe' }), { googlePlaceId: 'id-1', url: 'photo-of-id-1' });
  assert.deepEqual(calls, [['search', 'Cafe', ['id']], ['details', 'id-1', ['photos']]]);
});

test('an ID Google no longer knows is looked up again', async () => {
  const { Place } = fakeGoogle({ found: 'new', gone: ['old'] });
  assert.deepEqual(await lookUpPhoto(Place, { googlePlaceId: 'old', textQuery: 'Cafe' }),
    { googlePlaceId: 'new', url: 'photo-of-new' });
});

test('a place with no photos keeps its ID', async () => {
  const { Place } = fakeGoogle({ photos: 0 });
  assert.deepEqual(await lookUpPhoto(Place, { textQuery: 'Cafe' }), { googlePlaceId: 'id-1', url: null });
});

test('a place Google cannot find has no photo', async () => {
  const { Place } = fakeGoogle({ found: null });
  assert.equal(await lookUpPhoto(Place, { textQuery: 'Nowhere' }), null);
});

test('Google IDs are saved with a place, and photo links are not', () => {
  const { global } = splitPlaceData({ name: 'Cafe', googlePlaceId: 'id-1', googlePhotoUrl: GOOGLE });
  assert.deepEqual(global, { name: 'Cafe', googlePlaceId: 'id-1' });
});
