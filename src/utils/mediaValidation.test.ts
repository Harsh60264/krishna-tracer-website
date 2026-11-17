import assert from 'node:assert/strict';
import test from 'node:test';
import { getMediaFileError, isValidMediaObjectPosition, MAX_MEDIA_FILE_BYTES } from './mediaValidation';
import { resolveSiteMedia } from './siteMedia';

test('validates image signatures, matching MIME types, and file size', () => {
  const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  assert.equal(getMediaFileError('photo.png', 'image/png', png), null);
  assert.equal(getMediaFileError('photo.png', 'image/png', png, MAX_MEDIA_FILE_BYTES), null);
  assert.match(getMediaFileError('photo.png', 'image/jpeg', png) || '', /matching/);
  assert.match(getMediaFileError('photo.png', 'image/png', Uint8Array.from([0, 1, 2])) || '', /contents do not match/);
  assert.match(getMediaFileError('photo.png', 'image/png', png, MAX_MEDIA_FILE_BYTES + 1) || '', /25 MiB/);
  assert.match(getMediaFileError('art.svg', 'image/svg+xml', png) || '', /SVG/);
});

test('accepts supported MP4 and WebM video signatures', () => {
  const mp4 = Uint8Array.from([0, 0, 0, 0, 0x66, 0x74, 0x79, 0x70, 0, 0, 0, 0]);
  const webm = Uint8Array.from([0x1a, 0x45, 0xdf, 0xa3]);

  assert.equal(getMediaFileError('showcase.mp4', 'video/mp4', mp4), null);
  assert.equal(getMediaFileError('showcase.webm', 'video/webm', webm), null);
  assert.match(getMediaFileError('showcase.mp4', 'video/webm', mp4) || '', /matching/);
});

test('accepts only percentage-based two-axis crop positions from 0 to 100', () => {
  assert.equal(isValidMediaObjectPosition('0% 50%'), true);
  assert.equal(isValidMediaObjectPosition('100% 100%'), true);
  assert.equal(isValidMediaObjectPosition('50.5% 25%'), true);
  assert.equal(isValidMediaObjectPosition('101% 50%'), false);
  assert.equal(isValidMediaObjectPosition('50%'), false);
  assert.equal(isValidMediaObjectPosition('left center'), false);
});

test('resolves saved page media over legacy values and keeps optional media clearable', () => {
  const legacy = resolveSiteMedia({ heroImage: '/uploads/old.jpg' }, 'homeHero');
  assert.equal(legacy.url, '/uploads/old.jpg');

  const changed = resolveSiteMedia({
    heroImage: '/uploads/old.jpg',
    siteMedia: {
      homeHero: { url: '/uploads/new.jpg', alt: 'New hero', objectPosition: '20% 45%' },
    },
  }, 'homeHero');
  assert.deepEqual(changed, { url: '/uploads/new.jpg', alt: 'New hero', objectPosition: '20% 45%' });

  const clearedOptional = resolveSiteMedia({
    siteMedia: {
      homeVisitShop: { url: '', alt: '', objectPosition: '50% 50%' },
    },
  }, 'homeVisitShop');
  assert.equal(clearedOptional.url, '');
});
