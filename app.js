const $ = id => document.getElementById(id);
const detail = $("detail");
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

// 외부 데이터는 textContent로만 넣습니다.
function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter(c => c || c === 0));
  return node;
}
const link = (textContent, href, className = "") => el("a", {textContent, href, className, target: "_blank", rel: "noopener"});
const image = (src, alt = "", className = "") => el("img", {loading: "lazy", decoding: "async", alt, className, src});
function poster(f, sizes) {
  const img = image(f.poster, f.title + " 포스터");
  img.srcset = `${f.poster.replace("w500", "w342")} 342w, ${f.poster} 500w`;
  img.sizes = sizes;
  return img;
}
function trophy() {
  const t = document.createElement("template");
  t.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4h10v5a5 5 0 0 1-10 0zM7 6H4v1a4 4 0 0 0 4 4M17 6h3v1a4 4 0 0 1-4 4M12 14v5M8 20h8"/></svg>';
  return t.content.firstChild;
}

const today = new Date().toLocaleDateString("sv-SE");
const released = f => f.kr && f.kr.length === 10 && f.kr <= today;
function dateText(f) {
  if (!f.kr) return "국내 개봉일 미정";
  const [y, m, d] = f.kr.split("-").map(Number);
  const date = `${y}년 ${m}월` + (d ? ` ${d}일` : "");
  return released(f) ? "국내 개봉 " + date : date + " 개봉 예정";
}
const isWinner = f => Boolean(f.also);
const awardText = f => isWinner(f) ? `${f.year} 작품상` : f.audience ? `2026년 한국영화 관객 ${f.rank}위` : "2027년 작품상 예상 후보 (공식 발표 전)";

/* ---------- 오스카 ---------- */
function filmCard(f) {
  const year = isWinner(f) ? f.year.slice(0, 4) : "2027";
  const button = el("button", {type: "button", className: "poster", ariaLabel: f.title + " 상세 보기", onclick: () => open(f)},
    f.poster && poster(f, "(max-width:720px) 46vw, 250px"),
    el("span", {className: "over"}, el("b", {textContent: f.title}), el("i", {textContent: f.story[0]}), el("u", {textContent: "VIEW DETAILS"})));
  const card = el("article", {className: "film reveal" + (isWinner(f) ? " winner" : "")},
    el("p", {className: "year"}, isWinner(f) && trophy(), isWinner(f) ? `${year} 수상` : `${year} 예상`),
    button,
    el("h5", {textContent: f.title}),
    f.english !== f.title && el("p", {className: "en", textContent: f.english}),
    el("p", {className: "by", textContent: f.directors.join(", ")}),
    el("p", {className: "date", textContent: dateText(f)}),
    isWinner(f) && el("p", {className: "won", textContent: "함께 받은 상: " + f.also}),
    el("p", {className: "intro", textContent: f.story[0]}));
  card.dataset.year = year;
  return card;
}

function filters() {
  const options = [["all", "전체"], ["2023", "2023"], ["2024", "2024"], ["2025", "2025"], ["2026", "2026"], ["2027", "2027 예상 후보"]];
  const buttons = options.map(([value, textContent]) => el("button", {type: "button", textContent, value}));
  const apply = value => {
    buttons.forEach(b => b.setAttribute("aria-pressed", b.value === value));
    document.querySelectorAll("#oscars .film").forEach(c => { c.hidden = value !== "all" && c.dataset.year !== value; c.classList.add("in"); });
    $("winnersGroup").hidden = value === "2027";
    $("nomineesGroup").hidden = value !== "all" && value !== "2027";
  };
  buttons.forEach(b => b.onclick = () => apply(b.value));
  $("filters").append(...buttons);
  buttons[0].setAttribute("aria-pressed", true);
}

/* ---------- 한국영화 ---------- */
function rankRow(f) {
  const places = (f.locations || []).map(p => p.name).join(", ");
  const fact = (term, text) => text ? [el("dt", {textContent: term}), el("dd", {textContent: text})] : [];
  return el("li", {className: "rank-row reveal"},
    el("div", {className: "rank-art"},
      el("span", {className: "num", textContent: String(f.rank).padStart(2, "0"), ariaHidden: true}),
      el("button", {type: "button", className: "poster", ariaLabel: f.title + " 상세 보기", onclick: () => open(f)},
        f.poster && poster(f, "(max-width:720px) 70vw, 320px"),
        el("span", {className: "over"}, el("b", {textContent: f.title}), el("i", {textContent: f.story[0]}), el("u", {textContent: "VIEW DETAILS"})))),
    el("div", {className: "rank-text"},
      el("h3", {textContent: f.title}),
      f.english !== f.title && el("p", {className: "en", textContent: f.english}),
      el("p", {className: "audience"}, f.audience.toLocaleString("ko-KR") + "명", el("small", {textContent: "2026년 누적 관객"})),
      el("dl", {className: "facts"},
        ...fact("감독", f.directors.join(", ")),
        ...fact("출연", f.cast.slice(0, 4).map(c => c.name).join(", ")),
        ...fact("선택 이유", (f.why || []).join(" / ")),
        ...fact("촬영지", places)),
      el("button", {type: "button", className: "btn", textContent: "상세보기", onclick: () => open(f)})));
}

