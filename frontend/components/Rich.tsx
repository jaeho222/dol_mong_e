import { pieces } from "@/lib/consult";

/** **굵게**와 [이름](주소)만 그린다. */
export default function Rich({ text }: { text: string }) {
  return pieces(text).map((p, i) =>
    p.href ? (
      <a key={i} href={p.href} target="_blank" rel="noopener" className="font-semibold text-moss underline underline-offset-3">
        {p.text}
      </a>
    ) : p.bold ? (
      <b key={i}>{p.text}</b>
    ) : (
      p.text
    ),
  );
}
