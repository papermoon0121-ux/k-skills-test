# -*- coding: utf-8 -*-
"""관심 종목 화면용 로컬 서버 (127.0.0.1 전용).

실행: python stock-server.py   →  http://127.0.0.1:8770/
인증키: 환경변수 DATA_GO_KR_KEY, 없으면 시작할 때 물어본다. 키는 메모리에만 두고
파일·로그·화면 어디에도 남기지 않는다.
유튜브 영상: 환경변수 YOUTUBE_API_KEY (YouTube Data API v3). 없으면 영상 구역에 오류가 표시된다.
현재 위치 날씨: 이 폴더 .env 파일의 OPENWEATHER_API_KEY=키. 고치면 다시 켜지 않아도 적용된다. 좌표는 소수 둘째 자리(약 1km)까지만 쓰고 저장하지 않는다.
"""
import getpass
import hashlib
import html
import http.client
import ipaddress
import json
import os
import re
import socket
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

PORT = 8770
HERE = Path(__file__).parent
PAGE = HERE / "index.html"
ASSETS = {"/compare.js": "text/javascript; charset=utf-8", "/nouveau.woff2": "font/woff2"}
STOCKS = {"005930": "삼성전자", "000660": "SK하이닉스", "035420": "NAVER"}
DAILY = "https://apis.data.go.kr/1160100/GetStockSecuritiesInfoService_V3/getStockPriceInfo_V3"
QUOTE = "https://polling.finance.naver.com/api/realtime/domestic/stock/"
MINUTE = "https://api.stock.naver.com/chart/domestic/item/"
CODE = re.compile(r"[0-9][0-9A-Z]{5}")   # 우선주 등은 영문이 섞인다 (예: 00104K)
TTL = {"daily": 600, "live": 5, "news": 300, "videos": 1800, "world": 300, "weather": 540}

# 뉴스: k-skill naver-news-search 지침의 프록시. (검색어, 제목에 있어야 할 이름)
NEWS = os.environ.get("KSKILL_PROXY_BASE_URL", "https://k-skill-proxy.nomadamas.org").rstrip("/") + "/v1/naver-news/search"
NEWS_Q = {"005930": ("삼성전자", ("삼성전자",)), "000660": ("SK하이닉스", ("하이닉스",)),
          "035420": ("네이버", ("네이버", "NAVER"))}
YOUTUBE = "https://www.googleapis.com/youtube/v3/"
# (검색어, 제목이나 채널 이름에 있어야 할 이름)
VIDEO_Q = {"005930": ('삼성전자|"Samsung Electronics"', ("삼성전자", "samsung electronics")),
           "000660": ('SK하이닉스|"SK hynix"', ("하이닉스", "hynix")),
           "035420": ("네이버|NAVER", ("네이버", "naver"))}
# yfinance로 가져오는 시세 (Yahoo Finance, 비공식 라이브러리)
WORLD = {"samsung": "005930.KS", "nvidia": "NVDA", "apple": "AAPL", "tesla": "TSLA",
         "gold": "GC=F", "oil": "CL=F", "usdkrw": "KRW=X", "bitcoin": "BTC-USD"}
KST = timezone(timedelta(hours=9))

KEY = ""
YT_KEY = ""
_yt_wait = 0.0          # 하루 할당량을 다 쓰면 잠시 부르지 않는다
_articles = {}          # 뉴스에서 받은 기사 주소만 썸네일을 찾는다 (메모리에만 둔다)
_news_wait = 0.0        # 호출 제한에 걸리면 이 시각까지 다시 부르지 않는다
_cache, _locks, _guard = {}, {}, threading.Lock()


class Upstream(Exception):
    """사용자에게 그대로 보여 줄 수 있는 조회 오류 (키를 포함하지 않는다)."""


class NotFound(Upstream):
    """조회는 됐지만 해당 종목이 없음."""


def get_json(url, who):
    try:
        with urllib.request.urlopen(
            urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"}), timeout=12
        ) as r:
            raw = r.read()
    except urllib.error.HTTPError as e:
        raise Upstream(f"{who} HTTP {e.code} 오류") from None
    except (urllib.error.URLError, TimeoutError, OSError) as e:
        raise Upstream(f"{who} 연결 실패 ({type(getattr(e, 'reason', e)).__name__})") from None
    try:
        return json.loads(raw)
    except ValueError:
        raise Upstream(f"{who} 응답이 JSON이 아닙니다") from None


