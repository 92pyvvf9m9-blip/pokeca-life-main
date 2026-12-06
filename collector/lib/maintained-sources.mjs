// Server-side only. Never copy this registry into the public deployment.
// The old t.livepocket.jp search does not include the current livepocket.jp site.
function searchSource(id, word, prefecture = "") {
  const url = new URL("https://livepocket.jp/event/search");
  url.searchParams.set("word", word);
  url.searchParams.set("sort", "3");
  if (prefecture) url.searchParams.set("pref", prefecture);
  return {
    id, name: "LivePocket公開抽選", url: url.href,
    enabled: true, platform: "livepocket", parser: "livepocket-search",
    type: "店舗", area: "全国", prefecture: prefecture || "全国",
    officialDomains: ["livepocket.jp"], priority: 95,
    discovery: {
      enabled: true, sameHostOnly: false, allowedHosts: ["livepocket.jp"],
      requiredPathPatterns: ["^/e/"], childParser: "livepocket",
      maxPages: 24, maxSearchPages: 2,
    },
  };
}

// First-party, public support notices remain accessible when the shop
// itself is running a virtual queue. Do not attempt to pass the queue.
function pokemonCenterSupport() {
  const ids = [
  "https://www.support.pokemoncenter-online.com/%E3%80%9012%E6%9C%881%E6%97%A5%EF%BC%88%E7%81%AB%EF%BC%89%EF%BD%9E12%E6%9C%887%E6%97%A5%EF%BC%88%E6%9C%88%EF%BC%89%E5%BF%9C%E5%8B%9F%E5%8F%97%E4%BB%98%E3%80%91%E3%83%9D%E3%82%B1%E3%83%A2%E3%83%B3%E3%82%AB%E3%83%BC%E3%83%89%E3%82%B2%E3%83%BC%E3%83%A0%20MEGA%20%E6%8B%A1%E5%BC%B5%E3%83%91%E3%83%83%E3%82%AF%E3%80%8C30th%20CELEBRATION%E3%80%8DBOX%E3%81%AE%E6%8A%BD%E9%81%B8%E8%B2%A9%E5%A3%B2-6b0559a61c51293dad0bcc79",
  "https://www.support.pokemoncenter-online.com/%E3%80%9012%E6%9C%881%E6%97%A5%EF%BC%88%E7%81%AB%EF%BC%89%EF%BD%9E12%E6%9C%887%E6%97%A5%EF%BC%88%E6%9C%88%EF%BC%89%E5%BF%9C%E5%8B%9F%E5%8F%97%E4%BB%98%E3%80%91%E3%83%9D%E3%82%B1%E3%83%A2%E3%83%B3%E3%82%AB%E3%83%BC%E3%83%89%E3%82%B2%E3%83%BC%E3%83%A0%20MEGA%E3%80%8C30th%20CELEBRATION%20%E3%83%97%E3%83%AC%E3%83%9F%E3%82%A2%E3%83%A0%E3%83%87%E3%83%83%E3%82%AD%E3%82%BB%E3%83%83%E3%83%88%20%E3%82%A8%E3%83%BC%E3%83%95%E3%82%A3%E3%83%BB%E3%83%96%E3%83%A9%E3%83%83%E3%82%AD%E3%83%BC%E3%80%8D%E3%81%AE%E6%8A%BD%E9%81%B8%E8%B2%A9%E5%A3%B2-6b06c358c83db22b9e2d476a",
  "https://www.support.pokemoncenter-online.com/%E3%80%9012%E6%9C%881%E6%97%A5%EF%BC%88%E7%81%AB%EF%BC%89%EF%BD%9E12%E6%9C%887%E6%97%A5%EF%BC%88%E6%9C%88%EF%BC%89%E5%BF%9C%E5%8B%9F%E5%8F%97%E4%BB%98%E3%80%91%E3%83%9D%E3%82%B1%E3%83%A2%E3%83%B3%E3%82%AB%E3%83%BC%E3%83%89%E3%82%B2%E3%83%BC%E3%83%A0%20MEGA%E3%80%8C30th%20CELEBRATION%20FUTURISTIC%20BOX%E3%80%8D%E3%81%AE%E6%8A%BD%E9%81%B8%E8%B2%A9%E5%A3%B2-6b0d098bb5e3a1f559fdc89d"
];
  return ids.map((url, i) => ({
    id: `pokemon-center-help-202612-${i + 1}`, name: "ポケモンセンターオンライン", url,
    enabled: true, platform: "website", officialStatus: "official",
    officialDomains: ["support.pokemoncenter-online.com"], parser: "pokemon-center-help",
    type: "通販", area: "全国", priority: 95, stopCrawlingAfter: "2026-12-23",
    applicationNoticeUrl: "https://www.pokemoncenter-online.com/news/?id=20261127",
  }));
}

