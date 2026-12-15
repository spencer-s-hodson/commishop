import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { resolveImageMime, sniffImageMime } from "@/lib/image-mime";

const bytes = (...values: number[]) => new Uint8Array(values);
const text = (value: string) => new TextEncoder().encode(value);

describe("sniffImageMime", () => {
  it("detects raster formats from magic bytes", () => {
    assert.equal(
      sniffImageMime(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d)),
      "image/png",
    );
    assert.equal(sniffImageMime(bytes(0xff, 0xd8, 0xff, 0xe0)), "image/jpeg");
    assert.equal(sniffImageMime(text("GIF89a")), "image/gif");
    assert.equal(sniffImageMime(text("RIFF\0\0\0\0WEBPVP8 ")), "image/webp");
  });

  it("detects SVG with or without an XML prolog", () => {
    assert.equal(sniffImageMime(text("<svg xmlns='x'/>")), "image/svg+xml");
    assert.equal(
      sniffImageMime(text("<?xml version='1.0'?>\n<svg/>")),
      "image/svg+xml",
    );
  });

  it("returns null for non-images", () => {
    assert.equal(sniffImageMime(text('{"messages":[]}')), null);
  });
});

describe("resolveImageMime", () => {
  it("keeps a declared image type", () => {
    assert.equal(
      resolveImageMime("image/png; charset=x", bytes(0xff, 0xd8, 0xff)),
      "image/png",
    );
  });

  it("sniffs when ESPN declares octet-stream", () => {
    assert.equal(
      resolveImageMime(
        "application/octet-stream",
        bytes(0xff, 0xd8, 0xff, 0xe0),
      ),
      "image/jpeg",
    );
  });
});