def daily(code):
    who = "금융위원회 주식시세 API"
    if not KEY:
        raise Upstream("인증키가 없습니다. 서버를 다시 켜고 공공데이터포털 인증키를 입력하세요")
    q = urllib.parse.urlencode(
        {"serviceKey": KEY, "numOfRows": 5, "pageNo": 1, "resultType": "json", "srtnCd": code})
    try:
        res = get_json(f"{DAILY}?{q}", who)["response"]
        head = res["header"]
        if head["resultCode"] != "00":
            raise Upstream(f"{who} 오류 {head['resultCode']}: {head['resultMsg']}")
        items = res["body"]["items"]
        rows = items.get("item", []) if isinstance(items, dict) else []
        rows = [rows] if isinstance(rows, dict) else rows
        out = [{"date": r["basDt"], "open": int(r["mkp"]), "high": int(r["hipr"]),
                "low": int(r["lopr"]), "close": int(r["clpr"]), "change": int(r["vs"]),
                "rate": float(r["fltRt"]), "volume": int(r["trqu"])}
               for r in rows if r["srtnCd"] == code]
        name = next((r["itmsNm"] for r in rows if r["srtnCd"] == code), "")
    except (KeyError, TypeError, ValueError):
        raise Upstream(f"{who} 응답 형식이 예상과 다릅니다") from None
    if not out:
        raise NotFound(f"종목 코드 {code}의 시세를 찾을 수 없어요. 코드를 확인해 주세요 (ETF·ETN은 이 API에서 제공하지 않아요)")
    return {"name": name, "days": sorted(out, key=lambda r: r["date"])[-5:]}


def live(code):
    who = "네이버페이 증권 시세"
    try:
        d = get_json(QUOTE + code, who)["datas"][0]
        if d["itemCode"] != code:
            raise Upstream(f"{who} 종목코드가 일치하지 않습니다")
        at = d["localTradedAt"]
        n = lambda k: int(d[k + "Raw"])
        out = {"price": n("closePrice"), "change": n("compareToPreviousClosePrice"),
               "rate": float(d["fluctuationsRatioRaw"]), "open": n("openPrice"),
               "high": n("highPrice"), "low": n("lowPrice"),
               "volume": n("accumulatedTradingVolume"), "tradedAt": at,
               "status": d["marketStatus"], "delay": d["stockExchangeType"]["delayTime"]}
    except (KeyError, IndexError, TypeError, ValueError):
        raise Upstream(f"{who} 응답 형식이 예상과 다릅니다") from None
    # 현재가는 받았는데 분봉만 실패할 수 있으므로 따로 알린다.
    day = at[:10].replace("-", "")
    try:
        rows = get_json(f"{MINUTE}{code}/minute?startDateTime={day}0900&endDateTime={day}1530",
                        "네이버페이 증권 분별 시세")
        out["minutes"] = [[r["localDateTime"][8:12], int(r["currentPrice"])]
                          for r in rows if r["localDateTime"][:8] == day]
        if not out["minutes"]:
            out["minutesError"] = "분별 시세가 아직 없습니다"
    except Upstream as e:
        out["minutes"], out["minutesError"] = [], str(e)
    except (KeyError, TypeError, ValueError):
        out["minutes"], out["minutesError"] = [], "분별 시세 응답 형식이 예상과 다릅니다"
    return out


