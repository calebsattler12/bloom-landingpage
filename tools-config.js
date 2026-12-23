/**
 * Front-end config for Bloom free tools (crawler checker, prompt panel, snapshot pre-check).
 * Go-live: set apiBase to the production Worker host and real Turnstile site key + sheet copy URL.
 */
window.BLOOM_TOOLS = {
  apiBase: "https://bloom-tools-api-preview.calebsattler21.workers.dev",
  turnstileSiteKey: "1x00000000000000000000AA",
  promptPanelSheetCopyUrl:
    "https://docs.google.com/spreadsheets/d/1TkUwHkqN7XKiq2JSm6f4mwYef0d0YASUdUm7z_Y4RH8/copy",
};
