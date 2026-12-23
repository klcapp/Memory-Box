/**
 * Reads an image's pixel size from its header bytes, without decoding it.
 * Handles JPEG (SOF markers), PNG (IHDR) and WebP (VP8, VP8L, VP8X).
 * Returns null when the header is missing, truncated or unrecognised; callers
 * treat that as "size unknown" rather than an error.
 */
export type ImageDimensions = { width: number; height: number };

const MAX_SIDE = 65_535 * 4; // above any real camera; guards against nonsense headers

function sane(width: number, height: number): ImageDimensions | null {
  if (!Number.isInteger(width) || !Number.isInteger(height)) return null;
  if (width < 1 || height < 1 || width > MAX_SIDE || height > MAX_SIDE) return null;
  return { width, height };
}

function readPng(bytes: Uint8Array): ImageDimensions | null {
  // 8-byte signature, then the IHDR chunk: length(4) "IHDR"(4) width(4) height(4)
  if (bytes.length < 24) return null;
  const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (!signature.every((value, index) => bytes[index] === value)) return null;
  if (String.fromCharCode(bytes[12], bytes[13], bytes[14], bytes[15]) !== "IHDR") return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return sane(view.getUint32(16), view.getUint32(20));
}

// Start-of-frame markers carry the size. C4 (DHT), C8 (JPG) and CC (DAC) share the range but are not frames.
const JPEG_SOF = new Set([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf]);

function readJpeg(bytes: Uint8Array): ImageDimensions | null {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  let offset = 2;
  while (offset + 4 <= bytes.length) {
    if (bytes[offset] !== 0xff) return null;
    let marker = bytes[offset + 1];
    // Fill bytes: any number of 0xFF may precede a marker.
    while (marker === 0xff && offset + 2 < bytes.length) { offset += 1; marker = bytes[offset + 1]; }
    offset += 2;
    // Markers without a length field.
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
    if (marker === 0xd9 || marker === 0xda) return null; // end of image or start of scan before any frame
    if (offset + 2 > bytes.length) return null;
    const length = (bytes[offset] << 8) | bytes[offset + 1];
    if (length < 2) return null;
    if (JPEG_SOF.has(marker)) {
      if (offset + 7 > bytes.length) return null;
      const height = (bytes[offset + 3] << 8) | bytes[offset + 4];
      const width = (bytes[offset + 5] << 8) | bytes[offset + 6];
      return sane(width, height);
    }
    offset += length;
  }
  return null;
}

function readWebp(bytes: Uint8Array): ImageDimensions | null {
  if (bytes.length < 30) return null;
  const ascii = (start: number, end: number) => String.fromCharCode(...Array.from(bytes.subarray(start, end)));
  if (ascii(0, 4) !== "RIFF" || ascii(8, 12) !== "WEBP") return null;
  const chunk = ascii(12, 16);
  const at = 20; // chunk payload
  if (chunk === "VP8 ") {
    // Frame tag (3 bytes), start code 9D 01 2A, then 14-bit width and height.
    if (bytes[at + 3] !== 0x9d || bytes[at + 4] !== 0x01 || bytes[at + 5] !== 0x2a) return null;
    const width = (bytes[at + 6] | (bytes[at + 7] << 8)) & 0x3fff;
    const height = (bytes[at + 8] | (bytes[at + 9] << 8)) & 0x3fff;
    return sane(width, height);
  }
  if (chunk === "VP8L") {
    // Signature 0x2F, then 14 bits width-1 and 14 bits height-1, little-endian.
    if (bytes[at] !== 0x2f) return null;
    const b1 = bytes[at + 1], b2 = bytes[at + 2], b3 = bytes[at + 3], b4 = bytes[at + 4];
    const width = 1 + (((b2 & 0x3f) << 8) | b1);
    const height = 1 + (((b4 & 0x0f) << 10) | (b3 << 2) | ((b2 & 0xc0) >> 6));
    return sane(width, height);
  }
  if (chunk === "VP8X") {
    // Flags (1) + reserved (3), then 24-bit canvas width-1 and height-1.
    const width = 1 + (bytes[at + 4] | (bytes[at + 5] << 8) | (bytes[at + 6] << 16));
    const height = 1 + (bytes[at + 7] | (bytes[at + 8] << 8) | (bytes[at + 9] << 16));
    return sane(width, height);
  }
  return null;
}

export function readImageDimensions(bytes: Uint8Array, mimeType: string): ImageDimensions | null {
  try {
    if (mimeType === "image/png") return readPng(bytes);
    if (mimeType === "image/jpeg") return readJpeg(bytes);
    if (mimeType === "image/webp") return readWebp(bytes);
  } catch {
    // A malformed header must never break an upload.
  }
  return null;
}
