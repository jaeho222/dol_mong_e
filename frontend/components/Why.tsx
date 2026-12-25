"use client";

import { useId, useState } from "react";

/** 숫자 옆의 물음표. 누르면 어떤 데이터로 어떻게 계산했는지 펼친다. */
export function useWhy(what: string, how?: string, data?: string) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const button = (
    <button type="button" className="evq" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
      ?<span className="sr-only">{what} 산정 근거 보기</span>
    </button>
  );
  const box = (
    <div className="ev-box" id={id} hidden={!open}>
      {how && <p>{how}</p>}
      {data && <p className="src">데이터: {data}</p>}
    </div>
  );
  return { button, box, open };
}
