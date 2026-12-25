const BASE_PATH = (process.env.NEXT_PUBLIC_ASSET_PREFIX ?? process.env.NEXT_PUBLIC_BASE_PATH ?? "").replace(/\/$/, "");

/** Prefix a public file URL for GitHub Pages project sites. */
export function publicAsset(path: string): string {
  const absolute = path.startsWith("/") ? path : `/${path}`;
  return `${BASE_PATH}${absolute}`;
}
