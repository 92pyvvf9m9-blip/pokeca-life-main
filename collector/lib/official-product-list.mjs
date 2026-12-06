import { createHash } from "node:crypto";

export const PRODUCT_LIST_PAGE = "https://www.pokemon-card.com/products/";
export const PRODUCT_LIST_API = new URL("resultAPI.php", PRODUCT_LIST_PAGE).href;
export const PRODUCT_TYPES = {
  expansion: "拡張パック",
  construction: "構築デッキ",
  others: "その他の商品",
};
const excluded = /バトルアカデミー|フィギュア|モンコレ/i;
const labels = /[「」『』]/g;
export function catalogKey(value) {
  return String(value || "").normalize("NFKC").replace(labels, "").replace(/\s+/g, "").toLowerCase();
}
function officialUrl(value, fallback = "") {
  if (!value) return fallback;
  try {
    const url = new URL(value, PRODUCT_LIST_PAGE);
    if (url.protocol === "https:" && (url.hostname === "pokemon-card.com" || url.hostname.endsWith(".pokemon-card.com"))) return url.href;
  } catch {}
  return fallback;
}
export function officialProduct(row, kind) {
  if (row?.productType !== PRODUCT_TYPES[kind]) return null;
  const name = String(row.productTitle || "").replace(labels, " ").replace(/\s+/g, " ").trim();
  if (!name || excluded.test(name)) return null;
  if (kind === "others" && !/(?:カード(?:セット|…|・|×)|プロモカード|拡張パック|デッキ|スペシャルBOX)/i.test([name, row.description].join(" "))) return null;
  const date = String(row.releaseDate || "").match(/(\d{4})年\s*(\d{1,2})月\s*(\d{1,2})日/);
  const imagePath = officialUrl(row.tumbsImg);
  if (!date || !imagePath || !/^\/products\/\d{4}\/images\//.test(new URL(imagePath).pathname)) return null;
  const [, year, month, day] = date;
  const releaseDate = `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
  if (Number.isNaN(Date.parse(releaseDate)) || new Date(releaseDate).toISOString().slice(0, 10) !== releaseDate) return null;
  const price = String(row.priceTxt || "").match(/([\d,]+)\s*円/);
  return { year: Number(year), releaseDate, name, category: PRODUCT_TYPES[kind], officialUrl: officialUrl(row.link_detailPage, PRODUCT_LIST_PAGE), imagePath, ...(price ? { priceYen: Number(price[1].replace(/,/g, "")) } : {}) };
}
export function reconcileOfficialProducts(rows, previous = [], now = new Date()) {
  const previousByName = new Map();
  for (const item of previous) {
    const key = catalogKey(item.name);
    if (!previousByName.has(key) || item.autoManaged !== true) previousByName.set(key, item);
  }
  const seen = new Map();
  const year = Number(new Intl.DateTimeFormat("en", { year: "numeric", timeZone: "Asia/Tokyo" }).format(now));
  for (const { row, kind } of rows) {
    const product = officialProduct(row, kind);
    if (!product || product.year < year - 2 || product.year > year + 1) continue;
    const key = catalogKey(product.name);
    const old = previousByName.get(key);
    if (seen.has(key)) {
      const existing = seen.get(key);
      if (existing.releaseDate !== product.releaseDate || existing.imagePath !== product.imagePath) {
        throw new Error(`Conflicting official records for ${product.name}`);
      }
      continue;
    }
    const id = old?.id || `pcg-${product.releaseDate}-${createHash("sha256").update(key).digest("hex").slice(0, 12)}`;
    seen.set(key, {
      id, ...product,
      aliases: [...new Set([product.name, ...(old?.aliases || [])])],
      imageVerified: true, imageStatus: "official-product-list",
    });
  }
  return [...seen.values()].sort((a, b) => b.releaseDate.localeCompare(a.releaseDate) || a.name.localeCompare(b.name, "ja"));
}
