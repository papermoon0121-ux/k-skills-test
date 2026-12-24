"""영화 추천 사이트 로컬 서버. 표준 라이브러리만 사용합니다.

API 키는 .env 에서 읽고 브라우저로는 절대 보내지 않습니다.
"""
import datetime as dt
import html
import http.cookiejar
import json
import re
import sys
import time
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).parent
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
KOBIS = "http://www.kobis.or.kr/kobisopenapi/webservice/rest/boxoffice/searchWeeklyBoxOfficeList.json"


def load_env():
    env = {}
    for line in (ROOT / ".env").read_text(encoding="utf-8-sig").splitlines():
        if "=" in line and not line.lstrip().startswith("#"):
            key, value = line.split("=", 1)
            env[key.strip()] = value.strip().strip("\"'")
    missing = [k for k in ("TMDB_API_KEY", "KOBIS_API_KEY") if not env.get(k)]
    if missing:
        sys.exit(f".env 에 {', '.join(missing)} 가 없습니다.")
    return env


ENV = load_env()


def get_json(url, params):
    with urllib.request.urlopen(f"{url}?{urllib.parse.urlencode(params)}", timeout=20) as res:
        return json.load(res)


def tmdb_movie(movie_id):
    return get_json(
        f"https://api.themoviedb.org/3/movie/{movie_id}",
        {"api_key": ENV["TMDB_API_KEY"], "language": "ko-KR", "append_to_response": "credits,watch/providers,videos,translations",
         "include_video_language": "ko,en"},
    )


def find_trailer(videos, title):
    """TMDB에 공식으로 등록된 YouTube 예고편을 고릅니다. 한국어가 없으면 영어입니다."""
    def order(v):
        name = v["name"].lower()
        # [다른 제목] 이 붙은 재개봉·특별판 영상은 본 예고편보다 뒤에 둡니다.
        other = name.startswith("[") and title.lower().replace(" ", "") not in name.replace(" ", "")
        return (v["iso_639_1"] != "ko",
                v["type"] != "Trailer",
                other,
                # 리뷰·리액션·초 단위 홍보 영상과 연령 제한 판은 뒤로 미룹니다.
                any(w in name for w in ("리뷰", "review", "리액션", "30초", "15초", "관람불가", "redband")),
                not any(w in name for w in ("메인", "공식", "official trailer")))

    found = [v for v in videos if v["site"] == "YouTube" and v["official"]
             and v["type"] in ("Trailer", "Teaser") and v["iso_639_1"] in ("ko", "en")]
    found.sort(key=lambda v: v["published_at"], reverse=True)
    found.sort(key=order)
    for v in found[:6]:
        # 삭제됐거나 외부 재생이 막힌 영상은 oEmbed 조회가 실패하므로 다음 영상을 씁니다.
        try:
            info = get_json("https://www.youtube.com/oembed",
                            {"format": "json", "url": "https://www.youtube.com/watch?v=" + v["key"]})
        except OSError:
            continue
        return {"key": v["key"], "name": v["name"], "channel": info["author_name"]}
    # 모두 실패하면 첫 영상의 원본 링크라도 보여줍니다.
    return {"key": found[0]["key"], "name": found[0]["name"], "channel": "", "blocked": True} if found else None


def director(member):
    """감독 사진과 한국어 소개. TMDB에 없으면 비워 둡니다."""
    person = {}
    try:
        person = get_json(f"https://api.themoviedb.org/3/person/{member['id']}",
                          {"api_key": ENV["TMDB_API_KEY"], "language": "ko-KR", "append_to_response": "movie_credits"})
    except OSError:
        pass
    bio = person.get("biography", "")
    # 소개 글이 없어도 보여줄 수 있게, 평가 참여가 많은 연출작을 함께 보냅니다.
    directed = [m for m in person.get("movie_credits", {}).get("crew", []) if m.get("job") == "Director"]
    directed.sort(key=lambda m: -m.get("vote_count", 0))
    works = [f"{m['title']} ({m['release_date'][:4]})" for m in directed if m.get("release_date")][:4]
    sentences = re.split(r"(?<=다\.)\s+", " ".join(bio.split()))
    return {"name": member["name"], "photo": profile(member), "bio": " ".join(sentences[:2])[:260], "works": works}


def profile(member):
    path = member.get("profile_path")
    return "https://image.tmdb.org/t/p/w185" + path if path else ""


def english_title(d):
    if d.get("original_language") == "en":
        return d["original_title"]
    for t in d.get("translations", {}).get("translations", []):
        if t["iso_639_1"] == "en" and t["data"].get("title"):
            return t["data"]["title"]
    return d["original_title"]


