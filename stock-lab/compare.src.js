// 5거래일 3D 비교 그래프 (Apache ECharts + echarts-gl). 묶은 결과가 compare.js다.
// 고친 뒤에는 node build-compare.mjs 로 다시 묶는다.
import * as echarts from "echarts/core";
import {TooltipComponent} from "echarts/components";
import {CanvasRenderer} from "echarts/renderers";
import {Grid3DComponent} from "echarts-gl/components";
import {SurfaceChart, Line3DChart, Scatter3DChart} from "echarts-gl/charts";
echarts.use([TooltipComponent, CanvasRenderer, Grid3DComponent, SurfaceChart, Line3DChart, Scatter3DChart]);

const $ = (id) => document.getElementById(id);
const COLORS = ["#9A7FE0", "#E0702F", "#2E9E6B", "#C65BB5", "#B8921A", "#3A8FD0", "#E0607A", "#7A9A22"];
const BASE = [["005930", "삼성전자"], ["000660", "SK하이닉스"], ["035420", "네이버"]];
const GOLD = "#E3BE6E", CREAM = "#F6ECD2", FONT = '"Nouveau","Malgun Gothic",sans-serif';
const LILY = "path://M50 4C60 22 62 36 55 46C68 34 82 30 97 38C86 52 74 58 60 55C72 64 80 78 76 96C60 88 52 76 50 62C48 76 40 88 24 96C20 78 28 64 40 55C26 58 14 52 3 38C18 30 32 34 45 46C38 36 40 22 50 4Z";
const HOME = {alpha: 17, beta: 24};
const won = (n) => n.toLocaleString("ko-KR"), md = (s) => `${+s.slice(4, 6)}/${+s.slice(6)}`;
const pct = (v) => `${v > 0 ? "+" : ""}${v.toFixed(2)}%`;
const stocks = [];          // {code, name, color, base, pts:[{i, close, move}]}
let axis = null, chart = null, awake = false;

async function load(code) {
  let r, j;
  try { r = await fetch(`/api/daily?code=${encodeURIComponent(code)}`); } catch { throw Error("로컬 서버에 연결할 수 없어요. stock-server.py가 켜져 있는지 확인하세요."); }
  try { j = await r.json(); } catch { throw Error(`로컬 서버 응답을 읽을 수 없어요 (HTTP ${r.status})`); }
  if (!r.ok) throw Error(j.error || `HTTP ${r.status}`);
  return j;
}

function put(code, data, name, base) {
  const dates = axis || data.days.map((d) => d.date);
  const days = data.days.filter((d) => dates.includes(d.date)), last = data.days[data.days.length - 1].date;
  if (days.length < 2) throw Error(`${name || data.name}: 비교할 최근 거래일 시세가 부족해요 (마지막 시세 ${last.slice(0, 4)}-${last.slice(4, 6)}-${last.slice(6)}).`);
  axis = dates;
  const first = days[0].close, color = COLORS.find((c) => !stocks.some((s) => s.color === c));
  stocks.push({code, name: name || data.name, color, base, pts: days.map((d) => ({i: dates.indexOf(d.date), close: d.close, move: (d.close / first - 1) * 100}))});
}

// 점 사이는 단조 곡선으로 잇는다. 실제 값보다 더 솟거나 꺼진 것처럼 보이지 않는다.
function curve(p) {
  const n = p.length, s = [], m = [], out = [];
  for (let i = 0; i < n - 1; i++) s.push((p[i + 1].move - p[i].move) / (p[i + 1].i - p[i].i));
  for (let i = 0; i < n; i++) m.push(i === 0 ? s[0] : i === n - 1 ? s[n - 2] : s[i - 1] * s[i] <= 0 ? 0 : (2 * s[i - 1] * s[i]) / (s[i - 1] + s[i]));
  for (let i = 0; i < n - 1; i++) {
    const h = p[i + 1].i - p[i].i;
    for (let k = 0; k < 14; k++) {
      const t = k / 14, t2 = t * t, t3 = t2 * t;
      out.push([p[i].i + t * h, (2 * t3 - 3 * t2 + 1) * p[i].move + (t3 - 2 * t2 + t) * h * m[i] + (3 * t2 - 2 * t3) * p[i + 1].move + (t3 - t2) * h * m[i + 1]]);
    }
  }
  out.push([p[n - 1].i, p[n - 1].move]);
  return out;
}

