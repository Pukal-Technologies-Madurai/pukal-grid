import {performance} from 'node:perf_hooks';
import {buildRowModel,windowRange,aggregate} from './src/core.js';
const rows=Array.from({length:1_000_000},(_,id)=>({id,value:(id*7919)%100000}));
for(const [name,run] of Object.entries({passthrough:()=>buildRowModel(rows,[{id:'value'}]),sortMillion:()=>buildRowModel(rows,[{id:'value'}],{sort:[{id:'value',direction:'asc'}]}),filterMillion:()=>buildRowModel(rows,[{id:'value'}],{filters:{value:v=>v>50000}}),aggregateMillion:()=>aggregate(rows.map(r=>r.value)),window:()=>windowRange(rows.length,18000000,480,36,5)})){const start=performance.now();const result=run();console.log(JSON.stringify({name,rows:rows.length,ms:+(performance.now()-start).toFixed(3),resultSize:result.length??result.count??result.end-result.start}));}
