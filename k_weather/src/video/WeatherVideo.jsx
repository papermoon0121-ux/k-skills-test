import {
  AbsoluteFill,
  random,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { Character, castFor } from './Characters.jsx';
import { WeatherIcon } from './WeatherIcon.jsx';

export const FPS = 30;
export const DURATION = 360; // 12초 루프. 모든 반복 동작은 정수 번 돌아 이음매가 없다.

const TAU = Math.PI * 2;
const useLoop = () => (useCurrentFrame() % DURATION) / DURATION;

const SKIES = {
  clear: ['#2f86eb', '#6cc4ff', '#ffd6a5'],
  clouds: ['#4f6d92', '#8aa6c4', '#cdd9e8'],
  rain: ['#1f2d4d', '#3f5a80', '#6f8fae'],
  snow: ['#5a7bb0', '#9bb8da', '#e3eefb'],
  thunder: ['#14112b', '#362c60', '#5d5484'],
  mist: ['#64748b', '#94a3b8', '#d3dae3'],
};
const NIGHT = ['#090d26', '#1d2458', '#453a7a'];

export const ICONS = {
  clear: '☀️',
  clouds: '☁️',
  rain: '🌧️',
  snow: '❄️',
  thunder: '⛈️',
  mist: '🌫️',
};

const INK = '#1e293b';
const MUTED = '#64748b';
const BLUE = '#1c7ed6';

function Background({ kind, isNight }) {
  const t = useLoop();
  const [a, b, c] = isNight ? NIGHT : SKIES[kind];
  // 유리 카드 뒤에서 움직이는 색 덩어리: 블러가 눈에 보이게 해준다
  const blobs = [
    { x: 14, y: 22, s: 420, color: '#ff8fab' },
    { x: 78, y: 18, s: 380, color: '#80ffdb' },
    { x: 55, y: 68, s: 460, color: '#b197fc' },
    { x: 26, y: 80, s: 340, color: '#ffd166' },
  ];
  return (
    <AbsoluteFill style={{ background: `linear-gradient(165deg, ${a}, ${b} 55%, ${c})`, overflow: 'hidden' }}>
      {blobs.map((blob, i) => (
        <div
          key={i}
          style={{
            position: 'absolute',
            left: `${blob.x}%`,
            top: `${blob.y}%`,
            width: blob.s,
            height: blob.s,
            borderRadius: '50%',
            background: blob.color,
            opacity: isNight ? 0.32 : 0.5,
            filter: 'blur(60px)',
            transform: `translate(-50%, -50%) translate(${Math.sin(TAU * t + i * 1.7) * 90}px, ${Math.cos(TAU * t + i * 2.3) * 60}px)`,
          }}
        />
      ))}
    </AbsoluteFill>
  );
}

function Particles({ kind, isNight }) {
  const frame = useCurrentFrame();
  const t = useLoop();
  const { width, height } = useVideoConfig();
  const rainy = kind === 'rain' || kind === 'thunder';
  const list = (n, fn) => Array.from({ length: n }, (_, i) => fn(i, (k) => random(`${k}-${i}`)));
  const flash = kind === 'thunder' && [40, 46, 212].some((f) => Math.abs((frame % DURATION) - f) < 3);

  return (
    <AbsoluteFill style={{ overflow: 'hidden' }}>
      {isNight &&
        (kind === 'clear' || kind === 'clouds') &&
        list(70, (i, r) => (
          <div
            key={i}
            style={{
              position: 'absolute',
              left: r('x') * width,
              top: r('y') * height * 0.75,
              width: 2 + r('s') * 3,
              height: 2 + r('s') * 3,
              borderRadius: '50%',
              background: '#fff',
              opacity: 0.35 + 0.6 * Math.abs(Math.sin(TAU * t * 3 + i)),
            }}
          />
        ))}
      {rainy &&
        list(110, (i, r) => {
          const p = (r('y') + t * (10 + Math.floor(r('v') * 5))) % 1;
          return (
            <div
              key={i}
              style={{
                position: 'absolute',
                left: r('x') * (width + 200) - p * 120,
                top: p * (height + 80) - 40,
                width: 2.5,
                height: 26,
                borderRadius: 3,
                background: 'linear-gradient(transparent, rgba(210,235,255,0.85))',
                transform: 'rotate(10deg)',
              }}
            />
          );
        })}
      {kind === 'snow' &&
        list(90, (i, r) => {
          const p = (r('y') + t * (2 + Math.floor(r('v') * 3))) % 1;
          const size = 5 + r('s') * 10;
          return (
            <div
              key={i}
              style={{
                position: 'absolute',
                left: r('x') * width + Math.sin(TAU * t * 3 + i) * 24,
                top: p * (height + 40) - 20,
                width: size,
                height: size,
                borderRadius: '50%',
                background: '#fff',
                opacity: 0.85,
              }}
            />
          );
        })}
      {(kind === 'clouds' || kind === 'mist') &&
        list(kind === 'mist' ? 10 : 7, (i, r) => (
          <div
            key={i}
            style={{
              position: 'absolute',
              left: ((r('x') + t) % 1) * (width + 500) - 400,
              top: r('y') * height * 0.8,
              width: 300 + r('s') * 200,
              height: kind === 'mist' ? 50 : 100,
              borderRadius: 999,
              background: '#fff',
              opacity: 0.3,
              filter: `blur(${kind === 'mist' ? 24 : 16}px)`,
            }}
          />
        ))}
      {flash && <AbsoluteFill style={{ background: '#fff', opacity: 0.45 }} />}
    </AbsoluteFill>
  );
}

// 매 루프마다 깜빡이지 않도록 카드에는 등장 애니메이션을 두지 않는다
function Glass({ box, children, style }) {
  const [left, top, width, height] = box;
  return (
    <div
      style={{
        position: 'absolute',
        left,
        top,
        width,
        height,
        boxSizing: 'border-box',
        overflow: 'hidden',
        borderRadius: 28,
        color: INK,
        textShadow: 'none',
        background: 'linear-gradient(140deg, rgba(255,255,255,0.78), rgba(255,255,255,0.58))',
        backdropFilter: 'blur(24px) saturate(160%)',
        WebkitBackdropFilter: 'blur(24px) saturate(160%)',
        border: '1.5px solid rgba(255,255,255,0.75)',
        boxShadow: '0 16px 40px rgba(10,20,50,0.22), inset 0 1px 0 rgba(255,255,255,0.8)',
        ...style,
      }}
    >
      {children}
    </div>
  );
}

function Pill({ children }) {
  return (
    <span style={{ display: 'inline-block', padding: '4px 16px', borderRadius: 99, border: '1px solid rgba(30,41,59,0.18)', background: 'rgba(255,255,255,0.6)', fontSize: 18, fontWeight: 700 }}>
      {children}
    </span>
  );
}

const Pop = ({ value }) => <span style={{ color: BLUE, fontWeight: 700 }}>☂ {value}%</span>;

function Summary({ w, box }) {
  const next = w.daily[1];
  const column = { flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 8 };
  return (
    <Glass box={box} style={{ padding: '18px 24px', display: 'flex', flexDirection: 'column' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 }}>
        <div style={{ fontSize: 30, fontWeight: 800 }}>📍 {w.city}</div>
        <div style={{ fontSize: 17, color: MUTED }}>{w.updated}</div>
      </div>
      <div style={{ flex: 1, display: 'flex' }}>
        <div style={column}>
          <Pill>현재</Pill>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <WeatherIcon type={w.icon} isNight={w.isNight} size={96} />
            <div style={{ fontSize: 92, fontWeight: 800, lineHeight: 1, letterSpacing: -4 }}>{w.temp}°</div>
          </div>
          <div style={{ fontSize: 23, fontWeight: 800 }}>{w.description}</div>
          <div style={{ fontSize: 18, color: MUTED }}>
            24시간 최저 <b style={{ color: INK }}>{w.low}°</b> · 최고 <b style={{ color: INK }}>{w.high}°</b>
          </div>
        </div>
        <div style={{ width: 1, margin: '12px 8px', background: 'rgba(30,41,59,0.14)' }} />
        {next && (
          <div style={column}>
            <Pill>내일 {next.date.replace('/', '.')}</Pill>
            <div style={{ display: 'flex', gap: 36, fontSize: 17, color: MUTED }}>
              <span>최저</span>
              <span>최고</span>
            </div>
            <div style={{ fontSize: 54, fontWeight: 800, lineHeight: 1 }}>
              {next.low}° <span style={{ fontSize: 30, color: MUTED }}>/</span> {next.high}°
            </div>
            {[['오전', next.am], ['오후', next.pm]].map(
              ([label, half]) =>
                half && (
                  <div key={label} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 19 }}>
                    <span style={{ color: MUTED }}>{label}</span>
                    <WeatherIcon type={half.icon} size={30} />
                    <b>{half.description}</b>
                    <Pop value={half.pop} />
                  </div>
                ),
            )}
          </div>
        )}
      </div>
    </Glass>
  );
}

