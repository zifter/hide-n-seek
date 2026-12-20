// Types for scripts/stamp-sources.mjs (plain Node so CI can run it before `npm ci`).
export declare const ROOT: string;
export declare const SHARED_ROOTS: readonly string[];
export declare const MAP_MODULES: Readonly<Record<string, string>>;
export declare const GENERATED: string;
export declare function graph(roots: readonly string[], read?: (rel: string) => string): string[];
export declare function manifest(id: string, read?: (rel: string) => string): string[];
export declare function sourceHash(id: string, read?: (rel: string) => string): string;
export declare function allSourceHashes(read?: (rel: string) => string): Record<string, string>;
export declare function generatedModule(hashes: Record<string, string>): string;
export declare function stripComments(src: string): string;
export declare function runtimeImports(file: string, src: string): string[];
