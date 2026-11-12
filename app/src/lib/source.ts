/**
 * Where to get this program's source. ontos-demo is licensed under the GNU AGPL
 * v3.0 only, whose section 13 requires that everyone who uses a modified
 * version over a network be offered that version's Corresponding Source.
 */
export const UPSTREAM_SOURCE = "https://github.com/piercepartners/ontos-demo";

export function sourceUrl(env: { VITE_SOURCE_URL?: string; VITE_SOURCE_COMMIT?: string }): string {
  if (env.VITE_SOURCE_URL) return env.VITE_SOURCE_URL;
  const commit = env.VITE_SOURCE_COMMIT?.trim();
  return commit && /^[0-9a-f]{7,40}$/i.test(commit) ? `${UPSTREAM_SOURCE}/tree/${commit}` : UPSTREAM_SOURCE;
}

export const SOURCE_URL: string = sourceUrl({
  VITE_SOURCE_URL: import.meta.env.VITE_SOURCE_URL,
  VITE_SOURCE_COMMIT: import.meta.env.VITE_SOURCE_COMMIT,
});

export const LICENSE_NAME = "AGPL-3.0-only";