def card(film, movie_id):
    """큐레이션 데이터에 TMDB의 포스터·감독·배우를 합칩니다."""
    d = tmdb_movie(movie_id)
    credits = d.get("credits", {})
    image = "https://image.tmdb.org/t/p/"
    # TMDB(JustWatch)의 국내 구독 서비스를 정리해 둔 시청처에 더합니다.
    names = {"Netflix": "Netflix", "wavve": "웨이브", "Watcha": "왓챠", "TVING": "TVING",
             "Coupang Play": "쿠팡플레이"}
    providers = d.get("watch/providers", {}).get("results", {}).get("KR", {}).get("flatrate", [])
    live = [names[p["provider_name"]] for p in providers if p["provider_name"] in names]
    return {
        **film,
        "title": d["title"],
        "watch": list(dict.fromkeys(film.get("watch", []) + live)),
        "original": d["original_title"],
        "release": d.get("release_date", ""),
        "runtime": d.get("runtime") or 0,
        "poster": image + "w500" + d["poster_path"] if d.get("poster_path") else "",
        "backdrop": image + "w1280" + d["backdrop_path"] if d.get("backdrop_path") else "",
        "directors": [c["name"] for c in credits.get("crew", []) if c["job"] == "Director"],
        "cast": [{"name": c["name"], "role": c.get("character", ""), "photo": profile(c)}
                 for c in credits.get("cast", [])[:6]],
        "people": [director(c) for c in credits.get("crew", []) if c["job"] == "Director"],
        "english": english_title(d),
        "genres": [g["name"] for g in d.get("genres", [])],
        "countries": [c["iso_3166_1"] for c in d.get("production_countries", [])],
        "language": d.get("original_language", ""),
        "tmdbId": movie_id,
        "story": film.get("story") or [d.get("overview") or "등록된 줄거리가 없습니다."],
        "trailer": find_trailer(d.get("videos", {}).get("results", []), d["title"]),
    }


def korean_top5():
    """2026년 주간 박스오피스(한국영화)를 모두 받아 관객수 상위 5편을 구합니다."""
    day = dt.date(2026, 1, 4)
    last = min(dt.date.today() - dt.timedelta(days=dt.date.today().weekday() + 1), dt.date(2026, 12, 27))
    days = []
    while day <= last:
        days.append(day)
        day += dt.timedelta(days=7)

    def week(d):
        data = get_json(KOBIS, {"key": ENV["KOBIS_API_KEY"], "targetDt": f"{d:%Y%m%d}",
                                "weekGb": "0", "repNationCd": "K"})
        if "faultInfo" in data:
            raise RuntimeError("KOBIS: " + data["faultInfo"]["message"])
        return data["boxOfficeResult"]

    films = {}
    with ThreadPoolExecutor(6) as pool:
        results = list(pool.map(week, days))
    for result in results:
        for m in result["weeklyBoxOfficeList"]:
            f = films.setdefault(m["movieCd"], {"name": m["movieNm"], "open": m["openDt"], "acc": 0, "weekly": 0})
            f["acc"] = max(f["acc"], int(m["audiAcc"]))
            f["weekly"] += int(m["audiCnt"])
    for f in films.values():
        # 2026년 개봉작은 누적 관객, 그 이전 개봉작은 2026년 주간 합계를 씁니다.
        f["audience"] = f["acc"] if f["open"] >= "2025-12-31" else f["weekly"]
    top = sorted(films.values(), key=lambda f: -f["audience"])[:5]
    return top, results[-1]["showRange"].split("~")[1]


def find_tmdb_id(name, open_date):
    found = get_json("https://api.themoviedb.org/3/search/movie",
                     {"api_key": ENV["TMDB_API_KEY"], "language": "ko-KR", "query": name})["results"]
    same_year = [m for m in found if m.get("release_date", "")[:4] == open_date[:4]]
    return (same_year or found or [{"id": None}])[0]["id"]


def korean_section(curated):
    top, until = korean_top5()
    by_name = {f["kobis"]: f for f in curated}
    cards = []
    for rank, row in enumerate(top, 1):
        film = by_name.get(row["name"])
        movie_id = film["id"] if film else find_tmdb_id(row["name"], row["open"])
        film = film or {"kr": row["open"], "story": None, "why": [], "composer": "확인 안 됨",
                        "theme": None}
        base = card(film, movie_id) if movie_id else {
            **film, "title": row["name"], "original": row["name"], "release": row["open"], "runtime": 0,
            "poster": "", "backdrop": "", "kr": row["open"], "directors": [], "cast": [], "people": [], "genres": [], "countries": [], "english": row["name"], "story": ["등록된 줄거리가 없습니다."]}
        cards.append({**base, "rank": rank, "audience": row["audience"]})
    return cards, until


BOOKING = "https://www.kobis.or.kr/kobis/business/stat/boxs/findRealTicketList.do"
VENDOR = {"/vendor/echarts.min.js": "node_modules/echarts/dist/echarts.min.js",
          "/vendor/echarts-gl.min.js": "node_modules/echarts-gl/dist/echarts-gl.min.js"}
