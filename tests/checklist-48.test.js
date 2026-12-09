const test=require('node:test'),a=require('node:assert/strict'),g=require('../assets/bp-checklist-48.js');
const values=()=>Object.fromEntries(g.tasks.map(t=>[t.id,{role:t.role,status:'À faire',date:''}]));
test('seven independent actions',()=>a.equal(new Set(g.tasks.map(t=>t.id)).size,7));
test('default dates are explanatory',()=>a.equal(g.plan(values())[0].date,'Dès maintenant'));
test('valid assigned dates',()=>{let x=values();x.reception.date='2026-12-15';a.equal(g.plan(x)[0].date,'2026-12-15');});
test('unknown role rejected',()=>{let x=values();x.reception.role='unknown';a.throws(()=>g.plan(x));});
test('unknown status rejected',()=>{let x=values();x.reception.status='Certified';a.throws(()=>g.plan(x));});
test('invalid date rejected',()=>{let x=values();x.reception.date='hello';a.throws(()=>g.plan(x));});
test('CSV rows and formula escape',()=>{const r=g.plan(values());a.equal(g.csv(r).split('\r\n').length,8);a.ok(g.csv([{label:'=CMD()',role:'a',date:'b',status:'c',proof:'d'}]).includes("'=CMD()"));});
