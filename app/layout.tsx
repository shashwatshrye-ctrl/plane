import type { Metadata, Viewport } from "next";
import { Source_Sans_3 } from "next/font/google";
import "leaflet/dist/leaflet.css";
import "./globals.css";

const sourceSans = Source_Sans_3({
  variable: "--font-source-sans",
  subsets: ["latin", "latin-ext"],
});

export const metadata: Metadata = {
  title: "Plane Tracker: live flights on a map",
  description:
    "See aircraft moving live around the world, with routes, altitude, speed and rain radar.",
};

export const viewport: Viewport = {
  themeColor: "#ffd100",
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={sourceSans.variable}>
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
