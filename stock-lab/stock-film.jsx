// 관심 종목 소개 영상 (Remotion). 화면이 넘겨준 실제 5거래일 종가로 장면을 그린다.
import React, {useEffect, useRef, useState} from "react";
import {createRoot} from "react-dom/client";
import {Player} from "@remotion/player";
import {AbsoluteFill, Easing, Sequence, interpolate, random, useCurrentFrame, useVideoConfig} from "remotion";

const INK = "#1D2538", WHITE = "#FBFBF8", YELLOW = "#FFD23F", UP = "#D23A3A", DOWN = "#2459B5";
const OPEN = 75, EACH = 100, END = 100, OVER = 16, DURATION = OPEN + EACH * 3 + END;
const DISPLAY = '"Cut","Malgun Gothic",sans-serif', BODY = '"Memo","Malgun Gothic",sans-serif';
const won = (n) => n.toLocaleString("ko-KR");
const md = (s) => `${+s.slice(4, 6)}/${+s.slice(6)}`;
const pct = (v) => `${v > 0 ? "▲ " : v < 0 ? "▼ " : ""}${Math.abs(v).toFixed(2)}%`;
const tone = (v) => (v > 0 ? UP : v < 0 ? DOWN : INK);
const clamp = {extrapolateLeft: "clamp", extrapolateRight: "clamp"};

// 스톱모션: 30fps 중 세 프레임마다 한 번만 움직인다.
const useStep = () => Math.floor(useCurrentFrame() / 3) * 3;
const shake = (seed, f, amp = 0.5) => (random(`${seed}${Math.floor(f / 6)}`) - 0.5) * 2 * amp;
const land = (f, at, from, to) => interpolate(f, [at, at + 15], [from, to], {...clamp, easing: Easing.bezier(0.25, 1.35, 0.5, 1)});

const torn = (w, h, seed, amp = 5) => {
  const p = [], r = (k) => random(seed + k) * amp, nx = Math.max(3, Math.round(w / 15)), ny = Math.max(3, Math.round(h / 15));
  for (let i = 0; i <= nx; i++) p.push([(w * i) / nx, r("t" + i)]);
  for (let i = 1; i <= ny; i++) p.push([w - r("r" + i), (h * i) / ny]);
  for (let i = nx - 1; i >= 0; i--) p.push([(w * i) / nx, h - r("b" + i)]);
  for (let i = ny - 1; i > 0; i--) p.push([r("l" + i), (h * i) / ny]);
  return `polygon(${p.map(([x, y]) => `${x.toFixed(1)}px ${y.toFixed(1)}px`).join(",")})`;
};

