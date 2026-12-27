// The PNG icons of the app (BUILD-17): the manifest names them and
// scripts/app-icons.ts writes them into public/, under names that stay.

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
