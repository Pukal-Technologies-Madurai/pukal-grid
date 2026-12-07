import React from 'react';

const h = React.createElement;
const DEFAULT_COLORS = ['#3567d6', '#1e987e', '#d68a22', '#aa5ec9', '#d15465', '#5d8396'];

function validateLimit(maxPoints) {
  if (!Number.isInteger(maxPoints) || maxPoints < 4 || maxPoints > 100_000) {
    throw new RangeError('maxPoints must be an integer between 4 and 100000');
  }
}

function validateSize(width, height) {
  if (![width, height].every(value => Number.isFinite(value) && value >= 8 && value <= 1_000_000)) {
    throw new RangeError('Chart dimensions must be finite numbers between 8 and 1000000');
  }
}

// Normalize before subtracting so finite values near Number.MAX_VALUE stay finite.
function unit(value, min, max) {
  if (min === max) return 0.5;
  const magnitude = Math.max(Math.abs(min), Math.abs(max), 1);
  return Math.min(1, Math.max(0,
    (value / magnitude - min / magnitude) / (max / magnitude - min / magnitude)));
}

function extent(values) {
  let min = Infinity;
  let max = -Infinity;
  for (const value of values) {
    min = Math.min(min, value);
    max = Math.max(max, value);
  }
  return values.length ? [min, max] : [0, 1];
}

/** Extrema-preserving sampling; output work is bounded, input scanning is O(n). */
function sampleEntries(entries, maxPoints, getValue) {
  if (entries.length <= maxPoints) return entries;
  const result = [entries[0]];
  const buckets = Math.floor((maxPoints - 2) / 2);
  for (let bucket = 0; bucket < buckets; bucket++) {
    const start = 1 + Math.floor(bucket * (entries.length - 2) / buckets);
    const end = 1 + Math.floor((bucket + 1) * (entries.length - 2) / buckets);
    let min = start;
    let max = start;
    for (let index = start + 1; index < end; index++) {
      if (getValue(entries[index]) < getValue(entries[min])) min = index;
      if (getValue(entries[index]) > getValue(entries[max])) max = index;
    }
    result.push(...(min < max ? [entries[min], entries[max]] : [entries[max], entries[min]]));
  }
  result.push(entries.at(-1));
  return result;
}

/** Compatibility API: ignores nonfinite values and returns at most maxPoints values. */
export function downsample(values, maxPoints = 120) {
  validateLimit(maxPoints);
  return sampleEntries(values.filter(Number.isFinite), maxPoints, value => value);
}

function finiteSeries(values) {
  const entries = [];
  let segment = 0;
  let previousFinite = false;
  values.forEach((value, index) => {
    if (!Number.isFinite(value)) {
      previousFinite = false;
      return;
    }
    if (!previousFinite) segment++;
    entries.push({index, value, segment});
    previousFinite = true;
  });
  return entries;
}

function linePath(entries, getX, getY) {
  let previousSegment = null;
  return entries.map(entry => {
    const command = previousSegment === entry.segment ? 'L' : 'M';
    previousSegment = entry.segment;
    return `${command}${getX(entry)},${getY(entry)}`;
  }).join(' ');
}

export function Sparkline({values, width = 140, height = 28, color = 'currentColor', label = 'Trend', maxPoints = 120}) {
  validateLimit(maxPoints);
  validateSize(width, height);
  const sampled = sampleEntries(finiteSeries(values), maxPoints, entry => entry.value);
  const [min, max] = extent(sampled.map(entry => entry.value));
  // Separate polylines preserve missing-value gaps and the existing polyline contract.
  const segments = [];
  for (const entry of sampled) {
    if (segments.at(-1)?.segment !== entry.segment) segments.push({segment: entry.segment, entries: []});
    segments.at(-1).entries.push(entry);
  }
  return h('svg', {
    width, height, viewBox: `0 0 ${width} ${height}`, role: 'img',
    'aria-label': `${label}, ${values.length} input values`, focusable: false,
  }, h('title', null, label), segments.map(segment => h('polyline', {
    key: segment.segment,
    points: segment.entries.map(entry => `${2 + entry.index * (width - 4) / Math.max(1, values.length - 1)},${height - 2 - unit(entry.value, min, max) * (height - 4)}`).join(' '),
    fill: 'none', stroke: color, strokeWidth: 1.5,
  })));
}

