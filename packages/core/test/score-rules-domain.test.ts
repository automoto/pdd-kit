import { test } from "node:test";
import assert from "node:assert/strict";

import { Check } from "typebox/value";

import { claimsTooMany, countProblem, fullRunProblem, tooManyTimeouts } from "../src/workflows/lib/score-rules.ts";
import { differentialReportSchema, differentialReportSchemaId, mutationReportSchema, mutationReportSchemaId, specQualityThresholds } from "../src/workflows/lib/spec-quality.ts";

// The score rules' proofs read every count as a whole number. The gate's counts are whole numbers from 0 to
// Number.MAX_SAFE_INTEGER: the report schema bounds each one so, and the rest are lengths of lists the gate counted. These
// tests check that the whole-number bars agree with the fractions specQualityThresholds publishes, which JavaScript
// compares in floating point, on every count tried up to Number.MAX_SAFE_INTEGER - 9. Within a few of 2 ** 53, a total
// times 0.1 rounds, and the whole-number bar is the exact "more than a tenth"; the bars only ever get lengths of lists.
const counts = [...Array(401).keys(), 1_000, 4_096, 65_535, 2 ** 31, 2 ** 40, Number.MAX_SAFE_INTEGER - 9];
const shares = (total: number) => [...new Set([0, 1, total >> 3, total / 10, total / 5, total / 2, total - 1, total].map(Math.floor).filter(part => part >= 0 && part <= total)), Math.floor(total / 10) + 1, Math.floor(total / 5) + 1, Math.floor(total / 2) + 1];

test("the timeout bar is more than a tenth, as specQualityThresholds.timeoutShare says, on every count", () => {
    for (const total of counts) {
        for (const timedOut of total <= 400 ? [...Array(total + 1).keys()] : shares(total)) {
            assert.equal(tooManyTimeouts(timedOut, total), timedOut > total * specQualityThresholds.timeoutShare, `${timedOut} of ${total}`);
        }
    }
});

test("the equivalence bar is more than a fifth, as specQualityThresholds.equivalentShare says, on every count", () => {
    for (const judged of counts) {
        for (const claimed of judged <= 400 ? [...Array(judged + 1).keys()] : shares(judged)) {
            assert.equal(claimsTooMany(claimed, judged), claimed > judged * specQualityThresholds.equivalentShare, `${claimed} of ${judged}`);
        }
    }
});

test("the unviable bar is more than half, as specQualityThresholds.unviableShare says, on every count", () => {
    for (const mutants of counts) {
        for (const unviable of mutants <= 400 ? [...Array(mutants + 1).keys()] : shares(mutants)) {
            const refused = countProblem(1, mutants, 1, unviable, 0) === "too-many-unviable";
            assert.equal(refused, unviable > mutants * specQualityThresholds.unviableShare, `${unviable} of ${mutants}`);
        }
    }
});

test("a count in a full-run message is written in plain decimal digits, as the proof's toString writes it, up to the largest safe integer", () => {
    for (const total of [0, 7, 1_000_000, 2 ** 40, Number.MAX_SAFE_INTEGER]) {
        assert.equal(fullRunProblem(false, false, "sample", total, total, total, 0, 0, total), total === 0 ? "" : `it reused ${String(BigInt(total))} outcomes from a cache, which only an iteration run reads; run mutate again without --sample or --budget`);
    }
});

test("a report's count reaches the rules only as a whole number from 0 to Number.MAX_SAFE_INTEGER, as JSON carries it", () => {
    const file = { path: "src/a.ts", sha256: "0".repeat(64) };
    const mutation = {
        schema: mutationReportSchemaId, kind: "code", root: "/project", files: [file], inputs: [], check: "true", seed: "pdd-kit", available: 1, generated: 1, killed: 1,
        timed_out: 0, unviable: 0, partial: false, planned: 1, cached: 0, jobs: 1, started: "t", finished: "t",
        mutants: [{ id: "relational@1:1", file: "src/a.ts", operator: "relational", line: 1, before: "a < b", after: "a <= b", outcome: "killed" }],
    };
    const differential = {
        schema: differentialReportSchemaId, root: "/project", manifest: file, files: [file], mode: "pairwise", seed: "1", cases: 1000, edge_cases: 1, disagreements: 0,
        examples: [], coverage: null, errors: [], started: "t", finished: "t",
    };
    // JSON writes NaN and the infinities as null, and reads 2 ** 53 + 1 as 2 ** 53, so these are what a report file can hold.
    const refused = [0.5, -0.5, Number.MAX_SAFE_INTEGER + 0.5, NaN, Infinity, -Infinity, -1, 2 ** 53, 2 ** 53 + 1, 2 ** 53 + 2, 1e21, Number.MAX_VALUE];
    for (const field of ["available", "generated", "planned", "cached", "unviable"] as const) {
        assert.equal(Check(mutationReportSchema, JSON.parse(JSON.stringify({ ...mutation, [field]: Number.MAX_SAFE_INTEGER }))), true, field);
        for (const value of refused) assert.equal(Check(mutationReportSchema, JSON.parse(JSON.stringify({ ...mutation, [field]: value }))), false, `${field}: ${value}`);
    }
    for (const field of ["cases", "edge_cases", "disagreements"] as const) {
        assert.equal(Check(differentialReportSchema, JSON.parse(JSON.stringify({ ...differential, [field]: Number.MAX_SAFE_INTEGER }))), true, field);
        for (const value of refused) assert.equal(Check(differentialReportSchema, JSON.parse(JSON.stringify({ ...differential, [field]: value }))), false, `${field}: ${value}`);
    }
});