function series(s, y) {
  const c = curve(s.pts), first = s.pts[0].i, last = s.pts[s.pts.length - 1], lead = [[first, y, 0]];
  for (const p of s.pts) lead.push([p.i, y, 0], [p.i, y, p.move], [p.i, y, 0]);
  const quiet = {silent: true, tooltip: {show: false}, animation: false};
  return [
    {...quiet, type: "surface", id: s.code + "g", shading: "color", wireframe: {show: false}, dataShape: [2, c.length], itemStyle: {color: s.color, opacity: 0.66},
      data: [...c.map(([x]) => [x, y, 0]), ...c.map(([x, z]) => [x, y, z])]},
    {...quiet, type: "line3D", id: s.code + "l", lineStyle: {color: GOLD, width: 1.5, opacity: 0.75}, data: lead},
    {...quiet, type: "line3D", id: s.code + "c", lineStyle: {color: GOLD, width: 4.5}, data: c.map(([x, z]) => [x, y, z])},
    ...[["p", "circle", 12, s.pts.slice(0, -1)], ["f", LILY, 30, [last]]].map(([k, symbol, symbolSize, pts]) => ({type: "scatter3D", id: s.code + k, symbol, symbolSize, animation: false, itemStyle: {color: s.color, opacity: 1, borderColor: CREAM, borderWidth: 1.5}, emphasis: {itemStyle: {color: CREAM}, label: {show: false}}, label: {show: false},
      data: pts.map((p) => ({value: [p.i, y, p.move], stock: s.code, day: p.i}))})),
  ];
}