/**
 * Prepare categorical numeric summaries without retaining all input values.
 * Invalid numeric values are ignored; finite sums that overflow throw explicitly.
 */
export function aggregateChartData(rows, {category, value, operation = 'sum', maxGroups = 10_000}) {
  if (typeof category !== 'function' || typeof value !== 'function') throw new TypeError('category and value must be functions');
  if (!['sum', 'mean', 'min', 'max', 'count'].includes(operation)) throw new TypeError('Unknown chart aggregation operation');
  if (!Number.isInteger(maxGroups) || maxGroups < 1) throw new RangeError('maxGroups must be a positive integer');
  const groups = new Map();
  for (const row of rows) {
    const number = value(row);
    if (!Number.isFinite(number)) continue;
    const key = String(category(row));
    if (!groups.has(key)) {
      if (groups.size === maxGroups) throw new RangeError('Chart category limit exceeded');
      groups.set(key, {count: 0, sum: 0, mean: 0, min: Infinity, max: -Infinity});
    }
    const group = groups.get(key);
    group.count++;
    if (operation === 'sum') {
      group.sum += number;
      if (!Number.isFinite(group.sum)) throw new RangeError('Chart sum exceeds the finite numeric range');
    }
    // Weighted form avoids a subtraction overflow for a mean of extreme opposite values.
    if (operation === 'mean') group.mean = group.mean * ((group.count - 1) / group.count) + number / group.count;
    group.min = Math.min(group.min, number);
    group.max = Math.max(group.max, number);
  }
  return [...groups].map(([key, group]) => ({
    x: key, label: key,
    y: operation === 'count' ? group.count : operation === 'mean' ? group.mean : group[operation],
  }));
}

/**
 * Original single-series SVG charts. This is a small chart primitive, not an
 * implementation of AG Charts' integrated chart editor or chart type catalog.
 */