/* ---------- 음악, 촬영지 ---------- */
const youtube = f => "https://www.youtube.com/results?search_query=" + encodeURIComponent(`${f.original || f.title} ${f.theme.title}`);
const musicLink = f => f.album ? link("Apple Music에서 듣기", f.album.url) : link("YouTube에서 검색 (공식 링크 미확인)", youtube(f));

function record(f) {
  return el("article", {className: "record reveal"},
    el("div", {className: "sleeve"},
      el("span", {className: "disc", ariaHidden: true}),
      f.album ? image(f.album.art, f.album.name + " 앨범 표지", "cover")
        : el("div", {className: "cover"}, f.theme.title, el("small", {textContent: "앨범 표지 미확인"}))),
    el("h3", {textContent: f.title}),
    el("p", {className: "song", textContent: f.theme.title}),
    el("p", {textContent: "음악 " + f.composer}),
    musicLink(f));
}

const mapLink = p => link("지도 보기", "https://map.naver.com/p/search/" + encodeURIComponent(p.query));
function placeCard({p, film}, i) {
  const figure = el("figure", {},
    p.photo ? image(p.photo.file, p.name) : el("span", {textContent: p.name}),
    p.photo && el("figcaption", {}, link(`사진 ${p.photo.author}, ${p.photo.license}, Wikimedia Commons`, p.photo.page)));
  return el("article", {className: "place reveal" + (i % 5 === 0 ? " wide" : "")},
    figure,
    el("p", {className: "film-name", textContent: film.title}),
    el("h3", {textContent: p.name}),
    el("p", {textContent: p.desc}),
    mapLink(p));
}

/* ---------- 상세 화면 ---------- */
const SITES = {
  "Netflix": t => "https://www.netflix.com/search?q=" + t,
  "TVING": t => "https://www.tving.com/search?keyword=" + t,
  "웨이브": t => "https://www.wavve.com/search?searchWord=" + t,
  "왓챠": t => "https://watcha.com/search?query=" + t,
  "쿠팡플레이": () => "https://www.coupangplay.com/",
  "Apple TV": () => "https://tv.apple.com/kr"
};
const THEATERS = {"CGV": "https://cgv.co.kr/", "롯데시네마": "https://www.lottecinema.co.kr/", "메가박스": "https://www.megabox.co.kr/"};
const part = (title, ...body) => el("section", {className: "part"}, el("h3", {textContent: title}), el("div", {}, ...body));
const face = person => person.photo ? image(person.photo, person.name) : el("div", {className: "noface"});

function watchPart(f) {
  const links = released(f) ? [
    ...(f.watch || []).map(n => SITES[n] && link(n, SITES[n](encodeURIComponent(f.title)), "btn small")),
    ...(f.theater ? Object.entries(THEATERS).map(([n, u]) => link(n + " 예매", u, "btn small")) : [])
  ] : [];
  const note = f.watchNote || (f.theater ? "극장 상영작입니다. 상영관과 시간은 극장마다 다릅니다." : "");
  return part(released(f) ? "보러 가기" : "개봉 안내",
    el("p", {textContent: dateText(f)}),
    note && el("p", {className: "muted", textContent: note}),
    el("p", {className: "links"}, ...links));
}

