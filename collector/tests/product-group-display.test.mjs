import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
const root=new URL('../../',import.meta.url);
const html=readFileSync(new URL('index.html',root),'utf8');
const catalog=JSON.parse(readFileSync(new URL('product-catalog.json',root),'utf8')).products;
const extract=(a,b)=>html.slice(html.indexOf('function '+a+'('),html.indexOf('function '+b+'('));
const functions=extract('normalizeCatalogText','productImagePath')+
  extract('catalogProductReleaseState','productLotteryRelevant')+
  extract('catalogProductStats','productLotteryRowHTML');
const harness=(products,entries=[])=>{
  const registry={'#productGroupSummary':{},'#productGroupList':{innerHTML:'',querySelectorAll:()=>[]},'#lotterySearch':{value:''}};
  const mocks='const $=s=>registry[s],esc=x=>String(x),catalogProductThumbnailHTML=()=>"",displayLotteryProduct=s=>s||"",productCatalogState={products},PRODUCT_CATALOG_FALLBACK={products},currentLotteryBaseItems=()=>lotteries,catalogProductSearchTexts=p=>[p.name,...(p.aliases||[])].map(normalizeCatalogText),productLotteryRelevant=()=>true,isLotteryActive=x=>x.status==="open",isLotteryUpcoming=x=>x.status==="upcoming",isLotteryAnnounced=x=>x.notice===true,isLotteryOngoing=()=>true,isLotteryHistory=x=>x.status==="ended",collectTodayDeadlineEvents=()=>[],lotteryPeriodData=x=>({apply:{startDate:x.applyStartDate,endDate:x.applyEndDate}}),openProductYears=new Set();let productYearsInitialized=false;';
  return new Function('products','lotteries','registry',mocks+functions+
    'return {findCatalogProductForLottery,catalogProductReleaseState,catalogProductStats,renderProductGroups,list:registry["#productGroupList"]};')(products,entries,registry);
};
const inferno=catalog.find(p=>p.name==='拡張パック インフェルノX');
const anniversary=catalog.find(p=>p.id==='pcg-2026-09-16-001');
test('the four pictured merchants cannot put other products into Inferno X',()=>{
  const a=harness(catalog);
  for(const shop of ['ポケモンセンターオンライン','ToyShop POTATO KING','イオンスタイルオンライン','ドラゴンスター通販']){
    assert.equal(a.findCatalogProductForLottery({shop,product:'拡張パック 30th CELEBRATION',productCatalogId:inferno.id}).id,anniversary.id);
  }
  for(const product of ['拡張パック','拡張パック再販','ポケモンカード MEGA 拡張パック再販（4種から1種）','スペシャルデッキセットMEGA']){
    assert.equal(a.findCatalogProductForLottery({product,productCatalogId:inferno.id}),null);
  }
  assert.equal(a.findCatalogProductForLottery({product:'インフェルノＸ 30パックセット'}).id,inferno.id);
});
test('same anniversary branding is not identity and useful aliases still work',()=>{
  const a=harness(catalog);
  assert.equal(a.findCatalogProductForLottery({product:'ポケモンカードゲーム MEGA 拡張パック 30周年',displayProduct:'拡張パック 30th CELEBRATION 20パックセット'}).id,anniversary.id);
  assert.equal(a.findCatalogProductForLottery({product:'30th CELEBRATION FUTURISTIC BOX'}).id,'pcg-2026-09-16-002');
  assert.equal(a.findCatalogProductForLottery({product:'拡張パック 30th CELEBRATION',displayProduct:'インフェルノX'}),null);
  assert.equal(a.findCatalogProductForLottery({product:'スペシャルデッキセットMEGA',displayProduct:'スペシャルデッキセットMEGA メガオーダイル・メガカイリュー・メガゲンガー'}).id,'pcg-2026-11-13-ac874f212f99');
  assert.equal(harness([{id:'a',name:'テストパック'},{id:'b',name:'テストパック'}]).findCatalogProductForLottery({product:'テストパック',productCatalogId:'a'}),null);
});
test('release date changes at midnight in Japan, not at the phone timezone',()=>{
  const a=harness(catalog);
  const future={releaseDate:'2027-01-01'};
  assert.equal(a.catalogProductReleaseState(future,new Date('2026-12-31T14:59:59Z')),'prerelease');
  assert.equal(a.catalogProductReleaseState(future,new Date('2026-12-31T15:00:00Z')),'released');
  assert.equal(a.catalogProductReleaseState({releaseDate:'2027-02-30'}),'unknown');
});
test('future-product cards only count confirmed presales and never show the regular retail badge',()=>{
  const future={id:'future',name:'テスト新弾',year:2099,releaseDate:'2099-01-01'};
  const rows=[
    {id:'confirmed',status:'open',type:'通販',product:'テスト新弾',url:'https://example.com/official',verified:true,applyStartDate:'2098-12-01'},
    {id:'unconfirmed',status:'open',type:'通販',product:'テスト新弾'},
    {id:'other',status:'open',type:'通販',product:'拡張パック インフェルノX',url:'https://example.com/official',verified:true,applyStartDate:'2098-12-01',productCatalogId:'future'}
  ];
  const a=harness([future,inferno],rows);
  assert.deepEqual(a.catalogProductStats(future).items.map(row=>row.id),['confirmed']);
  a.renderProductGroups();
  assert.match(a.list.innerHTML,/product-active-badge zero">発売前/);
  assert.match(a.list.innerHTML,/先行受付中 <b>1<\/b>/);
  assert.doesNotMatch(a.list.innerHTML,/通販 <b>|過去35日 <b>/);
  const empty=harness([future],rows.slice(1));empty.renderProductGroups();
  assert.match(empty.list.innerHTML,/確認できた先行抽選・予約はありません/);
});
