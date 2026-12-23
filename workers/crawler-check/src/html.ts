export interface IndexabilityInfo {
  hasNoindex: boolean;
  xRobotsTag: string[];
  metaRobots: string[];
  canonical?: string;
  title?: string;
  description?: string;
  contentSignal: string[];
}

export interface SchemaInfo {
  types: string[];
  parseErrors: number;
}

function metaContent(html: string, name: string): string[] {
  const out: string[] = [];
  const re = new RegExp(
    `<meta[^>]+(?:name|http-equiv)=["']${name}["'][^>]*content=["']([^"']*)["'][^>]*>|<meta[^>]+content=["']([^"']*)["'][^>]*(?:name|http-equiv)=["']${name}["'][^>]*>`,
    "gi"
  );
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    out.push((m[1] || m[2] || "").trim());
  }
  return out;
}

export function extractIndexability(html: string, headers: Headers): IndexabilityInfo {
  const single = headers.get("x-robots-tag");
  const xRobotsTag = single
    ? single.split(/,(?![^()]*\))/).map((part) => part.trim()).filter(Boolean)
    : [];
  const metaRobots = [
    ...metaContent(html, "robots"),
    ...metaContent(html, "googlebot"),
  ];
  const contentSignal = [
    ...metaContent(html, "content-signal"),
    ...xRobotsTag.filter((v) => /noai|noimageai/i.test(v)),
  ];

  const canonicalMatch = html.match(
    /<link[^>]+rel=["']canonical["'][^>]*href=["']([^"']+)["'][^>]*>|<link[^>]+href=["']([^"']+)["'][^>]*rel=["']canonical["'][^>]*>/i
  );
  const titleMatch = html.match(/<title[^>]*>([^<]*)<\/title>/i);
  const desc = metaContent(html, "description")[0];

  const combined = [...xRobotsTag, ...metaRobots].join(" ").toLowerCase();
  const hasNoindex = /\bnoindex\b/.test(combined);

  return {
    hasNoindex,
    xRobotsTag,
    metaRobots,
    canonical: (canonicalMatch?.[1] || canonicalMatch?.[2] || "").trim() || undefined,
    title: titleMatch?.[1]?.trim(),
    description: desc,
    contentSignal,
  };
}

function collectTypes(node: unknown, into: Set<string>) {
  if (!node || typeof node !== "object") return;
  if (Array.isArray(node)) {
    for (const item of node) collectTypes(item, into);
    return;
  }
  const obj = node as Record<string, unknown>;
  if (typeof obj["@type"] === "string") into.add(obj["@type"]);
  if (Array.isArray(obj["@type"])) {
    for (const t of obj["@type"]) if (typeof t === "string") into.add(t);
  }
  if (obj["@graph"]) collectTypes(obj["@graph"], into);
}

export function extractSchema(html: string): SchemaInfo {
  const types = new Set<string>();
  let parseErrors = 0;
  const re = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    const raw = m[1].trim();
    if (!raw) continue;
    try {
      collectTypes(JSON.parse(raw), types);
    } catch {
      parseErrors += 1;
    }
  }
  return { types: [...types], parseErrors };
}

export function extractLlmsMeta(body: string): { title?: string; linkCount: number } {
  const lines = body.split(/\r?\n/);
  let title: string | undefined;
  let linkCount = 0;
  for (const line of lines) {
    const h1 = line.match(/^#\s+(.+)/);
    if (h1 && !title) title = h1[1].trim();
    if(/\[[^\]]+\]\([^)]+\)/.test(line) || /^https?:\/\//i.test(line.trim())) linkCount += 1;
  }
  return { title, linkCount };
}
