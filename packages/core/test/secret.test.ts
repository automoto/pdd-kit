import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";
import { format, inspect } from "node:util";

import { addCredentialShapes, redactSecrets, Secret } from "../src/secret.mjs";
import { temporary } from "./support/hermetic.ts";

const raw = "s3cr3t-canary-7f1c9e2a4b";

test("a credential prints, logs, serializes and coerces as ***, never as its bytes", () => {
  const secret = Secret.of(raw)!;
  const shown = [
    String(secret),
    `${secret}`,
    "token: " + secret,
    JSON.stringify({ secret }),
    inspect(secret),
    inspect({ nested: { secret } }, { depth: 5 }),
    format("%s %o %O %j", secret, secret, secret, secret),
    new Error(`failed with ${secret}`).message,
    JSON.stringify({ ...secret }),
    Object.keys(secret).join(","),
  ];
  for (const text of shown) assert.ok(!text.includes(raw), `the credential showed in ${JSON.stringify(text)}`);
  assert.equal(String(secret), "***");
  assert.equal(JSON.stringify({ secret }), '{"secret":"***"}');
});

test("a credential leaves only through a child's environment, its standard input or an authorization header", () => {
  const secret = Secret.of(raw, { origin: "https://packages.example.com" })!;
  assert.deepEqual(secret.envFor("GITHUB_TOKEN"), { GITHUB_TOKEN: raw });
  assert.equal(secret.stdin(), raw);
  assert.equal(secret.headerFor("https://packages.example.com/-/tools/t/f.tgz"), `Bearer ${raw}`);
  assert.throws(() => secret.headerFor("https://packages.example.com./-/tools/t/f.tgz"), /other than its own/, "a trailing dot is another origin");
});

test("sameAs says whether two credentials are one, their whole texts compared, whatever origin each is bound to", () => {
  const secret = Secret.of(raw)!;
  const of = (text: string) => Secret.of(`${raw}${text}`)!;
  assert.equal(secret.sameAs(secret), true);
  assert.equal(secret.sameAs(Secret.of(raw, { origin: "https://packages.example.com" })!), true, "the same credential bound to an origin");
  assert.equal(of("-1").sameAs(of("-2")), false, "the same length, one character apart");
  assert.equal(secret.sameAs(of("x")), false, "a prefix");
  assert.equal(of("x").sameAs(secret), false, "longer than the other");
  assert.equal(secret.sameAs(of("\0")), false, "a NUL more");
  assert.equal(of("\ud800").sameAs(of("\ud801")), false, "two lone surrogates");
  assert.equal(of("\ud83d").sameAs(of("\u{1f600}")), false, "half of a pair");
  assert.equal(of("\u{1f600}").sameAs(of("\u{1f600}")), true, "a character outside the BMP");
  const lookAlike = { stdin: () => raw, envFor: (name: string) => ({ [name]: raw }), headerFor: () => `Bearer ${raw}` };
  assert.equal(secret.sameAs(lookAlike as unknown as Secret), false, "an object that only looks like a Secret");
});

test("sameAs reads neither credential through an exit or as text, and answers only true or false", () => {
  const prototype: Record<PropertyKey, unknown> = Secret.prototype as never;
  const exits: PropertyKey[] = ["stdin", "envFor", "headerFor", "toString", "toJSON", Symbol.toPrimitive];
  const kept = new Map(exits.map(name => [name, prototype[name]]));
  for (const name of exits) prototype[name] = () => assert.fail(`sameAs read a credential through ${String(name)}`);
  try {
    assert.equal(Secret.of(raw)!.sameAs(Secret.of(raw)!), true);
    assert.equal(Secret.of(raw)!.sameAs(Secret.of(`${raw}x`)!), false);
  } finally {
    for (const [name, exit] of kept) prototype[name] = exit;
  }
});

test("an authorization header goes only to the credential's own origin, and in plain http only to this machine's loopback", () => {
  const hosted = Secret.of(raw, { origin: "https://service.example.com" })!;
  assert.equal(hosted.headerFor("wss://service.example.com/mcp"), `Bearer ${raw}`);
  for (const url of [
    "https://evil.example/mcp",
    "https://service.example.com.evil.example/mcp",
    "https://service.example.com:8443/mcp",
    "http://service.example.com/mcp",
    "ws://service.example.com/mcp",
    "not a url",
  ]) {
    assert.throws(() => hosted.headerFor(url), (error: Error) => !error.message.includes(raw), url);
  }

  const local = Secret.of(raw, { origin: "http://127.0.0.1:4100" })!;
  assert.equal(local.headerFor("http://127.0.0.1:4100/mcp", {}), `Bearer ${raw}`);
  assert.throws(() => local.headerFor("http://127.0.0.1:4101/mcp", {}));
  assert.throws(() => local.headerFor("http://127.0.0.1:4100/mcp", { http_proxy: "http://proxy.lan:3128" }), /HTTP proxy/);

  assert.throws(() => Secret.of(raw, { origin: "http://planner.lan:4100" }), /unencrypted/);

  assert.throws(() => Secret.of(raw)!.headerFor("https://service.example.com/mcp"), /no origin/);
  for (const value of [`${raw}\r\nx-injected: 1`, `${raw}\nx`, `${raw}\u0000`, `${raw}\u007f`]) {
    assert.throws(() => Secret.of(value, { origin: "https://packages.example.com" })!.headerFor("https://packages.example.com/x"), /control character/);
  }
  assert.throws(() => new (Secret as unknown as new (value: string) => Secret)(raw), /Secret\.of/);
});

