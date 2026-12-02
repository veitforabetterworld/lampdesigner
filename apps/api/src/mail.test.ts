import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { smtpFromEnv } from "./mail.js";

describe("SMTP aus STATE_DIR/env (Namen wie plenivo)", () => {
  it("reads host, port, user, password and sender", () => {
    const settings = smtpFromEnv({
      SMTP_HOST: "mail.example.org",
      SMTP_PORT: "465",
      SMTP_SECURE: "true",
      SMTP_USER: "lampe",
      SMTP_PASS: " geheim ",
      MAIL_FROM: "Lampdesigner <noreply@example.org>",
    });
    assert.deepEqual(settings, {
      host: "mail.example.org",
      port: 465,
      secure: true,
      user: "lampe",
      password: " geheim ",
      from: "Lampdesigner <noreply@example.org>",
    });
  });

  it("takes SMTP_URL and SMTP_PASSWORD as alternatives", () => {
    assert.equal(smtpFromEnv({ SMTP_URL: "smtp://a:b@mail.example.org:587" })?.url, "smtp://a:b@mail.example.org:587");
    assert.equal(smtpFromEnv({ SMTP_HOST: "h", SMTP_PASSWORD: "pw" })?.password, "pw");
    assert.equal(smtpFromEnv({ SMTP_HOST: "h" })?.from, "Lampdesigner <noreply@veitgoetz.de>");
  });

  it("is null without a server", () => {
    assert.equal(smtpFromEnv({ MAIL_FROM: "x@example.org" }), null);
  });
});
