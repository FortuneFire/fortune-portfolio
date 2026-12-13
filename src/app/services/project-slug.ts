export const PROJECT_SLUG_IN_USE_MESSAGE =
  'This slug is already in use. Please choose another slug.';
export const PROJECT_SLUG_CHECK_FAILED_MESSAGE =
  'Could not verify slug availability. Please try again.';

export function normalizeProjectSlug(value: string): string {
  return value
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[\s._~:/\\?#[\]@!$&'()*+,;=%-]+/g, '-')
    .replace(/[^a-z0-9-]/g, '')
    .replace(/^-+|-+$/g, '');
}
