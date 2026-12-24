// 첫 화면의 소개 장면 (Remotion). HTML에는 이 파일을 묶은 결과가 이미 들어 있습니다.
// 다시 묶기: npm i remotion @remotion/player react react-dom esbuild
//   npx esbuild remotion-intro.jsx --bundle --minify --format=iife --jsx=automatic --define:process.env.NODE_ENV='"production"' --outfile=intro.js
import {useEffect, useRef, useState} from "react";
import {createRoot} from "react-dom/client";
import {Player} from "@remotion/player";
import {AbsoluteFill, Easing, interpolate, useCurrentFrame} from "remotion";

const INK = "#2F2A4A";
const DURATION = 225;
const LAST = DURATION - 1;
const soft = {extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.bezier(0.22, 1, 0.36, 1)};
const flat = {extrapolateLeft: "clamp", extrapolateRight: "clamp"};
const springy = {...flat, easing: Easing.spring({damping: 11, stiffness: 130})};

const CLIPS = [
  {c: "#CFE3FA", x: 60, y: 440, r: -7, at: 8},
  {c: "#FFD9CB", x: 215, y: 448, r: 5, at: 20},
  {c: "#CDEEDD", x: 128, y: 398, r: 9, at: 32},
  {c: "#E0D5F7", x: 78, y: 352, r: -4, at: 44},
  {c: "#FFEDB0", x: 186, y: 334, r: 6, at: 56},
];
const LINES = [250, 230, 246, 205, 238, 150];
const LX = 560, LY = 236, GAP = 44, W0 = 96, STEP = 12;

const Clip = ({c, x, y, r, at, i}) => {
  const f = useCurrentFrame();
  const px = interpolate(f, [at, at + 26], [-190, x], soft);
  const py = interpolate(f, [at, at + 26], [40 + i * 26, y], {...flat, easing: Easing.bezier(0.5, 0, 0.75, 0.6)});
  const rot = interpolate(f, [at, at + 26], [-50, r], soft);
  return (
    <g transform={`translate(${px} ${py}) rotate(${rot} 70 45)`}>
      <rect width="140" height="90" rx="12" fill={c} stroke={INK} strokeWidth="3" />
      <rect x="14" y="16" width="36" height="34" rx="8" fill="#fff" stroke={INK} strokeWidth="2.5" />
      <path d={i % 2 ? "M20 42 l8 -10 l7 5 l9 -13" : "M26 26 h12 v14 h-12 z M22 30 h4 M22 36 h4 M38 30 h4 M38 36 h4"} fill="none" stroke={INK} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M60 22 h62 M60 36 h48 M16 64 h106 M16 76 h78" stroke={INK} strokeWidth="4" strokeLinecap="round" opacity=".55" />
    </g>
  );
};

