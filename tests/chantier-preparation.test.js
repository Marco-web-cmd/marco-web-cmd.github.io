const test=require('node:test'),a=require('node:assert/strict'),g=require('../assets/bp-preparation.js');
test('valid needs',()=>a.deepEqual(g.rows('Peinture | 3 | L | 10'),[{desc:'Peinture',qte:3,u:'L',pu:10}]));
test('unknown quantity rejected',()=>a.throws(()=>g.rows('Peinture | | L | 10')));
test('reversed dates rejected',()=>a.throws(()=>g.plan({start:'2027-01-11',end:'2027-01-10'})));
test('empty planning accepted',()=>a.deepEqual(g.plan({}).materials,[]));
test('catalogue price',()=>a.deepEqual(g.item('Peinture','m²','12,50'),{label:'Peinture',unit:'m²',sale_price:12.5}));
test('catalogue invalid price',()=>a.throws(()=>g.item('Peinture','m²','')));
