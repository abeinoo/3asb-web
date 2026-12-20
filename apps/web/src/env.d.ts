// Module declarations for the asset imports Vite handles. Written here instead of
// `vite/client` so the strict source typecheck does not pull in Vite's own types.
declare module "*.module.css" {
  const classes: Readonly<Record<string, string>>;
  export default classes;
}
declare module "*.css";
/** An SVG imported for its URL (logo lockups, favicons). */
declare module "*.svg" {
  const url: string;
  export default url;
}
/** An SVG imported as markup, for icons that inherit `currentColor`. */
declare module "*.svg?raw" {
  const markup: string;
  export default markup;
}
/** The Vite env values the app reads. */
interface ImportMetaEnv {
  /** True in development and tests, false in a production build. */
  readonly DEV: boolean;
  /** Google OAuth web client ID for Google Sign-In; unset hides the option (auth/google/config.ts). */
  readonly VITE_GOOGLE_CLIENT_ID?: string;
}
interface ImportMeta {
  readonly env: ImportMetaEnv;
}