export function Chart({type = 'line', data, width = 640, height = 320, maxPoints = 200,
  label = 'Data chart', colors = DEFAULT_COLORS, onDatumClick}) {
  validateLimit(maxPoints);
  validateSize(width, height);
  if (!['line', 'bar', 'scatter', 'pie'].includes(type)) throw new TypeError(`Unsupported chart type: ${type}`);
  if (!Array.isArray(colors) || !colors.length || colors.some(color => typeof color !== 'string')) throw new TypeError('colors must be a nonempty array of strings');
  const entries = [];
  let segment = 0;
  let previousFinite = false;
  data.forEach((datum, index) => {
    const valid = datum != null && Number.isFinite(datum.y) && (type !== 'scatter' || Number.isFinite(datum.x));
    if (!valid) {previousFinite = false; return;}
    if (!previousFinite) segment++;
    entries.push({datum, index, value: datum.y, segment});
    previousFinite = true;
  });
  const sampled = sampleEntries(entries, maxPoints, entry => entry.value);
  const padding = Math.min(32, width / 4, height / 4);
  const plotWidth = width - 2 * padding;
  const plotHeight = height - 2 * padding;
  const [minY, maxY] = extent(entries.map(entry => entry.value));
  const [minX, maxX] = type === 'scatter' ? extent(entries.map(entry => entry.datum.x)) : [0, Math.max(1, data.length - 1)];
  const yMin = type === 'bar' ? Math.min(0, minY) : minY;
  const yMax = type === 'bar' ? Math.max(0, maxY) : maxY;
  const xOf = entry => padding + unit(type === 'scatter' ? entry.datum.x : entry.index, minX, maxX) * plotWidth;
  const yOf = entry => height - padding - unit(entry.value, yMin, yMax) * plotHeight;
  const datumLabel = entry => `${entry.datum.label ?? entry.datum.x ?? entry.index}: ${entry.value}`;
  const interaction = entry => onDatumClick ? {
    role: 'button', tabIndex: 0, 'aria-label': datumLabel(entry),
    onClick: () => onDatumClick(entry.datum, entry.index),
    onKeyDown: event => {if (event.key === 'Enter' || event.key === ' ') {event.preventDefault(); onDatumClick(entry.datum, entry.index);}},
  } : {};
  const marks = [];
  if (type === 'line') {
    marks.push(h('path', {key: 'line', d: linePath(sampled, xOf, yOf), fill: 'none', stroke: colors[0], strokeWidth: 2}));
    // Interactive points receive focus and native SVG titles; plain line charts stay bounded too.
    sampled.forEach(entry => marks.push(h('circle', {key: `point-${entry.index}`, cx: xOf(entry), cy: yOf(entry), r: 2, fill: colors[0], ...interaction(entry)}, h('title', null, datumLabel(entry)))));
  } else if (type === 'scatter') {
    sampled.forEach(entry => marks.push(h('circle', {key: entry.index, cx: xOf(entry), cy: yOf(entry), r: 3, fill: colors[0], ...interaction(entry)}, h('title', null, datumLabel(entry)))));
  } else if (type === 'bar') {
    const barWidth = plotWidth / Math.max(1, sampled.length);
    const baseline = height - padding - unit(0, yMin, yMax) * plotHeight;
    sampled.forEach((entry, index) => marks.push(h('rect', {
      key: entry.index, x: padding + index * barWidth + barWidth * 0.1,
      y: Math.min(yOf(entry), baseline), width: barWidth * 0.8,
      height: Math.abs(baseline - yOf(entry)), fill: colors[index % colors.length], ...interaction(entry),
    }, h('title', null, datumLabel(entry)))));
  } else {
    if (entries.some(entry => entry.value < 0)) throw new RangeError('Pie chart values must be nonnegative');
    // Pie categories cannot be sampled without distorting their shares.
    if (entries.length > maxPoints) throw new RangeError('Pie category count exceeds maxPoints; aggregate categories first');
    const maximum = maxY;
    const total = maximum > 0 ? entries.reduce((sum, entry) => sum + entry.value / maximum, 0) : 0;
    const centerX = width / 2;
    const centerY = height / 2;
    const radius = Math.min(plotWidth, plotHeight) / 2;
    let angle = -Math.PI / 2;
    entries.forEach((entry, index) => {
      const fraction = total ? (entry.value / maximum) / total : 0;
      if (fraction === 0) return;
      if (fraction >= 1 - Number.EPSILON) {
        marks.push(h('circle', {key: entry.index, cx: centerX, cy: centerY, r: radius, fill: colors[index % colors.length], ...interaction(entry)}, h('title', null, datumLabel(entry))));
      } else {
        const end = angle + fraction * Math.PI * 2;
        const x1 = centerX + radius * Math.cos(angle), y1 = centerY + radius * Math.sin(angle);
        const x2 = centerX + radius * Math.cos(end), y2 = centerY + radius * Math.sin(end);
        const d = `M${centerX},${centerY} L${x1},${y1} A${radius},${radius} 0 ${fraction > 0.5 ? 1 : 0} 1 ${x2},${y2} Z`;
        marks.push(h('path', {key: entry.index, d, fill: colors[index % colors.length], ...interaction(entry)}, h('title', null, datumLabel(entry))));
        angle = end;
      }
    });
  }
  return h('svg', {
    width, height, viewBox: `0 0 ${width} ${height}`, role: onDatumClick ? 'group' : 'img', 'aria-label': label,
    'data-chart-type': type, 'data-input-count': data.length, 'data-rendered-count': sampled.length,
  }, h('title', null, label), type !== 'pie' && h('path', {
    d: `M${padding},${padding} V${height - padding} H${width - padding}`,
    fill: 'none', stroke: 'currentColor', opacity: 0.25,
  }), marks, !entries.length && h('text', {x: width / 2, y: height / 2, textAnchor: 'middle'}, 'No finite data'));
}
