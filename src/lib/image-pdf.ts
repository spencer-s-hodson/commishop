/**
 * Minimal PDF writer: one page per JPEG, each page sized to its image's
 * aspect ratio, so nothing is scaled to a fixed paper size or cropped.
 * No dependencies — JPEG bytes embed directly (DCTDecode).
 */
export type PdfJpegPage = {
  /** Baseline JPEG bytes. */
  jpeg: Uint8Array;
  /** Pixel size of the image. */
  width: number;
  height: number;
};

/** Points per image pixel (a 1620px 1.5× capture becomes an 810pt-wide page). */
const POINTS_PER_PIXEL = 0.5;

export function buildImagePdf(pages: PdfJpegPage[]): Uint8Array<ArrayBuffer> {
  if (pages.length === 0) throw new Error("PDF needs at least one page.");

  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [];
  let length = 0;

  const push = (chunk: Uint8Array | string) => {
    const bytes = typeof chunk === "string" ? encoder.encode(chunk) : chunk;
    chunks.push(bytes);
    length += bytes.length;
  };
  const object = (id: number, write: () => void) => {
    offsets[id] = length;
    push(`${id} 0 obj\n`);
    write();
    push("\nendobj\n");
  };

  // Object ids: 1 catalog, 2 page tree, then 3 per page (page, image, content).
  const pageIds = pages.map((_, index) => 3 + index * 3);

  push("%PDF-1.4\n%âãÏÓ\n");
  object(1, () => push("<< /Type /Catalog /Pages 2 0 R >>"));
  object(2, () =>
    push(
      `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pages.length} >>`,
    ),
  );

  pages.forEach((page, index) => {
    const pageId = pageIds[index]!;
    const imageId = pageId + 1;
    const contentId = pageId + 2;
    const w = round(page.width * POINTS_PER_PIXEL);
    const h = round(page.height * POINTS_PER_PIXEL);
    const draw = `q ${w} 0 0 ${h} 0 0 cm /Im0 Do Q`;

    object(pageId, () =>
      push(
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] ` +
          `/Resources << /XObject << /Im0 ${imageId} 0 R >> >> /Contents ${contentId} 0 R >>`,
      ),
    );
    object(imageId, () => {
      push(
        `<< /Type /XObject /Subtype /Image /Width ${page.width} /Height ${page.height} ` +
          `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${page.jpeg.length} >>\nstream\n`,
      );
      push(page.jpeg);
      push("\nendstream");
    });
    object(contentId, () =>
      push(
        `<< /Length ${encoder.encode(draw).length} >>\nstream\n${draw}\nendstream`,
      ),
    );
  });

  const objectCount = 3 + pages.length * 3;
  const xref = length;
  push(`xref\n0 ${objectCount}\n0000000000 65535 f \n`);
  for (let id = 1; id < objectCount; id++) {
    push(`${String(offsets[id]).padStart(10, "0")} 00000 n \n`);
  }
  push(
    `trailer\n<< /Size ${objectCount} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`,
  );

  const out = new Uint8Array(new ArrayBuffer(length));
  let cursor = 0;
  for (const chunk of chunks) {
    out.set(chunk, cursor);
    cursor += chunk.length;
  }
  return out;
}

function round(value: number) {
  return Math.round(value * 100) / 100;
}
