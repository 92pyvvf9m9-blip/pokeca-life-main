import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PRODUCT_TYPES, PRODUCT_LIST_API, reconcileOfficialProducts } from "./lib/official-product-list.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const NOW = new Date();
const RUN_AT = NOW.toISOString();
const YEAR = Number(new Intl.DateTimeFormat("en", { year: "numeric", timeZone: "Asia/Tokyo" }).format(NOW));
const FIXTURES = process.env.POKECA_PRODUCT_LIST_FIXTURES;
const read = async (filename) => JSON.parse(await fs.readFile(path.join(ROOT, filename), "utf8"));
const write = (filename, payload) => fs.writeFile(path.join(ROOT, filename), JSON.stringify(payload, null, 2) + "\n");
const catalogPath = "product-catalog.json";

async function page(kind, pageNumber) {
  const url = new URL(PRODUCT_LIST_API);
  url.search = new URLSearchParams({
    dateLowerY: YEAR - 2, dateLowerM: 1, dateLowerD: 1,
    dateUpperY: YEAR + 1, dateUpperM: 12, dateUpperD: 31,
    productType: kind, page: pageNumber,
  });
  let lastError;
  for (let attempt = 0; attempt < (FIXTURES ? 1 : 3); attempt++) {
    try {
      const data = FIXTURES
        ? JSON.parse(await fs.readFile(path.join(FIXTURES, `${kind}-${pageNumber}.json`), "utf8"))
        : await fetch(url, { signal: AbortSignal.timeout(25000), redirect: "error" }).then((res) => {
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          return res.json();
        });
      if (data.result !== 1 || data.thisPage !== pageNumber || !Array.isArray(data.products) ||
          !data.products.length || !Number.isInteger(data.maxPage) || data.maxPage < pageNumber || data.maxPage > 30 ||
          !Number.isInteger(data.hitCnt) || !data.products.every((r) => r.productType === PRODUCT_TYPES[kind])) {
        throw new Error(`Invalid official product response: ${kind} page ${pageNumber}`);
      }
      return data;
    } catch (error) {
      lastError = error;
      if (attempt < 2 && !FIXTURES) await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
    }
  }
  throw lastError;
}
async function fetchCategory(kind) {
  const first = await page(kind, 1);
  const rows = [...first.products];
  for (let i = 2; i <= first.maxPage; i++) {
    const next = await page(kind, i);
    if (next.hitCnt !== first.hitCnt || next.maxPage !== first.maxPage) throw new Error(`Official catalog changed during scan: ${kind}`);
    rows.push(...next.products);
  }
  if (rows.length !== first.hitCnt || new Set(rows.map((r) => [r.productTitle, r.tumbsImg, r.releaseDate].join("|"))).size !== rows.length) {
    throw new Error(`Incomplete or repeated product page: ${kind}`);
  }
  return rows.map((row) => ({ row, kind }));
}

const [prior, ...batches] = await Promise.all([read(catalogPath), ...Object.keys(PRODUCT_TYPES).map(fetchCategory)]);
const rows = batches.flat();
const products = reconcileOfficialProducts(rows, prior.products, NOW);
if (products.length < 20 || products.length < Math.floor(prior.products.length * 0.65)) throw new Error("Official product list unexpectedly short; leaving published data unchanged");

const imageCoverage = {
  totalProducts: products.length, verifiedImages: products.length,
  missingImages: 0, placeholderImages: 0, coveragePercent: 100, scope: "公式一覧掲載のパッケージ画像",
};
const catalog = {
  version: 5, updatedAt: RUN_AT, scope: "直近3年の対象カード商品と公式発表済みの今後の商品。公式商品一覧の個別商品単位で収録。",
  products, imageCoverage,
  automation: { enabled: true, schedule: "daily", publishRule: "official-product-list", lastRunAt: RUN_AT },
};
const audit = { version: 2, updatedAt: RUN_AT, summary: imageCoverage, products: products.map((p) => ({
  id: p.id, name: p.name, releaseDate: p.releaseDate, officialImage: p.imagePath, verified: true, status: p.imageStatus,
})) };
const previousIds = new Set(prior.products.map((p) => p.id));
const status = {
  version: 1, collectorVersion: "2.0.0", lastRunAt: RUN_AT, mode: "automatic", schedule: "daily",
  sourceCount: batches.length, successCount: batches.length, failedCount: 0, discoveredCandidateCount: rows.length,
  newProductCount: products.filter((p) => !previousIds.has(p.id)).length,
  prunedInvalidProductCount: prior.products.filter((p) => !products.some((current) => current.id === p.id)).length,
  reviewCount: 0, totalProducts: products.length, verifiedImages: products.length, imageCoveragePercent: 100,
};
await Promise.all([
  write(catalogPath, catalog), write("product-image-audit.json", audit), write("product-catalog-status.json", status),
]);
console.log(JSON.stringify(status));
