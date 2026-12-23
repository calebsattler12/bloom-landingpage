export class SsrfError extends Error {
  code: "SSRF_BLOCKED" | "INVALID_DOMAIN" | "TARGET_UNREACHABLE";
  constructor(code: SsrfError["code"], message: string) {
    super(message);
    this.code = code;
  }
}

function isIpv4(host: string): boolean {
  return /^(?:\d{1,3}\.){3}\d{1,3}$/.test(host);
}

function isIpv6(host: string): boolean {
  return host.includes(":");
}

function ipv4ToInt(ip: string): number | null {
  const parts = ip.split(".").map((p) => Number(p));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return null;
  return ((parts[0] << 24) >>> 0) + (parts[1] << 16) + (parts[2] << 8) + parts[3];
}

function ipv4InCidr(ip: string, base: string, bits: number): boolean {
  const ipInt = ipv4ToInt(ip);
  const baseInt = ipv4ToInt(base);
  if (ipInt == null || baseInt == null) return false;
  const mask = bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0;
  return (ipInt & mask) === (baseInt & mask);
}

export function isPrivateOrReservedIp(ip: string): boolean {
  let value = ip.toLowerCase().trim();
  if (value.startsWith("[") && value.endsWith("]")) value = value.slice(1, -1);

  if (value.startsWith("::ffff:")) {
    const mapped = value.slice("::ffff:".length);
    if (isIpv4(mapped)) return isPrivateOrReservedIp(mapped);
  }

  if (isIpv4(value)) {
    return (
      ipv4InCidr(value, "0.0.0.0", 8) ||
      ipv4InCidr(value, "10.0.0.0", 8) ||
      ipv4InCidr(value, "127.0.0.0", 8) ||
      ipv4InCidr(value, "169.254.0.0", 16) ||
      ipv4InCidr(value, "172.16.0.0", 12) ||
      ipv4InCidr(value, "192.168.0.0", 16) ||
      ipv4InCidr(value, "192.0.0.0", 24) ||
      ipv4InCidr(value, "192.0.2.0", 24) ||
      ipv4InCidr(value, "198.18.0.0", 15) ||
      ipv4InCidr(value, "198.51.100.0", 24) ||
      ipv4InCidr(value, "203.0.113.0", 24) ||
      ipv4InCidr(value, "224.0.0.0", 4) ||
      ipv4InCidr(value, "240.0.0.0", 4) ||
      value === "255.255.255.255"
    );
  }

  if (isIpv6(value)) {
    if (value === "::" || value === "::1") return true;
    if (value.startsWith("fc") || value.startsWith("fd")) return true; // fc00::/7
    if (value.startsWith("fe8") || value.startsWith("fe9") || value.startsWith("fea") || value.startsWith("feb"))
      return true; // fe80::/10
    if (value.startsWith("ff")) return true; // ff00::/8
    if (value.startsWith("2001:db8:")) return true;
  }

  return false;
}

export function assertSafeUrl(raw: string, opts?: { allowWorkerSelf?: boolean }): URL {
  let input = String(raw || "").trim();
  if (!input) throw new SsrfError("INVALID_DOMAIN", "Enter a domain or URL.");
  if (!/^https?:\/\//i.test(input)) input = `https://${input}`;

  let url: URL;
  try {
    url = new URL(input);
  } catch {
    throw new SsrfError("INVALID_DOMAIN", "Enter a valid domain or URL.");
  }

  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new SsrfError("INVALID_DOMAIN", "Only http and https URLs are allowed.");
  }
  if (url.username || url.password) {
    throw new SsrfError("SSRF_BLOCKED", "URLs with credentials are blocked.");
  }
  if (url.port && url.port !== "80" && url.port !== "443") {
    throw new SsrfError("SSRF_BLOCKED", "Only ports 80 and 443 are allowed.");
  }

  let host = url.hostname.toLowerCase();
  if (host.startsWith("[") && host.endsWith("]")) host = host.slice(1, -1);

  if (!host.includes(".") && !isIpv6(host)) {
    throw new SsrfError("SSRF_BLOCKED", "Single-label hostnames are blocked.");
  }
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host.endsWith(".arpa")
  ) {
    throw new SsrfError("SSRF_BLOCKED", "Local and internal hostnames are blocked.");
  }
  if (isIpv4(host) || isIpv6(host) || isPrivateOrReservedIp(host)) {
    throw new SsrfError("SSRF_BLOCKED", "IP literals and private addresses are blocked.");
  }
  if (!opts?.allowWorkerSelf) {
    if (
      host === "tools-api.runbloom.ai" ||
      host === "bloom-tools-api.calebsattler21.workers.dev" ||
      host === "bloom-tools-api-preview.calebsattler21.workers.dev"
    ) {
      throw new SsrfError("SSRF_BLOCKED", "This host cannot be checked.");
    }
  }

  // Punycode / ASCII hostname
  try {
    url.hostname = host;
  } catch {
    throw new SsrfError("INVALID_DOMAIN", "Enter a valid domain or URL.");
  }

  return url;
}

export async function resolveAndAssertPublic(hostname: string, fetchImpl: typeof fetch = fetch): Promise<string[]> {
  const name = hostname.toLowerCase();
  const addrs: string[] = [];

  for (const type of ["A", "AAAA"] as const) {
    const endpoint = `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(name)}&type=${type}`;
    let response: Response;
    try {
      response = await fetchImpl(endpoint, {
        headers: { Accept: "application/dns-json" },
        signal: AbortSignal.timeout(5000),
      });
    } catch {
      throw new SsrfError("TARGET_UNREACHABLE", "Could not resolve domain DNS.");
    }
    if (!response.ok) {
      throw new SsrfError("TARGET_UNREACHABLE", "Could not resolve domain DNS.");
    }
    const data = (await response.json()) as { Answer?: Array<{ type: number; data: string }> };
    for (const ans of data.Answer || []) {
      if ((type === "A" && ans.type === 1) || (type === "AAAA" && ans.type === 28)) {
        const ip = String(ans.data || "").replace(/\.$/, "");
        if (isPrivateOrReservedIp(ip)) {
          throw new SsrfError("SSRF_BLOCKED", "Domain resolves to a private or reserved address.");
        }
        addrs.push(ip);
      }
    }
  }

  if (!addrs.length) {
    throw new SsrfError("TARGET_UNREACHABLE", "Could not resolve domain DNS.");
  }
  return addrs;
}

export function normalizeInputDomain(input: string): { hostname: string; preferHttps: boolean } {
  const url = assertSafeUrl(input);
  return { hostname: url.hostname.toLowerCase(), preferHttps: true };
}
