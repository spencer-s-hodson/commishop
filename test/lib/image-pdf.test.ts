import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { buildImagePdf } from "@/lib/image-pdf";

const fakeJpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 0xff, 0xd9]);

function text(pdf: Uint8Array) {
  return new TextDecoder("latin1").decode(pdf);
}

describe("buildImagePdf", () => {
  const pdf = buildImagePdf([
    { jpeg: fakeJpeg, width: 1080, height: 2200 },
    { jpeg: fakeJpeg, width: 1080, height: 2340 },
  ]);
  const body = text(pdf);

  it("sizes each page to its image (no fixed paper size)", () => {
    assert.match(body, /\/MediaBox \[0 0 540 1100\]/);
    assert.match(body, /\/MediaBox \[0 0 540 1170\]/);
    assert.match(body, /\/Count 2/);
  });

  it("has an xref table whose offsets point at each object", () => {
    const start = Number(/startxref\n(\d+)/.exec(body)![1]);
    assert.ok(body.slice(start).startsWith("xref\n"));
    const rows = body
      .slice(start)
      .split("\n")
      .filter((line) => /^\d{10} 00000 n $/.test(line));
    assert.equal(rows.length, 2 + 2 * 3);
    rows.forEach((row, index) => {
      const offset = Number(row.slice(0, 10));
      assert.ok(
        body.slice(offset).startsWith(`${index + 1} 0 obj`),
        `object ${index + 1} at ${offset}`,
      );
    });
  });

  it("embeds the JPEG bytes with the right length", () => {
    assert.match(body, new RegExp(`/Length ${fakeJpeg.length} >>`));
    assert.ok(body.trimEnd().endsWith("%%EOF"));
  });

  it("rejects an empty document", () => {
    assert.throws(() => buildImagePdf([]));
  });
});