def news(code):
    """최신순 기사 목록. 지침에 따라 실패해도 재시도하지 않고, 결과를 파일에 저장하지 않는다."""
    global _news_wait
    if time.monotonic() < _news_wait:
        raise Upstream("뉴스 검색 호출 제한에 걸렸어요. 잠시 후 다시 눌러 주세요 (429)")
    word, names = NEWS_Q[code]
    url = NEWS + "?" + urllib.parse.urlencode({"q": word, "display": 100, "sort": "date"})
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "stock-lab/1.0"}), timeout=15) as r:
            raw = json.loads(r.read())["items"]
    except urllib.error.HTTPError as e:
        if e.code == 429:
            wait = e.headers.get("Retry-After") or ""
            _news_wait = time.monotonic() + (int(wait) if wait.isdigit() else 60)
        try:
            body = json.loads(e.read())
            detail = str(body.get("message") or body.get("error") or "")[:160]
        except (ValueError, AttributeError, OSError):
            detail = ""
        why = {400: "검색 요청이 거절됐어요", 429: "뉴스 검색 호출 제한에 걸렸어요. 잠시 후 다시 눌러 주세요",
               502: "네이버 뉴스 검색이 오류를 돌려줬어요", 503: "뉴스 중계 서버가 준비되지 않았어요. 잠시 후 다시 눌러 주세요"}
        raise Upstream(f"{why.get(e.code, '뉴스 검색에 실패했어요')} (HTTP {e.code}{': ' + detail if detail else ''})") from None
    except (urllib.error.URLError, TimeoutError, OSError) as e:
        raise Upstream(f"뉴스 중계 서버에 연결하지 못했어요 ({type(getattr(e, 'reason', e)).__name__})") from None
    except (KeyError, TypeError, ValueError):
        raise Upstream("뉴스 검색 응답 형식이 예상과 달라요") from None
    out, seen = [], set()
    for i in raw:
        link = next((u for u in (i.get("original_link"), i.get("link")) if u and re.match(r"https?://", u)), None)
        title = (i.get("title") or "").strip()
        if not link or not title or title in seen:
            continue
        seen.add(title)
        try:
            at = datetime.fromisoformat(i["pub_date_iso"].replace("Z", "+00:00")).astimezone(KST).isoformat()
        except (KeyError, AttributeError, ValueError):
            at = None
        out.append({"id": hashlib.sha256(link.encode()).hexdigest()[:16], "title": title,
                    "summary": (i.get("description") or "").strip(), "link": link, "at": at})
    named = [a for a in out if any(n in a["title"] for n in names)]
    out = named if len(named) >= 3 else named + [a for a in out if a not in named]
    if not out:
        raise NotFound(f"'{word}' 뉴스 검색 결과가 없어요")
    if len(_articles) > 1000:
        _articles.clear()
    _articles.update({a["id"]: a["link"] for a in out})
    return {"stamp": time.time_ns(), "items": out}


def public(url):
    """인터넷에 공개된 주소만 허용한다 (내 PC·공유기 주소로 돌려보내는 것을 막는다)."""
    u = urllib.parse.urlsplit(url)
    if u.scheme not in ("http", "https") or not u.hostname:
        return False
    try:
        return all(ipaddress.ip_address(a[4][0]).is_global for a in socket.getaddrinfo(u.hostname, None))
    except (OSError, ValueError):
        return False


