// 날씨별 오리지널 SVG 캐릭터. viewBox 는 모두 120x140.
const INK = '#2b2d42';

function Face({ y = 68, blink, mood = 'smile' }) {
  const eye = (x) =>
    blink ? (
      <path d={`M${x - 5} ${y}h10`} stroke={INK} strokeWidth="3" strokeLinecap="round" />
    ) : (
      <g>
        <circle cx={x} cy={y} r="5" fill={INK} />
        <circle cx={x + 1.8} cy={y - 1.8} r="1.6" fill="#fff" />
      </g>
    );
  return (
    <g>
      {eye(46)}
      {eye(74)}
      <ellipse cx="36" cy={y + 11} rx="7" ry="4" fill="#ff7aa2" opacity="0.55" />
      <ellipse cx="84" cy={y + 11} rx="7" ry="4" fill="#ff7aa2" opacity="0.55" />
      {mood === 'open' ? (
        <path d={`M51 ${y + 10}q9 16 18 0z`} fill={INK} />
      ) : (
        <path d={`M52 ${y + 11}q8 8 16 0`} fill="none" stroke={INK} strokeWidth="3" strokeLinecap="round" />
      )}
    </g>
  );
}

function Feet({ step, color }) {
  const lift = Math.sin(step) * 7;
  return (
    <g fill={color}>
      <ellipse cx="45" cy={128 - Math.max(0, lift)} rx="13" ry="7" />
      <ellipse cx="75" cy={128 - Math.max(0, -lift)} rx="13" ry="7" />
    </g>
  );
}

function Sun({ spin, ...face }) {
  return (
    <>
      <g transform={`rotate(${spin} 60 70)`} stroke="#ffb703" strokeWidth="8" strokeLinecap="round">
        {Array.from({ length: 10 }, (_, i) => (
          <path key={i} d="M60 22V12" transform={`rotate(${i * 36} 60 70)`} />
        ))}
      </g>
      <circle cx="60" cy="70" r="40" fill="#ffd23f" />
      <Face {...face} mood="open" />
    </>
  );
}

function Moon(face) {
  return (
    <>
      <circle cx="60" cy="70" r="44" fill="#fff1b8" />
      <circle cx="85" cy="48" r="7" fill="#f4dc8c" />
      <circle cx="30" cy="94" r="5" fill="#f4dc8c" />
      <path d="M28 40Q62 -8 96 40Q62 28 28 40Z" fill="#5b5fc7" />
      <circle cx="96" cy="40" r="8" fill="#fff" />
      <Face {...face} />
    </>
  );
}

function Cloud({ color = '#fff', ...face }) {
  return (
    <>
      <g fill={color}>
        <circle cx="34" cy="78" r="27" />
        <circle cx="60" cy="58" r="34" />
        <circle cx="88" cy="78" r="27" />
        <rect x="34" y="70" width="54" height="35" />
      </g>
      <Face {...face} />
    </>
  );
}

function Drop({ umbrella, ...face }) {
  return (
    <>
      <path d="M60 24C60 24 22 68 22 88a38 34 0 0 0 76 0C98 68 60 24 60 24Z" fill="#6fd0ff" />
      <Face {...face} y={80} />
      {umbrella && (
        <g>
          <path d="M60 34V6" stroke={INK} strokeWidth="4" />
          <path d="M12 36Q60 -20 108 36Q96 26 84 36Q72 26 60 36Q48 26 36 36Q24 26 12 36Z" fill="#ff6b8a" />
        </g>
      )}
    </>
  );
}

function Snowman(face) {
  return (
    <>
      <circle cx="60" cy="98" r="30" fill="#fff" />
      <circle cx="60" cy="52" r="34" fill="#fff" />
      <path d="M36 24h48M44 24V4h32v20" stroke={INK} strokeWidth="6" fill={INK} strokeLinejoin="round" />
      <Face {...face} y={46} />
      <path d="M60 52l22 5-22 4z" fill="#ff8c32" />
      <circle cx="60" cy="96" r="4" fill={INK} />
      <circle cx="60" cy="110" r="4" fill={INK} />
    </>
  );
}

function Bolt(face) {
  return (
    <>
      <path d="M46 8H94L76 50H102L38 126L50 78H22Z" fill="#ffe14d" stroke="#ffb703" strokeWidth="5" strokeLinejoin="round" />
      <g transform="translate(6 -4) scale(0.9)">
        <Face {...face} y={60} />
      </g>
    </>
  );
}

function Mist(face) {
  return (
    <>
      <path d="M22 112V68a38 42 0 0 1 76 0v44q-9-12-19 0q-10 12-19 0q-10-12-19 0q-10 12-19 0Z" fill="#eef2f7" opacity="0.93" />
      <Face {...face} />
    </>
  );
}

export function castFor(kind, isNight) {
  const main = isNight ? 'moon' : 'sun';
  return {
    clear: [main, 'cloud', main],
    clouds: ['cloud', main, 'cloud'],
    rain: ['drop', 'cloud', 'drop'],
    snow: ['snowman', 'cloud', 'snowman'],
    thunder: ['bolt', 'drop', 'cloud'],
    mist: ['mist', 'cloud', 'mist'],
  }[kind];
}

export function Character({ type, size, step, spin, blink, cold, hot, mask, rainy }) {
  const face = { blink };
  const body = {
    sun: <Sun {...face} spin={spin} />,
    moon: <Moon {...face} />,
    cloud: <Cloud {...face} color={rainy ? '#cfd8ea' : '#fff'} />,
    drop: <Drop {...face} umbrella />,
    snowman: <Snowman {...face} />,
    bolt: <Bolt {...face} />,
    mist: <Mist {...face} />,
  }[type];
  const neck = type === 'snowman' ? 76 : 98;
  const mouth = type === 'snowman' ? 60 : type === 'drop' ? 94 : type === 'bolt' ? 62 : 82;

  return (
    <svg width={size} height={size * (140 / 120)} viewBox="0 0 120 140" style={{ overflow: 'visible' }}>
      <Feet step={step} color={type === 'snowman' ? '#8d6e63' : INK} />
      {body}
      {mask && (
        <g>
          <path d={`M40 ${mouth - 4}Q60 ${mouth - 10} 80 ${mouth - 4}L76 ${mouth + 13}Q60 ${mouth + 21} 44 ${mouth + 13}Z`} fill="#fff" stroke="#94a3b8" strokeWidth="2" />
          <path d={`M46 ${mouth + 4}h28`} stroke="#cbd5e1" strokeWidth="2" />
        </g>
      )}
      {cold && (
        <g fill="#e63946">
          <rect x="30" y={neck} width="60" height="13" rx="6.5" />
          <rect x="72" y={neck + 6} width="13" height="28" rx="5" transform={`rotate(${Math.sin(step) * 9 - 8} 78 ${neck + 8})`} />
        </g>
      )}
      {hot && <path d="M102 34q10 15 0 18q-10-3 0-18Z" fill="#8ee3ff" />}
    </svg>
  );
}
