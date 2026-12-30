// The PNG icons of the app (BUILD-17): the manifest names them and
// scripts/app-icons.ts writes them into public/, under names that stay. Also
// the page that the script shows one icon on.

/** One icon; a maskable one may be cut to any shape that holds its centre. */
export interface AppIcon {
  file: string;
  size: number;
  maskable: boolean;
}

/** The two sizes an install needs, and the maskable icon. */
export const APP_ICONS: readonly AppIcon[] = [
  { file: "icons/icon-192.png", size: 192, maskable: false },
  { file: "icons/icon-512.png", size: 512, maskable: false },
  { file: "icons/icon-maskable-512.png", size: 512, maskable: true },
];

/**
 * The share of a maskable icon that the whole drawing gets: it keeps the artwork
 * inside the safe circle, 80 % of the width across.
 */
const MASKABLE_SCALE = 0.8;

/** The HTML of the page that shows `svg` on a black square of the icon's size. */
export function iconPage(
  svg: string,
  { size, maskable }: Pick<AppIcon, "size" | "maskable">,
): string {
  const edge = size * (maskable ? MASKABLE_SCALE : 1);
  const inset = (size - edge) / 2;
  // The black around a smaller drawing continues its own black field.
  return `<body style="margin:0;background:#000000"><img style="display:block;margin:${inset}px" width="${edge}" height="${edge}" src="data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}">`;
}