const DUST_COLORS = ['#1c7ed6', '#2b8a3e', '#e8710a', '#e03131'];

function Chips({ w, box, columns }) {
  const [left, top, width, height] = box;
  const gap = 12;
  const rows = Math.ceil(6 / columns);
  const sun = (s) => (s ? `${s.hh}:${s.mm}` : '-');
  const line = (label, value, color) => (
    <div style={{ fontSize: 19, whiteSpace: 'nowrap' }}>
      {label} <b style={{ color }}>{value}</b>
    </div>
  );
  const big = (label, value, unit) => (
    <>
      <div style={{ fontSize: 16, color: MUTED }}>{label}</div>
      <div style={{ fontSize: 27, fontWeight: 800, whiteSpace: 'nowrap' }}>
        {value}
        <span style={{ fontSize: 16 }}>{unit}</span>
      </div>
    </>
  );
  const dust = (d) => (d ? `● ${d.label}` : '-');
  const items = [
    <>
      {line('미세', dust(w.pm10), DUST_COLORS[w.pm10?.level])}
      {line('초미세', dust(w.pm25), DUST_COLORS[w.pm25?.level])}
    </>,
    big('체감', `${w.feels}°`),
    big(w.windName, w.wind, 'm/s'),
    big('습도', w.humidity, '%'),
    big('가시거리', w.visibility, 'km'),
    <>
      {line('일출', sun(w.sunrise))}
      {line('일몰', sun(w.sunset))}
    </>,
  ];
  const cw = (width - gap * (columns - 1)) / columns;
  const ch = (height - gap * (rows - 1)) / rows;
  return items.map((content, i) => (
    <Glass
      key={i}
      box={[left + (i % columns) * (cw + gap), top + Math.floor(i / columns) * (ch + gap), cw, ch]}
      style={{ borderRadius: 18, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 2 }}
    >
      {content}
    </Glass>
  ));
}