# 화면에 필요한 파일만 하나씩 허용합니다.
STATIC = {"/styles.css": "text/css; charset=utf-8", "/app.js": "text/javascript; charset=utf-8",
          **{f"/images/{n}.jpg": "image/jpeg" for n in ("saejae", "cheong2", "ssang", "dochung")}}
booking_cache = {"at": 0, "data": None}


def booking_top10():
    """예매율은 Open API에 없어 KOBIS 공개 페이지의 표를 읽습니다. 5분 동안 보관합니다."""
    if time.time() - booking_cache["at"] < 300:
        return booking_cache["data"]
    opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))

    def read(body=None):
        with opener.open(BOOKING, data=body, timeout=30) as res:
            return res.read().decode("utf-8")

    # 검색 요청에는 첫 화면에서 받은 쿠키와 CSRF 토큰이 필요합니다.
    token = re.search(r'name="CSRFToken" value="([^"]+)"', read()).group(1)
    page = read(urllib.parse.urlencode(
        {"CSRFToken": token, "dmlMode": "search", "allMovieYn": "Y", "loadEnd": "0"}).encode())
    films = []
    for row in re.findall(r"<tr[^>]*>(.*?)</tr>", page.split("<tbody", 1)[1].split("</tbody>", 1)[0], re.S):
        cells = [html.unescape(re.sub(r"<[^>]+>", "", c)).strip() for c in re.findall(r"<td[^>]*>(.*?)</td>", row, re.S)]
        if len(cells) == 8 and cells[3].endswith("%"):
            # 재개봉작은 날짜가 여러 개라 마지막에 적힌 최초 개봉일만 씁니다.
            dates = re.findall(r"\d{4}-\d\d-\d\d", cells[2])
            opened = (dates[-1] + (" (재개봉)" if len(dates) > 1 else "")) if dates else ""
            films.append({"title": cells[1], "open": opened, "rate": float(cells[3][:-1]),
                          "audience": int(cells[6].replace(",", "") or 0)})
    if not films:
        raise RuntimeError("예매율 표를 읽지 못했습니다.")
    films.sort(key=lambda f: (-f["rate"], -f["audience"]))
    shown = re.search(r"조회일시 : ([0-9/]+ [0-9:]+)", page)
    booking_cache.update(at=time.time(), data={"films": films[:10], "time": shown.group(1) if shown else ""})
    return booking_cache["data"]


CACHE = {}


def payload(section):
    """섹션별로 따로 불러오고, 성공한 결과만 서버가 켜져 있는 동안 보관합니다."""
    if section not in CACHE:
        data = json.loads((ROOT / "films.json").read_text(encoding="utf-8"))
        if section == "tmdb":
            with ThreadPoolExecutor(6) as pool:
                CACHE[section] = {key: list(pool.map(lambda f: card(f, f["id"]), data[key]))
                                  for key in ("winners", "contenders")}
        else:
            films, until = korean_section(data["korean"])
            CACHE[section] = {"films": films, "until": until}
    return CACHE[section]


class Handler(BaseHTTPRequestHandler):
    def send(self, status, content_type, body):
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        # 정해진 경로만 응답합니다. 폴더의 다른 파일(.env 등)은 노출되지 않습니다.
        path = self.path.split("?")[0]
        if path in ("/", "/index.html"):
            self.send(200, "text/html; charset=utf-8", (ROOT / "index.html").read_bytes())
        elif path == "/chart":
            self.send(200, "text/html; charset=utf-8", (ROOT / "chart.html").read_bytes())
        elif path in STATIC:
            self.send(200, STATIC[path], (ROOT / path.lstrip("/")).read_bytes())
        elif path in VENDOR:
            self.send(200, "text/javascript; charset=utf-8", (ROOT / VENDOR[path]).read_bytes())
        elif path in ("/api/tmdb", "/api/kofic", "/api/booking"):
            try:
                status, result = 200, booking_top10() if path == "/api/booking" else payload(path.rsplit("/", 1)[1])
            except Exception as e:
                # 예외 메시지에 키가 든 URL이 섞일 수 있어 종류만 기록합니다.
                print("데이터를 불러오지 못했습니다:", type(e).__name__)
                status, result = 502, {"error": "영화 데이터를 불러오지 못했습니다. 인터넷 연결과 .env 의 키를 확인하세요."}
            self.send(status, "application/json; charset=utf-8", json.dumps(result, ensure_ascii=False).encode())
        else:
            self.send(404, "text/plain; charset=utf-8", b"Not found")


if __name__ == "__main__":
    print(f"http://localhost:{PORT} 에서 여세요. 끄려면 Ctrl+C")
    ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
