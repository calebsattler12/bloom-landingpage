import type { CrawlerDef } from "./types";

export const CRAWLERS: CrawlerDef[] = [
  {
    name: "OAI-SearchBot",
    category: "search",
    robotsToken: "OAI-SearchBot",
    liveProbe: true,
    userAgent:
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36; compatible; OAI-SearchBot/1.4; +https://openai.com/searchbot",
  },
  {
    name: "PerplexityBot",
    category: "search",
    robotsToken: "PerplexityBot",
    liveProbe: true,
    userAgent: "Mozilla/5.0 (compatible; PerplexityBot/1.0; +https://perplexity.ai/perplexitybot)",
  },
  {
    name: "Googlebot",
    category: "search",
    robotsToken: "Googlebot",
    liveProbe: true,
    userAgent:
      "Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
  },
  {
    name: "Claude-SearchBot",
    category: "search",
    robotsToken: "Claude-SearchBot",
    liveProbe: true,
    userAgent: "Mozilla/5.0 (compatible; Claude-SearchBot)",
  },
  {
    name: "Applebot",
    category: "search",
    robotsToken: "Applebot",
    liveProbe: true,
    userAgent:
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15 (Applebot/0.1; +http://www.apple.com/go/applebot)",
  },
  {
    name: "bingbot",
    category: "search",
    robotsToken: "bingbot",
    liveProbe: true,
    userAgent:
      "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm) Chrome/131.0.0.0 Safari/537.36",
  },
  {
    name: "ChatGPT-User",
    category: "user",
    robotsToken: "ChatGPT-User",
    liveProbe: true,
    userAgent:
      "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ChatGPT-User/1.0; +https://openai.com/bot",
    robotsNote: "User-initiated fetchers generally do not obey robots.txt; live probe is primary.",
  },
  {
    name: "Perplexity-User",
    category: "user",
    robotsToken: "Perplexity-User",
    liveProbe: true,
    userAgent: "Mozilla/5.0 (compatible; Perplexity-User/1.0; +https://perplexity.ai/perplexity-user)",
    robotsNote: "User-initiated fetchers generally do not obey robots.txt; live probe is primary.",
  },
  {
    name: "Claude-User",
    category: "user",
    robotsToken: "Claude-User",
    liveProbe: true,
    userAgent: "Mozilla/5.0 (compatible; Claude-User)",
  },
  {
    name: "meta-externalfetcher",
    category: "user",
    robotsToken: "meta-externalfetcher",
    liveProbe: true,
    userAgent:
      "meta-externalfetcher/1.1 (+https://developers.facebook.com/docs/sharing/webmasters/crawler)",
    robotsNote: "May bypass robots.txt for user-requested fetches; live probe is primary.",
  },
  {
    name: "facebookexternalhit",
    category: "user",
    robotsToken: "facebookexternalhit",
    liveProbe: true,
    userAgent: "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)",
    robotsNote: "May bypass robots.txt for security checks; live probe is primary.",
  },
  {
    name: "GPTBot",
    category: "training",
    robotsToken: "GPTBot",
    liveProbe: true,
    userAgent:
      "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; GPTBot/1.4; +https://openai.com/gptbot",
  },
  {
    name: "Google-Extended",
    category: "training",
    robotsToken: "Google-Extended",
    liveProbe: false,
  },
  {
    name: "ClaudeBot",
    category: "training",
    robotsToken: "ClaudeBot",
    liveProbe: true,
    userAgent: "Mozilla/5.0 (compatible; ClaudeBot)",
  },
  {
    name: "Applebot-Extended",
    category: "training",
    robotsToken: "Applebot-Extended",
    liveProbe: false,
  },
  {
    name: "CCBot",
    category: "training",
    robotsToken: "CCBot",
    liveProbe: true,
    userAgent: "CCBot/2.0 (https://commoncrawl.org/faq/)",
  },
  {
    name: "meta-externalagent",
    category: "training",
    robotsToken: "meta-externalagent",
    liveProbe: true,
    userAgent:
      "meta-externalagent/1.1 (+https://developers.facebook.com/docs/sharing/webmasters/crawler)",
  },
];

export const PRIMARY_SEARCH_BOTS = [
  "OAI-SearchBot",
  "PerplexityBot",
  "Googlebot",
  "Claude-SearchBot",
  "bingbot",
  "Applebot",
] as const;

export const BASELINE_UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
