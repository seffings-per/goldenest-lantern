import { Loader } from '@googlemaps/js-api-loader';

let loader;
let placesLib    = null;
let mapsLib      = null;
let markerLib    = null;
let geocodingLib = null;
let coreLib      = null;

function getLoader() {
  if (!loader) {
    loader = new Loader({
      apiKey: import.meta.env.VITE_GOOGLE_MAPS_KEY || '',
      version: 'weekly',
    });
  }
  return loader;
}

export async function loadPlacesLib() {
  if (placesLib) return placesLib;
  placesLib = await getLoader().importLibrary('places');
  return placesLib;
}

export async function loadCoreLib() {
  if (coreLib) return coreLib;
  coreLib = await getLoader().importLibrary('core');
  return coreLib;
}

export async function loadMapsLib() {
  if (mapsLib) return mapsLib;
  mapsLib = await getLoader().importLibrary('maps');
  return mapsLib;
}

export async function loadMarkerLib() {
  if (markerLib) return markerLib;
  markerLib = await getLoader().importLibrary('marker');
  return markerLib;
}

export async function geocodeAddress(address) {
  if (!address) return null;
  try {
    if (!geocodingLib) geocodingLib = await getLoader().importLibrary('geocoding');
    const { Geocoder } = geocodingLib;
    const geocoder = new Geocoder();
    const result = await geocoder.geocode({ address: `${address}, New Orleans, LA` });
    if (result.results?.[0]) {
      const loc = result.results[0].geometry.location;
      return { lat: loc.lat(), lng: loc.lng() };
    }
  } catch {}
  return null;
}

export async function fetchGooglePlacePhoto(name, address) {
  if (!MAPS_KEY_SET) return null;
  try {
    const { Place } = await loadPlacesLib();
    const { places } = await Place.searchByText({
      textQuery: `${name}${address ? ' ' + address : ''} New Orleans LA`,
      fields: ['photos'],
      maxResultCount: 1,
    });
    if (places?.[0]?.photos?.length) {
      return places[0].photos[0].getURI({ maxWidth: 600 });
    }
  } catch {}
  return null;
}

export const MAPS_KEY_SET = !!import.meta.env.VITE_GOOGLE_MAPS_KEY;