// 스틸컷을 먼저 보여주고, 누르면 공식 예고편을 재생합니다.
let player = null;
function media(f) {
  const t = f.trailer;
  const box = el("div", {className: "stillbox"}, (f.backdrop || f.poster) && el("img", {alt: f.title + " 스틸컷", src: f.backdrop || f.poster}));
  if (!t) return [box];
  const original = link("YouTube 원본 보기", "https://www.youtube.com/watch?v=" + t.key);
  const note = el("span", {ariaLive: "polite", textContent: t.blocked ? "여기서는 재생이 제한된 영상입니다. " : `${t.name} (${t.channel}) `});
  if (!t.blocked) box.append(el("button", {type: "button", className: "btn play", textContent: "▶ 예고편 재생", onclick: () => {
    const frame = el("iframe", {title: f.title + " 예고편", allowFullscreen: true,
      allow: "autoplay; encrypted-media; picture-in-picture; fullscreen", referrerPolicy: "strict-origin-when-cross-origin",
      src: `https://www.youtube-nocookie.com/embed/${t.key}?autoplay=1&playsinline=1&rel=0&enablejsapi=1`});
    // 재생 오류를 전달받으려면 플레이어에 듣겠다고 알려야 합니다.
    frame.onload = () => [{event: "listening"}, {event: "command", func: "addEventListener", args: ["onError"]}]
      .forEach(m => frame.contentWindow.postMessage(JSON.stringify(m), "https://www.youtube-nocookie.com"));
    player = {frame, fail: () => { note.textContent = "여기서는 재생이 제한된 영상입니다. "; }};
    box.classList.add("playing");
    box.replaceChildren(frame);
  }}));
  return [box, el("p", {className: "source"}, note, original)];
}
addEventListener("message", e => {
  if (!player || e.source !== player.frame.contentWindow) return;
  try { if (JSON.parse(e.data).event === "onError") player.fail(); } catch {}
});

const regions = new Intl.DisplayNames(["ko"], {type: "region"});
const languages = new Intl.DisplayNames(["ko"], {type: "language"});
let savedScroll = 0;

function open(f) {
  const cast = f.cast.map(c => el("li", {}, face(c), c.name, el("small", {textContent: c.role})));
  const directors = f.people.map(p => el("div", {className: "director"}, face(p),
    el("div", {}, el("b", {textContent: p.name}), p.bio && el("p", {textContent: p.bio}),
      p.works.length && el("p", {textContent: "연출작: " + p.works.join(", ")}))));
  const trait = (term, text) => text ? [el("dt", {textContent: term}), el("dd", {textContent: text})] : [];
  const why = Array.isArray(f.why)
    ? f.why.length && part("관객이 선택한 이유", el("ul", {}, ...f.why.map(t => el("li", {textContent: t}))))
    : f.why && part("후보로 거론되는 이유", el("p", {textContent: f.why}));
  const article = el("article", {className: "article"},
    el("header", {className: "a-head"},
      f.poster ? el("img", {alt: f.title + " 포스터", src: f.poster}) : el("span"),
      el("div", {},
        el("h2", {id: "dTitle", textContent: f.title}),
        el("p", {className: "en", textContent: f.english}),
        el("p", {textContent: [(f.release || "").slice(0, 4), f.genres.join(", "), f.runtime && f.runtime + "분"].filter(Boolean).join("  |  ")}),
        el("p", {className: "award", textContent: awardText(f)}),
        f.audience && el("p", {textContent: `2026년 관객 ${f.audience.toLocaleString("ko-KR")}명`}))),
    part("줄거리", el("div", {className: "story"}, ...f.story.map(s => el("p", {textContent: s})))),
    part("감독", ...(directors.length ? directors : [el("p", {textContent: "확인 안 됨"})])),
    part("출연", el("ul", {className: "people"}, ...cast)),
    isWinner(f) && part("수상 기록", el("p", {textContent: `${f.year} 작품상을 비롯해 ${f.also}을 받았습니다.`}),
      el("p", {className: "muted", textContent: "아카데미는 작품별 선정 이유를 따로 발표하지 않습니다."})),
    why,
    part("영화 정보", el("dl", {className: "traits"},
      ...trait("원제", f.original),
      ...trait("장르", f.genres.join(", ")),
      ...trait("제작 국가", (f.countries || []).map(c => regions.of(c)).join(", ")),
      ...trait("원어", f.language && languages.of(f.language)))),
    watchPart(f),
    part("음악",
      f.theme ? el("p", {}, el("b", {textContent: f.theme.title}), ` (${f.theme.artist}, ${f.theme.kind})`) : el("p", {className: "muted", textContent: "확인된 주제곡이 없습니다."}),
      el("p", {textContent: "음악감독: " + f.composer}),
      f.album && el("p", {className: "muted", textContent: "앨범: " + f.album.name}),
      f.theme && el("p", {className: "links"}, musicLink(f))),
    f.locations?.length && part("촬영지", ...f.locations.map(p => el("div", {className: "spot"},
      el("b", {textContent: p.name}), el("p", {textContent: p.desc}), mapLink(p)))));
  savedScroll = scrollY;
  detail.replaceChildren(el("button", {type: "button", className: "btn small close", textContent: "닫기", onclick: () => detail.close()}), ...media(f), article);
  document.body.classList.add("locked");
  detail.showModal();
  detail.scrollTop = 0;
}
detail.addEventListener("click", e => { if (e.target === detail) detail.close(); });
detail.addEventListener("close", () => {
  // 영상은 창을 닫아도 소리가 남으므로 내용을 비웁니다.
  detail.replaceChildren();
  player = null;
  document.body.classList.remove("locked");
  scrollTo({top: savedScroll, behavior: "instant"});
});