test("a refusal never holds the credential, even when the URL it was refused for does", () => {
  const canary = "Opaque-Review-Canary-8823aa17";
  const secret = Secret.of(canary, { origin: "https://packages.example.com" })!;
  const shows = (error: unknown) => (error as Error).message.toLowerCase().includes(canary.toLowerCase());
  for (const url of [
    `not a URL (${canary})`,
    `https://${canary}.example/x`,
    `https://${canary}:${canary}@evil.example/${canary}?t=${canary}`,
    `http://${canary}/x`,
    `http://packages.example.com/${canary}`,
  ]) {
    assert.throws(() => secret.headerFor(url, {}), (error: unknown) => !shows(error), url);
  }
  const loopback = Secret.of(canary, { origin: "http://127.0.0.1:4100" })!;
  assert.throws(() => loopback.headerFor(`http://127.0.0.1:4100/${canary}`, { HTTP_PROXY: "http://proxy.lan:3128" }), (error: unknown) => !shows(error));
  const boundToIt = Secret.of(canary, { origin: `https://${canary}.example/` })!;
  for (const url of ["not a URL", "https://evil.example/x", `http://${canary}.example/x`]) {
    assert.throws(() => boundToIt.headerFor(url, {}), (error: unknown) => !shows(error), `bound to a host holding it, sent to ${url}`);
  }
  boundToIt.dispose();
  secret.dispose();
  assert.throws(() => secret.headerFor(`https://${canary}.example/x`), (error: unknown) => !shows(error), "after dispose");
  loopback.dispose();
});

test("a credential made with an origin takes it as boundTo does: an origin alone, encrypted unless on loopback, written once as the parser writes it", () => {
  const made = Secret.of(raw, { origin: "https://Packages.Example:443/" })!;
  assert.equal(made.headerFor("https://packages.example/x", {}), `Bearer ${raw}`);
  for (const origin of ["https://packages.example/x", "https://user:p4ssw0rd@packages.example", "http://packages.example", "wss://packages.example", "not a URL"]) {
    assert.throws(() => Secret.of(raw, { origin }), (error: Error) => /^Refused to bind a credential/.test(error.message) && !error.message.includes(raw) && !error.message.includes("p4ssw0rd"), origin);
  }
  assert.throws(() => Secret.of(raw, { origin: { toString: () => "https://packages.example" } as unknown as string }), /^Error: Refused to bind a credential to anything but an origin alone/);
  made.dispose();
});

test("boundTo binds a credential that has no origin to one origin alone, encrypted unless on loopback, and a bound one never again", () => {
  const read = Secret.of(raw)!;
  assert.throws(() => read.headerFor("https://api.github.com/user", {}), /no origin of its own/);
  const github = read.boundTo("https://api.github.com");
  const planner = read.boundTo("https://Planner.Example:443/");
  assert.equal(planner.headerFor("https://planner.example/mcp", {}), `Bearer ${raw}`);
  assert.throws(() => planner.headerFor("https://api.github.com/user", {}), /other than its own/);
  assert.equal(github.headerFor("https://api.github.com/user", {}), `Bearer ${raw}`);
  assert.throws(() => github.headerFor("https://planner.example/mcp", {}), /other than its own/);
  assert.equal(String(planner), "***");
  assert.equal(read.boundTo("http://127.0.0.2:4100").headerFor("http://127.0.0.2:4100/mcp", {}), `Bearer ${raw}`);
  assert.equal(read.boundTo("http://[::1]:4100").headerFor("ws://[::1]:4100/planner", {}), `Bearer ${raw}`);
  for (const bound of [github, planner, Secret.of(raw, { origin: "https://packages.example.com" })!]) {
    assert.throws(() => bound.boundTo("https://other.example"), /already has an origin of its own/);
  }
  for (const origin of [
    "not a URL",
    "https://user:p4ssw0rd@planner.example",
    "https://planner.example/mcp",
    "https://planner.example/?next=1",
    "https://planner.example/#here",
    "https://planner.example/?",
    "https://planner.example#",
    "https://planner.example/.",
    "https:planner.example",
    "https://@planner.example",
    "https://:@planner.example",
    " https://planner.example",
    "https://planner.example\t",
    "https://chop\nin.example",
    "https://",
    "https:///",
    "http://planner.example",
    "http://localhost.:4100",
    "wss://planner.example",
    "ftp://planner.example",
  ]) {
    assert.throws(() => read.boundTo(origin), (error: Error) => !error.message.includes(raw) && !error.message.includes("p4ssw0rd") && /^Refused to bind a credential/.test(error.message), origin);
  }
  for (const origin of [{ toString: () => "https://planner.example" }, { toString: () => { throw new Error("coerced"); } }, 443, undefined]) {
    assert.throws(() => read.boundTo(origin as unknown as string), /^Error: Refused to bind a credential to anything but an origin alone/, String(typeof origin));
  }
});

