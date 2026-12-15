/**
 * Detect an image's MIME type from its first bytes. ESPN's custom-logo host
 * can answer with a generic `application/octet-stream`, which browsers won't
 * draw once the bytes are inlined as a data URL for an image export.
 */
export function sniffImageMime(bytes: Uint8Array): string | null {
  const at = (index: number) => bytes[index] ?? -1;
  const ascii = (start: number, length: number) =>
    String.fromCharCode(...bytes.subarray(start, start + length));

  if (at(0) === 0x89 && ascii(1, 3) === "PNG") return "image/png";
  if (at(0) === 0xff && at(1) === 0xd8 && at(2) === 0xff) return "image/jpeg";
  if (ascii(0, 4) === "GIF8") return "image/gif";
  if (ascii(0, 4) === "RIFF" && ascii(8, 4) === "WEBP") return "image/webp";
  if (ascii(4, 4) === "ftyp" && /^(avif|avis)$/.test(ascii(8, 4))) {
    return "image/avif";
  }

  const head = new TextDecoder()
    .decode(bytes.subarray(0, 512))
    .replace(/^﻿/, "")
    .trimStart()
    .toLowerCase();
  if (
    head.startsWith("<svg") ||
    (head.startsWith("<?xml") && head.includes("<svg"))
  ) {
    return "image/svg+xml";
  }
  return null;
}

/** Prefer the declared type when it is already an image type; else sniff. */
export function resolveImageMime(
  declared: string | null | undefined,
  bytes: Uint8Array,
): string {
  const type = declared?.split(";")[0]?.trim().toLowerCase();
  if (type?.startsWith("image/")) return type;
  return sniffImageMime(bytes) ?? "image/png";
}
