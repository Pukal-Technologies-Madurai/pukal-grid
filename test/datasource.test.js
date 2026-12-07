import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createBlockDatasource} from '../src/datasource.js';
const tick = () => new Promise(resolve => setImmediate(resolve));
function deferred() {let resolve, reject; const promise = new Promise((a,b) => {resolve=a;reject=b;});return {promise,resolve,reject};}

test('block requests deduplicate and LRU evicts only least recently used blocks', async () => {
  let calls=0;
  const source=createBlockDatasource({blockSize:2,maxBlocks:2,load:async({startRow})=>{calls++;return {rows:[startRow,startRow+1],rowCount:20};}});
  const [a,b]=await Promise.all([source.getBlock(0),source.getBlock(0)]);
  assert.equal(a,b);assert.equal(calls,1);
  await source.getBlock(1);source.peekRow(0);await source.getBlock(2);
  assert.equal(source.peekRow(2),undefined);assert.equal(source.peekRow(0),0);
  assert.equal(source.getSnapshot().cachedBlocks.length,2);
  assert.deepEqual(await source.getRows(1,5),[1,2,3,4]);
  source.dispose();
});

test('maxConcurrent bounds physical loads; queue starts as slots settle', async () => {
  const jobs=[];let active=0,maxActive=0;
  const source=createBlockDatasource({blockSize:1,maxConcurrent:2,load:()=>{const d=deferred();jobs.push(d);active++;maxActive=Math.max(maxActive,active);return d.promise.finally(()=>active--);}});
  const requests=[source.getBlock(0),source.getBlock(1),source.getBlock(2)];
  await tick();assert.equal(jobs.length,2);
  jobs[0].resolve({rows:[0]});await tick();assert.equal(jobs.length,3);
  jobs[1].resolve({rows:[1]});jobs[2].resolve({rows:[2]});
  await Promise.all(requests);assert.equal(maxActive,2);source.dispose();
});

test('reset aborts old generation and rejects stale responses without caching', async () => {
  const old=deferred();const signals=[];let calls=0;
  const source=createBlockDatasource({blockSize:1,maxConcurrent:1,query:{sort:'old'},load:({signal,query})=>{signals.push(signal);calls++;return calls===1?old.promise:Promise.resolve({rows:[query.sort]});}});
  const request=source.getBlock(0);const rejected=assert.rejects(request,{name:'AbortError'});
  await tick();source.reset({sort:'new'});await rejected;
  assert.equal(signals[0].aborted,true);
  const next=source.getBlock(0);old.resolve({rows:['old']});
  assert.deepEqual((await next).rows,['new']);assert.equal(source.peekRow(0),'new');source.dispose();
});

test('caller cancellation does not cancel another caller sharing a block', async () => {
  const job=deferred();const controller=new AbortController();
  const source=createBlockDatasource({blockSize:1,load:()=>job.promise});
  const first=source.getBlock(0,{signal:controller.signal});const second=source.getBlock(0);
  controller.abort();await assert.rejects(first,{name:'AbortError'});
  job.resolve({rows:[42]});assert.deepEqual((await second).rows,[42]);source.dispose();
});

test('transport failure can retry and snapshots are stable until notification', async () => {
  let fail=true,changes=0;
  const source=createBlockDatasource({blockSize:1,load:()=>{if(fail)throw new Error('network');return {rows:[],rowCount:0};}});
  const snapshot=source.getSnapshot();assert.equal(source.getSnapshot(),snapshot);
  const unsubscribe=source.subscribe(()=>changes++);
  await assert.rejects(source.getBlock(0),/network/);fail=false;
  await source.getBlock(0);await tick();assert.equal(source.getSnapshot().rowCount,0);assert.ok(changes>=3);
  unsubscribe();source.dispose();assert.throws(()=>source.getBlock(0),/disposed/);
});

test('invalid query, dimensions and load envelopes fail explicitly', async () => {
  assert.throws(()=>createBlockDatasource({blockSize:0,load:()=>({rows:[]})}),RangeError);
  assert.throws(()=>createBlockDatasource({query:{predicate:()=>true},load:()=>({rows:[]})}),TypeError);
  const source=createBlockDatasource({blockSize:1,load:()=>({rows:[1,2]})});
  await assert.rejects(source.getBlock(0),TypeError);source.dispose();
});


test('an empty far-away block does not invent an exact total', async () => {
  const source=createBlockDatasource({blockSize:2,load:()=>({rows:[]})});
  await source.getBlock(99);assert.equal(source.getSnapshot().rowCount,undefined);
  await source.getBlock(0);assert.equal(source.getSnapshot().rowCount,0);source.dispose();
});


test('pending requests are bounded and oversized range allocations are rejected', async () => {
  const job=deferred();const source=createBlockDatasource({blockSize:1,maxConcurrent:1,maxPending:2,load:()=>job.promise});
  const one=source.getBlock(0),two=source.getBlock(1);
  await assert.rejects(source.getBlock(2),/capacity/);
  await assert.rejects(source.getRows(0,1000000),/capacity/);
  source.dispose();await assert.rejects(one,{name:'AbortError'});await assert.rejects(two,{name:'AbortError'});
  job.resolve({rows:[]});await tick();
});


test('disposed snapshots remain readable and React subscription cleanup is harmless', async () => {
  const source=createBlockDatasource({load:()=>({rows:[],rowCount:0})});
  let notifications=0;const unsubscribe=source.subscribe(()=>notifications++);
  source.dispose();assert.equal(source.getSnapshot().disposed,true);
  const snapshot=source.getSnapshot();assert.equal(source.getSnapshot(),snapshot);
  assert.equal(notifications,1);assert.equal(source.peekRow(0),undefined);
  const noop=source.subscribe(()=>assert.fail('disposed sources must not notify new subscribers'));
  noop();unsubscribe();source.dispose();assert.equal(source.getSnapshot(),snapshot);
  assert.throws(()=>source.getBlock(0),/disposed/);await assert.rejects(source.getRows(0,1),/disposed/);
});


test('partial declared blocks cannot silently shift later row positions', async () => {
  const source=createBlockDatasource({blockSize:2,load:()=>({rows:['only one'],rowCount:10})});
  await assert.rejects(source.getRows(0,4),/fill the requested block/);
  assert.throws(()=>source.getBlock(Number.MAX_SAFE_INTEGER),/safe integer/);source.dispose();
});

test('non-Error transport rejections are normalized for consumers', async () => {
  const source=createBlockDatasource({load:()=>Promise.reject(null)});
  await assert.rejects(source.getBlock(0),error=>error instanceof Error && error.message==='null');
  assert.ok(source.getSnapshot().error instanceof Error);source.dispose();
});
