import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const path=new URL('../../public/assets/tabletop-basketball/',import.meta.url);
test('recorded movement asset has complete, distinct normalized clip samples and measured contact metadata',()=>{
 const doc=JSON.parse(readFileSync(new URL('motions.json',path),'utf8'));
 assert.equal(doc.version,1);assert.equal(doc.fps,30);assert.equal(doc.stride,doc.bones.length*4+3);
 assert.ok(doc.bones.includes('thigh_l')&&doc.bones.includes('lowerarm_r'));
 const expected=['idle','run','drive','dribbleRun','dribbleIdle','defense','guard','pivot','juke','shoot','layup','pass','blockBase'];
 assert.deepEqual(Object.keys(doc.clips).sort(),expected.sort());
 for(const [name,c] of Object.entries(doc.clips)){
  const b=Buffer.from(c.data,'base64');assert.equal(b.length,c.frames*doc.stride*2);
  assert.ok(c.frames>5&&c.sourceEnd>c.sourceStart&&/^[a-f0-9]{64}$/.test(c.sourceSha256));
  if(['shoot','layup','pass','blockBase'].includes(name))assert.ok(c.release>0&&c.release<1);
  for(let f=0;f<c.frames;f++){
   const base=f*doc.stride*2;
   for(let i=0;i<doc.bones.length;i++){
    let norm=0;for(let j=0;j<4;j++)norm+=(b.readInt16LE(base+(i*4+j)*2)/32767)**2;
    assert.ok(Math.abs(norm-1)<.001, name+' normalized quaternion');
   }
   const end=base+(doc.stride-3)*2;
   assert.ok(Math.abs(b.readInt16LE(end)/10000)<1);
   assert.ok(b.readInt16LE(end+2)>=0&&b.readInt16LE(end+4)>=0);
  }
 }
 assert.equal(new Set(Object.values(doc.clips).map(x=>x.data)).size,expected.length);
});
test('clothed athlete has three actual sparse sculpted face morphs and the same 53-joint skin',()=>{
 const b=readFileSync(new URL('athlete.glb',path));const d=JSON.parse(b.subarray(20,20+b.readUInt32LE(12)).toString());
 assert.deepEqual(d.meshes[0].extras.targetNames,['angular','rounded','long']);assert.equal(d.skins[0].joints.length,53);
 const skin=d.meshes[0].primitives.find(p=>d.materials[p.material].name==='SKIN');
 assert.ok(skin.targets.every(t=>d.accessors[t.POSITION].sparse.count>1000));
});
