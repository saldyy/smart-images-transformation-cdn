export const ALLOWED_SIZES = ['200x200', '400x400', '600x600'];
export const ALLOWED_FORMATS = ['webp', 'avif'];

export const CONTENT_TYPES = {
  webp: 'image/webp',
  avif: 'image/avif',
};

const SIZE_SET = new Set(ALLOWED_SIZES);
const FORMAT_SET = new Set(ALLOWED_FORMATS);

// Single path segment, safe charset, .jpg/.jpeg/.png only. No slashes, so no
// traversal risk once the value is always prefixed with originals/ or transformed/.
const FILENAME_RE = /^[\w.-]+\.(jpe?g|png)$/i;
const TRANSFORMED_PATH_RE = /^\/transformed\/([^/]+)\/(\d+x\d+)\.([a-z0-9]+)$/i;
const ORIGINAL_PATH_RE = /^\/originals\/([^/]+)$/i;

export function isValidSize(size) {
  return typeof size === 'string' && SIZE_SET.has(size);
}

export function isValidFormat(format) {
  return typeof format === 'string' && FORMAT_SET.has(format);
}

export function isValidFilename(filename) {
  return typeof filename === 'string' && FILENAME_RE.test(filename);
}

export function parseSize(size) {
  const [width, height] = size.split('x').map(Number);
  return { width, height };
}

export function buildOriginalKey(filename) {
  return `originals/${filename}`;
}

export function buildOriginalPath(filename) {
  return `/${buildOriginalKey(filename)}`;
}

export function parseOriginalPath(pathname) {
  const match = ORIGINAL_PATH_RE.exec(pathname);
  if (!match) return null;
  const [, filename] = match;
  return { filename };
}

export function buildTransformedKey({ filename, size, format }) {
  return `transformed/${filename}/${size}.${format}`;
}

export function buildTransformedPath(params) {
  return `/${buildTransformedKey(params)}`;
}

export function parseTransformedPath(pathname) {
  const match = TRANSFORMED_PATH_RE.exec(pathname);
  if (!match) return null;
  const [, filename, size, format] = match;
  return { filename, size, format };
}
