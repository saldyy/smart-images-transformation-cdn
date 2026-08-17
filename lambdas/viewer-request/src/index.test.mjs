import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handler } from './index.mjs';

function cfEvent({ uri, querystring = '' }) {
  return { Records: [{ cf: { request: { uri, querystring, headers: {} } } }] };
}

test('rewrites uri and clears querystring for a valid request', async () => {
  const result = await handler(cfEvent({ uri: '/cat.jpg', querystring: 'size=200x200&format=webp' }));
  assert.equal(result.uri, '/transformed/cat.jpg/200x200.webp');
  assert.equal(result.querystring, '');
});

test('accepts all 3 sizes and 2 formats', async () => {
  const sizes = ['200x200', '400x400', '600x600'];
  const formats = ['webp', 'avif'];
  for (const size of sizes) {
    for (const format of formats) {
      const result = await handler(cfEvent({ uri: '/dog.png', querystring: `size=${size}&format=${format}` }));
      assert.equal(result.uri, `/transformed/dog.png/${size}.${format}`);
    }
  }
});

test('passes through to the original image when no querystring is given', async () => {
  const result = await handler(cfEvent({ uri: '/cat.jpg', querystring: '' }));
  assert.equal(result.uri, '/originals/cat.jpg');
  assert.equal(result.querystring, '');
});

test('400s on missing size', async () => {
  const result = await handler(cfEvent({ uri: '/cat.jpg', querystring: 'format=webp' }));
  assert.equal(result.status, '400');
});

test('400s on invalid format', async () => {
  const result = await handler(cfEvent({ uri: '/cat.jpg', querystring: 'size=200x200&format=gif' }));
  assert.equal(result.status, '400');
});

test('400s on invalid size', async () => {
  const result = await handler(cfEvent({ uri: '/cat.jpg', querystring: 'size=999x999&format=webp' }));
  assert.equal(result.status, '400');
});

test('400s on unsupported filename extension', async () => {
  const result = await handler(cfEvent({ uri: '/cat.gif', querystring: 'size=200x200&format=webp' }));
  assert.equal(result.status, '400');
});

test('400s on path traversal attempt in filename', async () => {
  const result = await handler(cfEvent({ uri: '/../../etc/passwd.jpg', querystring: 'size=200x200&format=webp' }));
  assert.equal(result.status, '400');
});
