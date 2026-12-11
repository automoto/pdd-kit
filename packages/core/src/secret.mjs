// A credential's bytes leave pdd-kit only through a child's environment, a child's standard input, or an HTTP header to the
// origin the credential is bound to; everywhere else it shows as `***`. Plain JavaScript, so a bare `node` running one of
// pdd-kit's scripts from node_modules loads it too. secret.d.mts types it. Which text is masked, and when a credential is
// bound or sent, are the rules secret-rules.ts proves with LemmaScript, run here from secret-rules.mjs, which
// scripts/secret-rules.ts generates from it; this file turns text into the code units they read and their answers into
// text and errors.

import { Buffer } from "node:buffer";
import { timingSafeEqual } from "node:crypto";
import { readFileSync } from "node:fs";
import { inspect } from "node:util";

import { bindRefusal, coveredBy, hasControlUnit, headerRefusal, maskedUnits, occurrenceReach } from "./secret-rules.mjs";

export const shownSecret = "***";

const live = new Set();
const collected = new FinalizationRegistry(ref => live.delete(ref));

/** `value` as encodeURIComponent gives it; undefined for text it refuses, such as a lone surrogate. */
const uriEncoded = value => {
  try {
    return encodeURIComponent(value);
  } catch {
    return undefined;
  }
};

