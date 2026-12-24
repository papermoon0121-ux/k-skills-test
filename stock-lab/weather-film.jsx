// 현재 위치 날씨 영상 (Remotion, 글래스모피즘). 화면이 넘겨준 OpenWeather 값으로 그린다.
import React, {useEffect, useRef, useState} from "react";
import {createRoot} from "react-dom/client";
import {Player} from "@remotion/player";
import {AbsoluteFill, random, useCurrentFrame, useVideoConfig} from "remotion";

const D = 720, TAU = Math.PI * 2, INK = "#10243F";      // 24초 뒤 첫 장면과 이어지도록 모든 움직임을 D의 약수로 맞춘다
const FONT = '"Segoe UI Variable Display","Segoe UI","Malgun Gothic",sans-serif';
const wave = (f, turns, shift = 0) => Math.sin((f / D) * TAU * turns + shift * TAU);

// OpenWeather 날씨 번호 → 장면
const kindOf = (id) => id < 300 ? "storm" : id < 600 ? "rain" : id < 700 ? "snow" : id < 800 ? "mist" : id === 800 ? "clear" : id === 801 ? "few" : "cloud";

const SKY = {
  clear: ["#3E9BEA", "#A9DCFF", "#FFE3A1"], few: ["#4C9FE2", "#B4DDF7", "#FFE9BF"], cloud: ["#7F9DB9", "#B9CBDA", "#E3E6EA"], rain: ["#3F6E96", "#7FA6C4", "#A7D3D8"],
  storm: ["#33386B", "#66649B", "#B79CC9"], snow: ["#7FB0DC", "#CFE6F6", "#F5EAF4"], mist: ["#93A9B2", "#C7D3D4", "#EDE6D8"], idle: ["#6FAFE0", "#BFE0F5", "#F6DDEB"],
};
const NIGHT = ["#141F4D", "#3C4A8F", "#8C6FB0"];
const CAST = {   // [캐릭터, 움직임]. lead는 크게 걸어 다니는 주인공
  clear: [["sun", "lead"], ["bird", "fly2"], ["sprout", "walk"]], few: [["sun", "lead"], ["cloud", "fly"], ["sprout", "walk"]], cloud: [["cloud", "lead"], ["cloud", "fly2"], ["sprout", "walk"]],
  rain: [["umbrella", "lead"], ["cloud", "fly"], ["drop", "walk"]], storm: [["umbrella", "lead"], ["cloud", "fly"], ["bolt", "fly2"], ["drop", "walk"]], snow: [["snowman", "lead"], ["flake", "fly"], ["flake", "fly2"]],
  mist: [["ghost", "lead"], ["ghost", "fly"], ["sprout", "walk"]], idle: [["sun", "lead"], ["cloud", "fly"], ["drop", "walk"]],
};