export const MAINTAINED_SOURCES = [
  ...pokemonCenterSupport(),
  {
    id: "pokemon-center-help-list", name: "ポケモンセンターオンライン",
    url: "https://www.support.pokemoncenter-online.com/", enabled: true,
    parser: "pokemon-center-help", officialStatus: "official",
    officialDomains: ["support.pokemoncenter-online.com"], type: "通販", area: "全国",
    discovery: {
      enabled: true, childParser: "pokemon-center-help", sameHostOnly: true, maxPages: 8,
      includePatterns: ["ポケモンカード.*抽選販売"],
      excludePatterns: ["配送状況|よくある|抽選結果|確認方法"],
      requiredPathPatterns: ["-[0-9a-f]{24}$"],
    },
  },
  searchSource("livepocket-current-pokemon", "ポケモンカード"),
  searchSource("livepocket-current-pokeca", "ポケカ"),
  searchSource("livepocket-current-hiroshima", "ポケモンカード", "広島県"),
  {
    id: "yodobashi-official-lottery", name: "ヨドバシ・ドット・コム",
    url: "https://limited.yodobashi.com/entry/shared/", enabled: true,
    platform: "website", officialStatus: "official", officialDomains: ["yodobashi.com"],
    parser: "yodobashi", type: "通販", area: "全国", priority: 95,
  },
];

export const MAINTAINED_X_ACCOUNTS = [
  { username: "YS_INFO", label: "イエローサブマリン", area: "全国", official: true },
  { username: "YS_HIROSHIMAGS", label: "イエローサブマリン広島店", area: "広島県", official: true },
  { username: "hiroshimalabo", label: "カードラボ広島店", area: "広島県", official: true },
  { username: "hobibi_net", label: "ホビビ通販部", area: "全国", official: true },
  { username: "torepla_ec", label: "トレカプラザ55通販店", area: "全国", official: true },
  { username: "MS_GANGI", label: "GANGI HOBBYSHOP", area: "全国", official: true },
];

export function withMaintainedXAccounts(config = {}) {
  const configured = [...(config.accounts || []), ...(config.officialAccounts || [])];
  const names = new Set(configured.map(account => String(account.username || account).toLowerCase()));
  return { ...config, officialAccounts: [...(config.officialAccounts || []),
    ...MAINTAINED_X_ACCOUNTS.filter(account => !names.has(account.username.toLowerCase())).map(account => ({ ...account }))] };
}

function registryUrl(value) {
  try {
    const url = new URL(value);
    url.hash = "";
    url.searchParams.sort();
    return url.href.replace(/\/$/, "");
  } catch { return String(value || ""); }
}

export function withMaintainedSources(payload = {}) {
  const configured = Array.isArray(payload.sources) ? payload.sources : [];
  const additions = MAINTAINED_SOURCES.filter((entry) => !configured.some((source) =>
    source.id === entry.id || registryUrl(source.url) === registryUrl(entry.url)
  ));
  // A configured source (including an explicit disabled entry) always wins.
  return { ...payload, sources: [...configured, ...structuredClone(additions)] };
}
