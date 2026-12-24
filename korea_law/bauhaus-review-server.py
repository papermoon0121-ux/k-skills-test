"""법령 검토 서버: 초안을 Claude Code + korean-law-oc MCP 로 검토하고, 조회한 조문 원문을 함께 돌려준다.

실행:  python bauhaus-review-server.py   ->  http://127.0.0.1:8765/   (종료 Ctrl+C)

- 같은 폴더의 law-review-server.py 를 불러와 화면 제공, 접속 제한, 설정 읽기를 그대로 쓴다. (그 파일은 고치지 않는다)
- korean-law-oc 만 쓴다. 다른 MCP 로 바꿔 조회하지 않는다.
- 조문 원문과 시행일은 AI 답변이 아니라 get_law_text 응답에서 직접 뽑는다.
- 원문을 하나도 조회하지 못하면 오류를 돌려준다. 일부만 실패하면 failed_laws 에 담는다.
"""
import datetime
import importlib.util
import json
import re
import subprocess
import tempfile
from http.server import ThreadingHTTPServer
from pathlib import Path
from urllib.parse import quote

_spec = importlib.util.spec_from_file_location("law_review_base", Path(__file__).with_name("law-review-server.py"))
base = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(base)

MCP = "korean-law-oc"
TIMEOUT = 420
ReviewError, clean, norm = base.ReviewError, base.clean, base.norm

INSTRUCTIONS = base.INSTRUCTIONS + """

추가 규칙
- get_law_text 는 반드시 lawName(정식 법령명)과 jo(예: 제307조)를 넣어 조문 하나씩 호출하십시오.
- 초안의 쟁점에 꼭 필요한 조문만 3~5개 고르고, 한 번에 병렬로 호출하십시오. 시간 초과가 나면 그 조문만 최대 2번 다시 시도하고 넘어가십시오.
- sources 의 law 와 article 은 조회에 성공한 것만 적으십시오. article 은 '제307조' 형식입니다.
- 가장 중요한 문구부터 issues 를 최대 8개까지만 쓰고, reason, missing, revision 은 각각 두 문장 이내로 쓰십시오.
- summary 는 세 문장 이내, revised_draft 는 빈 문자열로 두십시오."""

ARTICLE = re.compile(r"제\s*\d+\s*조(?:\s*의\s*\d+)?")
FAILED = re.compile(r"\[[A-Z_]*(?:ERROR|TIMEOUT|LIMIT|BLOCKED|NOT_FOUND|UNCONFIRMED|NO_DATA)[A-Z_]*\]")


def article_of(s):
    m = ARTICLE.search(str(s))
    return norm(m.group(0)) if m else ""


def block_text(content):
    if isinstance(content, str):
        return content
    return "\n".join(b.get("text", "") for b in content or [] if isinstance(b, dict))


def read_original(text):
    """get_law_text 응답 -> 법령명, 조문, 시행일, 원문. 형식이 다르면 None."""
    law = re.search(r"^법령명:\s*(.+)$", text, re.M)
    date = re.search(r"^시행일:\s*(\d{4})\D?(\d{2})\D?(\d{2})", text, re.M)
    start = re.search(r"^제\s*\d+\s*조.*$", text, re.M)
    if not (law and date and start):
        return None
    lines = text[start.start():].strip().splitlines()
    # '제307조 명예훼손' 다음 줄에 '제307조(명예훼손)' 가 반복되면 첫 줄을 버린다.
    if len(lines) > 1 and re.match(r"제\s*\d+\s*조(?:의\s*\d+)?\s*\(", lines[1]):
        lines = lines[1:]
    name, art = law.group(1).strip(), article_of(start.group(0))
    body = "\n".join(lines).strip()
    return dict(law=name, article=art, effective_date="-".join(date.groups()),
                text=body[:4000] + (" (이하 생략, 공식 링크에서 전문 확인)" if len(body) > 4000 else ""),
                url="https://www.law.go.kr/" + quote("법령") + "/" + quote(name.replace(" ", "")) + "/" + quote(art))


