import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import {cars,courses} from '../../public/js/shared/crashoutCourses.js';
import {decodeRealVehicle,makeRealVehicleFromData,updateRealVehicleDamage} from '../../public/js/games/crashoutRealVehicles.js';

const specs=[...cars,...Array.from(new Map(courses.flatMap(c=>c.traffic.map(l=>[l.spec.model,l.spec]))).values())];
async function asset(spec){
 const compressed=await readFile(new URL('../../public/assets/crashout-real/'+spec.model+'.rcv.gz',import.meta.url));
 const raw=gunzipSync(compressed);
 return {raw:raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength),size:compressed.length};
}
test('realistic vehicle pack includes independent authored and deformable models for every course',async()=>{
 assert.equal(specs.length,10);let total=0;
 for(const spec of specs){
  const {raw,size}=await asset(spec),data=decodeRealVehicle(raw);total+=size;
  assert.ok(data.positions.length/3>10000);
  assert.ok(data.indices.length/3>10000);
  assert.ok(data.components.some(p=>p[3]===16));
  assert.ok(data.components.some(p=>p[3]===3||p[3]===4));
  assert.ok(data.roles.includes(5));assert.ok(data.roles.includes(15));assert.ok(data.roles.includes(19));
  for(const position of data.positions)assert.ok(Number.isFinite(position));
  const car=makeRealVehicleFromData(spec,spec.paint??0xffffff,data);
  assert.equal(car.children.length,2);assert.ok(car.children[0].material.isMeshPhysicalMaterial);
  assert.equal(car.children[0].material.transparent,false);assert.equal(car.children[1].material.transparent,true);
  assert.equal(car.children[1].material.depthWrite,false);
  assert.ok(car.userData.realVehicle.radius>.30);
  car.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});
 }
 assert.ok(total<2.6e6,'compressed mobile asset pack budget');
});
test('realistic vehicle decoder checks malformed data and each car owns replay controls',async()=>{
 const spec=cars[0],{raw}=await asset(spec),data=decodeRealVehicle(raw);
 assert.throws(()=>decodeRealVehicle(raw.slice(0,20)),/dimensions/);
 const a=makeRealVehicleFromData(spec,spec.paint,data),b=makeRealVehicleFromData(spec,spec.paint,data);
 const u=a.userData.realVehicle.uniforms,v=b.userData.realVehicle.uniforms;
 assert.notEqual(u,v);assert.notEqual(a.children[0].geometry,b.children[0].geometry);
 updateRealVehicleDamage(a,.92,Math.PI/2,{speed:25,dt:.03,steer:.5});
 assert.equal(u.crDamage.value,.92);assert.equal(u.crDent.value,Math.PI/2);assert.ok(u.crSpin.value>0);
 assert.equal(v.crDamage.value,0);
 updateRealVehicleDamage(a,0,0);
 assert.equal(u.crDamage.value,0);assert.equal(u.crDent.value,0);
 updateRealVehicleDamage(a,4,NaN,{speed:NaN});assert.equal(u.crDamage.value,1);assert.equal(u.crDent.value,0);
 updateRealVehicleDamage(null,.5,0); // original fallback may still be visible during fetch
});
