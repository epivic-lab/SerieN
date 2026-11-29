import test from 'node:test';
import assert from 'node:assert/strict';
import {followingJourneyPose, followingView} from '../src/navigation.js';
import {createNetwork} from '../src/network.js';
import {Journey} from '../src/simulation.js';
import v06 from '../src/datasets/v06-r1a.json' with {type:'json'};

const delta=(a,b)=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)))*180/Math.PI;
for(const [name,dataset] of [['legacy',undefined],['v06',v06]]) {
 test(`Big Boy Follow: ${name} curve vertices stay continuous forward/reverse without moving the railway`,()=>{
  const network=createNetwork(dataset);
  let rawMax=0,smoothMax=0,samples=0;
  for(const edge of Object.values(network.edges).filter(e=>e.points.length>3&&e.length>70)) {
   const journey=new Journey(network,edge.id,20);
   const saved=JSON.stringify(journey.segments);
   for(const sign of [1,-1]) {
    let previous;
    for(let offset=20;offset<edge.length-20;offset+=.25){
     const at=sign===1?offset:edge.length-offset;
     const raw=journey.locate(at), original={...raw};
     const smooth=followingJourneyPose(journey,at,raw);
     assert.deepEqual(raw,original);
     assert.equal(smooth.x,raw.x);assert.equal(smooth.z,raw.z);
     assert.deepEqual(followingJourneyPose(journey,at,raw),smooth,'STOP must not drift');
     const view=followingView(smooth);
     assert.equal(view.target.x,raw.x);assert.equal(view.target.z,raw.z);
     if(previous){rawMax=Math.max(rawMax,delta(raw.angle,previous.raw));smoothMax=Math.max(smoothMax,delta(smooth.angle,previous.smooth));}
     previous={raw:raw.angle,smooth:smooth.angle};samples++;
    }
   }
   assert.equal(JSON.stringify(journey.segments),saved);
  }
  console.log(JSON.stringify({scenario:name,samples,rawMaxDegrees:rawMax,fixedMaxDegrees:smoothMax}));
  assert.ok(samples>1000);
  assert.ok(rawMax>(name==='v06'?.5:.1),'baseline must reproduce polyline camera jumps');
  assert.ok(smoothMax<.12,`smooth yaw jump ${smoothMax} degrees/0.25mm`);
  assert.ok(smoothMax<rawMax*(name==='v06'?.2:.6));

 });
}