// 네이버 날씨처럼: 시각 / 아이콘 / 기온 그래프 / 강수확률 / 강수량 / 습도 / 바람
function Hourly({ w, box, columns }) {
  const frame = useCurrentFrame();
  const [, , width, height] = box;
  const list = w.hourly.slice(0, columns);
  const labelW = 86;
  const cw = (width - labelW - 8) / list.length;
  const temps = list.map((h) => h.temp);
  const min = Math.min(...temps);
  const span = Math.max(...temps) - min || 1;
  const chartH = 74;
  const points = list.map((h, i) => [labelW + cw * (i + 0.5), 28 + (1 - (h.temp - min) / span) * (chartH - 40)]);
  const path = points.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join(' ');
  // 지금 보고 있는 시간을 차례로 강조
  const active = Math.floor((frame % DURATION) / (DURATION / list.length));

  const row = (label, h, render) => (
    <div style={{ display: 'flex', alignItems: 'center', height: h }}>
      <div style={{ width: labelW, paddingLeft: 16, boxSizing: 'border-box', fontSize: 15, color: MUTED }}>{label}</div>
      {list.map((item) => (
        <div key={item.key} style={{ width: cw, textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          {render(item)}
        </div>
      ))}
    </div>
  );

  return (
    <Glass box={box} style={{ paddingTop: 8 }}>
      <div style={{ position: 'absolute', top: 8, bottom: 8, left: labelW + cw * active + 3, width: cw - 6, borderRadius: 14, background: 'rgba(51,154,240,0.13)' }} />
      <div style={{ position: 'relative' }}>
        {row('', 44, (h) => (
          <>
            <b style={{ fontSize: 18 }}>{h.hour === 0 ? '내일' : `${h.hour}시`}</b>
            {h.sun && <span style={{ fontSize: 12, fontWeight: 700, color: '#fff', background: '#f76707', borderRadius: 9, padding: '1px 6px', whiteSpace: 'nowrap' }}>{h.sun}</span>}
          </>
        ))}
        {row('', 44, (h) => <WeatherIcon type={h.icon} isNight={h.isNight} size={38} />)}
        <svg width={width} height={chartH} style={{ display: 'block' }}>
          <path d={`${path} L${points.at(-1)[0]} ${chartH} L${points[0][0]} ${chartH} Z`} fill="rgba(116,192,252,0.3)" />
          <path d={path} fill="none" stroke="#339af0" strokeWidth="3" strokeLinejoin="round" />
          {points.map(([x, y], i) => (
            <g key={list[i].key}>
              <circle cx={x} cy={y} r={i === active ? 6 : 4} fill="#fff" stroke="#339af0" strokeWidth="3" />
              <text x={x} y={y - 11} textAnchor="middle" fontSize="19" fontWeight="800" fill={INK}>{list[i].temp}°</text>
            </g>
          ))}
        </svg>
        <div style={{ height: height - 16 - 88 - chartH, display: 'flex', flexDirection: 'column', justifyContent: 'space-evenly' }}>
          {row('강수확률', 24, (h) => <span style={{ fontSize: 17, color: BLUE, fontWeight: 700 }}>{h.pop}%</span>)}
          {row('강수 mm', 24, (h) => <span style={{ fontSize: 17, color: h.rain ? BLUE : '#94a3b8' }}>{h.rain}</span>)}
          {row('습도 %', 24, (h) => <span style={{ fontSize: 17 }}>{h.humidity}</span>)}
          {row('바람 m/s', 40, (h) => (
            <>
              <span style={{ fontSize: 17 }}>{h.wind}</span>
              {/* deg 는 바람이 불어오는 방향이라 180도 돌려 불어가는 방향을 가리킨다 */}
              <svg width="16" height="16" viewBox="0 0 16 16" style={{ transform: `rotate(${h.deg + 180}deg)` }}>
                <path d="M8 1l6 13-6-4-6 4z" fill={BLUE} />
              </svg>
            </>
          ))}
        </div>
      </div>
    </Glass>
  );
}

function Weekly({ w, box }) {
  const half = (label, data) => (
    <div style={{ width: 82, display: 'flex', flexDirection: 'column', alignItems: 'center', fontSize: 15 }}>
      <span style={{ color: MUTED }}>{label}</span>
      {data ? (
        <>
          <WeatherIcon type={data.icon} size={40} />
          <span style={{ color: BLUE, fontWeight: 700 }}>{data.pop}%</span>
        </>
      ) : (
        <span style={{ fontSize: 22, color: '#94a3b8', lineHeight: '58px' }}>-</span>
      )}
    </div>
  );
  return (
    <Glass box={box} style={{ padding: '18px 22px', display: 'flex', flexDirection: 'column' }}>
      <div style={{ fontSize: 24, fontWeight: 800 }}>주간예보</div>
      {w.daily.map((d, i) => (
        <div key={d.date} style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderTop: i ? '1px solid rgba(30,41,59,0.1)' : 'none' }}>
          <div style={{ width: 62 }}>
            <div style={{ fontSize: 21, fontWeight: 800 }}>{d.label}</div>
            <div style={{ fontSize: 15, color: MUTED }}>{d.date.replace('/', '.')}</div>
          </div>
          {half('오전', d.am)}
          {half('오후', d.pm)}
          <div style={{ width: 112, textAlign: 'right', fontSize: 23, fontWeight: 800, whiteSpace: 'nowrap' }}>
            <span style={{ color: BLUE }}>{d.low}°</span>
            <span style={{ color: '#94a3b8' }}> / </span>
            <span style={{ color: '#e03131' }}>{d.high}°</span>
          </div>
        </div>
      ))}
    </Glass>
  );
}

