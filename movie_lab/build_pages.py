"""GitHub Pages 용 정적 사이트를 만듭니다. 실행: python build_pages.py 출력폴더

Pages 는 서버를 돌릴 수 없어서, 지금 시점의 API 응답을 파일로 저장합니다.
API 키는 .env 에서 읽어 조회에만 쓰고 결과물에는 넣지 않습니다.
"""
import json
import shutil
import sys
from pathlib import Path

OUTPUT, sys.argv = sys.argv[1:], sys.argv[:1]  # server.py 가 인자를 포트로 읽지 않게 합니다.
import server

ROOT = Path(__file__).parent
if len(OUTPUT) != 1:
    sys.exit(__doc__)
OUT = Path(OUTPUT[0])
(OUT / "data").mkdir(parents=True, exist_ok=True)


def write(name, text, pairs):
    """서버 기준의 절대 경로를 하위 폴더에서도 열리는 상대 경로로 바꿔 씁니다."""
    for old, new in pairs:
        if old not in text:
            sys.exit(f"{name}: 바꿀 내용이 없습니다: {old}")
        text = text.replace(old, new)
    (OUT / name).write_text(text, encoding="utf-8")


def read(name):
    return (ROOT / name).read_text(encoding="utf-8")


write("index.html", read("index.html"), [
    ('href="/styles.css"', 'href="styles.css"'),
    ('src="/app.js"', 'src="app.js"'),
    ('href="/chart"', 'href="chart.html"'),
])
write("chart.html", read("chart.html"), [
    ('href="/"', 'href="./"'),
    ('href="/#', 'href="./#'),
    ('href="/chart"', 'href="chart.html"'),
    ('src="/vendor/', 'src="vendor/'),
    ('fetch("/api/booking")', 'fetch("data/booking.json")'),
    ("지금 예매율 TOP 10", "예매율 TOP 10"),
    ('" 조회 기준"', '" 조회 기준. 배포할 때 저장한 값이며 자동으로 바뀌지 않습니다."'),
])
write("app.js", read("app.js"), [
    ('load("/api/tmdb")', 'load("data/tmdb.json")'),
    ('load("/api/kofic")', 'load("data/kofic.json")'),
])
shutil.copy(ROOT / "styles.css", OUT)
shutil.copytree(ROOT / "images", OUT / "images", dirs_exist_ok=True)
(OUT / "vendor").mkdir(exist_ok=True)
for url, source in server.VENDOR.items():
    shutil.copy(ROOT / source, OUT / url.lstrip("/"))

data = {"tmdb": server.payload("tmdb"), "kofic": server.payload("kofic"), "booking": server.booking_top10()}
for name, value in data.items():
    text = json.dumps(value, ensure_ascii=False).replace('"/images/', '"images/')
    if any(server.ENV[key] in text for key in ("TMDB_API_KEY", "KOBIS_API_KEY")):
        sys.exit("데이터에 API 키가 들어 있어 중단합니다.")
    (OUT / "data" / f"{name}.json").write_text(text, encoding="utf-8")
(OUT / ".nojekyll").write_text("")
print("완료:", OUT)
