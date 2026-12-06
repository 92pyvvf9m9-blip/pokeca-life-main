import test from "node:test";
import assert from "node:assert/strict";
import { officialProduct, reconcileOfficialProducts } from "../lib/official-product-list.mjs";

const base = { productType: "拡張パック", productTitle: "ハイクラスパック「テラスタルフェスex」",
  releaseDate: "2024年12月 6日（金）", tumbsImg: "/products/2024/images/sv8a.jpg", link_detailPage: "/ex/sv8a/" };

test("record keeps official title, release date and package together and preserves curated ID", () => {
  const items = reconcileOfficialProducts([{row:base,kind:"expansion"}, {row:base,kind:"expansion"}],
    [{id:"legacy",name:"ハイクラスパック テラスタルフェスex",releaseDate:"2026-11-30",imagePath:"event.jpg"}], new Date("2026-12-06T12:00:00Z"));
  assert.equal(items.length, 1);
  assert.equal(items[0].id, "legacy");
  assert.equal(items[0].year, 2024);
  assert.equal(items[0].releaseDate, "2024-12-06");
  assert.equal(items[0].imagePath, "https://www.pokemon-card.com/products/2024/images/sv8a.jpg");
  assert.equal(items[0].officialUrl, "https://www.pokemon-card.com/ex/sv8a/");
});

test("unrelated banners and out-of-scope listings are not products", () => {
  assert.equal(officialProduct({...base,tumbsImg:"/assets/event.jpg"}, "expansion"), null);
  assert.equal(officialProduct({...base,tumbsImg:"//evil.example/products/2024/images/sv8a.jpg"}, "expansion"), null);
  assert.equal(officialProduct({...base,releaseDate:"2026年 2月30日"}, "expansion"), null);
  assert.equal(officialProduct({...base,productType:"構築デッキ",productTitle:"バトルアカデミー"}, "construction"), null);
  assert.equal(officialProduct({...base,productType:"その他の商品",productTitle:"カードイラストフィギュアコレクション"}, "others"), null);
});

test("same shared launch page never collapses different variants", () => {
  const rows = ["イーブイex", "ゾロア＆ゾロアークex", "ニャオハ＆マスカーニャex"].map((variant,i) => ({
    kind: "construction", row: {...base, productType:"構築デッキ", productTitle:`スターターセットex ${variant}`,
      tumbsImg:`/products/2026/images/starter${i}.jpg`,releaseDate:"2026年 7月31日（金）",link_detailPage:"/ex/me/"},
  }));
  assert.equal(new Set(reconcileOfficialProducts(rows, [], new Date("2026-12-06T12:00:00Z")).map(p => p.id)).size, 3);
});
