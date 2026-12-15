/**
 * Split consecutive blocks into as few pages as fit under `maxHeight`, then
 * balance them so pages come out similar in height (no lonely last page).
 * Returns block indices per page, in order. A block taller than `maxHeight`
 * gets a page to itself.
 */
export function paginateByHeight(heights: number[], maxHeight: number) {
  if (heights.length === 0) return [] as number[][];

  const pack = (limit: number) => {
    const pages: number[][] = [];
    let current: number[] = [];
    let used = 0;
    heights.forEach((height, index) => {
      if (current.length > 0 && used + height > limit) {
        pages.push(current);
        current = [];
        used = 0;
      }
      current.push(index);
      used += height;
    });
    if (current.length > 0) pages.push(current);
    return pages;
  };

  const target = pack(maxHeight).length;
  // Smallest per-page limit that still needs no more pages than `target`.
  let low = Math.max(...heights);
  let high = Math.max(low, maxHeight);
  while (high - low > 1) {
    const mid = Math.floor((low + high) / 2);
    if (pack(mid).length <= target) high = mid;
    else low = mid;
  }
  return pack(pack(low).length <= target ? low : high);
}
