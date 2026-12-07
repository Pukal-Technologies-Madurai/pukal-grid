import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createGridWorker} from '../src/worker.js';
const tick = () => new Promise(resolve => setImmediate(resolve));
class FakeWorker {
  constructor() {this.listeners=new Map();this.messages=[];this.terminated=false;}
  addEventListener(type,listener) {const list=this.listeners.get(type)??new Set();list.add(listener);this.listeners.set(type,list);}
  removeEventListener(type,listener) {this.listeners.get(type)?.delete(listener);}
  postMessage(message) {structuredClone(message);this.messages.push(message);}
  terminate() {this.terminated=true;}
  emit(type,event) {for(const listener of this.listeners.get(type)??[])listener(event);}
  complete(rows) {this.emit('message',{data:{id:this.messages.at(-1).id,rows}});}
}

test('worker is SSR safe and created lazily; FIFO work is bounded', async () => {
  const instances=[];const client=createGridWorker({maxPending:2,createWorker:()=>{const instance=new FakeWorker();instances.push(instance);return instance;}});
  assert.equal(instances.length,0);
  const one=client.run({rows:[1],columns:[]});const two=client.run({rows:[2],columns:[]});
  await assert.rejects(client.run({rows:[3],columns:[]}),/capacity/);
  assert.equal(instances[0].messages.length,1);
  instances[0].complete([1]);assert.deepEqual(await one,[1]);assert.equal(instances[0].messages.length,2);
  instances[0].complete([2]);assert.deepEqual(await two,[2]);client.dispose();assert.equal(instances[0].terminated,true);
});

test('cancelling active CPU work terminates it and restarts queued work on a new worker', async () => {
  const instances=[];const client=createGridWorker({createWorker:()=>{const w=new FakeWorker();instances.push(w);return w;}});
  const controller=new AbortController();const one=client.run({rows:[1],columns:[]},{signal:controller.signal});const two=client.run({rows:[2],columns:[]});
  controller.abort();await assert.rejects(one,{name:'AbortError'});
  assert.equal(instances[0].terminated,true);assert.equal(instances.length,2);
  instances[0].complete(['stale']);instances[1].complete([2]);assert.deepEqual(await two,[2]);client.dispose();
});

test('queued cancellation does not disturb running operation', async () => {
  const worker=new FakeWorker();const client=createGridWorker({createWorker:()=>worker});
  const one=client.run({rows:[1],columns:[]});const controller=new AbortController();const two=client.run({rows:[2],columns:[]},{signal:controller.signal});
  controller.abort();await assert.rejects(two,{name:'AbortError'});assert.equal(worker.terminated,false);
  worker.complete([1]);await one;assert.equal(worker.messages.length,1);client.dispose();
});

test('worker errors and clone failures reject without deadlocking future work', async () => {
  const instances=[];const client=createGridWorker({createWorker:()=>{const w=new FakeWorker();instances.push(w);return w;}});
  await assert.rejects(client.run({rows:[()=>1],columns:[]}),{name:'DataCloneError'});await tick();
  const one=client.run({rows:[1],columns:[]});instances[0].emit('error',{message:'crashed'});await assert.rejects(one,/crashed/);
  const two=client.run({rows:[2],columns:[]});instances[1].complete([2]);await two;client.dispose();
});

test('dispose rejects queued/running work and run after disposal; timeout stops active worker', async () => {
  const worker=new FakeWorker();const client=createGridWorker({createWorker:()=>worker});
  await assert.rejects(client.run({rows:[1],columns:[]},{timeoutMs:1}),{name:'AbortError'});
  assert.equal(worker.terminated,true);client.dispose();await assert.rejects(client.run({rows:[],columns:[]}),/disposed/);
  const pending=createGridWorker({createWorker:()=>new FakeWorker()});const one=pending.run({rows:[],columns:[]});const two=pending.run({rows:[],columns:[]});
  pending.dispose();await assert.rejects(one,{name:'AbortError'});await assert.rejects(two,{name:'AbortError'});
});

test('actual worker entry applies typed filtering and sorting off-thread', async () => {
  const {Worker: NodeWorker} = await import('node:worker_threads');
  const entry = new URL('../src/worker-entry.js', import.meta.url).href;
  const client = createGridWorker({createWorker: () => {
    const instance = new NodeWorker(`const {parentPort}=require('node:worker_threads'); globalThis.self={addEventListener:(type,listener)=>parentPort.on(type,data=>listener({data})),postMessage:data=>parentPort.postMessage(data)}; import(${JSON.stringify(entry)});`, {eval: true});
    const listeners = new Map();
    return {
      postMessage: message => instance.postMessage(message),
      terminate: () => instance.terminate(),
      addEventListener(type, listener) {
        const wrapped = type === 'message' ? data => listener({data}) : error => listener({message:error.message});
        const byType = listeners.get(type) ?? new Map(); byType.set(listener,wrapped); listeners.set(type,byType); instance.on(type,wrapped);
      },
      removeEventListener(type, listener) {const byType=listeners.get(type); const wrapped=byType?.get(listener); if(wrapped)instance.off(type,wrapped); byType?.delete(listener);},
    };
  }});
  try {
    const rows = await client.run({rows:[{value:3},{value:1},{value:2}],columns:[{id:'value'}],filterModel:{type:'number',columnId:'value',operator:'greaterThan',value:1},sort:[{id:'value',direction:'desc'}]}, {timeoutMs:5000});
    assert.deepEqual(rows,[{value:3},{value:2}]);
    await assert.rejects(client.run({rows:[],columns:[{id:'value'}],filterModel:{type:'number',columnId:'missing',operator:'equals',value:1}}, {timeoutMs:5000}), /column/i);
  } finally {client.dispose();}
});
