import type { Metadata } from "next";
import { publicAsset } from "@/lib/publicPath";
import "./globals.css";

export const metadata: Metadata = {
  title: "冬日来信",
  description: "一封用 3D 纸雕贺卡写成的圣诞来信。",
  icons: { icon: publicAsset("/favicon.svg") },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-CN">
      <head>
        <link
          rel="preload"
          as="image"
          href={publicAsset("/assets/cards/forest-letter/cover.webp")}
          fetchPriority="high"
        />
      </head>
      <body>
        {children}
      </body>
    </html>
  );
}
