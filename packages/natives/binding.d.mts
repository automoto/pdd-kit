import type * as NativeModule from "./index.js";

export declare const nativesDirectory: string;
export declare const BUILD_COMMAND: string;
export declare const NATIVES_PACKAGE: string;
export declare const PLATFORMS: readonly string[];

export declare function skipNativeBuild(env?: NodeJS.ProcessEnv): boolean;
export declare function platformName(host?: { platform?: NodeJS.Platform; arch?: string; musl?: boolean }): string;
export declare function hasCrateSources(directory?: string): boolean;
export declare function missingModuleMessage(options?: { platform?: string; directory?: string; codes?: readonly string[] }): string;
export declare function loadErrorCodes(directory?: string, platform?: string): string[];
export declare function codesStatus(codes: readonly string[]): number;
export declare function loadNativeBinding(): Promise<typeof NativeModule>;
export declare function bindingLoads(directory?: string): boolean;
export declare function nativeModuleProblem(directory?: string): string | undefined;
export declare function buildNative(directory?: string, stdio?: import("node:child_process").StdioOptions): import("node:child_process").SpawnSyncReturns<string>;
export declare function ensureNativeModule(options?: {
	directory?: string;
	env?: NodeJS.ProcessEnv;
	write?: (text: string) => void;
	exit?: (code: number) => void;
}): void;
