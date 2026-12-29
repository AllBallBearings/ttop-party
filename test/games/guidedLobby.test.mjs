import test from 'node:test';
import assert from 'node:assert/strict';
import {GAME_CATALOG,getGameDefinition} from '../../public/js/shared/gameCatalog.js';
import {HostController} from '../../public/js/hostController.js';
import {createClientGame} from '../../public/js/games/registry.js';
const roster=[{id:'h',name:'Host',connected:true,isHost:true,color:'#aaa'}];
test('Only the four supported games are publicly selectable and retired IDs cannot start',()=>{
 assert.deepEqual(GAME_CATALOG.map(g=>g.id),['stickman-showdown','crashout','pixel-hoops','tabletop-basketball']);
 assert.ok(GAME_CATALOG.every(g=>g.status==='playable'));
 let started=0;
 const host=new HostController({sendRelay(){},onHostRosterChange(){},onLocalGameStarted(){started++},onLocalState(){},onLocalReturnedLobby(){}});
 host.activate(roster);
 for(const id of ['panda-ramen','sumo-bumper','king-of-qr']){
  assert.equal(getGameDefinition(id),null);host.selectGame(id);host.startGame(id);
  assert.equal(createClientGame(id,null,null,null,null),null);
 }
 assert.equal(started,0);assert.equal(host.selectedGameId,'stickman-showdown');host.deactivate();
});
test('A host can explicitly share a bounded, session-only network label; new sessions start empty',()=>{
 let meta;
 const options={sendRelay(){},onHostRosterChange:m=>meta=m,onLocalGameStarted(){},onLocalState(){},onLocalReturnedLobby(){}};
 const host=new HostController(options);host.setHostNetworkName('Ignored');host.activate(roster);assert.equal(meta.hostNetworkName,'');
 host.setHostNetworkName('  Example Wi-Fi  ');assert.equal(meta.hostNetworkName,'Example Wi-Fi');
 host.setHostNetworkName('x'.repeat(64));assert.equal(meta.hostNetworkName.length,32);
 host.setHostNetworkName('');assert.equal(meta.hostNetworkName,'');host.deactivate();
 const next=new HostController(options);next.activate(roster);assert.equal(meta.hostNetworkName,'');next.deactivate();
});