const Paper = ({w, h, color, seed, style, children}) => (
  <div style={{position: "absolute", width: w, height: h, filter: "drop-shadow(2px 5px 5px rgba(24,42,66,.36))", ...style}}>
    <div style={{position: "absolute", inset: 0, background: "#fff", clipPath: torn(w, h, seed + "e")}} />
    <div style={{position: "absolute", inset: 2, backgroundColor: color, backgroundImage: "var(--grain)", clipPath: torn(w - 4, h - 4, seed, 6)}} />
    <div style={{position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center"}}>{children}</div>
  </div>
);

// 그림은 아래 종목 버튼에 있는 조각을 그대로 쓴다.
const Art = ({html, size, style}) => (
  <svg viewBox="0 0 104 104" width={size} height={size} style={{position: "absolute", filter: "drop-shadow(2px 4px 3px rgba(20,25,45,.35))", ...style}} dangerouslySetInnerHTML={{__html: html}} />
);

// 각 회사 로고를 종이로 오려 만든 캐릭터. 로고 파일을 쓰지 않고 모양을 새로 그렸다.
const Eye = ({x, y, r = 11, shut, look}) => shut
  ? <path d={`M${x - r + 2} ${y}q${r - 2} 6 ${2 * r - 4} 0`} fill="none" stroke={INK} strokeWidth={4} strokeLinecap="round" />
  : <g><circle cx={x} cy={y} r={r} fill="#fff" stroke={INK} strokeWidth={3} /><circle cx={x + look} cy={y + 1} r={r * 0.48} fill={INK} /></g>;
const Mouth = ({x, y, mood}) => <path d={mood > 0 ? `M${x - 10} ${y}q10 13 20 0Z` : mood < 0 ? `M${x - 9} ${y + 7}q9 -10 18 0` : `M${x - 8} ${y + 3}h16`} fill={mood > 0 ? "#fff" : "none"} stroke={mood > 0 ? INK : INK} strokeWidth={3.5} strokeLinejoin="round" strokeLinecap="round" />;
const Buddy = ({code, f, mood = 0, size, style}) => {
  const wag = Math.sin(f / 5), shut = f % 78 > 71, look = Math.sin(f / 17) * 3.5, arm = mood > 0 ? -34 - wag * 16 : mood < 0 ? 24 : wag * 12;
  const limb = {fill: "none", stroke: INK, strokeWidth: 7, strokeLinecap: "round"};
  const [ax, bx, ay] = {"005930": [16, 144, 88], "000660": [38, 122, 100], "035420": [36, 124, 98]}[code];
  return (
    <svg viewBox="0 0 160 170" width={size} height={(size * 170) / 160} style={{position: "absolute", overflow: "visible", filter: "drop-shadow(0 0 1.5px #fff) drop-shadow(0 0 1.5px #fff) drop-shadow(2px 4px 3px rgba(20,25,45,.38))", ...style}}>
      <path {...limb} d={`M64 122v${30 + wag * 2}h-11M96 122v${30 - wag * 2}h11`} />
      <g transform={`rotate(${-arm} ${ax} ${ay})`}><path {...limb} d={`M${ax} ${ay}l-19 13`} /></g>
      <g transform={`rotate(${arm} ${bx} ${ay})`}><path {...limb} d={`M${bx} ${ay}l19 13`} /></g>
      {code === "005930" && <>
        <ellipse cx={80} cy={88} rx={75} ry={38} fill="#1428A0" transform="rotate(-8 80 88)" />
        <text x={80} y={95} textAnchor="middle" fill="#fff" transform="rotate(-8 80 88)" textLength={112} lengthAdjust="spacingAndGlyphs" style={{font: "700 24px Arial,sans-serif"}}>SAMSUNG</text>
        <Eye x={62} y={50} r={13} shut={shut} look={look} /><Eye x={94} y={46} r={13} shut={shut} look={look} />
        <g transform="translate(0 -1)"><path d={mood > 0 ? "M70 106q12 13 24 -3Z" : mood < 0 ? "M72 114q9 -10 18 -2" : "M72 110l17 -2"} fill={mood > 0 ? "#fff" : "none"} stroke="#fff" strokeWidth={3.5} strokeLinejoin="round" strokeLinecap="round" /></g>
      </>}
      {code === "000660" && <>
        <g transform={`rotate(${wag * 6} 80 70)`}><path d="M78 78C58 72 24 60 8 26C40 14 72 32 80 66Z" fill="#EA002C" /><path d="M76 88C54 98 26 94 12 76C32 62 58 66 78 80Z" fill="#F47725" /></g>
        <g transform={`rotate(${-wag * 6} 80 70)`}><path d="M82 78C102 72 136 60 152 26C120 14 88 32 80 66Z" fill="#F47725" /><path d="M84 88C106 98 134 94 148 76C128 62 102 66 82 80Z" fill="#EA002C" /></g>
        <path d="M46 62C48 40 112 40 114 62L118 116C116 134 44 134 42 116Z" fill="#fff" />
        <Eye x={67} y={62} shut={shut} look={look} /><Eye x={93} y={62} shut={shut} look={look} /><Mouth x={80} y={75} mood={mood} />
        <text x={80} y={107} textAnchor="middle" fill="#EA002C" style={{font: "800 21px Arial,sans-serif"}}>SK</text>
        <text x={80} y={122} textAnchor="middle" fill="#F47725" style={{font: "700 15px Arial,sans-serif"}}>hynix</text>
      </>}
      {code === "035420" && <>
        <path d="M34 42L125 39L127 129L36 131Z" fill="#03C75A" />
        <path d="M58 116V74h15l15 22V74h15v42H88L73 94v22Z" fill="#fff" />
        <Eye x={64} y={46} r={13} shut={shut} look={look} /><Eye x={97} y={45} r={13} shut={shut} look={look} /><Mouth x={80} y={58} mood={mood} />
      </>}
    </svg>
  );
};
const hop = (f, at, h) => -Math.abs(Math.sin((Math.max(0, Math.min(24, f - at)) / 12) * Math.PI)) * h;   // 두 번 폴짝

// 새 색지가 오른쪽에서 밀려와 앞 장면을 덮는다.
const Sheet = ({color, seed, children}) => {
  const f = useStep(), {width: W, height: H} = useVideoConfig();
  return (
    <AbsoluteFill style={{translate: `${interpolate(f, [0, 15], [W + 30, 0], {...clamp, easing: Easing.bezier(0.2, 0.9, 0.3, 1)})}px 0px`}}>
      <Paper w={W + 40} h={H + 40} color={color} seed={seed} style={{left: -20, top: -20}} />
      {children}
    </AbsoluteFill>
  );
};

const Title = ({stocks}) => {
  const f = useStep(), {width: W, height: H} = useVideoConfig(), wide = W > 800;
  const words = wide
    ? [["최근", 190, 96, 70], ["5거래일,", 330, 298, 58], ["얼마나", 260, 96, 214], ["움직였을까?", 420, 368, 206]]
    : [["최근", 116, 24, 34], ["5거래일,", 206, 150, 28], ["얼마나", 160, 24, 126], ["움직였을까?", 258, 194, 122]];
  const h = wide ? 128 : 80, size = wide ? 78 : 47, art = wide ? 128 : 118;
  return (
    <AbsoluteFill style={{backgroundColor: YELLOW, backgroundImage: "var(--grain)"}}>
      {words.map(([t, w, x, y], i) => (
        <Paper key={t} w={w} h={h} seed={t} color={["#FBFBF8", INK, "#F2A7B5", WHITE][i]}
          style={{left: x, top: y, opacity: f >= 3 + i * 7 ? 1 : 0, translate: `0px ${land(f, 3 + i * 7, -90, 0)}px`, rotate: `${land(f, 3 + i * 7, 9, [-3, 2, 2.5, -1.5][i]) + shake(t, f)}deg`}}>
          <span style={{font: `400 ${size}px/1 ${DISPLAY}`, color: i === 1 ? "#fff" : INK}}>{t}</span>
        </Paper>
      ))}
      {stocks.map((s, i) => {
        const at = 30 + i * 6, x = wide ? [850, 1010, 912][i] : [14, 163, 312][i], y = wide ? [64, 118, 240][i] : [262, 318, 268][i];
        return <Paper key={s.code} w={art + 36} h={art + 30} seed={s.code} color={s.color}
          style={{left: x, top: y, opacity: f >= at ? 1 : 0, translate: `${land(f, at, 120, 0)}px 0px`, rotate: `${[-6, 5, -2][i] + shake(s.code, f, 0.8)}deg`}}>
          <Art html={s.art} size={art} style={{position: "relative"}} />
        </Paper>;
      })}
      {wide && stocks.map((s, i) => <Buddy key={"b" + s.code} code={s.code} f={f + i * 9} mood={1} size={104}
        style={{left: 150 + i * 190, top: 352, translate: `0px ${land(f, 42 + i * 5, 130, 0)}px`}} />)}
    </AbsoluteFill>
  );
};

const Stock = ({s}) => {
  const f = useStep(), {width: W, height: H} = useVideoConfig(), wide = W > 800;
  const box = wide ? {x: 500, y: 74, w: 700, h: 290} : {x: 24, y: 232, w: 432, h: 232};
  const d = s.days, name = {position: "absolute", left: wide ? 72 : 26, top: wide ? 62 : 30, color: "#fff", font: `400 ${wide ? 68 : 42}px/1.1 ${DISPLAY}`, whiteSpace: "nowrap"};
  const art = <Art html={s.art} size={wide ? 150 : 104} style={{left: wide ? 72 : 350, top: wide ? 238 : 24, rotate: `${shake(s.code + "a", f, 1.5)}deg`}} />;
  if (!d) return <><div style={name}>{s.name}</div>{art}<Paper w={wide ? 560 : 400} h={90} color={WHITE} seed="none" style={{left: wide ? 560 : 40, top: wide ? 175 : 290}}><span style={{font: `${wide ? 26 : 20}px ${BODY}`, color: INK}}>5거래일 시세를 가져오지 못했어요</span></Paper></>;
  const c = d.map((x) => x.close), lo = Math.min(...c), hi = Math.max(...c), step = box.w / d.length;
  const X = (i) => box.x + step * (i + 0.5), Y = (v) => box.y + 44 + (box.h - 120) * (hi === lo ? 0.5 : (hi - v) / (hi - lo));
  const mood = f >= 57 ? Math.sign(s.move) : 0, size = wide ? 176 : 112;
  const base = box.y + box.h, grow = interpolate(f, [18, 57], [box.x, box.x + box.w], {...clamp, easing: Easing.inOut(Easing.quad)});
  const line = `L${box.x} ${Y(c[0])}` + c.map((v, i) => `L${X(i)} ${Y(v)}`).join("") + `L${box.x + box.w} ${Y(c[c.length - 1])}`;
  const fs = wide ? 23 : 17;
  return (
    <>
      <div style={name}>{s.name}</div>{art}
      <svg width={W} height={H} style={{position: "absolute", inset: 0, overflow: "visible"}}>
        <defs><clipPath id={"g" + s.code}><rect x={0} y={0} width={Math.max(0, grow)} height={H + 40} /></clipPath></defs>
        <g clipPath={`url(#g${s.code})`}>
          <path d={`M${box.x} ${base}${line}L${box.x + box.w} ${base}Z`} fill={WHITE} style={{filter: "drop-shadow(1px -3px 4px rgba(20,25,45,.4))"}} />
          <path d={"M" + line.slice(1)} fill="none" stroke={YELLOW} strokeWidth={6} strokeLinejoin="round" />
        </g>
        {d.map((x, i) => grow >= X(i) - 2 && (
          <g key={x.date}>
            <circle cx={X(i)} cy={Y(x.close)} r={wide ? 10 : 8} fill={YELLOW} stroke={INK} strokeWidth={3} />
            <text x={X(i)} y={Y(x.close) - (wide ? 24 : 19)} textAnchor="middle" fill="#fff" stroke={INK} strokeWidth={wide ? 8 : 6} strokeLinejoin="round" style={{font: `400 ${fs}px ${DISPLAY}`, paintOrder: "stroke"}}>{won(x.close)}</text>
            <text x={X(i)} y={base - 14} textAnchor="middle" fill={INK} style={{font: `${fs}px ${BODY}`}}>{md(x.date)}</text>
          </g>
        ))}
      </svg>
      <Paper w={wide ? 250 : 184} h={wide ? 82 : 64} color={WHITE} seed={"p" + s.code}
        style={{left: wide ? 72 : 24, top: wide ? 146 : 90, opacity: f >= 57 ? 1 : 0, scale: String(land(f, 57, 1.5, 1)), rotate: `${-2.5 + shake("p" + s.code, f)}deg`}}>
        <span style={{font: `400 ${wide ? 42 : 32}px/1 ${DISPLAY}`, color: tone(s.move)}}>{pct(s.move)}</span>
      </Paper>
      <Buddy code={s.code} f={f} mood={mood} size={size} style={{left: wide ? 268 : 226, top: wide ? 236 : 104,
        translate: `${land(f, 9, wide ? -460 : 300, 0)}px ${hop(f, 9, 22) + (s.move > 0 ? hop(f, 57, wide ? 26 : 16) : 0)}px`, rotate: `${s.move < 0 && f >= 57 ? 5 : shake("b" + s.code, f, 1)}deg`}} />
    </>
  );
};

const Finale = ({stocks}) => {
  const f = useStep(), {width: W, height: H} = useVideoConfig(), wide = W > 800;
  const have = stocks.filter((s) => s.days), first = have[0]?.days;
  const top = wide ? 74 : 196, bottom = H - (wide ? 72 : 92), x0 = wide ? 590 : 24, col = wide ? 205 : 144, bw = wide ? 112 : 84;
  const up = Math.max(0, ...have.map((s) => s.move)), dn = Math.max(0, ...have.map((s) => -s.move)), k = (bottom - top - (up && dn ? 84 : 42)) / (up + dn || 1);
  const zero = up ? top + 42 + up * k : top + 4;
  return (
    <>
      <div style={{position: "absolute", left: wide ? 72 : 28, top: wide ? 92 : 32, color: INK, font: `400 ${wide ? 58 : 37}px/1.2 ${DISPLAY}`, whiteSpace: "nowrap"}}>5거래일 동안<br />이만큼 움직였어요</div>
      {first && <div style={{position: "absolute", left: wide ? 74 : 29, top: wide ? 256 : 132, color: "#4A556E", font: `${wide ? 25 : 18}px/1.5 ${BODY}`}}>{md(first[0].date)} 종가와 {md(first[first.length - 1].date)} 종가 비교</div>}
      {stocks.map((s, i) => {
        const cx = x0 + col * (i + 0.5), at = 18 + i * 8, full = s.days ? Math.max(6, Math.abs(s.move) * k) : 0, h = interpolate(f, [at, at + 21], [0, full], {...clamp, easing: Easing.bezier(0.2, 1, 0.3, 1)}), pos = s.move >= 0;
        return (
          <React.Fragment key={s.code}>
            {h > 3 && <div style={{position: "absolute", left: cx - bw / 2, top: pos ? zero - h : zero, width: bw, height: h, backgroundColor: s.color, backgroundImage: "var(--grain)", boxShadow: "2px 3px 6px rgba(24,42,66,.35)"}} />}
            <div style={{position: "absolute", left: cx - col / 2, width: col, textAlign: "center", top: !s.days || pos ? zero - h - (wide ? 40 : 32) : zero + h + 6, opacity: f >= at + 15 ? 1 : 0, color: s.days ? tone(s.move) : INK, font: `400 ${wide ? 31 : 23}px/1.1 ${DISPLAY}`}}>{s.days ? pct(s.move) : "시세 없음"}</div>
            <div style={{position: "absolute", left: cx - col / 2, width: col, textAlign: "center", top: bottom + 12, color: INK, font: `400 ${wide ? 27 : 20}px/1.2 ${DISPLAY}`}}>{s.name}</div>
          </React.Fragment>
        );
      })}
      {stocks.map((s, i) => <Buddy key={"b" + s.code} code={s.code} f={f + i * 9} mood={s.days ? Math.sign(s.move) : 0} size={wide ? 112 : 58}
        style={{left: wide ? 66 + i * 142 : 284 + i * 62, top: wide ? 306 : 122, opacity: f >= 24 + i * 6 ? 1 : 0, translate: `0px ${land(f, 24 + i * 6, 60, 0)}px`}} />)}
      <svg width={W} height={H} style={{position: "absolute", inset: 0}}><line x1={x0} x2={x0 + col * 3} y1={zero} y2={zero} stroke={INK} strokeWidth={3} strokeDasharray="11 7" /></svg>
    </>
  );
};

const Film = ({stocks}) => (
  <AbsoluteFill style={{overflow: "hidden", wordBreak: "keep-all"}}>
    <Sequence durationInFrames={OPEN + OVER}><Title stocks={stocks} /></Sequence>
    {stocks.map((s, i) => (
      <Sequence key={s.code} from={OPEN + EACH * i} durationInFrames={EACH + OVER}><Sheet color={s.color} seed={"s" + s.code}><Stock s={s} /></Sheet></Sequence>
    ))}
    <Sequence from={OPEN + EACH * 3}><Sheet color="#BFDDEB" seed="fin"><Finale stocks={stocks} /></Sheet></Sequence>
  </AbsoluteFill>
);

const App = ({stocks}) => {
  const ref = useRef(null), mq = useRef(window.matchMedia("(max-width:640px)")).current;
  const still = useRef(window.matchMedia("(prefers-reduced-motion: reduce)").matches).current;
  const [state, setState] = useState(still ? "ended" : "playing"), [small, setSmall] = useState(mq.matches);
  useEffect(() => {
    const p = ref.current, on = {play: () => setState("playing"), pause: () => setState((s) => (s === "ended" ? s : "paused")), ended: () => setState("ended")}, size = () => setSmall(mq.matches);
    for (const k in on) p.addEventListener(k, on[k]);
    mq.addEventListener("change", size);
    return () => { for (const k in on) p.removeEventListener(k, on[k]); mq.removeEventListener("change", size); };
  }, []);
  const click = () => {
    const p = ref.current;
    if (state === "playing") return p.pause();
    if (state === "ended") p.seekTo(0);
    p.play();
  };
  const said = stocks.map((s) => `${s.name} ${s.days ? pct(s.move) : "시세 없음"}`).join(", ");
  return (
    <>
      <div role="img" aria-label={`최근 5거래일 종가 변화를 보여 주는 종이 애니메이션. ${said}`}>
        <Player ref={ref} component={Film} inputProps={{stocks}} durationInFrames={DURATION} fps={30}
          compositionWidth={small ? 480 : 1280} compositionHeight={small ? 500 : 440}
          autoPlay={!still} initialFrame={still ? DURATION - 1 : 0} moveToBeginningWhenEnded={false} controls={false}
          initiallyMuted numberOfSharedAudioTags={0} acknowledgeRemotionLicense style={{width: "100%"}} />
      </div>
      <button type="button" className="toggle paper" onClick={click}>{state === "playing" ? "영상 멈추기" : state === "paused" ? "이어 보기" : "영상 다시 보기"}</button>
    </>
  );
};

window.startFilm = (box, stocks) => createRoot(box).render(<App stocks={stocks} />);
