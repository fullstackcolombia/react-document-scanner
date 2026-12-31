/**
 * Tells whether a photo can be stored as it is. Encoding a large picture again costs quality and
 * several seconds when the page is busy, and camera frames need none of it.
 */

/** Room for the headers that come before the picture; larger ones are simply not plain. */
const HEADER = 64 * 1024;

/** Blocks with EXIF or XMP (APP1) and IPTC (APP13) data: pending rotation, location, captions. */
const METADATA = [0xe1, 0xed];

/** True for a JPEG without metadata about the shot. */
export async function isPlainJpeg(blob: Blob): Promise<boolean> {
  const bytes = new Uint8Array(await blob.slice(0, HEADER).arrayBuffer());
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return false;
  let at = 2;
  while (at + 4 <= bytes.length && bytes[at] === 0xff) {
    const marker = bytes[at + 1]!;
    if (marker === 0xda) return true; // The picture starts: every header was seen.
    if (METADATA.includes(marker)) return false;
    at += 2 + ((bytes[at + 2]! << 8) | bytes[at + 3]!);
  }
  return false;
}