def parse(output, draft):
    prefix, calls, originals, failed, ok, final = "mcp__" + MCP + "__", {}, {}, {}, 0, None
    for line in output.splitlines():
        try:
            event = json.loads(line)
        except ValueError:
            continue
        if not isinstance(event, dict):
            continue
        if event.get("type") == "result":
            final = event
        msg = event.get("message")
        blocks = msg.get("content") if isinstance(msg, dict) else None
        for b in blocks if isinstance(blocks, list) else []:
            if not isinstance(b, dict):
                continue
            if b.get("type") == "tool_use" and str(b.get("name", "")).startswith(prefix):
                calls[b.get("id")] = (b["name"][len(prefix):], b.get("input") or {})
            elif b.get("type") == "tool_result" and b.get("tool_use_id") in calls:
                tool, args = calls[b["tool_use_id"]]
                text = block_text(b.get("content"))
                good = not b.get("is_error") and not FAILED.search(text[:300])
                ok += good
                if tool != "get_law_text":
                    continue
                item = read_original(text) if good else None
                if item:
                    originals[(norm(item["law"]), item["article"])] = item
                else:
                    label = " ".join(str(args.get(k) or "") for k in ("lawName", "jo")).strip()
                    failed[(norm(args.get("lawName", "")), article_of(args.get("jo", "")))] = label or "법령명 미상"
    failed_laws = [v for k, v in failed.items() if k not in originals]
    if not originals:
        tail = " 실패한 조문: " + ", ".join(failed_laws[:8]) if failed_laws else ""
        raise ReviewError("korean-law-oc에서 법령 원문을 한 건도 조회하지 못했습니다. 잠시 뒤 다시 시도하세요." + tail)
    if not final or final.get("is_error") or final.get("subtype") not in (None, "success"):
        raise ReviewError("Claude Code가 검토를 끝내지 못했습니다. 로그인 상태와 사용량을 확인하세요.")
    m = re.search(r"\{.*\}", str(final.get("result") or ""), re.S)
    try:
        raw = json.loads(m.group(0))
        assert isinstance(raw["issues"], list) and isinstance(raw["sources"], list)
    except (AttributeError, ValueError, KeyError, TypeError, AssertionError):
        raise ReviewError("검토 답변의 형식이 올바르지 않습니다. 다시 시도하세요.")

    # 인용은 실제로 조회한 원문과 짝이 맞을 때만 남긴다.
    keys, sources, mapping = {}, [], {}
    for i, s in enumerate(raw["sources"][:30]):
        key = (norm(s.get("law", "")), article_of(s.get("article", ""))) if isinstance(s, dict) else None
        if key not in originals:
            continue
        if key not in keys:
            keys[key] = len(sources)
            sources.append(dict(originals[key], basis=clean(s.get("basis"))))
        mapping[i] = keys[key]
    if not sources:
        raise ReviewError("답변의 법령 인용이 조회한 원문과 맞지 않아 결과를 버렸습니다. 다시 시도하세요.")

    issues, dropped = [], 0
    for it in raw["issues"][:12]:
        q = clean(it.get("quote"), 600) if isinstance(it, dict) else ""
        if not q or q not in draft or it.get("severity") not in ("risk", "unknown", "clear"):
            dropped += 1
            continue
        refs = it.get("law_refs") if isinstance(it.get("law_refs"), list) else []
        refs = sorted({mapping[r] for r in refs if type(r) is int and r in mapping})
        sev = "unknown" if it["severity"] == "clear" and not refs else it["severity"]
        issues.append(dict(quote=q, kind=clean(it.get("kind"), 60), severity=sev, reason=clean(it.get("reason")),
                           missing=clean(it.get("missing")), law_refs=refs, revision=clean(it.get("revision"))))
    if not issues:
        raise ReviewError("초안의 실제 문구와 맞는 검토 결과가 없어 버렸습니다. 다시 시도하세요.")
    levels = {i["severity"] for i in issues}
    if "risk" in levels or raw.get("verdict") == "hold":
        verdict = "hold"
    elif "unknown" in levels or failed_laws or dropped or raw.get("verdict") != "candidate":
        verdict = "review"
    else:
        verdict = "candidate"
    qs = raw.get("questions")
    return dict(verdict=verdict, summary=clean(raw.get("summary")), issues=issues, sources=sources, revised_draft="",
                questions=[clean(q, 500) for q in qs[:12] if isinstance(q, str)] if isinstance(qs, list) else [],
                failed_laws=failed_laws, dropped_issues=dropped,
                mcp=dict(server=MCP, successful_calls=ok, original_calls=len(originals),
                         checked_at=datetime.datetime.now(datetime.timezone.utc).isoformat()))


def run_review(draft, context):
    cli = base.find_cli()
    name, item = base.get_server()
    with tempfile.TemporaryDirectory(prefix="law-review-", ignore_cleanup_errors=True) as td:
        cfg = Path(td) / "mcp.json"
        cfg.write_text(json.dumps({"mcpServers": {name: item}}, ensure_ascii=False), encoding="utf-8")
        args = [cli, "-p", "--output-format", "stream-json", "--verbose", "--no-session-persistence",
                "--strict-mcp-config", "--mcp-config", str(cfg), "--tools", "",
                "--allowedTools", ",".join("mcp__" + name + "__" + t for t in base.READ_TOOLS),
                "--permission-mode", "dontAsk"]
        payload = INSTRUCTIONS + "\n\n[평가 대상 데이터]\n" + json.dumps({"draft": draft, "context": context}, ensure_ascii=False)
        try:
            r = subprocess.run(args, input=payload, capture_output=True, text=True, encoding="utf-8",
                               errors="replace", timeout=TIMEOUT, cwd=td)
        except subprocess.TimeoutExpired:
            raise ReviewError("7분 안에 검토가 끝나지 않았습니다. 법령 서버가 느릴 수 있으니 잠시 뒤 다시 시도하세요.")
        if not r.stdout.strip():
            raise ReviewError("Claude Code를 실행하지 못했습니다. 로그인 상태와 claude mcp list 결과를 확인하세요.")
        return parse(r.stdout, draft)


# 기존 서버의 요청 처리부가 아래 두 이름을 찾아 쓰므로 여기서 바꿔 끼운다.
base.NAMES = (MCP,)
base.run_review = run_review

if __name__ == "__main__":
    server = ThreadingHTTPServer(("127.0.0.1", base.PORT), base.Handler)
    print("법령 검토 서버: http://" + base.HOST + "/  (종료 Ctrl+C)", flush=True)
    server.serve_forever()
