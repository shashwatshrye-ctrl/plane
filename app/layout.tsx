import type { Metadata, Viewport } from "next";
import { B612 } from "next/font/google";
import "maplibre-gl/dist/maplibre-gl.css";
import "./globals.css";

const b612 = B612({
  variable: "--font-b612",
  weight: ["400", "700"],
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Plane Tracker: live flights on a map",
  description:
    "See aircraft moving live around the world, with routes, altitude, speed and rain radar.",
};

export const viewport: Viewport = {
  themeColor: "#121518",
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={b612.variable}>
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