const Pencil = () => {
  const f = useCurrentFrame();
  const writing = f >= W0 && f < W0 + LINES.length * STEP;
  const n = Math.min(LINES.length - 1, Math.max(0, Math.floor((f - W0) / STEP)));
  const p = Math.min(1, Math.max(0, (f - W0 - n * STEP) / (STEP - 3)));
  const rest = {x: 440, y: 536};
  const end = W0 + LINES.length * STEP;
  let x = rest.x, y = rest.y, rot = 0;
  if (f < W0) {
    const go = interpolate(f, [82, W0], [0, 1], {...flat, easing: Easing.inOut(Easing.quad)});
    x = rest.x + (LX - rest.x) * go;
    y = rest.y + (LY - rest.y) * go - Math.sin(go * Math.PI) * 60;
    rot = 26 * go;
    // 기사가 도착할 때마다 한 번씩 폴짝
    CLIPS.forEach((c) => { const t = (f - c.at - 20) / 11; if (t > 0 && t < 1 && go === 0) y -= Math.sin(t * Math.PI) * 24; });
  } else if (writing) {
    x = LX + LINES[n] * p; y = LY + n * GAP + Math.sin(f * 2.2) * 3; rot = 26 + Math.sin(f * 1.5) * 4;
  } else {
    const back = interpolate(f, [end, end + 18], [0, 1], {...flat, easing: Easing.inOut(Easing.quad)});
    const sx = LX + LINES[LINES.length - 1], sy = LY + (LINES.length - 1) * GAP;
    x = sx + (rest.x - sx) * back; y = sy + (rest.y - sy) * back - Math.sin(back * Math.PI) * 110; rot = 26 * (1 - back);
  }
  const blink = f % 70 > 66 ? 0.15 : 1;
  const happy = f > end + 16;
  const wave = happy ? interpolate(f, [end + 18, end + 26, end + 34, end + 42], [0, -38, -12, -30], flat) : 0;
  return (
    <g transform={`translate(${x} ${y}) rotate(${rot})`} stroke={INK} strokeWidth="4" strokeLinejoin="round" strokeLinecap="round">
      <path d="M-30 -58 L0 0 L30 -58 Z" fill="#FFE3CF" />
      <path d="M-10 -20 L0 0 L10 -20 Z" fill={INK} />
      <path d="M-30 -58 V-190 H30 V-58 Q15 -70 0 -58 Q-15 -70 -30 -58 Z" fill="#FFDF7E" />
      <rect x="-32" y="-206" width="64" height="18" rx="4" fill="#CDB9F2" />
      <path d="M-28 -206 V-226 Q-28 -242 0 -242 Q28 -242 28 -226 V-206 Z" fill="#FFB6B0" />
      <path d="M-30 -112 q-26 8 -30 30" fill="none" />
      <g transform={`rotate(${wave} 30 -112)`}><path d="M30 -112 q26 8 30 30" fill="none" /></g>
      <g transform={`translate(0 -146) scale(1 ${blink})`} stroke="none" fill={INK}><circle cx="-12" cy="0" r="5" /><circle cx="12" cy="0" r="5" /></g>
      <path d={happy ? "M-9 -130 q9 13 18 0 z" : "M-7 -129 q7 7 14 0"} fill={happy ? "#FF8F88" : "none"} strokeWidth="3.5" />
      <g stroke="none" fill="#FFB6B0"><circle cx="-21" cy="-133" r="5" /><circle cx="21" cy="-133" r="5" /></g>
    </g>
  );
};

