import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import vm from 'node:vm';
const load = file=>readFileSync(new URL('../../'+file,import.meta.url),'utf8');
const html=load('index.html');
const original=JSON.parse(load('store-master.json'));
const data=JSON.parse(gunzipSync(Buffer.from(load('data/store-directory.json.gz.b64'),'base64')));
const pref=Object.keys(data.coverage);
function build(profile, origin, stores=[]){
  const c=vm.createContext({D:{stores},PREFECTURES:['全国',...pref],userProfile:{prefecture:profile},liveStoreLocation:origin,homeScopeInfo:()=>({areas:[profile]}),uid:()=>crypto.randomUUID()});
  vm.runInContext(html.slice(html.indexOf('function normalizeStoreKey'),html.indexOf('async function loadStoreMasterPayload')),c);
  vm.runInContext(html.slice(html.indexOf('function mergeStoreMaster'),html.indexOf('function linkLotteriesToStores')),c);
  vm.runInContext(html.slice(html.indexOf('function inferStorePrefecture'),html.indexOf('function formatStoreDistance')),c);
  return c;
}
test('official directory has every prefecture, stable store IDs and consistent numbers',()=>{
  assert.equal(pref.length,47);
  assert.equal(new Set(data.stores.map(s=>s.masterId)).size,data.stores.length);
  assert.ok(data.stores.length>2500);
  for(const p of pref){
    const rows=data.stores.filter(s=>s.prefecture===p);
    assert.equal(rows.length,data.coverage[p].importedCount);
    assert.ok(rows.some(s=>Number.isFinite(s.latitude)&&Number.isFinite(s.longitude)));
  }
  for(const prior of original.stores)assert.ok(data.stores.some(s=>s.masterId===prior.masterId));
});
test('current location ranks only allowed stores in all 47 prefectures, with unknown coordinates last',()=>{
  for(const p of pref){
    const c=build(p,{latitude:35.0,longitude:135.0});
    const rows=c.storesInDisplayOrder([...data.stores,{name:'距離不明店',prefecture:p}],'home');
    assert.ok(rows.length>1);
    assert.ok(rows.every(s=>s.prefecture===p));
    assert.equal(rows.at(-1)._distance,null);
    for(let i=1;i<rows.length;i++)assert.ok((rows[i-1]._distance??Infinity)<=(rows[i]._distance??Infinity));
    c.liveStoreLocation=null;
    assert.ok(c.storeDistanceOrigin());
    assert.ok(c.storesInDisplayOrder(data.stores,'home')[0]._distance!==null);
  }
});
test('nationwide ordering changes with location while chosen area remains independent',()=>{
  const south={name:'沖縄店',prefecture:'沖縄県',latitude:26.2,longitude:127.68};
  const north={name:'札幌店',prefecture:'北海道',latitude:43.06,longitude:141.35};
  const c=build('北海道',{latitude:26.18,longitude:127.66});
  assert.equal(c.storesInDisplayOrder([north,south],'all')[0].name,south.name);
  assert.equal(c.storesInDisplayOrder([north,south],'home')[0].name,north.name);
  c.liveStoreLocation={latitude:43.1,longitude:141.3};
  assert.equal(c.storesInDisplayOrder([north,south],'all')[0].name,north.name);
});
test('merge is idempotent and retains a saved store edit, coordinates and existing ID',()=>{
  const originalStore=original.stores[0];
  const saved={id:'my-store',...originalStore,memo:'メモ'};
  const c=build('広島県',null,[saved]);
  assert.equal(c.mergeStoreMaster(data),true);
  assert.equal(c.mergeStoreMaster(data),false);
  assert.equal(c.D.stores.length,data.stores.length);
  assert.equal(saved.id,'my-store');
  assert.equal(saved.memo,'メモ');
  assert.ok(Number.isFinite(saved.latitude)&&Number.isFinite(saved.longitude));
});
test('matching names in several prefectures do not attach a draw to the wrong store',()=>{
  const rows=[{name:'同名店',prefecture:'東京都',id:'t'},{name:'同名店',prefecture:'大阪府',id:'o'}];
  const c=build('東京都',null,rows);
  assert.equal(c.findStoreForLottery({shop:'同名店',type:'店舗',area:'全国'}),null);
  assert.equal(c.findStoreForLottery({shop:'同名店',type:'店舗',area:'大阪府',storeId:'t'}).id,'o');
  assert.equal(c.findStoreForLottery({shop:'同名店',type:'通販',area:'大阪府'}),null);
});
