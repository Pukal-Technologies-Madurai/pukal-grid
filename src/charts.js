import React from 'react';
/** Bounded SVG work: at most maxPoints points, preserving extrema per bucket. */
export function downsample(values, maxPoints = 120) {
  if (!Number.isInteger(maxPoints) || maxPoints < 4) throw new RangeError('maxPoints must be an integer >= 4');
  const clean = values.filter(Number.isFinite);
  if (clean.length <= maxPoints) return clean;
  const result = [clean[0]], buckets = Math.floor((maxPoints - 2) / 2);
  for (let b = 0; b < buckets; b++) {
    const start = 1 + Math.floor(b * (clean.length - 2) / buckets), end = 1 + Math.floor((b + 1) * (clean.length - 2) / buckets);
    let min = start, max = start;
    for (let i = start + 1; i < end; i++) {if (clean[i] < clean[min]) min = i; if (clean[i] > clean[max]) max = i;}
    result.push(...(min < max ? [clean[min], clean[max]] : [clean[max], clean[min]]));
  }
  result.push(clean.at(-1)); return result;
}
export function Sparkline({values, width = 140, height = 28, color = 'currentColor', label = 'Trend', maxPoints = 120}) {
  const data = downsample(values, maxPoints);
  let min = Infinity, max = -Infinity; for (const v of data) {min = Math.min(min, v); max = Math.max(max, v);}
  const points = data.map((v, i) => `${2 + i * (width - 4) / Math.max(1, data.length - 1)},${height - 2 - (v - min) / (max - min || 1) * (height - 4)}`).join(' ');
  return React.createElement('svg', {width, height, viewBox: `0 0 ${width} ${height}`, role: 'img', 'aria-label': `${label}, ${values.length} input values`, focusable: false}, React.createElement('polyline', {points, fill: 'none', stroke: color, strokeWidth: 1.5}));
}
