import type { Metadata, Viewport } from "next";
import { B612, B612_Mono } from "next/font/google";
import "leaflet/dist/leaflet.css";
import "./globals.css";

// Commissioned by Airbus for reading on cockpit screens.
const b612 = B612({
  variable: "--font-b612",
  weight: ["400", "700"],
  subsets: ["latin"],
});

const b612Mono = B612_Mono({
  variable: "--font-b612-mono",
  weight: ["400", "700"],
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Plane Tracker: live flights on a map",
  description:
    "See aircraft moving live around the world, with routes, altitude, speed and rain radar.",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f8fafb" },
    { media: "(prefers-color-scheme: dark)", color: "#0e1826" },
  ],
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${b612.variable} ${b612Mono.variable}`}>
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
