"use client";

import { useState } from "react";
import { page, type Photo as P } from "@/lib/photos";

/** 사진을 못 불러오면 깨진 그림 대신 바탕색만 남긴다. */
export function Photo({ photo, alt = "" }: { photo?: P; alt?: string }) {
  const [failed, setFailed] = useState<string>();
  if (!photo) return null;
  return (
    <img
      src={photo.src}
      alt={failed === photo.src ? "" : alt}
      loading="lazy"
      // 하이드레이션보다 먼저 실패한 그림은 onError가 오지 않으므로 붙을 때 한 번 더 본다
      ref={(el) => void (el?.complete && !el.naturalWidth && setFailed(photo.src))}
      onError={() => setFailed(photo.src)}
      style={failed === photo.src ? { visibility: "hidden" } : undefined}
    />
  );
}

export function Credit({ photo }: { photo: P }) {
  return (
    <>
      {photo.place} 사진: {photo.artist},{" "}
      <a href={page(photo)} target="_blank" rel="noopener">
        {photo.license}
      </a>
    </>
  );
}
