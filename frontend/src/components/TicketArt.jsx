// A decorative pair of admission tickets. No customer or event data is implied.
export function TicketArt() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 320 176"
      fill="none"
      className="w-full max-w-[295px]"
    >
      <g transform="rotate(-14 150 86)">
        <rect
          x="40"
          y="29"
          width="219"
          height="107"
          rx="10"
          fill="#45877F"
          stroke="#98C7BA"
        />
        <path d="M60 52h88m-88 9h55" stroke="#C7E7DC" />
      </g>
      <g transform="rotate(6 165 94)">
        <path
          d="M65 48h201q9 0 9 9v34a9 9 0 0 0 0 18v34q0 9-9 9H65q-9 0-9-9v-34a9 9 0 0 0 0-18V57q0-9 9-9z"
          fill="#E6F4EA"
        />
        <path d="M219 50v99" stroke="#609186" strokeDasharray="4 4" />
        <text
          x="74"
          y="76"
          fill="#27574F"
          fontSize="9"
          fontWeight="bold"
          letterSpacing="2"
        >
          EVENTFLOW
        </text>
        <text x="73" y="108" fill="#164A43" fontSize="23" fontWeight="600">
          Admission
        </text>
        <path d="M76 126h74m9 0h21" stroke="#92BAAF" strokeWidth="3" />
        {[0, 4, 7, 12, 16, 19, 25].map((x, i) => (
          <path
            key={x}
            d={`M${231 + x} 69v62`}
            stroke="#31675C"
            strokeWidth={i % 3 === 0 ? 3 : 1.5}
          />
        ))}
      </g>
    </svg>
  );
}
