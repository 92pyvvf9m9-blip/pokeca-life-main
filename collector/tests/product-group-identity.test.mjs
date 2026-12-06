import test from 'node:test';
import assert from 'node:assert/strict';
import { expandCatalogGroupCandidates } from '../lib/product-group-expander.mjs';

test('expanded product members receive unique external IDs', () => {
  const catalog = [
    { id:'group', name:'スターターセットex 3種', category:'商品グループ', releaseDate:'2026-07-31' },
    { id:'evee', name:'スターターセットex イーブイex', category:'構築済みデッキ', releaseDate:'2026-07-31' },
    { id:'zoro', name:'スターターセットex ゾロア＆ゾロアークex', category:'構築済みデッキ', releaseDate:'2026-07-31' },
    { id:'nya', name:'スターターセットex ニャオハ＆マスカーニャex', category:'構築済みデッキ', releaseDate:'2026-07-31' },
  ];
  const result = expandCatalogGroupCandidates([{ externalId:'source-1', product:'スターターセットex 3種', expandCatalogGroup:true }], catalog);
  assert.equal(result.items.length, 3);
  assert.equal(new Set(result.items.map(x=>x.externalId)).size, 3);
  assert.ok(result.items.every(x=>x.externalId.startsWith('source-1::')));
});

test("a 9-item set sold as one SKU never fuzzy-matches the booster pack or a single variant", async () => {
  const {matchCatalogProduct,isThirtyAnniversaryNineSet}=await import("../lib/quality-gate.mjs");
  const products=[{id:"pack",name:"拡張パック 30th CELEBRATION",aliases:["30th CELEBRATION"]},
    {id:"variant",name:"30th CELEBRATION カードセット フシギダネ・ヒトカゲ・ゼニガメ"}];
  const bundle="30th CELEBRATION カードセット（9種セット）";
  assert.equal(isThirtyAnniversaryNineSet(bundle),true);
  assert.equal(matchCatalogProduct(bundle,products),null);
  assert.equal(matchCatalogProduct("拡張パック 30th CELEBRATION",products)?.id,"pack");
});
