const PATHS = {
  search: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14m9 16-3.5-3.5",
  x: "M18 6 6 18M6 6l12 12",
  send: "M5 12h14M13 6l6 6-6 6",
  minus: "M6 12h12",
  plus: "M6 12h12M12 6v12",
};

export default function Icon({ name }: { name: keyof typeof PATHS }) {
  return (
    <svg className="ico" viewBox="0 0 24 24" aria-hidden>
      <path d={PATHS[name]} />
    </svg>
  );
}
