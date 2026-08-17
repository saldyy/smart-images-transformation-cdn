import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  isValidSize,
  isValidFormat,
  isValidFilename,
  parseSize,
  buildOriginalKey,
  buildOriginalPath,
  buildTransformedKey,
  buildTransformedPath,
  parseOriginalPath,
  parseTransformedPath,
} from './image-contract.mjs';

test('isValidSize accepts only the 3 allowed sizes', () => {
  assert.equal(isValidSize('200x200'), true);
  assert.equal(isValidSize('400x400'), true);
  assert.equal(isValidSize('600x600'), true);
  assert.equal(isValidSize('800x800'), false);
  assert.equal(isValidSize(null), false);
  assert.equal(isValidSize(undefined), false);
});

test('isValidFormat accepts only webp and avif', () => {
  assert.equal(isValidFormat('webp'), true);
  assert.equal(isValidFormat('avif'), true);
  assert.equal(isValidFormat('png'), false);
  assert.equal(isValidFormat(''), false);
});

test('isValidFilename accepts jpg/jpeg/png single-segment names', () => {
  assert.equal(isValidFilename('cat.jpg'), true);
  assert.equal(isValidFilename('cat.jpeg'), true);
  assert.equal(isValidFilename('cat.PNG'), true);
  assert.equal(isValidFilename('cat.gif'), false);
  assert.equal(isValidFilename('../cat.jpg'), false);
  assert.equal(isValidFilename('a/b.jpg'), false);
  assert.equal(isValidFilename(''), false);
});

test('parseSize splits WxH into numbers', () => {
  assert.deepEqual(parseSize('200x200'), { width: 200, height: 200 });
  assert.deepEqual(parseSize('600x600'), { width: 600, height: 600 });
});

test('buildOriginalKey / buildTransformedKey / buildTransformedPath', () => {
  assert.equal(buildOriginalKey('cat.jpg'), 'originals/cat.jpg');
  assert.equal(
    buildTransformedKey({ filename: 'cat.jpg', size: '200x200', format: 'webp' }),
    'transformed/cat.jpg/200x200.webp',
  );
  assert.equal(
    buildTransformedPath({ filename: 'cat.jpg', size: '200x200', format: 'webp' }),
    '/transformed/cat.jpg/200x200.webp',
  );
});

test('parseTransformedPath round-trips buildTransformedPath', () => {
  const params = { filename: 'cat.jpg', size: '400x400', format: 'avif' };
  const path = buildTransformedPath(params);
  assert.deepEqual(parseTransformedPath(path), params);
});

test('parseTransformedPath rejects non-matching paths', () => {
  assert.equal(parseTransformedPath('/cat.jpg'), null);
  assert.equal(parseTransformedPath('/transformed/cat.jpg/200x200'), null);
  assert.equal(parseTransformedPath('/originals/cat.jpg'), null);
});

test('buildOriginalPath / parseOriginalPath round-trip', () => {
  assert.equal(buildOriginalPath('cat.jpg'), '/originals/cat.jpg');
  assert.deepEqual(parseOriginalPath('/originals/cat.jpg'), { filename: 'cat.jpg' });
});

test('parseOriginalPath rejects non-matching paths', () => {
  assert.equal(parseOriginalPath('/cat.jpg'), null);
  assert.equal(parseOriginalPath('/transformed/cat.jpg/200x200.webp'), null);
});