const phone = () => $("cmpChart").clientWidth < 560;
const home = () => Math.min(345, 205 * Math.max(1, (1.36 * $("cmpChart").clientHeight) / $("cmpChart").clientWidth)) + Math.max(0, stocks.length - 4) * 16;
let homeWas = 0;   // 직접 확대하지 않았다면 종목 수에 맞춰 기본 거리를 다시 잡는다
function draw() {
  table();
  if (!stocks.length || !chart) return;
  const n = stocks.length, all = stocks.flatMap((s) => s.pts.map((p) => p.move)), lo = Math.min(0, ...all), hi = Math.max(0, ...all);
  const raw = Math.max(hi - lo, 0.5) / 5, e = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 5, 10].map((k) => k * e).find((k) => k >= raw);
  const text = {color: CREAM, fontFamily: FONT, fontSize: phone() ? 13 : 17};
  const ax = {name: "", nameTextStyle: text, axisLabel: {textStyle: text, margin: phone() ? 9 : 12}, axisLine: {lineStyle: {color: GOLD, width: 2}}, axisTick: {show: false}, splitLine: {lineStyle: {color: "rgba(227,190,110,.24)", width: 1}}, axisPointer: {show: false}};
  const cam = chart.getOption()?.grid3D?.[0]?.viewControl;
  chart.setOption({
    tooltip: {backgroundColor: "#F6ECD2", borderColor: GOLD, borderWidth: 2, padding: [10, 16], extraCssText: "border-radius:18px 4px 18px 4px;box-shadow:0 6px 18px rgba(0,0,0,.4)", textStyle: {color: "#12302F", fontSize: 15, fontFamily: '"Memo","Malgun Gothic",sans-serif'}, formatter: tip},
    xAxis3D: {...ax, type: "value", min: -0.5, max: axis.length - 0.5, interval: 0.5, axisLabel: {...ax.axisLabel, formatter: (v) => { const i = Math.round(v); return Math.abs(v - i) < 0.01 && axis[i] ? md(axis[i]) : ""; }}},
    yAxis3D: {...ax, type: "value", min: -1, max: n, interval: 1, axisLabel: {...ax.axisLabel, textStyle: {...text, fontFamily: '"Malgun Gothic",sans-serif', fontWeight: "bold", fontSize: phone() ? 11 : n > 5 ? 13 : 15}, formatter: (v) => stocks[Math.round(v)]?.name || ""}},
    zAxis3D: {...ax, type: "value", min: Math.floor(lo / step + 1e-9) * step, max: Math.ceil(hi / step - 1e-9) * step || step, interval: step, axisLabel: {...ax.axisLabel, formatter: (v) => `${v > 0 ? "+" : ""}${+v.toFixed(2)}%`}},
    grid3D: {boxWidth: 130, boxDepth: 24 * (n + 1), boxHeight: 72, environment: "none", top: 0, bottom: 0, light: {main: {intensity: 1, shadow: false}, ambient: {intensity: 0.6}}, postEffect: {enable: false},
      viewControl: {projection: "perspective", panSensitivity: 0, zoomSensitivity: 1, rotateSensitivity: 1, minDistance: 90, maxDistance: 560, minAlpha: -5, maxAlpha: 89, animationDurationUpdate: 350,
        alpha: cam?.alpha ?? HOME.alpha, beta: cam?.beta ?? HOME.beta, distance: !cam || Math.abs(cam.distance - homeWas) < 1 ? home() : cam.distance, center: [0, -7, 0]}},
    series: stocks.flatMap((s, i) => series(s, i)),
  }, {replaceMerge: ["series"]});
  homeWas = home();
  $("cmpChart").setAttribute("aria-label", `3D 비교 그래프. ${stocks.map((s) => `${s.name} ${pct(s.pts[s.pts.length - 1].move)}`).join(", ")}. 방향키로 돌리고 더하기, 빼기 키로 확대하거나 축소해요. 값은 아래 표에 있어요.`);
}

function tip(p) {
  const s = stocks.find((x) => x.code === p.data?.stock), d = s?.pts.find((x) => x.i === p.data.day);
  if (!d) return "";
  const box = document.createElement("div");
  for (const t of [`${s.name}, ${md(axis[d.i])}`, `종가 ${won(d.close)}원`, `첫날 대비 ${pct(d.move)}`]) { const q = document.createElement("div"); q.textContent = t; box.append(q); }
  return box;
}

function table() {
  const row = (tag, cells) => { const tr = document.createElement("tr"); for (const c of cells) { const td = document.createElement(tag); td.append(c); tr.append(td); } return tr; };
  $("cmpWrap").hidden = !stocks.length;
  if (!stocks.length) return;
  $("cmpHead").replaceChildren(row("th", ["종목", ...axis.map(md), "첫날 대비", ""]));
  $("cmpRows").replaceChildren(...stocks.map((s) => {
    const name = document.createElement("span"), dot = document.createElement("i");
    dot.style.background = s.color; name.append(dot, `${s.name} `, Object.assign(document.createElement("small"), {textContent: s.code}));
    let del = "";
    if (!s.base) { del = Object.assign(document.createElement("button"), {type: "button", textContent: "빼기"}); del.setAttribute("aria-label", `${s.name} 그래프에서 빼기`);
      del.onclick = () => { stocks.splice(stocks.indexOf(s), 1); say(`${s.name}: 그래프에서 뺐어요.`); draw(); $("cmpCode").focus(); }; }
    return row("td", [name, ...axis.map((_, i) => { const p = s.pts.find((x) => x.i === i); return p ? won(p.close) : "없음"; }), pct(s.pts[s.pts.length - 1].move), del]);
  }));
}

