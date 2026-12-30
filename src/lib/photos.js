// Which photos can be uploaded. Keep in step with storage.rules.
const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_MB = 15;

// For <input accept>. Naming the types makes iPhones convert their own format to JPEG.
export const PHOTO_ACCEPT = PHOTO_TYPES.join(',');

// Why this file can't be used, or '' if it's fine
export function photoProblem(file) {
  if (!PHOTO_TYPES.includes(file.type)) return 'Please choose a JPG, PNG or WebP photo.';
  if (file.size === 0) return 'That photo is empty. Please choose another.';
  if (file.size > MAX_MB * 1024 * 1024) return `That photo is too big. The limit is ${MAX_MB} MB.`;
  return '';
}

export const PHOTO_FAILED = 'Could not add the photo. Please try again.';
