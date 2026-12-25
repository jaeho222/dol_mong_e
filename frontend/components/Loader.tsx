"use client";

import { useEffect, useState } from "react";
import { LOADER } from "@/lib/config";
import { jeju } from "@/lib/jeju";

/** 돌몽이가 귤을 들고 뛰다가 넘어지고 줍는다. */
export default function Loader({ name = "", small = false }: { name?: string; small?: boolean }) {
  const [k, setK] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setK((n) => (n + 1) % LOADER.frames.length), LOADER.frameMs);
    return () => clearInterval(timer);
  }, []);
  const frame = LOADER.frames[k];
  const text = name && frame.named ? frame.named.replace("{name}", name) : frame.text;
  return (
    <div role="status" className="grid justify-items-center gap-2 text-center">
      <span className={`relative block aspect-[640/530] ${small ? "w-24" : "w-52"}`}>
        {LOADER.frames.map((f, i) => (
          <img key={f.img} src={f.img} alt="" className={`dolmong absolute inset-0 size-full ${i === k ? "" : "opacity-0"}`} />
        ))}
      </span>
      <span className={`font-voice ${small ? "text-[15px]" : "text-lg"}`}>{jeju(text)}</span>
    </div>
  );
}