const say = (t) => { $("cmpOk").textContent = t; $("cmpErr").textContent = ""; };
const oops = (t) => { $("cmpErr").textContent = t; $("cmpOk").textContent = ""; $("cmpCode").setAttribute("aria-invalid", "true"); };

async function add(e) {
  e.preventDefault();
  const input = $("cmpCode"), code = input.value.trim().toUpperCase(), btn = $("cmpAdd");
  if (btn.disabled) return;
  input.removeAttribute("aria-invalid");
  if (!/^\d[0-9A-Z]{5}$/.test(code)) return oops("종목 코드는 6자리로 입력해 주세요. 예: 카카오 035720");
  const same = stocks.find((s) => s.code === code);
  if (same) return oops(`${same.name}: 이미 그래프에 있어요.`);
  if (stocks.length >= COLORS.length) return oops(`한 번에 ${COLORS.length}종목까지 비교할 수 있어요. 추가한 종목을 하나 빼고 다시 넣어 주세요.`);
  btn.disabled = true; say("시세를 가져오고 있어요.");
  try { put(code, await load(code)); draw(); const s = stocks[stocks.length - 1]; say(`${s.name}: 그래프에 추가했어요.`); input.value = ""; }
  catch (x) { oops(x.message); }
  btn.disabled = false;
}

function camera(change) {
  const v = chart?.getOption()?.grid3D?.[0]?.viewControl;
  if (v) chart.setOption({grid3D: {viewControl: change(v)}});
}
const zoom = (k) => camera((v) => ({alpha: v.alpha, beta: v.beta, distance: Math.max(90, Math.min(560, v.distance * k))}));
const turn = (a, b) => camera((v) => ({alpha: Math.max(-5, Math.min(89, v.alpha + a)), beta: v.beta + b, distance: v.distance}));
const reset = () => camera(() => ({...HOME, distance: home()}));

async function start() {
  const box = $("cmpChart");
  $("cmpForm").addEventListener("submit", add);
  $("cmpIn").onclick = () => zoom(0.8); $("cmpOut").onclick = () => zoom(1.25); $("cmpHome").onclick = reset;
  // 페이지를 내리다가 그래프에 걸리지 않도록, 그래프를 한 번 누른 뒤에만 휠로 확대한다.
  box.addEventListener("wheel", (e) => { if (!awake) e.stopPropagation(); }, {capture: true, passive: true});
  box.addEventListener("pointerdown", () => { awake = true; }); box.addEventListener("pointerleave", () => { awake = false; });
  box.addEventListener("keydown", (e) => {
    const f = {"+": () => zoom(0.8), "=": () => zoom(0.8), "-": () => zoom(1.25), 0: reset, ArrowLeft: () => turn(0, -8), ArrowRight: () => turn(0, 8), ArrowUp: () => turn(6, 0), ArrowDown: () => turn(-6, 0)}[e.key];
    if (f && !e.ctrlKey && !e.metaKey) { e.preventDefault(); f(); }
  });
  await Promise.allSettled([document.fonts.load(`17px ${FONT}`, "가")]);
  if (document.createElement("canvas").getContext("webgl")) {
    chart = echarts.init(box, null, {devicePixelRatio: Math.max(2, window.devicePixelRatio)});
    let t; new ResizeObserver(() => { clearTimeout(t); t = setTimeout(() => { chart.resize(); draw(); }, 100); }).observe(box);
  } else $("cmpNoGl").hidden = false;
  const got = await Promise.allSettled(BASE.map(([c]) => load(c))), bad = [];
  got.forEach((g, i) => { try { if (g.status === "rejected") throw g.reason; put(BASE[i][0], g.value, BASE[i][1], true); } catch (x) { bad.push(`${BASE[i][1]}: ${x.message}`); } });
  if (bad.length) oops(bad.join(" / "));
  $("cmpCode").removeAttribute("aria-invalid");
  draw();
}
if (location.protocol === "file:") $("cmp").hidden = true; else start();