class PublicOnly(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        if not public(newurl):
            raise urllib.error.URLError("blocked")
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def thumb(aid):
    """언론사가 링크 미리보기용으로 공개한 대표 이미지 주소만 읽는다. 본문(<body>)이 시작되면 연결을
    끊어 기사 내용은 읽지 않고, 이미지는 내려받거나 저장하지 않는다. 없거나 막히면 None."""
    url = _articles.get(aid)
    if not url or not public(url):
        return None
    head, end = b"", time.monotonic() + 7
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (compatible; personal-link-preview)", "Accept": "text/html"})
        with urllib.request.build_opener(PublicOnly).open(req, timeout=5) as r:
            url = r.geturl()
            while len(head) < 300_000 and time.monotonic() < end and b"<body" not in head[-9000:].lower():
                part = r.read1(8192)
                if not part:
                    break
                head += part
    except (urllib.error.URLError, OSError, ValueError, http.client.HTTPException):
        return None
    text = re.split(r"<body", head.decode("utf-8", "ignore"), maxsplit=1, flags=re.I)[0]
    for tag in re.findall(r"<meta\b[^>]*>", text, re.I):
        if re.search(r"""(?:property|name)\s*=\s*["']?(?:og:image|twitter:image)(?::url)?["'\s]""", tag, re.I):
            m = re.search(r"""content\s*=\s*(?:"([^"]+)"|'([^']+)')""", tag, re.I)
            if m:
                img = urllib.parse.urljoin(url, html.unescape(m[1] or m[2]).strip())
                if re.match(r"https?://", img):
                    return img
    return None


def news_page(code, stamp, page):
    data = cached("news", code)
    pages = max(1, len(data["items"]) // 3)
    page = page % pages if stamp == str(data["stamp"]) else 0   # 목록이 새로 바뀌면 가장 최신부터
    return {"stamp": str(data["stamp"]), "page": page, "pages": pages, "items": data["items"][page * 3:page * 3 + 3]}


def youtube(path, **params):
    """키는 주소가 아니라 헤더로 보내 오류 메시지나 기록에 남지 않게 한다."""
    global _yt_wait
    req = urllib.request.Request(YOUTUBE + path + "?" + urllib.parse.urlencode(params),
                                 headers={"X-Goog-Api-Key": YT_KEY, "Accept": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=12) as r:
            return json.loads(r.read())["items"]
    except urllib.error.HTTPError as e:
        try:
            err = json.loads(e.read())["error"]
            reasons = {x.get("reason", "") for x in err.get("errors", []) + err.get("details", [])}
        except (ValueError, KeyError, TypeError, AttributeError, OSError):
            reasons = set()
        if reasons & {"quotaExceeded", "dailyLimitExceeded"}:
            _yt_wait = time.monotonic() + 900
            why = "오늘 쓸 수 있는 YouTube API 할당량을 다 썼어요"
        elif reasons & {"API_KEY_INVALID", "keyInvalid"}:
            why = "YOUTUBE_API_KEY가 올바르지 않아요"
        elif reasons & {"accessNotConfigured", "SERVICE_DISABLED"}:
            why = "이 키의 Google Cloud 프로젝트에서 YouTube Data API v3가 켜져 있지 않아요"
        elif any("BLOCKED" in x or "Blocked" in x for x in reasons):
            why = "이 키의 사용 제한 때문에 요청이 막혔어요"
        else:
            why = "YouTube 검색에 실패했어요"
        raise Upstream(f"{why} (HTTP {e.code})") from None
    except (urllib.error.URLError, TimeoutError, OSError) as e:
        raise Upstream(f"YouTube에 연결하지 못했어요 ({type(getattr(e, 'reason', e)).__name__})") from None
    except (KeyError, TypeError, ValueError):
        raise Upstream("YouTube 응답 형식이 예상과 달라요") from None


def playable(v):
    """공개, CC 라이선스, 퍼가기 허용, 한국 재생 가능을 영상 정보에서 직접 확인한다. 모르면 제외한다."""
    s, c = v.get("status", {}), v.get("contentDetails", {})
    region = c.get("regionRestriction", {})
    return (s.get("privacyStatus") == "public" and s.get("uploadStatus") == "processed"
            and s.get("license") == "creativeCommon" and s.get("embeddable") is True
            and v["snippet"].get("liveBroadcastContent") == "none"
            and c.get("contentRating", {}).get("ytRating") != "ytAgeRestricted"
            and "KR" not in region.get("blocked", []) and ("allowed" not in region or "KR" in region["allowed"]))


def videos(code):
    if not YT_KEY:
        raise Upstream("YOUTUBE_API_KEY 환경변수가 없어요. 설정한 뒤 서버를 다시 켜 주세요")
    if time.monotonic() < _yt_wait:
        raise Upstream("오늘 쓸 수 있는 YouTube API 할당량을 다 썼어요")
    word, names = VIDEO_Q[code]
    found = youtube("search", part="id", type="video", q=word, maxResults=50, order="relevance", regionCode="KR",
                    safeSearch="moderate", videoLicense="creativeCommon", videoEmbeddable="true", videoSyndicated="true")
    out = []
    try:
        ids = [i["id"]["videoId"] for i in found]
        # 검색 조건만 믿지 않고 영상별 상태를 다시 조회한다.
        info = {v["id"]: v for v in youtube("videos", part="snippet,status,contentDetails", id=",".join(ids))} if ids else {}
        for v in (info[i] for i in ids if i in info):
            s = v["snippet"]
            if not (re.fullmatch(r"[\w-]{11}", v["id"]) and playable(v)):
                continue
            if not any(n in (s["title"] + " " + s["channelTitle"]).lower() for n in names):
                continue
            t = s.get("thumbnails", {})
            pic = (t.get("medium") or t.get("high") or t.get("default") or {}).get("url", "")
            out.append({"id": v["id"], "title": s["title"], "channel": s["channelTitle"], "at": s["publishedAt"],
                        "length": v["contentDetails"].get("duration", ""),
                        "image": pic if re.match(r"https://[\w.-]+\.(ytimg|ggpht)\.com/", pic) else None})
            if len(out) == 3:
                break
    except (KeyError, TypeError, AttributeError):
        raise Upstream("YouTube 응답 형식이 예상과 달라요") from None
    return {"items": out}


def world_one(yf, symbol, start):
    t = yf.Ticker(symbol)
    h = t.history(start=start, interval="1d", auto_adjust=False, timeout=12)
    points = [[i.strftime("%Y%m%d"), float(v)] for i, v in h["Close"].items() if v == v]   # v != v 는 빈 값
    meta = t.history_metadata
    price, at = float(meta["regularMarketPrice"]), meta["regularMarketTime"]
    if not hasattr(at, "strftime"):
        at = datetime.fromtimestamp(at, timezone.utc)
    day = at.strftime("%Y%m%d")
    # 마지막 거래일이 일별 자료에 아직 없으면 현재가로 채우고, 같은 날이면 현재가로 맞춘다.
    if points and day == points[-1][0]:
        points[-1][1] = price
    elif not points or day > points[-1][0]:
        points.append([day, price])
    if len(points) < 2:
        raise ValueError("no data")
    return {"points": points, "price": price, "prev": points[-2][1], "currency": meta.get("currency"),
            "at": at.astimezone(KST).isoformat()}


def world(_):
    try:
        import yfinance as yf
    except ImportError:
        raise Upstream("yfinance가 설치돼 있지 않아요. python -m pip install yfinance 를 실행하세요") from None
    start = (datetime.now(KST) - timedelta(days=30)).strftime("%Y-%m-%d")

    def one(symbol):
        try:
            return world_one(yf, symbol, start)
        except Exception as e:   # yfinance는 상황마다 다른 예외를 낸다. 종목 하나의 실패로 묶어 둔다.
            return {"error": "Yahoo Finance 호출 제한에 걸렸어요" if "RateLimit" in type(e).__name__ else f"시세를 받지 못했어요 ({type(e).__name__})"}

    with ThreadPoolExecutor(4) as pool:
        got = dict(zip(WORLD, pool.map(one, WORLD.values())))
    if all("error" in v for v in got.values()):
        raise Upstream(got["samsung"]["error"])
    return {"start": start, "items": got, "partial": any("error" in v for v in got.values())}


def env_key(name):
    try:
        lines = (HERE / ".env").read_text(encoding="utf-8-sig").splitlines()
    except (OSError, UnicodeDecodeError):
        return ""
    for line in lines:
        k, eq, v = line.partition("=")
        if eq and k.strip() == name:
            return v.strip().strip("\"'")
    return ""


def weather(where):
    key = env_key("OPENWEATHER_API_KEY")
    if not key:
        raise Upstream("stock-lab 폴더의 .env 파일에 OPENWEATHER_API_KEY=인증키 를 적어 주세요")
    lat, lon = where.split(",")
    q = urllib.parse.urlencode({"lat": lat, "lon": lon, "appid": key, "units": "metric", "lang": "kr"})
    try:
        with urllib.request.urlopen("https://api.openweathermap.org/data/2.5/weather?" + q, timeout=12) as r:
            d = json.loads(r.read())
    except urllib.error.HTTPError as e:
        why = {401: "OpenWeather가 인증키를 거절했어요. .env 파일의 OPENWEATHER_API_KEY가 맞는지 확인하세요. 새로 만든 키는 켜질 때까지 시간이 걸릴 수 있어요",
               429: "OpenWeather 호출 한도를 넘었어요. 잠시 후 다시 시도하세요"}.get(e.code, "OpenWeather 조회에 실패했어요")
        raise Upstream(f"{why} (HTTP {e.code})") from None
    except (urllib.error.URLError, TimeoutError, OSError) as e:
        raise Upstream(f"OpenWeather에 연결하지 못했어요 ({type(getattr(e, 'reason', e)).__name__})") from None
    except ValueError:
        raise Upstream("OpenWeather 응답이 JSON이 아니에요") from None
    try:
        w, m = d["weather"][0], d["main"]
        at = datetime.fromtimestamp(d["dt"], timezone(timedelta(seconds=d["timezone"]))).strftime("%H:%M")
        return {"place": d.get("name") or "현재 위치", "id": int(w["id"]), "text": w["description"], "day": w["icon"].endswith("d"),
                "temp": float(m["temp"]), "feels": float(m["feels_like"]), "humidity": m["humidity"], "wind": float(d["wind"]["speed"]), "at": at}
    except (KeyError, IndexError, TypeError, ValueError, AttributeError):
        raise Upstream("OpenWeather 응답 형식이 예상과 달라요") from None


def cached(kind, code):
    k = (kind, code)
    with _guard:
        lock = _locks.setdefault(k, threading.Lock())
    with lock:
        hit = _cache.get(k)
        if hit and time.monotonic() - hit[0] < TTL[kind]:
            return hit[1]
        data = {"daily": daily, "live": live, "news": news, "videos": videos, "world": world, "weather": weather}[kind](code)   # 실패는 저장하지 않는다
        if len(_cache) > 200:
            _cache.clear()
        if not data.get("partial"):   # 일부만 받은 결과는 다음에 다시 조회한다
            _cache[k] = (time.monotonic(), data)
        return data


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def send(self, status, body, ctype="application/json; charset=utf-8"):
        if not isinstance(body, bytes):
            body = json.dumps(body, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.headers.get("Host") not in (f"127.0.0.1:{PORT}", f"localhost:{PORT}"):
            return self.send(403, {"error": "허용되지 않은 주소입니다"})
        u = urllib.parse.urlsplit(self.path)
        if u.path in ("/", "/index.html"):
            return self.send(200, PAGE.read_bytes(), "text/html; charset=utf-8")
        if u.path in ASSETS:
            return self.send(200, (HERE / u.path[1:]).read_bytes(), ASSETS[u.path])
        args = {k: v[0] for k, v in urllib.parse.parse_qs(u.query).items()}
        if u.path == "/api/thumb":
            return self.send(200, {"image": thumb(args.get("id", ""))})
        if u.path == "/api/news":
            if args.get("code") not in NEWS_Q:
                return self.send(400, {"error": "뉴스를 볼 수 없는 종목입니다"})
            try:
                page = args.get("page", "0")
                return self.send(200, news_page(args["code"], args.get("stamp"), int(page) if re.fullmatch(r"[0-9]{1,4}", page) else 0))
            except Upstream as e:
                return self.send(404 if isinstance(e, NotFound) else 502, {"error": str(e)})
        if u.path == "/api/weather":
            try:
                lat, lon = float(args.get("lat", "")), float(args.get("lon", ""))
                if not (-90 <= lat <= 90 and -180 <= lon <= 180):
                    raise ValueError
            except ValueError:
                return self.send(400, {"error": "위치 좌표가 올바르지 않습니다"})
            try:
                return self.send(200, cached("weather", f"{lat:.2f},{lon:.2f}"))
            except Upstream as e:
                return self.send(502, {"error": str(e)})
        if u.path == "/api/world":
            try:
                return self.send(200, cached("world", "all"))
            except Upstream as e:
                return self.send(502, {"error": str(e)})
        if u.path == "/api/videos":
            if args.get("code") not in VIDEO_Q:
                return self.send(400, {"error": "영상을 볼 수 없는 종목입니다"})
            try:
                return self.send(200, cached("videos", args["code"]))
            except Upstream as e:
                return self.send(502, {"error": str(e)})
        kind = {"/api/daily": "daily", "/api/live": "live"}.get(u.path)
        if not kind:
            return self.send(404, {"error": "없는 주소입니다"})
        code = urllib.parse.parse_qs(u.query).get("code", [""])[0]
        # 5거래일 시세는 어떤 종목이든, 실시간 시세는 화면에 버튼이 있는 종목만 조회한다.
        if not (CODE.fullmatch(code) if kind == "daily" else code in STOCKS):
            return self.send(400, {"error": "종목 코드가 올바르지 않습니다"})
        try:
            self.send(200, cached(kind, code))
        except NotFound as e:
            self.send(404, {"error": str(e)})
        except Upstream as e:
            self.send(502, {"error": str(e)})


def main():
    global KEY, YT_KEY
    YT_KEY = os.environ.pop("YOUTUBE_API_KEY", "").strip()
    key = os.environ.pop("DATA_GO_KR_KEY", "").strip()
    if not key and sys.stdin.isatty():
        key = getpass.getpass("공공데이터포털 인증키 (붙여넣고 Enter, 화면에 보이지 않음): ").strip()
    # 포털의 Encoding 키와 Decoding 키를 모두 받는다.
    KEY = urllib.parse.unquote(key) if "%" in key else key
    srv = ThreadingHTTPServer(("127.0.0.1", PORT), Handler)
    print(f"열기: http://127.0.0.1:{PORT}/   (끄기: Ctrl+C)", flush=True)
    if not KEY:
        print("인증키가 없어 5일치 시세는 조회되지 않습니다.", flush=True)
    if not env_key("OPENWEATHER_API_KEY"):
        print(".env에 OPENWEATHER_API_KEY가 없어 날씨는 조회되지 않습니다.", flush=True)
    if not YT_KEY:
        print("YOUTUBE_API_KEY가 없어 유튜브 영상은 조회되지 않습니다.", flush=True)
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
