"use client";

import Image from "next/image";
import { useState } from "react";

export default function AircraftPhoto({ url, alt }: { url: string; alt: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  return (
    <figure className="relative h-44 border-t border-line bg-sunk">
      <Image
        src={url}
        alt={alt}
        fill
        unoptimized
        referrerPolicy="no-referrer"
        className="object-cover"
        onError={() => setFailed(true)}
      />
      <figcaption className="absolute bottom-0 left-0 bg-surface/85 px-2 py-0.5 text-[10px]">
        {new URL(url).hostname.replace(/^(www|image)\./, "")}
      </figcaption>
    </figure>
  );
}
