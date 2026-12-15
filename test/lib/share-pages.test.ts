import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { paginateByHeight } from "@/lib/share-pages";

describe("paginateByHeight", () => {
  it("uses as few pages as fit and keeps order", () => {
    const pages = paginateByHeight([500, 500, 500, 500, 500, 500], 1600);
    assert.deepEqual(pages, [
      [0, 1, 2],
      [3, 4, 5],
    ]);
  });

  it("balances instead of leaving a lonely last page", () => {
    // Greedy would give [0,1,2] + [3]; balanced is 2 + 2.
    const pages = paginateByHeight([400, 400, 400, 400], 1300);
    assert.deepEqual(pages, [
      [0, 1],
      [2, 3],
    ]);
  });

  it("gives an oversized block its own page", () => {
    const pages = paginateByHeight([300, 2000, 300], 1000);
    assert.deepEqual(pages, [[0], [1], [2]]);
  });

  it("handles empty input", () => {
    assert.deepEqual(paginateByHeight([], 1000), []);
  });
});
