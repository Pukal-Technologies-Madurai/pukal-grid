import {test} from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {JSDOM} from 'jsdom';
import {Chart, Sparkline, aggregateChartData, downsample} from '../src/charts.js';

const render = (Component, props) => new JSDOM(renderToStaticMarkup(React.createElement(Component, props))).window.document;
const geometry = document => [...document.querySelectorAll('path,rect,circle,polyline')].flatMap(mark =>
  ['d','x','y','width','height','cx','cy','r','points'].map(name => mark.getAttribute(name) ?? '')).join(' ');

test('sparkline retains endpoints and bucket extrema within output limit', () => {
  const values = Array.from({length: 100_000}, (_, index) => Math.sin(index));
  values[50_000] = 99;
  const sampled = downsample(values, 120);
  assert.ok(sampled.length <= 120);
  assert.equal(sampled[0], values[0]);
  assert.equal(sampled.at(-1), values.at(-1));
  assert.ok(sampled.includes(99));
});

test('sparkline preserves missing-value gaps and finite geometry for extreme input', () => {
  const document = render(Sparkline, {values: [Number.MAX_VALUE, 0, NaN, -Number.MAX_VALUE, 0, Infinity]});
  assert.equal(document.querySelectorAll('polyline').length, 2);
  assert.doesNotMatch(geometry(document), /NaN|Infinity/);
  assert.equal(document.querySelector('svg').getAttribute('role'), 'img');
  assert.equal(render(Sparkline, {values: []}).querySelectorAll('polyline').length, 0);
});

test('line, bar and scatter geometry stays finite and bounded', () => {
  const data = Array.from({length: 50_000}, (_, index) => ({x: index, y: Math.sin(index)}));
  data[300].y = null;
  for (const type of ['line','bar','scatter']) {
    const document = render(Chart, {type, data, maxPoints: 40});
    assert.doesNotMatch(geometry(document), /NaN|Infinity/);
    assert.ok(Number(document.querySelector('svg').getAttribute('data-rendered-count')) <= 40);
    assert.ok(document.querySelectorAll('circle,rect').length <= 40);
  }
  const document = render(Chart, {type: 'line', data: [{y: 1},{y: null},{y: 3}]});
  assert.equal(document.querySelectorAll('path')[1].getAttribute('d').match(/M/g).length, 2);
});

test('extreme finite values and all-zero pie do not yield invalid geometry', () => {
  for (const type of ['line','bar','scatter','pie']) {
    const data = [{x: -Number.MAX_VALUE, y: Number.MAX_VALUE}, {x: Number.MAX_VALUE, y: Number.MAX_VALUE}];
    assert.doesNotMatch(geometry(render(Chart, {type, data})), /NaN|Infinity/);
  }
  assert.equal(render(Chart, {type: 'pie',data:[{y:0},{y:0}]}).querySelectorAll('path,circle').length,0);
  assert.equal(render(Chart, {type: 'pie',data:[{y:12}]}).querySelectorAll('circle').length,1);
});

test('chart options and invalid pie shares fail explicitly', () => {
  assert.throws(() => render(Chart, {type: 'unknown',data:[]}), /Unsupported/);
  assert.throws(() => render(Chart, {data:[],width:Infinity}), /dimensions/);
  assert.throws(() => downsample([], 3), /maxPoints/);
  assert.throws(() => render(Chart, {data:[],colors:[]}), /colors/);
  assert.throws(() => render(Chart, {type:'pie',data:[{y:-1}]}), /nonnegative/);
  assert.throws(() => render(Chart, {type:'pie',data:Array.from({length:5},()=>({y:1})),maxPoints:4}), /category count/);
});

test('chart data aggregation handles categories, invalid values and empty inputs', () => {
  const rows = [{category:'a',value:2},{category:'b',value:5},{category:'a',value:4},{category:'a',value:NaN}];
  const options = {category:row=>row.category,value:row=>row.value};
  assert.deepEqual(aggregateChartData(rows,options),[{x:'a',label:'a',y:6},{x:'b',label:'b',y:5}]);
  assert.equal(aggregateChartData(rows,{...options,operation:'mean'})[0].y,3);
  assert.equal(aggregateChartData(rows,{...options,operation:'count'})[0].y,2);
  assert.equal(aggregateChartData(rows,{...options,operation:'min'})[0].y,2);
  assert.equal(aggregateChartData(rows,{...options,operation:'max'})[0].y,4);
  assert.deepEqual(aggregateChartData([],options),[]);
  assert.throws(()=>aggregateChartData(rows,{...options,maxGroups:1}),/limit/);
  assert.throws(()=>aggregateChartData([{value:Number.MAX_VALUE},{value:Number.MAX_VALUE}],{category:()=> 'x',value:r=>r.value}),/finite numeric range/);
});

test('interactive chart marks expose named keyboard targets', () => {
  const document = render(Chart,{type:'bar',data:[{x:'A',y:4}],onDatumClick:()=>{}});
  assert.equal(document.querySelector('svg').getAttribute('role'),'group');
  assert.equal(document.querySelector('[role=button]').getAttribute('tabindex'),'0');
  assert.equal(document.querySelector('[role=button]').getAttribute('aria-label'),'A: 4');
});