const Scene = () => {
  const f = useCurrentFrame();
  const end = W0 + LINES.length * STEP;
  const flag = interpolate(f, [end + 14, end + 30], [0, 1], springy);
  const tag = interpolate(f, [end + 26, end + 48], [0, 1], springy);
  const swing = f > end + 26 ? Math.sin((f - end - 26) / 5) * 14 * Math.max(0, 1 - (f - end - 26) / 34) : 0;
  return (
    <AbsoluteFill>
      <svg viewBox="0 0 960 620" width="100%" height="100%" style={{fontFamily: "Jua, 'Malgun Gothic', sans-serif"}}>
        <circle cx="430" cy="190" r={interpolate(f, [0, 30], [40, 118], soft)} fill="#FFE9A6" />
        <g transform={`translate(${interpolate(f, [0, DURATION], [-30, 40], flat)} 0)`} fill="#fff">
          <path d="M120 170 q4 -36 42 -34 q18 -34 56 -16 q34 -8 38 28 q28 4 22 30 q-4 14 -24 14 h-120 q-26 -2 -14 -22 z" />
        </g>
        <g transform={`translate(${interpolate(f, [0, DURATION], [40, -20], flat)} 0)`} fill="#fff" opacity=".9">
          <path d="M340 84 q4 -24 30 -22 q14 -24 42 -10 q24 -4 26 20 q20 4 14 22 q-4 8 -16 8 h-86 q-18 -2 -10 -18 z" />
        </g>
        <rect x="20" y="536" width="920" height="30" rx="15" fill="#B9A3EA" stroke={INK} strokeWidth="4" />
        <path d="M90 568 v46 M870 568 v46" stroke={INK} strokeWidth="12" strokeLinecap="round" />
        <g transform="rotate(1.5 700 330)">
          <rect x="528" y="112" width="340" height="422" rx="18" fill="#fff" stroke={INK} strokeWidth="4" />
          <path d="M528 180 V130 Q528 112 546 112 H850 Q868 112 868 130 V180 Z" fill="#CFE3FA" stroke={INK} strokeWidth="4" />
          <text x="556" y="158" fontSize="32" fill={INK}>내가 쓰는 도입 글</text>
          <rect x={LX - 8} y={LY + 2 * GAP - 16} width={interpolate(f, [end + 8, end + 20], [0, LINES[2] + 16], soft)} height="32" rx="8" fill="#FFCFC4" />
          {LINES.map((w, i) => (
            <path key={i} d={`M${LX} ${LY + i * GAP} h${Math.max(0.01, interpolate(f, [W0 + i * STEP, W0 + i * STEP + STEP - 3], [0, w], flat))}`}
              stroke={INK} strokeWidth="9" strokeLinecap="round" opacity={f >= W0 + i * STEP ? 0.8 : 0} />
          ))}
        </g>
        <g transform={`translate(838 ${LY + 2 * GAP - 2}) scale(${flag})`}>
          <path d="M-34 -26 H92 a10 10 0 0 1 10 10 V16 a10 10 0 0 1 -10 10 H-34 L-52 0 Z" fill="#FF9C8F" stroke={INK} strokeWidth="4" strokeLinejoin="round" />
          <text x="32" y="9" fontSize="25" textAnchor="middle" fill={INK}>확인 필요</text>
        </g>
        <g transform={`translate(800 ${interpolate(tag, [0, 1], [380, 470])}) rotate(${swing})`} opacity={Math.min(1, tag * 3)}>
          <path d="M0 -14 V-34" stroke={INK} strokeWidth="4" strokeLinecap="round" />
          <path d="M-56 -8 L-40 -20 H50 a10 10 0 0 1 10 10 V28 a10 10 0 0 1 -10 10 H-40 L-56 26 Z" fill="#BCE8D0" stroke={INK} strokeWidth="4" strokeLinejoin="round" />
          <text x="6" y="18" fontSize="25" textAnchor="middle" fill={INK}>출처</text>
        </g>
        {CLIPS.map((c, i) => <Clip key={i} i={i} {...c} />)}
        <Pencil />
      </svg>
    </AbsoluteFill>
  );
};

const App = () => {
  const ref = useRef(null);
  const still = useRef(window.matchMedia("(prefers-reduced-motion: reduce)").matches).current;
  const [state, setState] = useState(still ? "ended" : "playing");
  useEffect(() => {
    const p = ref.current;
    if (!p) return;
    const play = () => setState("playing");
    const pause = () => setState("paused");
    const ended = () => setState("ended");
    p.addEventListener("play", play); p.addEventListener("pause", pause); p.addEventListener("ended", ended);
    return () => { p.removeEventListener("play", play); p.removeEventListener("pause", pause); p.removeEventListener("ended", ended); };
  }, []);
  const click = () => {
    const p = ref.current;
    if (state === "playing") return p.pause();
    if (state === "ended") p.seekTo(0);
    p.play();
  };
  return (
    <>
      <div role="img" aria-label="연필 친구가 기사 조각을 읽고 새 도입 글을 쓴 뒤, 확인 필요 표시와 출처를 붙이는 그림">
        <Player ref={ref} component={Scene} durationInFrames={DURATION} compositionWidth={960} compositionHeight={620} fps={30}
          autoPlay={!still} initialFrame={still ? LAST : 0} moveToBeginningWhenEnded={false} controls={false} initiallyMuted numberOfSharedAudioTags={0}
          acknowledgeRemotionLicense style={{width: "100%"}} />
      </div>
      <button type="button" className="replay" onClick={click}>{state === "playing" ? "멈추기" : state === "paused" ? "이어 보기" : "다시 보기"}</button>
    </>
  );
};
createRoot(document.getElementById("intro")).render(<App />);
