/** Prefix layout for detail panels; ordinary fixed-height grids keep their O(1) path. */
export function createRowLayout(entries, rowHeight, detailHeight) {
  const offsets = new Float64Array(entries.length + 1);
  for (let i = 0; i < entries.length; i++) offsets[i + 1] = offsets[i] + (entries[i].type === 'detail' ? detailHeight : rowHeight);
  return {
    total: offsets.at(-1),
    offset: index => offsets[index] ?? offsets.at(-1),
    height: index => offsets[index + 1] - offsets[index],
    indexAt: value => {
      let low = 0, high = entries.length;
      while (low < high) {
        const middle = (low + high) >>> 1;
        if (offsets[middle + 1] <= value) low = middle + 1; else high = middle;
      }
      return Math.min(low, entries.length);
    },
  };
}
