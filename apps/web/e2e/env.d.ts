// Playwright runs these files in Node. @types/node is not a project dependency,
// so only the one Node global the suite reads is declared here.
declare const process: { readonly env: Readonly<Record<string, string | undefined>> };
