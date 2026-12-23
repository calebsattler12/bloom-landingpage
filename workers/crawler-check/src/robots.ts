export interface RobotsRule {
  type: "allow" | "disallow";
  path: string;
}

export interface RobotsGroup {
  userAgents: string[];
  rules: RobotsRule[];
  crawlDelay?: number;
}

export interface ParsedRobots {
  groups: RobotsGroup[];
  sitemaps: string[];
  isHtmlSoft404: boolean;
  raw: string;
}

export function looksLikeHtml(contentType: string | null, body: string): boolean {
  const ct = (contentType || "").toLowerCase();
  if (ct.includes("text/html")) return true;
  const trimmed = body.trimStart().slice(0, 32).toLowerCase();
  return trimmed.startsWith("<!doctype") || trimmed.startsWith("<html");
}

export function parseRobotsTxt(text: string): ParsedRobots {
  const groups: RobotsGroup[] = [];
  const sitemaps: string[] = [];
  let current: RobotsGroup | null = null;

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, "").trim();
    if (!line) continue;
    const idx = line.indexOf(":");
    if (idx < 0) continue;
    const key = line.slice(0, idx).trim().toLowerCase();
    const value = line.slice(idx + 1).trim();

    if (key === "user-agent") {
      const ua = value.toLowerCase();
      if (!current || current.rules.length > 0 || current.crawlDelay != null) {
        current = { userAgents: [ua], rules: [] };
        groups.push(current);
      } else {
        current.userAgents.push(ua);
      }
      continue;
    }
    if (key === "sitemap") {
      if (value) sitemaps.push(value);
      continue;
    }
    if (!current) {
      current = { userAgents: ["*"], rules: [] };
      groups.push(current);
    }
    if (key === "allow") {
      current.rules.push({ type: "allow", path: value || "/" });
    } else if (key === "disallow") {
      current.rules.push({ type: "disallow", path: value });
    } else if (key === "crawl-delay") {
      const n = Number(value);
      if (!Number.isNaN(n)) current.crawlDelay = n;
    }
  }

  return { groups, sitemaps, isHtmlSoft404: false, raw: text };
}

function pathMatches(pattern: string, path: string): boolean {
  if (pattern === "") return false;
  // RFC 9309: longest matching prefix; support trailing * wildcard simply.
  if (pattern.endsWith("*")) {
    const prefix = pattern.slice(0, -1);
    return path.startsWith(prefix);
  }
  if (pattern.endsWith("$")) {
    return path === pattern.slice(0, -1);
  }
  return path.startsWith(pattern);
}

export function isPathAllowed(parsed: ParsedRobots, botToken: string, path = "/"): {
  allowed: boolean;
  matchedGroup: string | null;
  crawlDelay: number | null;
} {
  const token = botToken.toLowerCase();
  const named = parsed.groups.filter((g) => g.userAgents.some((ua) => ua === token));
  const groups = named.length ? named : parsed.groups.filter((g) => g.userAgents.includes("*"));
  if (!groups.length) {
    return { allowed: true, matchedGroup: null, crawlDelay: null };
  }

  let best: { len: number; type: "allow" | "disallow" } | null = null;
  let crawlDelay: number | null = null;
  const matchedLabels = groups.flatMap((g) => g.userAgents);

  for (const group of groups) {
    if (group.crawlDelay != null) crawlDelay = group.crawlDelay;
    for (const rule of group.rules) {
      if (!pathMatches(rule.path, path)) continue;
      // Empty Disallow means allow.
      if (rule.type === "disallow" && rule.path === "") continue;
      const len = rule.path.length;
      if (!best || len > best.len || (len === best.len && rule.type === "allow" && best.type === "disallow")) {
        best = { len, type: rule.type };
      }
    }
  }

  const allowed = !best || best.type === "allow";
  return {
    allowed,
    matchedGroup: named.length ? botToken : "*",
    crawlDelay,
  };
}
