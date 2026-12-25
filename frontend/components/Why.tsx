"use client";

import { useId, useState } from "react";

/** 숫자 옆의 물음표. 누르면 어떤 데이터로 어떻게 계산했는지 펼친다. */
export function useWhy(what: string, how?: string, data?: string) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const button = (
    <button
      type="button"
      aria-expanded={open}
      aria-controls={id}
      aria-label={`${what} 근거 보기`}
      onClick={() => setOpen(!open)}
      className={`relative ml-1 inline-grid size-[18px] place-items-center rounded-full border align-[1px] text-[11px] font-bold leading-none after:absolute after:-inset-1.5 ${
        open ? "border-moss-fill bg-moss-fill text-on-moss" : "border-mute text-soft hover:border-moss hover:text-moss"
      }`}
    >
      ?
    </button>
  );
  const box = (
    <div id={id} hidden={!open} className="rounded-md bg-moss-tint px-3 py-2 text-[13px] leading-normal text-soft">
      {how && <p>{how}</p>}
      {data && <p className="mt-1">데이터: {data}</p>}
    </div>
  );
  return { button, box };
}