function tip(w) {
  if (w.kind === 'rain' || w.kind === 'thunder') return '우산 꼭 챙겨! ☂️';
  if (w.kind === 'snow') return '눈이다! 길 조심해 ⛄';
  if ((w.pm25?.level ?? 0) >= 2 || (w.pm10?.level ?? 0) >= 2) return '먼지가 많아, 마스크 써! 😷';
  if (w.feels <= 3) return '춥다! 따뜻하게 입어 🧣';
  if (w.feels >= 29) return '더워! 물 자주 마셔 🥤';
  if (w.kind === 'mist') return '안개가 꼈어, 앞을 잘 봐!';
  return w.isNight ? '오늘도 수고했어 🌙' : '산책하기 좋은 날! 🚶';
}

// 캐릭터들이 바닥을 좌우로 돌아다닌다
function Walkers({ w }) {
  const frame = useCurrentFrame();
  const t = useLoop();
  const { width } = useVideoConfig();
  const cast = castFor(w.kind, w.isNight);
  const mask = (w.pm25?.level ?? 0) >= 2 || (w.pm10?.level ?? 0) >= 2;
  const paths = [
    { phase: 0, loops: 1, size: 118, bottom: 12 },
    { phase: 0.37, loops: 1, size: 92, bottom: 30 },
    { phase: 0.68, loops: 1, size: 104, bottom: 18 },
  ];
  const speaking = frame % DURATION > 45 && frame % DURATION < 250;

  return cast.map((type, i) => {
    const { phase, loops, size, bottom } = paths[i];
    const angle = TAU * (t * loops + phase);
    // 0→1→0 삼각파: 끝까지 가면 돌아온다
    const u = (t * loops + phase) % 1;
    const ping = u < 0.5 ? u * 2 : 2 - u * 2;
    const x = 20 + ping * (width - size - 40);
    const step = angle * 24;
    const hop = Math.abs(Math.sin(step)) * 9;
    const lean = Math.sin(step) * 4;
    const blink = (frame + i * 31) % 90 < 5;
    const bubbleLeft = Math.min(Math.max(x + size / 2 - 150, 12), width - 312);

    return (
      <div key={i}>
        <div style={{ position: 'absolute', left: x + size * 0.18, bottom: bottom - 4, width: size * 0.64, height: 12, borderRadius: '50%', background: 'rgba(0,0,0,0.22)', filter: 'blur(3px)' }} />
        <div style={{ position: 'absolute', left: x, bottom: bottom + hop, transform: `rotate(${lean}deg)` }}>
          <Character
            type={type}
            size={size}
            step={step}
            spin={t * 360}
            blink={blink}
            cold={w.feels <= 5 && type !== 'bolt'}
            hot={w.feels >= 29 && type !== 'snowman'}
            mask={mask}
            rainy={w.kind === 'rain' || w.kind === 'thunder'}
          />
        </div>
        {i === 0 && speaking && (
          <div
            style={{
              position: 'absolute',
              left: bubbleLeft,
              bottom: bottom + size * 1.17 + 14,
              width: 300,
              padding: '10px 0',
              textAlign: 'center',
              fontSize: 22,
              fontWeight: 700,
              borderRadius: 22,
              color: '#1e293b',
              background: 'rgba(255,255,255,0.85)',
              backdropFilter: 'blur(12px)',
              boxShadow: '0 8px 20px rgba(0,0,0,0.18)',
            }}
          >
            {tip(w)}
          </div>
        )}
      </div>
    );
  });
}

