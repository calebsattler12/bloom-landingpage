/**
 * Front-end config for Bloom free tools (crawler checker, prompt panel, snapshot pre-check).
 * Go-live: set apiBase to the production Worker host and real Turnstile site key + sheet copy URL.
 */
window.BLOOM_TOOLS = {
  apiBase: "https://bloom-tools-api-preview.calebsattler21.workers.dev",
  turnstileSiteKey: "1x00000000000000000000AA",
  promptPanelSheetCopyUrl: "REPLACE_WITH_SHEET_COPY_URL",
};
