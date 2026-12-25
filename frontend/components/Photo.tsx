"use client";

import { useState } from "react";
import { page, type Photo as P } from "@/lib/photos";

/** 사진을 못 불러오면 깨진 그림 대신 바탕색만 남긴다. */
export function Photo({ photo, className, alt = "" }: { photo?: P; className?: string; alt?: string }) {
  const [failed, setFailed] = useState<string>();
  if (!photo || failed === photo.src) return <span className={`no-photo block bg-land ${className}`} />;
  return (
    <img
      src={photo.src}
      alt={alt}
      loading="lazy"
      // 하이드레이션보다 먼저 실패한 그림은 onError가 오지 않으므로 붙을 때 한 번 더 본다
      ref={(el) => void (el?.complete && !el.naturalWidth && setFailed(photo.src))}
      onError={() => setFailed(photo.src)}
      className={`bg-land object-cover ${className}`}
    />
  );
}

export function Credit({ photo, className }: { photo: P; className?: string }) {
  return (
    <p className={`text-xs ${className}`}>
      {photo.place} 사진: {photo.artist},{" "}
      <a href={page(photo)} target="_blank" rel="noopener" className="underline underline-offset-2">
        {photo.license}
      </a>
    </p>
  );
}
