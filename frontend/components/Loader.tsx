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
  return (
    <div className={`loader ${small ? "small" : ""}`} role="status">
      <div className="loader-stage">
        {LOADER.frames.map((f, i) => (
          <img key={f.img} src={f.img} alt="" className={i === k ? "on" : ""} />
        ))}
      </div>
      <p>{jeju(name && frame.named ? frame.named.replace("{name}", name) : frame.text)}</p>
    </div>
  );
}
