import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { describeNativeLoadFailure } from "../src/tools/ast-grep.ts";

/**
 * The napi-rs loader puts a generic message on the thrown error and hangs the
 * per-candidate failures off `cause`. Reading `error.message` alone therefore
 * drops every path that was actually attempted, which is the detail a developer
 * needs when no native binding loads.
 */
describe("describeNativeLoadFailure", () => {
	test("recovers per-candidate messages from the cause chain", () => {
		const candidate = new Error("Cannot find module './pdd-kit-natives.linux-x64-gnu.node'");
		const top = new Error("Cannot find native binding.");
		top.cause = candidate;

		const described = describeNativeLoadFailure(top);

		assert.match(described, /Cannot find native binding\./);
		assert.match(described, /pdd-kit-natives\.linux-x64-gnu\.node/);
	});

	test("preserves ordering across a multi-level chain", () => {
		const third = new Error("third");
		const second = new Error("second");
		second.cause = third;
		const first = new Error("first");
		first.cause = second;

		assert.equal(describeNativeLoadFailure(first), "first <- caused by: second <- caused by: third");
	});

	test("collapses the duplicate messages napi-rs repeats across sibling candidates", () => {
		const duplicate = new Error("Cannot find native binding.");
		const top = new Error("Cannot find native binding.");
		top.cause = duplicate;

		assert.equal(describeNativeLoadFailure(top), "Cannot find native binding.");
	});

	test("terminates on a self-referential cause", () => {
		// @napi-rs/cli 3.7.x built its chain by mutating `cause` on the caught
		// errors in place, so a self-reference is cheap to produce.
		const looping = new Error("looping") as Error & { cause?: unknown };
		looping.cause = looping;

		assert.equal(describeNativeLoadFailure(looping), "looping");
	});

	test("terminates on a longer cause cycle", () => {
		const a = new Error("a");
		const b = new Error("b");
		a.cause = b;
		b.cause = a;

		assert.equal(describeNativeLoadFailure(a), "a <- caused by: b");
	});

	test("caps an unbounded chain rather than building an unbounded string", () => {
		let head = new Error("link-0");
		for (let i = 1; i < 40; i++) {
			const next = new Error(`link-${i}`);
			next.cause = head;
			head = next;
		}

		const parts = describeNativeLoadFailure(head).split(" <- caused by: ");
		assert.equal(parts.length, 12);
		assert.equal(parts[0], "link-39");
	});

	test("handles non-Error and empty causes without throwing", () => {
		assert.equal(describeNativeLoadFailure("plain string"), "plain string");
		assert.equal(describeNativeLoadFailure(undefined), "Unknown error");
		assert.equal(describeNativeLoadFailure(null), "Unknown error");
		assert.equal(describeNativeLoadFailure(new Error("   ")), "Unknown error");

		const top = new Error("top");
		top.cause = { toString: () => "object cause" };
		assert.equal(describeNativeLoadFailure(top), "top <- caused by: object cause");
	});

	test("survives a cause whose message getter throws", () => {
		const hostile = new Error("hostile");
		Object.defineProperty(hostile, "message", {
			get() {
				throw new Error("boom");
			},
		});

		assert.equal(describeNativeLoadFailure(hostile), "Unknown error");
	});
});
