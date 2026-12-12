"use client";

import clsx from "clsx";
import { useState } from "react";

type Img = { key: string; alt: string; width: number; height: number; thumb: string; medium: string; large: string };

/** Main image with thumbnails underneath (admin uploads, WebP in three sizes). */
export function ProductGallery({ images, name }: { images: Img[]; name: string }) {
  const [i, setI] = useState(0);
  const cur = images[Math.min(i, images.length - 1)];
  return (
    <div>
      <div className="grid aspect-square max-h-[28rem] place-items-center overflow-hidden rounded-3xl border border-line bg-white">
        {/* eslint-disable-next-line @next/next/no-img-element -- pre-sized WebP from our own storage */}
        <img
          src={cur.medium}
          srcSet={`${cur.medium} 600w, ${cur.large} 1200w`}
          sizes="(min-width: 1024px) 40vw, 90vw"
          alt={cur.alt || name}
          width={cur.width}
          height={cur.height}
          className="max-h-full w-auto object-contain p-6"
        />
      </div>
      {images.length > 1 && (
        <ul className="mt-3 flex gap-2 overflow-x-auto pb-1" aria-label="Product images">
          {images.map((img, n) => (
            <li key={img.key}>
              <button
                type="button"
                onClick={() => setI(n)}
                aria-label={`Show image ${n + 1}${img.alt ? `: ${img.alt}` : ""}`}
                aria-current={n === i ? "true" : undefined}
                className={clsx("size-16 overflow-hidden rounded-xl border-2 bg-white", n === i ? "border-brand" : "border-line hover:border-fg-muted")}
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- 200 px thumbnail */}
                <img src={img.thumb} alt="" className="size-full object-contain p-1" loading="lazy" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
