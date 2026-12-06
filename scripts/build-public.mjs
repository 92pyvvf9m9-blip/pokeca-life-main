import fs from 'node:fs/promises';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';

const root = process.cwd();
const dist = path.join(root, 'dist');

async function readJson(file, fallback = {}) {
  try { return JSON.parse(await fs.readFile(path.join(root, file), 'utf8')); }
  catch { return fallback; }
}

async function writeJson(file, value) {
  const target = path.join(dist, file);
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.writeFile(target, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
}

function omit(object, keys) {
  const output = { ...object };
  for (const key of keys) delete output[key];
  return output;
}

function publicCollectorMeta(meta = {}) {
  const output = omit(meta, [
    'sourceResults', 'sourceDiagnostics', 'discoveryEngine', 'statusReasons', 'warningReasons',
    'x', 'sourceCount', 'successCount', 'failedCount',
    'livePocketDiscoveredCount', 'livePocketDiscoveryStatus', 'livePocketDiscovery',
    'xLivePocketEnrichedCount', 'xGoogleFormEnrichedCount', 'xCollectorStatus',
    'xOfficialAccountCount', 'xPostCount', 'xItemCount'
  ]);
  output.noticeCollectionStatus = meta.xCollectorStatus || 'not_configured';
  output.noticeCandidateCount = Number(meta.xItemCount || 0);
  if (output.sourceHealth) {
    output.sourceHealth = omit(output.sourceHealth, ['failedSources', 'zeroItemSources']);
  }
  return output;
}

function publicLottery(item = {}) {
  return omit(item, [
    'sourceUrl', 'sourceType', 'sourceKind', 'sourceKinds', 'intelligenceSource',
    'privateSources', 'evidenceCount', 'destinationHost', 'destinationVerified', 'officialNotice',
    'destinationVerificationReason', 'verificationChecks', 'rawApplyText',
    'rawResultText', 'xAuthor', 'xPostId'
  ]);
}

function normalizedHost(value = '') {
  try { return new URL(value).hostname.toLowerCase().replace(/^www\./, ''); }
  catch { return ''; }
}

function isBlockedDestination(item, blockedDomains) {
  const host = normalizedHost(item?.url || '');
  return Boolean(host && blockedDomains.some((domain) => host === domain || host.endsWith(`.${domain}`)));
}

function publicStore(store = {}) {
  return omit(store, ['sourceUrl', 'sourceName']);
}

function publicProduct(product = {}) {
  return omit(product, [
    'source', 'sourceUrl', 'imageSource', 'imageSourceUrl', 'imageSourceType',
    'sourceFingerprint', 'imageInfo', 'lastSeenAt', 'discoveredAt'
  ]);
}

await fs.rm(dist, { recursive: true, force: true });
await fs.mkdir(dist, { recursive: true });

const privateRegistry = await readJson('.private/sources.json', { blockedDestinationDomains: [] });
const blockedDestinationDomains = (privateRegistry.blockedDestinationDomains || [])
  .map((value) => String(value || '').toLowerCase().replace(/^www\./, ''))
  .filter(Boolean);

const publicFiles = [
  'index.html',
  'ocr-import-core.js',
  'app-destination-core.js',
  'lottery-identity-core.js',
  'lottery-lifecycle-core.js',
  'remote-feed-core.js',
];
for (const file of publicFiles) {
  const source = path.join(root, file);
  await fs.copyFile(source, path.join(dist, file));
}
await fs.cp(path.join(root, 'assets'), path.join(dist, 'assets'), { recursive: true });

const feed = await readJson('lottery-feed.json', { version: 1, lotteries: [] });
const feedMeta = publicCollectorMeta(feed.meta || {});
await writeJson('lottery-feed.json', {
  version: feed.version || 1,
  updatedAt: feed.updatedAt || new Date().toISOString(),
  meta: feedMeta,
  lotteries: (feed.lotteries || []).filter((item) => !isBlockedDestination(item, blockedDestinationDomains)).map(publicLottery),
});

const status = await readJson('collector-status.json', {});
await writeJson('collector-status.json', publicCollectorMeta(status));
await writeJson('data-quality-status.json', await readJson('data-quality-status.json', {}));

const directoryEncoded = await fs.readFile(path.join(root, 'data/store-directory.json.gz.b64'), 'utf8');
const stores = JSON.parse(gunzipSync(Buffer.from(directoryEncoded, 'base64')));
if (Object.keys(stores.coverage || {}).length !== 47 || !stores.stores?.length) throw new Error('Invalid nationwide store directory');
const coverage = Object.fromEntries(Object.entries(stores.coverage || {}).map(([key, value]) => [key, omit(value, ['sourceName'])]));
await writeJson('store-master.json', {
  ...omit(stores, ['sourceName']),
  coverage,
  stores: (stores.stores || []).map(publicStore),
});

const catalog = await readJson('product-catalog.json', { version: 1, products: [] });
const automation = omit(catalog.automation || {}, ['sourceIds']);
const publishedCatalog = {
  ...omit(catalog, ['sourceName']),
  automation,
  products: (catalog.products || []).map(publicProduct),
};
await writeJson('product-catalog.json', publishedCatalog);

const catalogStatus = await readJson('product-catalog-status.json', {});
await writeJson('product-catalog-status.json', omit(catalogStatus, ['sourceResults', 'sourceCount', 'successCount', 'failedCount']));

const inlineJson = value => JSON.stringify(value).replace(/</g, '\\u003c');
const fallbackPattern = /const PRODUCT_CATALOG_FALLBACK=[\s\S]*?;\nlet productCatalogState=/;
const imagesPattern = /const PRODUCT_IMAGE_PATHS=\{[\s\S]*?\};/;
const templateIndex = await fs.readFile(path.join(dist, 'index.html'), 'utf8');
if (!fallbackPattern.test(templateIndex) || !imagesPattern.test(templateIndex)) {
  throw new Error('Public build is missing the catalog fallback slots.');
}
const imageMap = Object.fromEntries(publishedCatalog.products.filter(p => p.imagePath).map(p => [p.id, p.imagePath]));
const publicIndex = templateIndex
  .replace(fallbackPattern, () => `const PRODUCT_CATALOG_FALLBACK=${inlineJson(publishedCatalog)};\nlet productCatalogState=`)
  .replace(imagesPattern, () => `const PRODUCT_IMAGE_PATHS=${inlineJson(imageMap)};`);
await fs.writeFile(path.join(dist, 'index.html'), publicIndex, 'utf8');
const localScriptPaths = [...publicIndex.matchAll(/<script\b[^>]*\bsrc=["']\.\/([^"']+)["']/gi)]
  .map((match) => match[1].split(/[?#]/, 1)[0])
  .filter(Boolean);
for (const scriptPath of [...new Set(localScriptPaths)]) {
  try { await fs.access(path.join(dist, scriptPath)); }
  catch { throw new Error(`Public build is missing referenced script: ${scriptPath}`); }
}

console.log(`Public deployment built without private provenance fields (${localScriptPaths.length} local scripts verified).`);