const webScheme = protocol => protocol === "ws:" ? "http:" : protocol === "wss:" ? "https:" : protocol;
/** Text that names an origin and nothing more: a scheme, `//`, an authority with no user, space or control character, and at most a `/` after it. */
const originAlone = /^[A-Za-z][A-Za-z0-9+.-]*:\/\/[^/?#\\@\s\0-\x1f\x7f]+\/?$/;
/** Whether `hostname`, as a URL gives it, is this machine's loopback as the plaintext bearer rule takes it: localhost, 127.0.0.0/8 or [::1]. */
const onLoopback = hostname => hostname === "localhost" || hostname === "[::1]" || /^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(hostname);

/** The text of each refusal `bindRefusal` names. */
const bindRefused = {
  "bound already": "Refused to bind a credential that already has an origin of its own.",
  "not an origin alone": "Refused to bind a credential to anything but an origin alone: a scheme and a host, with no user, password, path, query or fragment.",
  "more than an origin": "Refused to bind a credential to anything but an origin alone: a scheme and a host, with no user, password, path, query or fragment.",
  "not a URL": "Refused to bind a credential to a destination that isn't a URL.",
  "unencrypted": "Refused to bind a credential to an origin it would reach unencrypted: only https, or plain http to this machine's loopback.",
};

/**
 * `origin` as the URL parser writes it, such as `https://api.github.com`, when a credential with no origin of its own
 * (`bound` false) may be bound to it, as `bindRefusal` decides: an origin alone, https or plain http to this machine's
 * loopback; it throws otherwise. Every bound credential's origin is made here, once, as a string. The text is parsed
 * only once it is a string that names an origin alone, so nothing else is ever coerced to text.
 */
function boundOrigin(origin, bound) {
  const alone = typeof origin === "string" && originAlone.test(origin);
  let target;
  if (alone) {
    try {
      target = new URL(origin);
    } catch {
      target = undefined;
    }
  }
  const bare = target !== undefined && !target.username && !target.password && target.pathname === "/" && !target.search && !target.hash;
  const refusal = bindRefusal(bound, alone, target !== undefined, bare, target?.protocol ?? "", target !== undefined && onLoopback(target.hostname));
  if (refusal !== "") throw new Error(bindRefused[refusal]);
  return target.origin;
}

/** The text of each refusal `headerRefusal` names; none names an origin, the URL or the credential. */
const headerRefused = {
  "no origin": "Refused to send a credential that has no origin of its own.",
  "not a URL": "Refused to send a credential to a destination that isn't a URL.",
  "another origin": "Refused to send a credential to an origin other than its own.",
  "unencrypted": "Refused to send a credential unencrypted: only https, or plain http straight to this machine's loopback.",
  "proxy": "Refused to send a credential unencrypted through an HTTP proxy: unset HTTP_PROXY and http_proxy, or use https.",
  "control character": "Refused to send a credential that holds a control character, which no header may carry.",
};

/** `text`'s UTF-16 code units, the text secret-rules.ts reads: each 0 to 65535, never the -1 `maskedUnits` marks a run with. */
const codeUnits = text => Array.from({ length: text.length }, (_, at) => text.charCodeAt(at));

/**
 * The text `maskedUnits` writes as code units, with `mask` in place of each -1, where a run of covered units was: the
 * units between, a few thousand at a time, below any engine's limit on a call's arguments.
 */
const maskedText = (units, mask) => {
  let text = "";
  let start = 0;
  for (let at = 0; at <= units.length; at++) {
    if (at < units.length && units[at] !== -1) continue;
    for (let from = start; from < at; from += 4096) text += String.fromCharCode(...units.slice(from, Math.min(at, from + 4096)));
    if (at < units.length) text += mask;
    start = at + 1;
  }
  return text;
};

/** The origin a request to `url` goes to, with ws(s) taken as http(s), and its host as given; undefined when `url` isn't a URL. */
const requestOrigin = url => {
  try {
    const target = new URL(url);
    return { protocol: webScheme(target.protocol), hostname: target.hostname, origin: `${webScheme(target.protocol)}//${target.host}` };
  } catch {
    return undefined;
  }
};

export class Secret {
  #value;
  #origin;
  #ref;

  constructor(value, origin, key) {
    if (key !== constructing) throw new TypeError("A Secret is made by Secret.of, Secret.fromEnv or Secret.fromFile.");
    this.#value = value;
    this.#origin = origin;
    this.#ref = new WeakRef(this);
    live.add(this.#ref);
    collected.register(this, this.#ref, this.#ref);
  }

  static of(value, options = {}) {
    const origin = options.origin === undefined ? undefined : boundOrigin(options.origin, false);
    const trimmed = value?.trim();
    return trimmed ? new Secret(trimmed, origin, constructing) : undefined;
  }

  static fromEnv(env, name, options = {}) {
    return Secret.of(env[name], options);
  }

  static fromFile(path, options = {}) {
    const read = options.read ?? (file => readFileSync(file, "utf8"));
    let text;
    try {
      text = read(path);
    } catch {
      return undefined;
    }
    return Secret.of(text, options);
  }

  static redact(text, options = {}) {
    const mask = options.mask ?? shownSecret;
    const values = new Set();
    for (const ref of live) {
      const secret = ref.deref();
      if (secret) values.add(secret.#value);
    }
    for (const value of options.also ?? []) if (value) values.add(value);
    return masked(text, values, mask);
  }

  boundTo(origin) {
    return new Secret(this.#value, boundOrigin(origin, this.#origin !== undefined), constructing);
  }

  envFor(name) {
    return { [name]: this.#value };
  }

  stdin() {
    return this.#value;
  }

  sameAs(other) {
    if (typeof other !== "object" || other === null || !(#value in other)) return false;
    // UTF-16 code units, as JavaScript compares text, so lone surrogates stay apart. Both are padded to the longer one's
    // length, so the time taken says nothing of where they differ; it grows with that length alone.
    const mine = Buffer.from(this.#value, "utf16le");
    const theirs = Buffer.from(other.#value, "utf16le");
    const length = Math.max(mine.length, theirs.length);
    const left = Buffer.alloc(length);
    const right = Buffer.alloc(length);
    mine.copy(left);
    theirs.copy(right);
    const sameBytes = timingSafeEqual(left, right);
    const sameLength = mine.length === theirs.length;
    return sameBytes && sameLength;
  }

  headerFor(url, env = process.env) {
    const target = requestOrigin(url);
    const proxied = Boolean(env.HTTP_PROXY || env.http_proxy);
    const refusal = headerRefusal(this.#origin !== undefined, this.#origin ?? "", target !== undefined, target?.origin ?? "", target?.protocol ?? "",
      target !== undefined && onLoopback(target.hostname), proxied, hasControlUnit(codeUnits(this.#value)));
    if (refusal !== "") throw new Error(headerRefused[refusal]);
    return `Bearer ${this.#value}`;
  }

  dispose() {
    live.delete(this.#ref);
    collected.unregister(this.#ref);
  }

  toString() {
    return shownSecret;
  }

  toJSON() {
    return shownSecret;
  }

  [Symbol.toPrimitive]() {
    return shownSecret;
  }

  [inspect.custom]() {
    return shownSecret;
  }
}

const constructing = Symbol("Secret");

export const redactSecrets = (text, options) => Secret.redact(text, options);

/**
 * Each credential shape: its pattern, the group of a match that is the credential (0 for all of it), and the matches
 * that are none. A deployment adds its own with addCredentialShapes; none is ever taken away.
 */
const shapes = [
  { pattern: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9_]{12,}\b/dg, group: 0 },
  { pattern: /\bgithub_pat_[A-Za-z0-9_]{12,}\b/dg, group: 0 },
  { pattern: /\bsk-(?:proj-|ant-[a-z0-9-]+-)?[A-Za-z0-9_-]{20,}\b/dg, group: 0 },
  { pattern: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/dg, group: 0 },
  { pattern: /\b(?:Bearer|Basic|Token)\s+([A-Za-z0-9._~+/=-]{12,})/dgi, group: 1 },
  { pattern: /https?:\/\/[^/\s:@]+:([^/\s@]+)@/dgi, group: 1 },
];

/**
 * Adds credential shapes redactSecrets masks from now on, alongside the ones above: each a pattern with the `d` and `g`
 * flags, the group of a match that is the credential, and optionally the matches that are none. Shapes are only ever
 * added, so what redactSecrets masks only grows.
 */
export function addCredentialShapes(more) {
  for (const { pattern, group, none } of more) {
    if (!pattern.global || !pattern.hasIndices) throw new TypeError("A credential shape's pattern needs the d and g flags.");
    shapes.push({ pattern: new RegExp(pattern.source, pattern.flags), group, none });
  }
}

/**
 * `text` with every credential in it masked, as secret-rules.ts's rules mask it: each unit inside an occurrence of one of
 * `values`, as it is or URL-encoded, or inside a credential shape's match, is covered, all found in `text` as given, so
 * that masking one can neither hide nor make another; each run of covered units becomes one `mask`, and every other unit
 * is kept. A shape's empty match covers nothing.
 */
function masked(text, values, mask) {
  const units = codeUnits(text);
  let covered = units.map(() => false);
  for (const value of values) {
    for (const form of new Set([value, uriEncoded(value)])) {
      if (form) covered = coveredBy(occurrenceReach(units, codeUnits(form)), covered);
    }
  }
  const reach = units.map(() => 0);
  for (const { pattern, group, none } of shapes) {
    for (const match of text.matchAll(pattern)) {
      const span = match.indices[group];
      if (span && span[1] > span[0] && !none?.(match)) reach[span[0]] = Math.max(reach[span[0]], span[1] - span[0]);
    }
  }
  return maskedText(maskedUnits(units, coveredBy(reach, covered)).units, mask);
}