test("a credential is read trimmed from a value, an environment variable or a file, and an empty or unreadable one is none", async () => {
  assert.equal(Secret.of(undefined), undefined);
  assert.equal(Secret.of(" \n "), undefined);
  assert.equal(Secret.of(` ${raw}\n`)!.stdin(), raw);
  assert.equal(Secret.fromEnv({ GITHUB_TOKEN: `${raw}\n` }, "GITHUB_TOKEN")!.stdin(), raw);
  assert.equal(Secret.fromEnv({ GITHUB_TOKEN: "" }, "GITHUB_TOKEN"), undefined);
  assert.equal(Secret.fromEnv({}, "GITHUB_TOKEN"), undefined);

  const dir = temporary("pdd-kit-secret-");
  const file = join(dir, "token");
  await writeFile(file, `${raw}\n`);
  assert.equal(Secret.fromFile(file)!.stdin(), raw);
  await writeFile(file, "  ");
  assert.equal(Secret.fromFile(file), undefined);
  assert.equal(Secret.fromFile(join(dir, "missing")), undefined);
});

test("redactSecrets masks every live credential and its URL-encoded form, until the credential is disposed", () => {
  const value = "d1sp0sed-canary-5e8a/+=";
  const secret = Secret.of(value)!;
  const text = `git said ${value} and https://x/?t=${encodeURIComponent(value)}`;
  assert.equal(redactSecrets(text), "git said *** and https://x/?t=***");
  assert.equal(redactSecrets(text, { mask: "[REDACTED]" }), "git said [REDACTED] and https://x/?t=[REDACTED]");
  secret.dispose();
  assert.equal(redactSecrets(text), text);
  assert.equal(redactSecrets(`named ${raw}`, { also: [undefined, raw] }), "named ***");
  // Each credential is found in the text as given: masking one first leaves no part of another, the URL-encoded form of
  // "ab/cdefghijklmn" here, which a longer credential inside it would otherwise have cut.
  assert.equal(redactSecrets("url ab%2Fcdefghijklmn end", { also: ["ab/cdefghijklmn", "b%2Fcdefghijklmn"] }), "url *** end");
  const unpaired = Secret.of("lone-\ud800-surrogate-canary")!;
  assert.equal(redactSecrets("saw lone-\ud800-surrogate-canary and ok"), "saw *** and ok", "a credential encodeURIComponent refuses still masks, and breaks no other redaction");
  assert.equal(redactSecrets(`named ${raw}`, { also: ["also-\udc00-unpaired", raw] }), "named ***");
  unpaired.dispose();
});

test("redactSecrets masks every credential family it knows, and a shape added later as well", () => {
  const live = Secret.of(raw)!;
  const families = [
    raw,
    `ghp_${"abcdefghijklmnopqrstuvwxyz0123"}`,
    "github_pat_abcdefghijklmnop_0123456789",
    `sk-proj-${"a".repeat(24)}`,
    `eyJ${"b".repeat(12)}.${"c".repeat(12)}.${"d".repeat(12)}`,
    "https://user:p4ssw0rd@dev.azure.com/org",
    `authorization: BEARER ${"f".repeat(20)}`,
    `Authorization: token ${"0123456789abcdef".repeat(2)}`,
  ];
  const leaked = (text: string) => [raw, "ghp_abcdefghijklmnop", "github_pat_abcdefghijklmnop", "a".repeat(20), "b".repeat(12), "f".repeat(20), "0123456789abcdef", "p4ssw0rd"].filter(part => text.includes(part));
  for (const family of families) assert.deepEqual(leaked(redactSecrets(`failed: ${family}`)), [], `redactSecrets leaked ${family}`);
  const minted = `acme_key_${"e".repeat(24)}`;
  assert.equal(redactSecrets(`saw ${minted}`), `saw ${minted}`);
  addCredentialShapes([{ pattern: /\bacme_key_[A-Za-z0-9]{20,}/dg, group: 0 }]);
  assert.equal(redactSecrets(`saw ${minted} and ghp_${"abcdefghijklmnopqrstuvwxyz0123"}`), "saw *** and ***");
  assert.throws(() => addCredentialShapes([{ pattern: /acme/g, group: 0 }]), /d and g flags/);
  live.dispose();
});

test("a shape added later masks only a capture that matched, and the caller's pattern can't change it after", () => {
  const optional = /\bacme_note(?:=(acme_[A-Za-z0-9]{12,}))?/dg;
  const minted = /\bacme_token_[A-Za-z0-9]{20,}/dg;
  addCredentialShapes([{ pattern: optional, group: 1 }, { pattern: minted, group: 0 }]);
  const token = `acme_token_${"k".repeat(24)}`;
  minted.lastIndex = 1_000;
  optional.exec(`acme_note=acme_${"n".repeat(12)}`);
  assert.equal(redactSecrets(`${token} then acme_note alone, then acme_note=acme_${"n".repeat(12)}`), "*** then acme_note alone, then acme_note=***");
});