export const LAYOUTS = {
  wide: {
    width: 1440,
    height: 990,
    summary: [28, 28, 904, 278],
    chips: [28, 320, 904, 86],
    chipColumns: 6,
    hourly: [28, 420, 904, 344],
    hourlyColumns: 9,
    weekly: [948, 28, 464, 736],
  },
  tall: {
    width: 720,
    height: 1640,
    summary: [24, 24, 672, 320],
    chips: [24, 358, 672, 176],
    chipColumns: 3,
    hourly: [24, 548, 672, 350],
    hourlyColumns: 6,
    weekly: [24, 912, 672, 500],
  },
};

export function WeatherVideo({ weather, layout }) {
  const boxes = LAYOUTS[layout];
  return (
    <AbsoluteFill style={{ color: '#fff', fontFamily: '"Pretendard", "Malgun Gothic", "Apple SD Gothic Neo", sans-serif' }}>
      <Background kind={weather.kind} isNight={weather.isNight} />
      <Particles kind={weather.kind} isNight={weather.isNight} />
      <Summary w={weather} box={boxes.summary} />
      <Chips w={weather} box={boxes.chips} columns={boxes.chipColumns} />
      <Hourly w={weather} box={boxes.hourly} columns={boxes.hourlyColumns} />
      <Weekly w={weather} box={boxes.weekly} />
      <Walkers w={weather} />
    </AbsoluteFill>
  );
}
