// CloudFront Lambda@Edge viewer-request handler.
//
// Must be created in us-east-1 and associated with CloudFront via a published
// version ARN (not $LATEST). Target runtime is nodejs22.x, but Lambda@Edge's
// supported runtime list can lag behind regular Lambda — this handler only
// uses plain URL/querystring parsing with no version-specific APIs, so it
// will run unmodified on an older Node runtime if 22.x isn't available; only
// the Terraform `runtime` value would need to change.
import {
  isValidSize,
  isValidFormat,
  isValidFilename,
  buildOriginalPath,
  buildTransformedPath,
} from './shared/image-contract.mjs';

function badRequest(message) {
  return {
    status: '400',
    statusDescription: 'Bad Request',
    headers: {
      'content-type': [{ key: 'Content-Type', value: 'application/json' }],
      'cache-control': [{ key: 'Cache-Control', value: 'no-store' }],
    },
    body: JSON.stringify({ error: message }),
  };
}

export const handler = async (event) => {
  const request = event.Records[0].cf.request;

  let filename;
  try {
    filename = decodeURIComponent(request.uri.replace(/^\/+/, ''));
  } catch {
    return badRequest('Malformed request URI');
  }

  if (!isValidFilename(filename)) {
    return badRequest('Invalid or missing image filename (expected /{name}.jpg or .png)');
  }

  const params = new URLSearchParams(request.querystring || '');
  const size = params.get('size');
  const format = params.get('format');

  // No transform requested at all: serve the original image unmodified.
  if (size === null && format === null) {
    request.uri = buildOriginalPath(filename);
    request.querystring = '';
    return request;
  }

  if (!isValidSize(size)) {
    return badRequest('Invalid or missing "size". Allowed: 200x200, 400x400, 600x600');
  }
  if (!isValidFormat(format)) {
    return badRequest('Invalid or missing "format". Allowed: webp, avif');
  }

  request.uri = buildTransformedPath({ filename, size, format });
  request.querystring = '';

  return request;
};
