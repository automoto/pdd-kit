// The package's entry on Node. Node won't strip types under node_modules, so this registers PDD Kit's TypeScript loader
// before it loads src/index.ts. Every name src/index.ts exports is listed here too; a test fails when the two differ.
await import("./register-typescript.mjs");

export const { astGrepDoc, astGrepParams, astGrepSummary, astGrepTool, pddKitBinDirectory, pldbServer, runAstGrep, sessionEnvironment, ToolError } = await import("./src/index.ts");
