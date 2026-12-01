#!/usr/bin/env node
/**
 * Stubbed unit checks for api/_lib/send-lead.js.
 * Does not call the live Resend API.
 */
import assert from "node:assert/strict";
import {
  escapeHtml,
  fieldsToHtmlTable,
  fieldsToText,
  isEmail,
  sendLeadEmail,
} from "../api/_lib/send-lead.js";

const CLIENT_ERROR = "Could not send the request. Try again.";

function stubFetch(handler) {
  return async (url, init) => handler(url, init);
}

function jsonResponse(status, body) {
  return {
    ok: status >= 200 && status < 300,
    status,
    async text() {
      return JSON.stringify(body);
    },
  };
}

async function withEnv(env, fn) {
  const keys = ["RESEND_API_KEY", "NOTIFY_EMAIL", "LEADS_FROM_EMAIL"];
  const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  for (const key of keys) {
    if (Object.prototype.hasOwnProperty.call(env, key)) {
      const value = env[key];
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
  try {
    await fn();
  } finally {
    for (const key of keys) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  }
}

async function run() {
  assert.equal(isEmail("caleb@runbloom.ai"), true);
  assert.equal(isEmail("not-an-email"), false);

  assert.equal(escapeHtml(`<script>"&'</script>`), "&lt;script&gt;&quot;&amp;&#39;&lt;/script&gt;");

  const fields = [
    { label: "Website", value: "https://example.com" },
    { label: "Note", value: "<b>hi</b>" },
    { label: "utm_source", value: "linkedin" },
  ];
  const text = fieldsToText(fields);
  assert.match(text, /Website: https:\/\/example\.com/);
  assert.match(text, /Note: <b>hi<\/b>/);
  assert.match(text, /utm_source: linkedin/);

  const html = fieldsToHtmlTable(fields);
  assert.match(html, /<table/);
  assert.match(html, /&lt;b&gt;hi&lt;\/b&gt;/);
  assert.doesNotMatch(html, /<b>hi<\/b>/);

  await withEnv(
    {
      RESEND_API_KEY: undefined,
      NOTIFY_EMAIL: "caleb@runbloom.ai",
      LEADS_FROM_EMAIL: undefined,
    },
    async () => {
      const result = await sendLeadEmail({
        subject: "New free snapshot request",
        fields,
        fetchImpl: stubFetch(() => {
          throw new Error("fetch should not run without RESEND_API_KEY");
        }),
      });
      assert.equal(result.ok, false);
      assert.equal(result.status, 500);
      assert.equal(result.error, CLIENT_ERROR);
    }
  );

  await withEnv(
    {
      RESEND_API_KEY: "re_test",
      NOTIFY_EMAIL: undefined,
      LEADS_FROM_EMAIL: undefined,
    },
    async () => {
      const result = await sendLeadEmail({
        subject: "New free snapshot request",
        fields,
        fetchImpl: stubFetch(() => {
          throw new Error("fetch should not run without NOTIFY_EMAIL");
        }),
      });
      assert.equal(result.ok, false);
      assert.equal(result.status, 500);
      assert.equal(result.error, CLIENT_ERROR);
    }
  );

  await withEnv(
    {
      RESEND_API_KEY: "re_test",
      NOTIFY_EMAIL: "caleb@runbloom.ai",
      LEADS_FROM_EMAIL: undefined,
    },
    async () => {
      let captured;
      const result = await sendLeadEmail({
        subject: "New free snapshot request",
        replyTo: "visitor@example.com",
        fields,
        fetchImpl: stubFetch((url, init) => {
          captured = { url, init };
          return jsonResponse(200, { id: "email_123" });
        }),
      });

      assert.equal(result.ok, true);
      assert.equal(result.id, "email_123");
      assert.equal(captured.url, "https://api.resend.com/emails");
      assert.equal(captured.init.method, "POST");
      assert.equal(captured.init.headers.Authorization, "Bearer re_test");
      assert.equal(captured.init.headers["Content-Type"], "application/json");

      const body = JSON.parse(captured.init.body);
      assert.equal(body.from, "Bloom Forms <forms@runbloom.ai>");
      assert.deepEqual(body.to, ["caleb@runbloom.ai"]);
      assert.equal(body.subject, "New free snapshot request");
      assert.equal(body.reply_to, "visitor@example.com");
      assert.match(body.html, /&lt;b&gt;hi&lt;\/b&gt;/);
      assert.match(body.text, /Note: <b>hi<\/b>/);
    }
  );

  await withEnv(
    {
      RESEND_API_KEY: "re_test",
      NOTIFY_EMAIL: "caleb@runbloom.ai",
      LEADS_FROM_EMAIL: "Leads <leads@runbloom.ai>",
    },
    async () => {
      let captured;
      const result = await sendLeadEmail({
        subject: "New Loom teardown request",
        replyTo: "not-valid",
        fields: [{ label: "Name", value: "Ada" }],
        fetchImpl: stubFetch((url, init) => {
          captured = { url, init };
          return jsonResponse(200, { id: "email_456" });
        }),
      });
      assert.equal(result.ok, true);
      const body = JSON.parse(captured.init.body);
      assert.equal(body.from, "Leads <leads@runbloom.ai>");
      assert.equal(body.subject, "New Loom teardown request");
      assert.equal(body.reply_to, undefined);
    }
  );

  await withEnv(
    {
      RESEND_API_KEY: "re_test",
      NOTIFY_EMAIL: "caleb@runbloom.ai",
      LEADS_FROM_EMAIL: undefined,
    },
    async () => {
      const result = await sendLeadEmail({
        subject: "New book-a-call qualifier",
        fields: [{ label: "Website", value: "https://acme.test" }],
        fetchImpl: stubFetch(() => jsonResponse(403, { message: "Domain not verified" })),
      });
      assert.equal(result.ok, false);
      assert.equal(result.status, 502);
      assert.equal(result.error, CLIENT_ERROR);
    }
  );

  await withEnv(
    {
      RESEND_API_KEY: "re_test",
      NOTIFY_EMAIL: "caleb@runbloom.ai",
      LEADS_FROM_EMAIL: undefined,
    },
    async () => {
      const result = await sendLeadEmail({
        subject: "New free snapshot request",
        fields,
        fetchImpl: stubFetch(() => jsonResponse(200, { message: "missing id on purpose" })),
      });
      assert.equal(result.ok, false);
      assert.equal(result.status, 502);
      assert.equal(result.error, CLIENT_ERROR);
    }
  );

  console.log("test-send-lead: ok");
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
