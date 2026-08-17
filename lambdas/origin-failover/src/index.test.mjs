import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHandler } from './index.mjs';

class NoSuchKeyError extends Error {
  constructor() {
    super('NoSuchKey');
    this.name = 'NoSuchKey';
  }
}

function fakeS3({ onGet, onPut } = {}) {
  return {
    async send(command) {
      const name = command.constructor.name;
      if (name === 'GetObjectCommand') {
        if (onGet) return onGet(command);
        return { Body: { transformToByteArray: async () => new Uint8Array([0]) } };
      }
      if (name === 'PutObjectCommand') {
        if (onPut) return onPut(command);
        return {};
      }
      throw new Error(`Unexpected command: ${name}`);
    },
  };
}

async function fakeTransform({ throwOnTransform = false } = {}) {
  return async () => {
    if (throwOnTransform) throw new Error('corrupt image');
    return Buffer.from('transformed-bytes');
  };
}

// CloudFront's origin_path prepends /images before forwarding to this
// function's origin (see cloudfront.tf), so real traffic always arrives
// with this prefix.
function functionUrlEvent(path) {
  return { rawPath: `/images${path}` };
}

test('returns transformed image on happy path, reading/writing images/-prefixed S3 keys', async () => {
  const getCommands = [];
  const putCommands = [];
  const handler = createHandler({
    s3: fakeS3({
      onGet: (command) => {
        getCommands.push(command.input);
        return { Body: { transformToByteArray: async () => new Uint8Array([0]) } };
      },
      onPut: (command) => {
        putCommands.push(command.input);
        return {};
      },
    }),
    bucketName: 'test-bucket',
    transform: await fakeTransform(),
  });
  const result = await handler(functionUrlEvent('/transformed/cat.jpg/200x200.webp'));
  assert.equal(result.statusCode, 200);
  assert.equal(result.headers['Content-Type'], 'image/webp');
  assert.equal(result.isBase64Encoded, true);
  assert.equal(Buffer.from(result.body, 'base64').toString(), 'transformed-bytes');
  assert.equal(getCommands[0].Key, 'images/originals/cat.jpg');
  assert.equal(putCommands[0].Key, 'images/transformed/cat.jpg/200x200.webp');
});

test('400s on malformed path', async () => {
  const handler = createHandler({ s3: fakeS3(), bucketName: 'test-bucket', transform: await fakeTransform() });
  const result = await handler(functionUrlEvent('/not-a-transformed-path'));
  assert.equal(result.statusCode, 400);
});

test('404s on /originals/{filename} path (S3 already confirmed it is missing)', async () => {
  const handler = createHandler({ s3: fakeS3(), bucketName: 'test-bucket', transform: await fakeTransform() });
  const result = await handler(functionUrlEvent('/originals/missing.jpg'));
  assert.equal(result.statusCode, 404);
});

test('400s on path with invalid size/format despite matching shape', async () => {
  const handler = createHandler({ s3: fakeS3(), bucketName: 'test-bucket', transform: await fakeTransform() });
  const result = await handler(functionUrlEvent('/transformed/cat.jpg/999x999.webp'));
  assert.equal(result.statusCode, 400);
});

test('500s when bucketName is not configured', async () => {
  const handler = createHandler({ s3: fakeS3(), bucketName: undefined, transform: await fakeTransform() });
  const result = await handler(functionUrlEvent('/transformed/cat.jpg/200x200.webp'));
  assert.equal(result.statusCode, 500);
});

test('404s when original is missing from S3', async () => {
  const handler = createHandler({
    s3: fakeS3({
      onGet: () => {
        throw new NoSuchKeyError();
      },
    }),
    bucketName: 'test-bucket',
    transform: await fakeTransform(),
  });
  const result = await handler(functionUrlEvent('/transformed/missing.jpg/200x200.webp'));
  assert.equal(result.statusCode, 404);
});

test('500s when S3 GetObject fails for an unexpected reason', async () => {
  const handler = createHandler({
    s3: fakeS3({
      onGet: () => {
        throw new Error('boom');
      },
    }),
    bucketName: 'test-bucket',
    transform: await fakeTransform(),
  });
  const result = await handler(functionUrlEvent('/transformed/cat.jpg/200x200.webp'));
  assert.equal(result.statusCode, 500);
});

test('500s when transform throws', async () => {
  const handler = createHandler({
    s3: fakeS3(),
    bucketName: 'test-bucket',
    transform: await fakeTransform({ throwOnTransform: true }),
  });
  const result = await handler(functionUrlEvent('/transformed/cat.jpg/200x200.webp'));
  assert.equal(result.statusCode, 500);
});

test('still returns 200 when cache-warm PutObject fails', async () => {
  const handler = createHandler({
    s3: fakeS3({
      onPut: () => {
        throw new Error('put failed');
      },
    }),
    bucketName: 'test-bucket',
    transform: await fakeTransform(),
  });
  const result = await handler(functionUrlEvent('/transformed/cat.jpg/200x200.webp'));
  assert.equal(result.statusCode, 200);
});

test('a path missing the /images prefix is treated as unprefixed (defense in depth)', async () => {
  const handler = createHandler({ s3: fakeS3(), bucketName: 'test-bucket', transform: await fakeTransform() });
  const result = await handler({ rawPath: '/transformed/cat.jpg/200x200.webp' });
  assert.equal(result.statusCode, 200);
});
