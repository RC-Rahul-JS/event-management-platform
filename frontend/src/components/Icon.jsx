const paths = {
  dashboard: "M3 3h7v8H3z M14 3h7v5h-7z M14 12h7v9h-7z M3 15h7v6H3z",
  calendar: "M3 6h18v15H3z M7 3v6 M17 3v6 M3 11h18",
  plus: "M5 12h14 M12 5v14", activity: "M2 12h5l3-8 4 16 3-8h5",
  menu: "M3 6h18 M3 12h18 M3 18h18", close: "m6 6 12 12 M18 6 6 18",
  logout: "M10 4H4v16h6 M10 12h11 m-5-5 5 5-5 5",
  mail: "M3 5h18v14H3z m0 0 9 8 9-8", phone: "m5 3 4 1 1 4-2 2a13 13 0 0 0 6 6l2-2 4 1 1 4-2 2C10 21 3 14 3 5z",
  building: "M4 21V5l12-2v18 M16 10h4v11 M2 21h20 M8 8h1 M12 7h1 M8 12h1 M12 11h1 M8 16h1 M12 15h1",
  eye: "M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0",
  hide: "m3 3 18 18 M9 5.5q8-2 13 6.5l-3 4 M5 7 2 12s4 8 12 7",
  upload: "M12 16V3 m-5 5 5-5 5 5 M4 16v5h16v-5", arrow:"M4 12h15 m-6-6 6 6-6 6",
  lock:"M5 10h14v11H5z M8 10V7a4 4 0 0 1 8 0v3", alert:"M12 3 2 21h20z M12 9v5 M12 17h.01",
};
export function Icon({ name, size=18, className="" }) {
  return <svg aria-hidden="true" className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]}/></svg>;
}
export function Brand() {
  return <span className="inline-flex items-center gap-2.5 font-semibold text-[21px] tracking-tight text-ink">
    <svg width="32" height="32" viewBox="0 0 32 32" fill="none" aria-hidden="true"><rect width="32" height="32" rx="9" fill="#0F766E"/><path d="M8 10h16l-3 4H8zm0 7h12l-3 4H8z" fill="white"/></svg>EventFlow
  </span>;
}
