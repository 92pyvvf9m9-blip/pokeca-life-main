import test from 'node:test';
import assert from 'node:assert/strict';

await import('../../lottery-identity-core.js');
const identity = globalThis.PokecaLotteryIdentityCore;

test('同じ応募URLでも商品が違えば別抽選として保持する', () => {
  const base = { shop: 'カードショップA', url: 'https://example.com/lottery', applyEndDate: '2026-07-28' };
  assert.notEqual(
    identity.identity({ ...base, product: 'ストームエメラルダ' }),
    identity.identity({ ...base, product: 'アビスアイ' })
  );
});

test('同じURL・店舗・商品・締切はURL表記差があっても同じ抽選になる', () => {
  const a = { shop: 'カードショップA', product: 'ストームエメラルダ', applyEndDate: '2026-07-28', url: 'https://example.com/lottery?utm_source=x' };
  const b = { shop: 'カードショップA', product: 'ストームエメラルダ', applyEndDate: '2026-07-28', url: 'https://example.com/lottery' };
  assert.equal(identity.identity(a), identity.identity(b));
});

test('同じ応募先・商品・受付期間なら店舗名や9種表記の違いをまとめる', () => {
  const a = { shop: 'エディオン', product: '30th CELEBRATION カードセット（9種類セット）', applyStartDate: '2026-10-02', applyEndDate: '2026-10-04', url: 'https://example.com/draw' };
  const b = { shop: 'トレカ・キャピタル', product: '30th CELEBRATION カードセット 全9種セット', applyStartDate: '2026-10-02', applyEndDate: '2026-10-04', url: 'https://example.com/draw?utm_source=mail' };
  assert.equal(identity.identity(a), identity.identity(b));
});

test('同じURLと商品でも締切が違う再抽選は別件になる', () => {
  const base = { shop: 'カードショップA', product: 'ストームエメラルダ', url: 'https://example.com/lottery' };
  assert.notEqual(identity.identity({ ...base, applyEndDate: '2026-07-28' }), identity.identity({ ...base, applyEndDate: '2026-08-05' }));
});

test('GoogleフォームURLを正規化する', () => {
  const direct = identity.normalizeHttpUrl('https://docs.google.com/forms/d/e/FORM_ID/viewform?utm_source=x');
  assert.equal(direct, 'https://docs.google.com/forms/d/e/FORM_ID/viewform');
});

test('公開・管理者の30周年BOX表記差だけを統合する', () => {
  const base = {
    url: 'https://form.amiami.jp/draw20261204',
    applyStartDate: '2026-12-04',
    applyEndDate: '2026-12-08',
    product: '拡張パック 30th CELEBRATION'
  };
  const manual = { ...base, product: '拡張パック 30th CELEBRATION ＢＯＸ' };
  assert.equal(identity.identity(base), identity.identity(manual));
  assert.notEqual(identity.legacyIdentity(base), identity.legacyIdentity(manual));
  for (const product of ['30th CELEBRATION FUTURISTIC BOX', '30th CELEBRATION カードセット（9種セット）', '拡張パック ニンジャスピナー']) {
    assert.notEqual(identity.identity(base), identity.identity({ ...manual, product }));
  }
  assert.notEqual(identity.identity(base), identity.identity({ ...manual, applyEndDate: '2026-12-20' }));
});

test('GANGIの修正済み名称だけを対象の応募先に限って統合する', () => {
  const deck = { url: 'https://www.gangi.co.jp/blog/drawsale-726', applyEndDate: '2026-12-09', product: 'デッキビルドBOX ステラミラクル' };
  const old = { ...deck, product: '拡張パック ステラミラクル' };
  assert.equal(identity.identity(deck), identity.identity(old));
  const otherUrl = 'https://example.com/different-draw';
  assert.notEqual(identity.identity({...deck, url:otherUrl}), identity.identity({...old, url:otherUrl}));
});
