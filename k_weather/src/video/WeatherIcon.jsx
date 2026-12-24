// 직접 그린 날씨 아이콘 (viewBox 64x64)
const cloud = (fill, dy = 0) => (
  <path transform={`translate(0 ${dy})`} d="M17 50a12 12 0 0 1-1-24a17 17 0 0 1 32-3a13.5 13.5 0 0 1 0 27Z" fill={fill} />
);

const sun = (cx, cy, r) => (
  <g>
    <circle cx={cx} cy={cy} r={r + 5} fill="#ffd43b" opacity="0.3" />
    <circle cx={cx} cy={cy} r={r} fill="#ffc107" />
  </g>
);

const moon = <path d="M40 8a25 25 0 1 0 17 39A22 22 0 0 1 40 8Z" fill="#fcc419" />;

export function WeatherIcon({ type, isNight, size }) {
  const shapes = {
    clear: isNight ? moon : sun(32, 32, 19),
    partly: (
      <>
        {isNight ? <g transform="translate(20 -4) scale(0.7)">{moon}</g> : sun(42, 22, 13)}
        {cloud('#cfdbea', 4)}
      </>
    ),
    clouds: (
      <>
        <g transform="translate(16 -6) scale(0.75)">{cloud('#94a3b8')}</g>
        {cloud('#bcc9da', 4)}
      </>
    ),
    rain: (
      <>
        {cloud('#94a3b8', -6)}
        <path d="M21 49l-4 10M35 49l-4 10M49 49l-4 10" stroke="#339af0" strokeWidth="5" strokeLinecap="round" />
      </>
    ),
    snow: (
      <>
        {cloud('#b6c3d6', -6)}
        {[19, 33, 47].map((x) => (
          <circle key={x} cx={x} cy="55" r="4.5" fill="#74c0fc" />
        ))}
      </>
    ),
    thunder: (
      <>
        {cloud('#7b879c', -6)}
        <path d="M34 36l-10 16h8l-4 12 14-18h-8l5-10Z" fill="#ffd43b" stroke="#f59f00" strokeWidth="1.5" />
      </>
    ),
    mist: <path d="M10 18h40M16 30h40M8 42h38M20 54h32" stroke="#94a3b8" strokeWidth="6" strokeLinecap="round" />,
  };
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" style={{ flexShrink: 0 }}>
      {shapes[type]}
    </svg>
  );
}
