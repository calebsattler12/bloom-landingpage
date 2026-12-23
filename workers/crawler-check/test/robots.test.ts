import { describe, expect, it } from "vitest";
import { isPathAllowed, looksLikeHtml, parseRobotsTxt } from "../src/robots";
import { classifyProbe } from "../src/probes";
import { isPrivateOrReservedIp, assertSafeUrl, SsrfError } from "../src/ssrf";

describe("SSRF input guards", () => {
  it("rejects localhost, literals, credentials, and odd ports", () => {
    const bad = [
      "localhost",
      "127.0.0.1",
      "169.254.169.254",
      "http://[::1]/",
      "http://user:pass@foo.com",
      "acme.com:8443",
    ];
    for (const value of bad) {
      expect(() => assertSafeUrl(value)).toThrow(SsrfError);
    }
  });

  it("flags private and reserved IPs", () => {
    expect(isPrivateOrReservedIp("10.0.0.5")).toBe(true);
    expect(isPrivateOrReservedIp("192.168.1.10")).toBe(true);
    expect(isPrivateOrReservedIp("::1")).toBe(true);
    expect(isPrivateOrReservedIp("8.8.8.8")).toBe(false);
  });
});

describe("robots RFC 9309", () => {
  it("prefers named OAI-SearchBot group over star disallow", () => {
    const parsed = parseRobotsTxt(`User-agent: *
Disallow: /

User-agent: OAI-SearchBot
Allow: /
`);
    expect(isPathAllowed(parsed, "OAI-SearchBot", "/").allowed).toBe(true);
    expect(isPathAllowed(parsed, "PerplexityBot", "/").allowed).toBe(false);
  });

  it("detects HTML soft-404 robots bodies", () => {
    expect(looksLikeHtml("text/html", "<!DOCTYPE html><html>")).toBe(true);
    expect(looksLikeHtml("text/plain", "User-agent: *\nDisallow:")).toBe(false);
  });

  it("marks control tokens disallowed without live probe requirement", () => {
    const parsed = parseRobotsTxt(`User-agent: Google-Extended
Disallow: /

User-agent: Applebot-Extended
Disallow: /

User-agent: Googlebot
Allow: /

User-agent: Applebot
Allow: /
`);
    expect(isPathAllowed(parsed, "Google-Extended", "/").allowed).toBe(false);
    expect(isPathAllowed(parsed, "Applebot-Extended", "/").allowed).toBe(false);
    expect(isPathAllowed(parsed, "Googlebot", "/").allowed).toBe(true);
  });
});

describe("probe classification", () => {
  it("detects pay per crawl 402", () => {
    const headers = new Headers({
      server: "cloudflare",
      "crawler-price": "USD 0.01",
    });
    const result = classifyProbe({ status: 402, headers, body: "payment required" });
    expect(result.verdict).toBe("pay_per_crawl");
    expect(result.crawlerPrice).toBe("USD 0.01");
  });

  it("detects Cloudflare challenge", () => {
    const headers = new Headers({
      server: "cloudflare",
      "cf-mitigated": "challenge",
    });
    const result = classifyProbe({ status: 403, headers, body: "Just a moment..." });
    expect(result.verdict).toBe("challenged");
    expect(result.wafSignature).toBe("cloudflare");
  });
});
