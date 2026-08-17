// Regional Lambda invoked via Lambda Function URL, set as the secondary
// origin in a CloudFront origin group. CloudFront fails over to it when the
// primary S3 origin returns 403/404 for either:
//   - /originals/{filename} (no size/format requested, original is missing)
//   - /transformed/{filename}/{size}.{format} (that variant hasn't been
//     generated yet, and needs to be)
//
// Both origins in the CloudFront origin group (see cloudfront.tf) have
// origin_path = "/images", so every incoming path already has that prefix
// prepended by CloudFront — strip it before matching, and prepend it again
// when talking to S3 directly, so this function reads/writes the exact same
// objects (images/originals/..., images/transformed/...) that CloudFront's
// S3 origin looks up.
//
// Function URLs use API Gateway HTTP API payload format 2.0.
import { S3Client, GetObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3';
import sharp from 'sharp';
import {
  isValidSize,
  isValidFormat,
  isValidFilename,
  parseSize,
  parseTransformedPath,
  parseOriginalPath,
  buildOriginalKey,
  buildTransformedKey,
  CONTENT_TYPES,
} from './shared/image-contract.mjs';

const ORIGIN_PATH_PREFIX = '/images';

function stripOriginPathPrefix(pathname) {
  if (pathname === ORIGIN_PATH_PREFIX) return '/';
  if (pathname.startsWith(`${ORIGIN_PATH_PREFIX}/`)) {
    return pathname.slice(ORIGIN_PATH_PREFIX.length);
  }
  return pathname;
}

function withOriginPathPrefix(key) {
  return `${ORIGIN_PATH_PREFIX.slice(1)}/${key}`;
}

function jsonResponse(statusCode, body) {
  return {
    statusCode,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    isBase64Encoded: false,
  };
}

async function defaultTransform({ bytes, width, height, format }) {
  let pipeline = sharp(bytes).resize(width, height, { fit: 'cover' });
  pipeline = format === 'webp' ? pipeline.webp() : pipeline.avif();
  return pipeline.toBuffer();
}

// Dependencies are injected so unit tests can exercise the request-handling
// logic (validation, status codes, response shape) without making real S3
// calls or running native sharp image processing.
export function createHandler({ s3, bucketName, transform = defaultTransform }) {
  return async (event) => {
    const rawPath = event.rawPath ?? event.requestContext?.http?.path;
    if (!rawPath) {
      return jsonResponse(400, { error: 'Missing request path' });
    }

    let pathname;
    try {
      pathname = stripOriginPathPrefix(decodeURIComponent(rawPath));
    } catch {
      return jsonResponse(400, { error: 'Malformed request path' });
    }

    const parsed = parseTransformedPath(pathname);
    if (!parsed) {
      // The primary S3 origin also fails over here for plain
      // /originals/{filename} requests (no size/format was requested) when
      // the original itself doesn't exist. There's nothing to transform in
      // that case — S3 already confirmed the object is missing.
      const originalParsed = parseOriginalPath(pathname);
      if (originalParsed && isValidFilename(originalParsed.filename)) {
        return jsonResponse(404, { error: `Original image not found: ${originalParsed.filename}` });
      }
      return jsonResponse(400, {
        error: 'Path must match /originals/{filename} or /transformed/{filename}/{size}.{format}',
      });
    }

    const { filename, size, format } = parsed;
    if (!isValidFilename(filename) || !isValidSize(size) || !isValidFormat(format)) {
      return jsonResponse(400, { error: 'Invalid filename, size, or format' });
    }

    if (!bucketName) {
      console.error('BUCKET_NAME env var not set');
      return jsonResponse(500, { error: 'Server misconfiguration' });
    }

    const originalKey = withOriginPathPrefix(buildOriginalKey(filename));
    let originalBytes;
    try {
      const getResult = await s3.send(new GetObjectCommand({ Bucket: bucketName, Key: originalKey }));
      originalBytes = await getResult.Body.transformToByteArray();
    } catch (err) {
      if (err.name === 'NoSuchKey' || err.$metadata?.httpStatusCode === 404) {
        return jsonResponse(404, { error: `Original image not found: ${filename}` });
      }
      console.error('Failed to fetch original from S3', err);
      return jsonResponse(500, { error: 'Failed to fetch original image' });
    }

    const { width, height } = parseSize(size);
    let transformedBuffer;
    try {
      transformedBuffer = await transform({ bytes: originalBytes, width, height, format });
    } catch (err) {
      console.error('Image transform failed', err);
      return jsonResponse(500, { error: 'Image transformation failed' });
    }

    // Cache-warm write is best-effort: the client still gets their image even
    // if this fails, so a transient S3 write error never blocks the response.
    try {
      await s3.send(new PutObjectCommand({
        Bucket: bucketName,
        Key: withOriginPathPrefix(buildTransformedKey({ filename, size, format })),
        Body: transformedBuffer,
        ContentType: CONTENT_TYPES[format],
      }));
    } catch (err) {
      console.error('Failed to write cache-warmed object to S3', err);
    }

    return {
      statusCode: 200,
      headers: {
        'Content-Type': CONTENT_TYPES[format],
        'Cache-Control': 'public, max-age=31536000, immutable',
      },
      body: transformedBuffer.toString('base64'),
      isBase64Encoded: true,
    };
  };
}

export const handler = createHandler({
  s3: new S3Client({}),
  bucketName: process.env.BUCKET_NAME,
});
