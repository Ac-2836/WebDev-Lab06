export type ImageType = 'image/jpeg' | 'image/png' | 'image/webp';

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPEG = [0xff, 0xd8, 0xff];

const startsWith = (buf: Uint8Array, sig: number[], offset = 0) =>
  buf.length >= offset + sig.length &&
  sig.every((byte, i) => buf[offset + i] === byte);

const ascii = (text: string) => [...text].map((c) => c.charCodeAt(0));

/**
 * Detects the image type from the file signature, never from the
 * client-supplied name or MIME header (both are trivially spoofed).
 */
export function detectImageType(buf: Uint8Array): ImageType | null {
  if (startsWith(buf, PNG)) return 'image/png';
  if (startsWith(buf, JPEG)) return 'image/jpeg';
  // RIFF <4-byte size> WEBP
  if (startsWith(buf, ascii('RIFF')) && startsWith(buf, ascii('WEBP'), 8)) {
    return 'image/webp';
  }
  return null;
}