const Face = ({x, y, f, k = 1, look, shy}) => {
  const shut = f % 120 > 113;
  return (
    <g transform={`translate(${x} ${y}) scale(${k})`}>
      {[-13, 13].map((e) => shut ? <path key={e} d={`M${e - 5} 0h10`} stroke={INK} strokeWidth={3} strokeLinecap="round" /> : <g key={e}><ellipse cx={e} cy={0} rx={5.5} ry={7} fill={INK} /><circle cx={e + 1.6 + look} cy={-2.5} r={2.1} fill="#fff" /></g>)}
      <path d={shy ? "M-5 13q5 -5 10 0" : "M-7 10q7 9 14 0"} fill="none" stroke={INK} strokeWidth={3} strokeLinecap="round" />
      <ellipse cx={-23} cy={9} rx={5} ry={3.4} fill="#FF8FA3" opacity={0.65} /><ellipse cx={23} cy={9} rx={5} ry={3.4} fill="#FF8FA3" opacity={0.65} />
    </g>
  );
};
const Feet = ({f, x = 60, y, gap = 13}) => { const s = wave(f, 48) * 6; return <path d={`M${x - gap} ${y}l${s} 13h-7M${x + gap} ${y}l${-s} 13h7`} fill="none" stroke={INK} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" />; };
const Scarf = ({x, y, w}) => <g fill="#E4506A"><rect x={x - w / 2} y={y} width={w} height={10} rx={5} /><rect x={x + w / 5} y={y + 4} width={11} height={24} rx={5} /></g>;

const BODY = {
  sun: (f, p) => <><Feet f={f} y={100} /><g transform={`rotate(${(f / D) * 360} 60 60)`}>{[...Array(10)].map((_, i) => <rect key={i} x={55} y={2} width={10} height={20} rx={5} fill="#FFB52E" transform={`rotate(${i * 36} 60 60)`} />)}</g><circle cx={60} cy={60} r={34} fill="#FFD450" /><Face x={60} y={57} f={f} {...p} />{p.night && <><path d="M28 40Q42 2 98 14Q80 20 90 42Q58 26 28 40Z" fill="#5C7CFA" /><circle cx={99} cy={15} r={7} fill="#fff" /></>}</>,
  moon: (f, p) => <><path d="M74 14a48 48 0 1 0 32 72a40 40 0 0 1 -32 -72Z" fill="#FFE9A8" /><Face x={48} y={64} k={0.85} f={f} {...p} /></>,
  star: (f, p) => <><path d="M60 8l15 32 35 4-26 24 7 35-31-17-31 17 7-35-26-24 35-4z" fill="#FFE07A" stroke="#FFE07A" strokeWidth={8} strokeLinejoin="round" /><Face x={60} y={58} k={0.85} f={f} {...p} /></>,
  cloud: (f, p) => <>{p.lead && <Feet f={f} y={92} />}<path d="M30 92a24 24 0 0 1 -3 -47a30 30 0 0 1 56 -9a27 27 0 0 1 8 56z" fill={p.dark ? "#8B97B8" : "#fff"} /><Face x={60} y={64} f={f} {...p} shy={p.dark} /></>,
  drop: (f, p) => <><Feet f={f} y={97} /><path d="M60 8C76 34 94 48 94 68a34 34 0 0 1 -68 0C26 48 44 34 60 8Z" fill="#4DB4F2" /><path d="M39 66q1 15 12 21" fill="none" stroke="#fff" strokeWidth={5} strokeLinecap="round" opacity={0.6} /><Face x={60} y={66} f={f} {...p} /></>,
  umbrella: (f, p) => <><path d="M60 62v42q0 10 -10 10t-10 -9" fill="none" stroke={INK} strokeWidth={5} strokeLinecap="round" /><path d="M8 66C10 -4 110 -4 112 66q-13 -11 -26 0q-13 -11 -26 0q-13 -11 -26 0q-13 -11 -26 0Z" fill="#FF7A6B" /><Face x={60} y={40} f={f} {...p} /></>,
  bolt: (f, p) => <><path d="M72 4L22 68h30L42 116 98 48H66z" fill="#FFD93B" stroke="#FFD93B" strokeWidth={8} strokeLinejoin="round" /><Face x={59} y={56} k={0.85} f={f} {...p} /></>,
  flake: (f, p) => <><g stroke="#fff" strokeWidth={7} strokeLinecap="round" fill="none" transform={`rotate(${(f / D) * 360} 60 60)`}>{[0, 60, 120, 180, 240, 300].map((a) => <path key={a} d="M60 60V10M49 19l11 10 11-10" transform={`rotate(${a} 60 60)`} />)}</g><circle cx={60} cy={60} r={27} fill="#E4F4FF" /><Face x={60} y={58} k={0.8} f={f} {...p} /></>,
  snowman: (f, p) => <><Feet f={f} y={104} /><circle cx={60} cy={80} r={31} fill="#fff" /><circle cx={60} cy={40} r={25} fill="#fff" /><path d="M42 18h36M48 17V3h24v14" fill={INK} stroke={INK} strokeWidth={5} strokeLinecap="round" /><Face x={60} y={39} k={0.8} f={f} {...p} /><Scarf x={60} y={59} w={46} /></>,
  ghost: (f, p) => <><path d={`M24 106V58a36 36 0 0 1 72 0v48q-9 ${-13 + wave(f, 24) * 5} -18 0t-18 0t-18 0t-18 0Z`} fill="#fff" opacity={0.92} /><Face x={60} y={58} f={f} {...p} /></>,
  bird: (f, p) => <><path d="M92 56l20 6-20 9z" fill="#FF9F43" transform="translate(-6 0)" /><ellipse cx={58} cy={64} rx={38} ry={33} fill="#5C7CFA" /><path d={`M40 64q-30 ${-20 + wave(f, 60) * 24} -34 ${wave(f, 60) * 22}q14 18 38 16z`} fill="#3F5BD8" /><Face x={64} y={58} k={0.85} f={f} {...p} /></>,
  sprout: (f, p) => <><Feet f={f} y={98} /><path d="M60 40V20M60 24C44 26 36 16 34 4C50 2 60 10 60 24ZM60 24C76 26 84 16 86 4C70 2 60 10 60 24Z" fill="#59B35F" stroke="#3E8F4B" strokeWidth={3} /><ellipse cx={60} cy={70} rx={33} ry={31} fill="#9BDB7D" /><Face x={60} y={68} f={f} {...p} /></>,
};

const Actor = ({who, how, i, size, scarf, wind, dark, night}) => {
  const f = useCurrentFrame(), {width: W, height: H} = useVideoConfig(), wide = W > 800, lead = how === "lead", walk = lead || how === "walk";
  const [turns, shift] = {fly: [1, 0.05], fly2: [1, 0.55], walk: [1, 0.72], lead: [2, 0.3]}[how];
  const from = lead && wide ? 430 : 0, mid = (from + W) / 2;   // 주인공은 글자판을 가리지 않게 오른쪽 마당에서 논다
  const x = mid + wave(f, turns, shift) * (mid - from - size * 0.55), dir = Math.cos((f / D) * TAU * turns + shift * TAU);
  const y = walk ? H - 6 - Math.abs(wave(f, 24, i * 0.13)) * size * 0.1 : H * (wide ? 0.56 : 0.68) + wave(f, 3, shift) * H * (wide ? 0.14 : 0.06);
  const kind = night && who === "bird" ? "star" : who;
  return (
    <svg viewBox="0 0 120 122" width={size} height={(size * 122) / 120} style={{position: "absolute", left: x - size / 2, top: y - (walk ? size : size / 2), overflow: "visible", rotate: `${dir * (walk ? 4 : 7 + Math.min(12, wind))}deg`, filter: "drop-shadow(0 6px 8px rgba(16,36,63,.28))"}}>
      {BODY[kind](f + i * 31, {look: dir * 1.8, dark, night, lead})}
      {scarf && ["sprout", "drop"].includes(kind) && <Scarf x={60} y={86} w={52} />}
    </svg>
  );
};

const Falling = ({kind}) => {
  const f = useCurrentFrame(), {width: W, height: H} = useVideoConfig(), snow = kind === "snow";
  return (
    <svg width={W} height={H} style={{position: "absolute", inset: 0}}>
      {[...Array(snow ? 46 : 64)].map((_, i) => {
        const turns = snow ? 2 + Math.floor(random("t" + i) * 2) : 18 + Math.floor(random("t" + i) * 8), t = ((f / D) * turns + random("y" + i)) % 1, x = random("x" + i) * (W + 80) - 40, y = t * (H + 60) - 30;
        return snow ? <circle key={i} cx={x + wave(f, 3, random("s" + i)) * 16} cy={y} r={2.5 + random("r" + i) * 4} fill="#fff" opacity={0.85} /> : <path key={i} d={`M${x - t * 40} ${y}l-6 24`} stroke="#E2F3FF" strokeWidth={2.4} strokeLinecap="round" opacity={0.55} />;
      })}
    </svg>
  );
};

const Glass = ({x, y, w, h, children, style}) => (
  <div style={{position: "absolute", left: x, top: y, width: w, height: h, borderRadius: 26, background: "linear-gradient(135deg,rgba(255,255,255,.72),rgba(255,255,255,.5))", backdropFilter: "blur(13px) saturate(1.5)", WebkitBackdropFilter: "blur(13px) saturate(1.5)", border: "1.5px solid rgba(255,255,255,.85)", boxShadow: "0 14px 34px rgba(16,36,63,.22), inset 0 1px 0 #fff", color: INK, ...style}}>{children}</div>
);
const deg = (v) => `${Math.round(v) || 0}°`;

const Panels = ({w}) => {
  const {width: W} = useVideoConfig(), wide = W > 800;
  const stats = [["체감온도", deg(w.feels)], ["습도", `${w.humidity}%`], ["풍속", `${w.wind.toFixed(1)}m/s`]];
  const cell = ([k, v]) => <><div style={{fontSize: wide ? 21 : 18, lineHeight: 1.4}}>{k}</div><div style={{fontSize: wide ? 40 : 29, fontWeight: 600, lineHeight: 1.2}}>{v}</div></>;
  return (
    <>
      <Glass x={wide ? 48 : 18} y={wide ? 36 : 16} w={wide ? 372 : 444} h={wide ? 286 : 178} style={{padding: wide ? "24px 30px" : "14px 24px", boxSizing: "border-box"}}>
        <div style={{fontSize: wide ? 28 : 23, fontWeight: 700, lineHeight: 1.3, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis"}}>{w.place}</div>
        <div style={{display: "flex", alignItems: "center", gap: wide ? 18 : 22}}>
          <div style={{fontSize: wide ? 118 : 84, fontWeight: 300, lineHeight: 1.15, letterSpacing: "-.04em"}}>{deg(w.temp)}</div>
          <div style={{fontSize: wide ? 28 : 25, fontWeight: 700, lineHeight: 1.25}}>{w.text}</div>
        </div>
        <div style={{fontSize: wide ? 19 : 17, lineHeight: 1.4, marginTop: wide ? 8 : 0}}>{w.at} 관측</div>
      </Glass>
      {wide ? stats.map((s, i) => <Glass key={s[0]} x={444 + i * 268} y={36} w={252} h={116} style={{display: "flex", flexDirection: "column", justifyContent: "center", alignItems: "center"}}>{cell(s)}</Glass>)
        : <Glass x={18} y={208} w={444} h={92} style={{display: "grid", gridTemplateColumns: "repeat(3,1fr)", alignItems: "center", textAlign: "center"}}>{stats.map((s) => <div key={s[0]}>{cell(s)}</div>)}</Glass>}
    </>
  );
};

const Sky = ({w}) => {
  const f = useCurrentFrame(), {width: W, height: H} = useVideoConfig(), wide = W > 800;
  const kind = w ? kindOf(w.id) : "idle", night = !!w && !w.day, c = night ? NIGHT : SKY[kind], cast = night && ["clear", "few"].includes(kind) ? [...CAST[kind], ["moon", "fly"]] : CAST[kind];
  const one = ([who, how], i) => <Actor key={who + how} {...{who, how, i, night}} size={how === "lead" ? (wide ? 216 : 158) : wide ? 112 : 78} scarf={!!w && w.feels <= 5} wind={w ? w.wind : 0} dark={["rain", "storm"].includes(kind) || (!!w && w.id === 804)} />;
  const blob = (x, y, r, color, s) => <div style={{position: "absolute", width: r, height: r, borderRadius: "50%", background: color, filter: `blur(${r / 7}px)`, opacity: 0.75, left: x + wave(f, 1, s) * 60, top: y + wave(f, 1, s + 0.3) * 30}} />;
  const flash = kind === "storm" ? Math.max(0, 1 - Math.abs((f % 240) - 200) / 5) * 0.55 : 0;
  return (
    <AbsoluteFill style={{overflow: "hidden", fontFamily: FONT, wordBreak: "keep-all", background: `linear-gradient(165deg,${c[0]},${c[1]} 68%,${c[2]})`}}>
      {blob(W * 0.62, -H * 0.35, H * 0.95, c[2], 0)}{blob(-W * 0.06, H * 0.45, H * 0.8, c[0], 0.4)}{blob(W * 0.36, H * 0.5, H * 0.6, night ? "#5B7BE0" : "#fff", 0.7)}
      {night && <svg width={W} height={H} style={{position: "absolute"}}>{[...Array(40)].map((_, i) => <circle key={i} cx={random("a" + i) * W} cy={random("b" + i) * H} r={1 + random("c" + i) * 1.8} fill="#fff" opacity={0.45 + wave(f, 6, random("d" + i)) * 0.35} />)}</svg>}
      {["rain", "storm", "snow"].includes(kind) && <Falling kind={kind} />}
      <AbsoluteFill style={{background: "#fff", opacity: flash}} />
      {cast.map(one).filter((_, i) => cast[i][1].startsWith("fly"))}
      {w && <Panels w={w} />}
      {cast.map(one).filter((_, i) => cast[i][1] === "walk")}
      {one(cast[0], 0)}
    </AbsoluteFill>
  );
};

const App = ({w}) => {
  const ref = useRef(null), box = useRef(null), mq = useRef(window.matchMedia("(max-width:640px)")).current;
  const [on, setOn] = useState(!window.matchMedia("(prefers-reduced-motion: reduce)").matches), [small, setSmall] = useState(mq.matches), [seen, setSeen] = useState(true);
  useEffect(() => {
    const size = () => setSmall(mq.matches), io = new IntersectionObserver(([e]) => setSeen(e.isIntersecting));
    mq.addEventListener("change", size); io.observe(box.current);
    return () => { mq.removeEventListener("change", size); io.disconnect(); };
  }, []);
  useEffect(() => { const p = ref.current; on && seen ? p.play() : p.pause(); }, [on, seen, small]);   // 화면 밖에서는 쉰다
  return (
    <>
      <div ref={box} role="img" aria-label={w ? `${w.place} 날씨 애니메이션. ${w.text}, 온도 ${deg(w.temp)}, 체감 ${deg(w.feels)}, 습도 ${w.humidity}%, 풍속 ${w.wind.toFixed(1)}미터` : "날씨 캐릭터가 돌아다니는 애니메이션"}>
        <Player ref={ref} component={Sky} inputProps={{w}} durationInFrames={D} fps={30} compositionWidth={small ? 480 : 1280} compositionHeight={small ? 520 : 460}
          loop initialFrame={60} controls={false} initiallyMuted numberOfSharedAudioTags={0} acknowledgeRemotionLicense style={{width: "100%"}} />
      </div>
      <button type="button" className="hold" onClick={() => setOn(!on)}>{on ? "움직임 멈추기" : "움직임 켜기"}</button>
    </>
  );
};
let root;
window.showSky = (box, w) => { root ||= createRoot(box); root.render(<App w={w} />); };