/* ---------- 검색 ---------- */
const films = new Map();
function find() {
  const q = $("q").value.trim().toLowerCase();
  const hits = [...films.values()].filter(f => !q || [f.title, f.original, f.english, ...f.directors, ...f.cast.map(c => c.name)]
    .join(" ").toLowerCase().includes(q));
  $("results").replaceChildren(...(hits.length ? hits.map(f => el("li", {},
    el("button", {type: "button", onclick: () => { $("search").close(); open(f); }}, f.title, el("small", {textContent: f.directors.join(", ")})))) :
    [el("li", {className: "empty", textContent: "찾는 영화가 없습니다. 다른 제목이나 감독 이름으로 검색해 보세요."})]));
}
$("searchBtn").onclick = () => { find(); $("search").showModal(); $("q").focus(); };
$("q").oninput = find;

/* ---------- 메뉴, 등장 효과 ---------- */
const header = $("top"), menu = $("menu"), menuBtn = $("menuBtn");
const onScroll = () => header.classList.toggle("solid", scrollY > 40 || menu.classList.contains("open"));
addEventListener("scroll", onScroll, {passive: true});
onScroll();
function setMenu(on) { menu.classList.toggle("open", on); menuBtn.setAttribute("aria-expanded", on); onScroll(); }
menuBtn.onclick = () => setMenu(!menu.classList.contains("open"));
menu.addEventListener("click", () => setMenu(false));
addEventListener("keydown", e => { if (e.key === "Escape") setMenu(false); });

const spy = new IntersectionObserver(entries => entries.forEach(e => {
  if (e.isIntersecting) menu.querySelectorAll("a").forEach(a =>
    a.toggleAttribute("aria-current", a.getAttribute("href") === "#" + e.target.id));
}), {rootMargin: "-45% 0px -54% 0px"});
document.querySelectorAll("main>section").forEach(s => spy.observe(s));

const appear = new IntersectionObserver(entries => entries.forEach(e => {
  if (e.isIntersecting) { e.target.classList.add("in"); appear.unobserve(e.target); }
}), {rootMargin: "0px 0px -8% 0px"});
function watchReveal() {
  if (still) return;
  document.querySelectorAll(".reveal:not(.js-reveal)").forEach(n => { n.classList.add("js-reveal"); appear.observe(n); });
}

/* ---------- 데이터 ---------- */
async function load(url) {
  const res = await fetch(url);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error);
  return data;
}
const fail = (box, e) => box.replaceChildren(el("p", {className: "muted", textContent: e.message + " 새로고침하면 다시 시도합니다."}));

function hero(f) {
  const img = $("heroImg");
  img.onload = () => img.classList.add("ready");
  img.src = f.backdrop;
  img.alt = f.title + " 스틸컷";
  $("heroCredit").textContent = `Still: ${f.english} / TMDB`;
}

filters();
watchReveal();
const oscars = load("data/tmdb.json").then(d => {
  $("winners").append(...d.winners.map(filmCard));
  $("contenders").append(...d.contenders.filter(released).map(filmCard));
  $("upcoming").append(...d.contenders.filter(f => !released(f)).map(filmCard));
  const first = d.contenders.find(f => f.id === 1368337) || d.winners[0];
  hero(first);
  watchReveal();
  return d;
}).catch(e => { fail($("winners"), e); return {winners: [], contenders: []}; });

const korean = load("data/kofic.json").then(d => {
  $("korean").append(...d.films.map(rankRow));
  $("until").textContent = `집계 기준일 ${d.until.replace(/(\d{4})(\d\d)(\d\d)/, "$1년 $2월 $3일")}. KOFIC 주간 박스오피스(한국영화 상위 10위)를 더한 값입니다.`;
  $("places").append(...d.films.flatMap(film => (film.locations || []).map(p => ({p, film}))).map(placeCard));
  watchReveal();
  return d.films;
}).catch(e => { $("until").textContent = ""; fail($("korean"), e); return []; });

// 검색과 음반 진열은 두 목록이 모두 온 뒤에 만듭니다.
Promise.all([oscars, korean]).then(([d, k]) => {
  const all = [...d.winners, ...k, ...d.contenders];
  all.forEach(f => films.set(f.tmdbId, f));
  $("records").append(...all.filter(f => f.theme).map(record));
  watchReveal();
  // 주소에 #섹션이 있으면 내용이 채워진 뒤 다시 맞춥니다.
  if (location.hash) document.querySelector(location.hash)?.scrollIntoView({behavior: "instant"});
});
