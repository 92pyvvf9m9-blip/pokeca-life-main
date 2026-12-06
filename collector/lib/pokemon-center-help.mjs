import { htmlToText } from "./html.mjs";
import { parseDateRange } from "./dates.mjs";

/** Rules need explicit purchase-history language, not an identity check,
 * a purchase limit, past purchases mentioned in boilerplate, or silence. */
export function purchaseHistoryRequirement(text = "") {
  const clauses = String(text).normalize("NFKC").split(/[。\n]/)
    .filter(clause => /(?:購入|注文|お買い上げ)履歴/.test(clause));
  const evidence = clauses.join("\n");
  if (/(?:履歴.{0,15}(?:不要|問わず|なくても(?:応募|申込み?)でき)|(?:履歴の有無|過去の購入歴).{0,10}(?:問わず|不問))/.test(evidence)) {
    return /履歴.{0,30}(?:優先|当選しやす|当選確率が上が)/.test(evidence) ? "priority" : "not_required";
  }
  if (/履歴.{0,30}(?:優先|当選しやす|当選確率が上が)/.test(evidence)) return "priority";
  if (/履歴.{0,25}(?:必須|が必要|のある方(?:のみ|限定)|がない方は(?:応募|申し込み)できません)/.test(evidence)) return "required";
  return "unknown";
}

function exactOfficialUrl(value, host) {
  try {
    const u = new URL(value);
    return u.protocol === "https:" && u.hostname === host && !u.username && !u.password && !u.port ? u : null;
  } catch { return null; }
}

export function parsePokemonCenterHelp(source, html, collectedAt) {
  const url = exactOfficialUrl(source.url, "www.support.pokemoncenter-online.com");
  if (!url || !/-[a-f0-9]{24}$/i.test(url.pathname)) return null;
  const article = /<article\b[^>]*>[\s\S]*?<\/article>/i.exec(html)?.[0];
  if (!article) return null;
  const evidence = htmlToText(article).normalize("NFKC");
  const product = /[【\[]抽選応募受付商品[】\]][^\S\n]*\n+(ポケモンカードゲーム[^\n]+)/.exec(evidence)?.[1]?.trim();
  const row = (label) => evidence.match(new RegExp(`(?:^|\\n|各種期間\\s+)${label}[^\\S\\n]+([^\\n]+)`))?.[1]?.trim() || "";
  const applyText = row("応募受付期間");
  const resultText = row("抽選結果発表日");
  const purchaseText = row("注文期間");
  const apply = parseDateRange(applyText, new Date(collectedAt));
  if (!product || !apply.start?.date || !apply.end?.date || !apply.start?.time || !apply.end?.time
      || !/国内|発送予定|配送/.test(row("お届け時期"))) return null;
  const action = exactOfficialUrl(source.applicationNoticeUrl, "www.pokemoncenter-online.com");
  const actionUrl = action?.pathname === "/news/" && /^\d{8}$/.test(action.searchParams.get("id") || "")
    ? action.href : "";
  const instructions = /本人認証済み枠/.test(evidence) && /本人未認証枠/.test(evidence)
    ? "本人認証済み枠と未認証枠のどちらか一方に応募。各枠の条件は公式案内を確認してください。"
    : "応募方法は公式案内を確認してください。";
  return { product, applyText, resultText, purchaseText, evidence, actionUrl, instructions };
}
