import fs from "node:fs/promises";
import path from "node:path";

const API_URL = "https://api.x.com/2/tweets/search/recent";
const USERNAME = "onchainoutlaw";
const FEED_PATH = path.resolve(process.env.X_WATCH_FEED_PATH || "x-watch-feed.json");
const TOKEN = process.env.X_API_BEARER_TOKEN || "";

async function readFeed() {
  try {
    const value = JSON.parse(await fs.readFile(FEED_PATH, "utf8"));
    return value && Array.isArray(value.posts) ? value : { version: 1, username: USERNAME, posts: [] };
  } catch {
    return { version: 1, username: USERNAME, posts: [] };
  }
}

async function fetchPosts(sinceId) {
  if (!TOKEN) throw new Error("X_API_BEARER_TOKEN is not configured in GitHub Actions secrets.");
  const params = new URLSearchParams({
    query: `from:${USERNAME} -is:retweet`,
    max_results: "100",
    "tweet.fields": "created_at,public_metrics,entities,lang,author_id,conversation_id",
    expansions: "author_id",
    "user.fields": "username,name,profile_image_url,verified",
  });
  if (sinceId) params.set("since_id", sinceId);

  const response = await fetch(`${API_URL}?${params}`, {
    headers: { Authorization: `Bearer ${TOKEN}`, Accept: "application/json" },
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) {
    const detail = (await response.text()).slice(0, 300);
    throw new Error(`X API HTTP ${response.status}: ${detail}`);
  }
  return response.json();
}

const feed = await readFeed();
const sinceId = String(feed.latestPostId || "");
const payload = await fetchPosts(sinceId);
const users = new Map((payload.includes?.users || []).map((user) => [String(user.id), user]));
const known = new Set(feed.posts.map((post) => String(post.id)));
const fresh = (payload.data || []).map((post) => {
  const author = users.get(String(post.author_id)) || {};
  return {
    id: String(post.id),
    text: String(post.text || ""),
    createdAt: post.created_at || null,
    url: `https://x.com/${USERNAME}/status/${post.id}`,
    author: {
      id: String(post.author_id || ""),
      username: author.username || USERNAME,
      name: author.name || "",
      profileImageUrl: author.profile_image_url || "",
      verified: Boolean(author.verified),
    },
    metrics: post.public_metrics || {},
    lang: post.lang || "",
    conversationId: post.conversation_id || "",
    collectedAt: new Date().toISOString(),
  };
}).filter((post) => !known.has(post.id));

const merged = [...fresh, ...feed.posts]
  .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
const latestPostId = merged.reduce((max, post) => BigInt(post.id) > BigInt(max || "0") ? post.id : max, sinceId || "0");

const output = {
  version: 1,
  username: USERNAME,
  profileUrl: `https://x.com/${USERNAME}`,
  updatedAt: new Date().toISOString(),
  latestPostId: latestPostId === "0" ? "" : latestPostId,
  lastCollectedCount: fresh.length,
  totalCount: merged.length,
  posts: merged.slice(0, 2000),
};
await fs.mkdir(path.dirname(FEED_PATH), { recursive: true });
await fs.writeFile(FEED_PATH, `${JSON.stringify(output, null, 2)}\n`, "utf8");
console.log(JSON.stringify({
  status: "ok",
  username: USERNAME,
  fetched: (payload.data || []).length,
  added: fresh.length,
  total: output.totalCount,
  latestPostId: output.latestPostId,
}, null, 2));
