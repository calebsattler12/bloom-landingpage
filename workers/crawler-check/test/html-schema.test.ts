import { describe, expect, it } from "vitest";
import { extractIndexability, extractSchema } from "../src/html";
import { looksLikeHtml } from "../src/robots";

describe("indexability and schema", () => {
  it("flags noindex and counts JSON-LD parse errors", () => {
    const html = `<!doctype html><html><head>
<meta name="robots" content="index,follow">
<script type="application/ld+json">{"@type":"Organization","name":"Acme"}</script>
<script type="application/ld+json">{not-json</script>
</head><body></body></html>`;
    const headers = new Headers({ "x-robots-tag": "noindex" });
    const indexability = extractIndexability(html, headers);
    expect(indexability.hasNoindex).toBe(true);
    const schema = extractSchema(html);
    expect(schema.types).toContain("Organization");
    expect(schema.parseErrors).toBe(1);
  });

  it("treats HTML llms bodies as soft 404", () => {
    expect(looksLikeHtml("text/html; charset=utf-8", "<html>nope</html>")).toBe(true);
  });
});
