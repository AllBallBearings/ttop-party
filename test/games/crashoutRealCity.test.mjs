import test from 'node:test';
import assert from 'node:assert/strict';
import {makeRealBoard,damageRealCity,disposeRealCity,makeRealBackdrop,makeRealSky,disposeRealBackdrop} from '../../public/js/games/crashoutRealCity.js';
import {cityLots} from '../../public/js/shared/crashoutScene.js';
import {courses} from '../../public/js/shared/crashoutCourses.js';

test('all realistic world variants keep shared physics envelopes, indexed PBR and bounded lot draws',()=>{
  for(let i=0;i<courses.length;i++){
    const board=makeRealBoard(courses[i],i);
    assert.equal(board.userData.lots.length,16);
    assert.equal(board.children.length,i<2?34:33);
    assert.equal(board.children.filter(x=>x.visible).length,i<2?18:17);
    for(let j=0;j<16;j++){
      const lot=board.userData.lots[j],orig=cityLots(i)[j];
      for(const key of ['x','z','n','floors','height','yaw','spec'])assert.deepEqual(lot[key],orig[key]);
      assert.ok(lot.mesh.material.isMeshStandardMaterial);
      const g=lot.mesh.geometry;
      assert.ok(g.index.count>0);
      assert.equal(g.attributes.position.count,g.attributes.normal.count);
      assert.equal(g.attributes.position.count,g.attributes.uv.count);
      assert.ok(lot.chunks.every(ch=>ch.end>ch.start));
    }
    const total=board.children.reduce((n,c)=>n+c.geometry.index.count/3,0);
    assert.ok(total<240000);
    disposeRealCity(board);
  }
});
test('city damage separates structural pieces, exposes rubble only where struck, and exact replay restore',()=>{
  for(const idx of [0,1,2,3]){
    const board=makeRealBoard(courses[idx],idx), lot=board.userData.lots[1],g=lot.mesh.geometry;
    const p=g.attributes.position.array.slice(),n=g.attributes.normal.array.slice(),c=g.attributes.color.array.slice();
    const unaffected=board.userData.lots[2].mesh.geometry.attributes.position.array.slice();
    const damaged=Array(16).fill(0);damaged[1]=.9;
    damageRealCity(board,damaged);
    assert.equal(lot.damage,.9);
    assert.ok(lot.debris.visible);
    assert.ok(!board.userData.lots[2].debris.visible);
    assert.notDeepEqual(g.attributes.position.array,p);
    assert.notDeepEqual(g.attributes.normal.array,n);
    assert.notDeepEqual(g.attributes.color.array,c);
    assert.deepEqual(board.userData.lots[2].mesh.geometry.attributes.position.array,unaffected);
    const pp=g.attributes.position.array.slice(),nn=g.attributes.normal.array.slice();
    damageRealCity(board,Array(16).fill(0));
    assert.equal(lot.damage,0);
    assert.ok(!lot.debris.visible);
    assert.deepEqual(g.attributes.position.array,p);
    assert.deepEqual(g.attributes.normal.array,n);
    assert.deepEqual(g.attributes.color.array,c);
    damageRealCity(board,damaged);
    assert.deepEqual(g.attributes.position.array,pp);assert.deepEqual(g.attributes.normal.array,nn);
    disposeRealCity(board);
  }
});
test('preview-only backdrop and sky can be independently disposed',()=>{
  const backdrop=makeRealBackdrop(3),sky=makeRealSky();
  assert.ok(backdrop.material.isMeshStandardMaterial);
  assert.ok(sky.material.isShaderMaterial);
  let disposed=false;backdrop.material.map.addEventListener('dispose',()=>disposed=true);
  disposeRealBackdrop(backdrop);assert.ok(disposed);
  sky.geometry.dispose();sky.material.dispose();
});
