export const MAX_MEDIA_FILE_BYTES = 25 * 1024 * 1024;

const MEDIA_TYPES: Record<string, { mime: string; kind: 'image' | 'video' }> = {
  '.jpg': { mime: 'image/jpeg', kind: 'image' },
  '.jpeg': { mime: 'image/jpeg', kind: 'image' },
  '.png': { mime: 'image/png', kind: 'image' },
  '.webp': { mime: 'image/webp', kind: 'image' },
  '.gif': { mime: 'image/gif', kind: 'image' },
  '.mp4': { mime: 'video/mp4', kind: 'video' },
  '.webm': { mime: 'video/webm', kind: 'video' },
};

export function getMediaFileMetadataError(filename: string, mimeType: string, size: number): string | null {
  const extension = filename.slice(filename.lastIndexOf('.')).toLowerCase();
  const mediaType = MEDIA_TYPES[extension];
  if (!mediaType || mediaType.mime !== mimeType.toLowerCase()) {
    return 'Use a matching JPEG, PNG, WebP, GIF, MP4, or WebM file. SVG and other formats are not supported.';
  }
  if (!Number.isSafeInteger(size) || size <= 0 || size > MAX_MEDIA_FILE_BYTES) {
    return 'Media files must be between 1 byte and 25 MiB.';
  }
  return null;
}

export function getMediaFileError(
  filename: string,
  mimeType: string,
  bytes: Uint8Array,
  size = bytes.byteLength,
): string | null {
  const metadataError = getMediaFileMetadataError(filename, mimeType, size);
  if (metadataError) return metadataError;

  const extension = filename.slice(filename.lastIndexOf('.')).toLowerCase();
  const mediaType = MEDIA_TYPES[extension];
  if (!mediaType) return 'Use a matching JPEG, PNG, WebP, GIF, MP4, or WebM file. SVG and other formats are not supported.';

  const startsWith = (...signature: number[]) =>
    signature.every((byte, index) => bytes[index] === byte);
  let signatureMatches = false;
  switch (extension) {
    case '.jpg':
    case '.jpeg':
      signatureMatches = startsWith(0xff, 0xd8, 0xff);
      break;
    case '.png':
      signatureMatches = startsWith(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
      break;
    case '.webp':
      signatureMatches =
        startsWith(0x52, 0x49, 0x46, 0x46) &&
        bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50;
      break;
    case '.gif':
      signatureMatches =
        startsWith(0x47, 0x49, 0x46, 0x38) &&
        (bytes[4] === 0x37 || bytes[4] === 0x39) &&
        bytes[5] === 0x61;
      break;
    case '.mp4':
      signatureMatches =
        bytes.length >= 12 &&
        bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70;
      break;
    case '.webm':
      signatureMatches = startsWith(0x1a, 0x45, 0xdf, 0xa3);
      break;
  }

  return signatureMatches ? null : `The ${mediaType.kind} file contents do not match its filename or file type.`;
}

export function isValidMediaObjectPosition(value: string): boolean {
  const coordinates = value.trim().split(/\s+/);
  if (coordinates.length !== 2) return false;
  return coordinates.every((coordinate) => {
    const match = coordinate.match(/^(100|[1-9]?\d)(?:\.\d+)?%$/);
    return Boolean(match && Number.parseFloat(match[1]) <= 100);
  });
}
