const test=require('node:test'),a=require('node:assert/strict');
const {room,paint,polygon}=require('../assets/bp-takeoff.js');
const v={length:5,width:4,height:2.5,openings:3,doors:.9};
const coords=rows=>rows.map(([x,y])=>({x,y}));
test('5 × 4 m room, 3 m² openings and 90 cm passage',()=>{
  a.deepEqual(room(v),{area:20,perimeter:18,gross:45,net:42,base:17.1,volume:50});
});
test('L shaped 5 × 4 m minus 2 × 2 m, calibrated with 100 px = 1 m',()=>{
  const points=coords([[0,0],[100,0],[0,0],[500,0],[500,200],[300,200],[300,400],[0,400]]);
  for(const p of [points,points.map(({x,y})=>({x:400-y,y:x}))])
    a.deepEqual(polygon(p,1),{area:16,perimeter:18});
});
test('ambiguous and impossible geometry rejected',()=>{
  a.throws(()=>polygon(coords([[0,0],[0,0],[0,0],[50,0],[50,50]]),1));
  a.throws(()=>polygon(coords([[0,0],[100,0],[0,0],[50,50],[0,50],[50,0]]),1),/croise/);
  for(const bad of [{height:''},{width:-1},{doors:20},{openings:46}])a.throws(()=>room({...v,...bad}));
});
test('paint including ceiling, waste, preparation, labour, HT coefficient',()=>{
  const job={ceiling:true,loss:10,coats:2,primerYield:10,finishYield:11,prep:15,work:10,primerCost:5,finishCost:10,hourly:40,coeff:1.25};
  const r=paint(room(v),job);
  for(const [key,expected] of Object.entries({primer:6.82,finish:12.4,prep:15.5,work:31,materials:158.1,labor:1860,sale:2522.625}))
    a.ok(Math.abs(r[key]-expected)<1e-8,key);
  for(const bad of [{coats:1.5},{hourly:''},{primerYield:0}])a.throws(()=>paint(room(v),{...job,...bad}));
});
