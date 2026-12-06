import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseSourceDocument } from "../lib/parser.mjs";
import { purchaseHistoryRequirement } from "../lib/pokemon-center-help.mjs";
import { MAINTAINED_SOURCES } from "../lib/maintained-sources.mjs";
import { discoverCandidateLinksDetailed } from "../lib/discovery.mjs";

const exec = promisify(execFile);
const now = "2026-12-06T10:30:00Z";
const source = MAINTAINED_SOURCES.find(s => s.id === "pokemon-center-help-202612-1");
const product = "拡張パック 30th CELEBRATION";
const fixture = `<article>
<h1>ポケモンカード抽選販売</h1>
<p>【抽選応募受付商品】</p><p>ポケモンカードゲーム MEGA 拡張パック「30th CELEBRATION」BOX</p>
<table><tr><th>各種期間</th><th>応募受付期間</th><td>12月1日（火）14時00分～12月7日（月）16時59分</td></tr>
<tr><th>抽選結果発表日</th><td>12月16日（水）15時00分以降</td></tr>
<tr><th>注文期間</th><td>12月16日（水）15時00分～12月21日（月）16時59分</td></tr>
<tr><th>お届け時期</th><td>2027年4月10日～4月25日発送予定</td></tr></table>
<p>本人認証済み枠と本人未認証枠</p>
</article>`;

test("official help article provides precise signup, result and order times, not the shipping dates", () => {
  const [item] = parseSourceDocument(source, fixture, now);
  assert.equal(item.type, "通販");
  assert.equal(item.area, "全国");
  assert.equal(item.applyStartDate, "2026-12-01");
  assert.equal(item.applyEndDate, "2026-12-07");
  assert.equal(item.applyEndTime, "16:59");
  assert.equal(item.resultStartTime, "15:00");
  assert.equal(item.purchaseEndDate, "2026-12-21");
  assert.equal(item.purchaseHistoryRequirement, "unknown");
  assert.equal(item.url, source.applicationNoticeUrl);
  assert.deepEqual(parseSourceDocument({ ...source, url: source.url.replace("www.support.", "fake.") }, fixture, now), []);
  assert.deepEqual(parseSourceDocument(source, fixture.replace("16時59分", ""), now), []);
});

test("discovery only accepts official support product-lottery article links", () => {
  const index = MAINTAINED_SOURCES.find(s => s.id === "pokemon-center-help-list");
  const result = discoverCandidateLinksDetailed(index, `
    <a href="${source.url}">ポケモンカードゲーム 拡張パックの抽選販売</a>
    <a href="https://bad.example/promo-6b0559a61c51293dad0bcc79">ポケモンカード抽選販売</a>
    <a href="/post-6b0559a61c51293dad0bcc78">ポケモンカード抽選販売の配送状況</a>
  `);
  assert.deepEqual(result.candidates.map(a => a.url), [source.url]);
});

test("purchase-history wording distinguishes explicit conditions from identity/account qualification", () => {
  assert.equal(purchaseHistoryRequirement("期間内の購入履歴が必要です。"), "required");
  assert.equal(purchaseHistoryRequirement("購入履歴がなくても応募できます。購入履歴のある方を優先します。"), "priority");
  assert.equal(purchaseHistoryRequirement("購入履歴不要。"), "not_required");
  assert.equal(purchaseHistoryRequirement("本人認証が必要です。注文履歴からお支払いください。"), "unknown");
});

test("validated partial publication drops only the same-ID undated manual placeholder and preserves other rounds and failed-source records", { timeout: 20_000 }, async () => {
  const temp = await mkdtemp(join(tmpdir(), "pokeca-official-"));
  const f = name => join(temp, name);
  const old = { id: "pc-manual-real", externalId: "pc-manual-real", shop: source.name, product, url: source.applicationNoticeUrl,
    announcementUrl: source.applicationNoticeUrl, manualEntry: true, adminPublished: true, verified: true, qualityVersion: 2 };
  const confirmed = { ...old, applyEndDate: "2026-12-07", applyEndTime: "16:59" };
  const historical = { ...old, id: "different-round", externalId: "different-round", applyEndDate: "2026-12-03",
    url: "https://www.pokemoncenter-online.com/news/?id=20261101" };
  const priorFailed = { ...confirmed, id: "other-store", externalId: "other-store", shop: "テスト店舗", url: "https://other.invalid/draw" };
  try {
    await Promise.all([
      writeFile(f("mock.mjs"), `globalThis.fetch = async (url) => {
        if (String(url) === ${JSON.stringify(source.url)}) {
          const res = new Response(${JSON.stringify(fixture)}, { status: 200, headers: { "Content-Type": "text/html" } });
          Object.defineProperty(res, "url", {value: String(url)});
          return res;
        }
        return new Response(null, { status: 404 });
      };`),
      writeFile(f("sources.json"), JSON.stringify({ sources: [source, { ...source, id: "outage", url: "https://other.invalid/" }] })),
      writeFile(f("feed.json"), JSON.stringify({ lotteries: [
        { ...old, announcementOnly: true, announcedUpcoming: true }, historical, priorFailed
      ] })),
      writeFile(f("manual.json"), JSON.stringify({ lotteries: [confirmed] })),
    ]);
    const result = await exec(process.execPath, ["--import", f("mock.mjs"), "collector/collector.mjs"], { env: {
      ...process.env, X_API_BEARER_TOKEN: "", POKECA_X_SOURCES_PATH: f("absent.json"),
      POKECA_NOW: now, POKECA_ALLOW_VALIDATED_PARTIAL: "1", POKECA_SOURCES_PATH: f("sources.json"),
      POKECA_FEED_PATH: f("feed.json"), POKECA_MANUAL_LOTTERIES_PATH: f("manual.json"),
      POKECA_STATUS_PATH: f("status.json"), POKECA_REVIEW_PATH: f("review.json"),
      POKECA_QUALITY_STATUS_PATH: f("quality.json"), POKECA_DISCOVERY_STATE_PATH: f("state.json"),
    } });
    assert.match(result.stdout, /"autoCollectedCount": 1/);
    const feed = JSON.parse(await readFile(f("feed.json"), "utf8"));
    assert.equal(feed.meta.status, "partial");
    assert.equal(feed.meta.failedSourceCount, 1);
    assert.ok(!feed.lotteries.some(item => item.id === old.id && !item.applyEndDate));
    assert.ok(feed.lotteries.some(item => item.applyEndTime === "16:59" && item.shop === source.name));
    assert.ok(feed.lotteries.some(item => item.id === historical.id));
    assert.ok(feed.lotteries.some(item => item.id === priorFailed.id));
    assert.ok(!JSON.stringify(feed).includes("sourceUrl"));
    assert.deepEqual(JSON.parse(await readFile(f("manual.json"), "utf8")).lotteries, [confirmed]);
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});
