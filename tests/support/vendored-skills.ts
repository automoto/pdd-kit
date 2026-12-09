/** A skill copied from another repository: where it came from and the license it ships under. */
export type VendoredSkill = {
    name: string;
    repo: string;
    path: string;
    commit: string;
    license: "Apache-2.0" | "MIT";
};

const leanprover = { repo: "https://github.com/leanprover/skills", commit: "7d3da0282e7b724b07620e45cf212f2e05e19334", license: "Apache-2.0" } as const;
const cameronfreer = { repo: "https://github.com/cameronfreer/lean4-skills", commit: "3f913c66251b8712bb58e6ce83a453fa96e3f94f", license: "MIT" } as const;
const proofCopilot = { repo: "https://github.com/FStarLang/proof-copilot", commit: "c833a8cccf76fbffeaea0db18c65b4edd2ade0af", license: "Apache-2.0" } as const;
const pal = { repo: "https://github.com/FStarLang/pal", commit: "124d56f895fe5c09529c577e8b3ae87fe8aa7603", license: "Apache-2.0" } as const;

const proofCopilotSkill = (name: string) => ({ name, path: `plugins/proof-copilot/skills/${name}`, ...proofCopilot });

/** The skills first copied into apps/skills/core from another repository: where each came from and the license it ships under. pdd-kit owns their text now, under the same rules as its other skills. */
export const vendoredSkills: readonly VendoredSkill[] = [
    { name: "lean-mwe", path: "skills/lean-mwe", ...leanprover },
    { name: "lean-proof", path: "skills/lean-proof", ...leanprover },
    { name: "lean4", path: "plugins/lean4/skills/lean4", ...cameronfreer },
    ...["fstarverifier", "krmlextraction", "proofdebugging", "smtprofiling", "specreview"].map(proofCopilotSkill),
    { name: "fstar-coder", path: "plugins/proof-copilot/agents/fstar-coder.md", ...proofCopilot },
    { name: "pal-proving", path: "doc/skill.md", ...pal },
];
