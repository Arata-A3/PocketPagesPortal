"""GitHub Pages で公開しているリポジトリを集めて apps.json を作り直す。

使い方: python tools/update_apps.py
- 標準ライブラリだけで動く（GitHub Actions でも、この PC でも同じ）。
- 環境変数 GITHUB_TOKEN があれば GitHub API に付けて送る（回数制限を広げるため）。
- 名前・説明文・アイコンは、各アプリの公開ページの <head> から取る。
  config.json の apps.<リポジトリ名> に name / description / icon / category / dev を書くと、そちらを優先する。
- config.json の pages に書いたページは、リポジトリの下の別のページ（試作など）を 1 つのアプリとして足す。
  "pages": {"<一覧での名前>": {"repo": "<リポジトリ名>", "path": "proto/", "category": "game", ...}}。name なども apps と同じに書ける。
- config.json の pinned（リポジトリ名の配列）は、どの端末でも一覧の一番上に固定するアプリ。そのまま apps.json に写す。
- 公開ページが読めなかったアプリは、前の apps.json の内容を使う（一時的な失敗で一覧が崩れないように）。
"""
from __future__ import annotations

import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CONFIG = ROOT / "config.json"
OUTPUT = ROOT / "apps.json"
UA = "PocketPagesPortal-updater"
TIMEOUT = 20


def get(url: str, *, api: bool = False, method: str = "GET") -> tuple[int, bytes, str]:
    headers = {"User-Agent": UA}
    if api:
        headers["Accept"] = "application/vnd.github+json"
        token = os.environ.get("GITHUB_TOKEN")
        if token:
            headers["Authorization"] = f"Bearer {token}"
    req = urllib.request.Request(url, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=TIMEOUT) as res:
            return res.status, res.read(), res.geturl()
    except urllib.error.HTTPError as e:
        return e.code, b"", url
    except (urllib.error.URLError, TimeoutError, OSError):
        return 0, b"", url


class HeadParser(HTMLParser):
    """<head> から title・description・アイコン・manifest を拾う。"""

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.title = ""
        self.description = ""
        self.links: dict[str, str] = {}
        self._in_title = False
        self._done = False

    def handle_starttag(self, tag, attrs):
        if self._done:
            return
        a = {k.lower(): (v or "") for k, v in attrs}
        if tag == "title":
            self._in_title = True
        elif tag == "meta" and a.get("name", "").lower() == "description":
            self.description = a.get("content", "").strip()
        elif tag == "link" and a.get("href"):
            for rel in a.get("rel", "").lower().split():
                self.links.setdefault(rel, a["href"])
        elif tag == "body":
            self._done = True

    def handle_endtag(self, tag):
        if tag == "title":
            self._in_title = False
        elif tag == "head":
            self._done = True

    def handle_data(self, data):
        if self._in_title:
            self.title += data


def exists(url: str) -> bool:
    status, _, _ = get(url, method="HEAD")
    if status == 405:  # HEAD を受け付けないサーバー
        status, _, _ = get(url)
    return status == 200


def find_icon(page_url: str, head: HeadParser) -> str:
    """apple-touch-icon → manifest の一番大きいアイコン → icon の順に、実際に開けるものを返す。"""
    candidates: list[str] = []
    if "apple-touch-icon" in head.links:
        candidates.append(urllib.parse.urljoin(page_url, head.links["apple-touch-icon"]))
    if "manifest" in head.links:
        manifest_url = urllib.parse.urljoin(page_url, head.links["manifest"])
        status, body, _ = get(manifest_url)
        if status == 200:
            try:
                icons = json.loads(body.decode("utf-8-sig")).get("icons", [])
            except (ValueError, AttributeError):
                icons = []

            def size(icon: dict) -> int:
                try:
                    return max(int(s.split("x")[0]) for s in icon.get("sizes", "0x0").split())
                except ValueError:
                    return 0

            for icon in sorted(icons, key=size, reverse=True):
                if icon.get("src") and "maskable" not in icon.get("purpose", ""):
                    candidates.append(urllib.parse.urljoin(manifest_url, icon["src"]))
                    break
    if "icon" in head.links:
        candidates.append(urllib.parse.urljoin(page_url, head.links["icon"]))
    for url in candidates:
        if exists(url):
            return url
    return ""


def list_pages_repos(owner: str) -> list[dict]:
    repos: list[dict] = []
    page = 1
    while True:
        status, body, _ = get(
            f"https://api.github.com/users/{owner}/repos?per_page=100&page={page}&type=owner", api=True
        )
        if status != 200:
            raise SystemExit(f"GitHub API の読み込みに失敗しました（{status}）")
        chunk = json.loads(body)
        repos += chunk
        if len(chunk) < 100:
            break
        page += 1
    return [r for r in repos if r.get("has_pages") and not r.get("archived") and not r.get("private")]


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    config = json.loads(CONFIG.read_text(encoding="utf-8"))
    owner = config["owner"]
    hidden = set(config.get("hidden", []))
    overrides: dict[str, dict] = config.get("apps", {})
    previous = {}
    if OUTPUT.exists():
        previous = {a["repo"]: a for a in json.loads(OUTPUT.read_text(encoding="utf-8")).get("apps", [])}

    apps = []
    repos = list_pages_repos(owner)
    by_name = {r["name"]: r for r in repos}
    entries = []  # (一覧での名前, リポジトリの情報, 公開ページの URL, 上書き)
    for repo in repos:
        name = repo["name"]
        if name in hidden or overrides.get(name, {}).get("hidden"):
            continue
        entries.append((name, repo, f"https://{owner.lower()}.github.io/{name}/", overrides.get(name, {})))
    for key, page in config.get("pages", {}).items():
        repo = by_name.get(page.get("repo", ""))
        if not repo or page.get("hidden"):
            if not repo:
                print(f"  pages の {key}: リポジトリ {page.get('repo')} が公開されていません")
            continue
        entries.append((key, repo, f"https://{owner.lower()}.github.io/{repo['name']}/{page.get('path', '')}", page))

    for name, repo, url, o in entries:
        status, body, _ = get(url)
        if status == 200:
            head = HeadParser()
            head.feed(body.decode("utf-8", errors="replace"))
            title = " ".join(head.title.split())
            description = head.description or (repo.get("description") or "").strip()
            icon = find_icon(url, head)
        elif name in previous:
            print(f"  {name}: 公開ページを読めなかったので前の内容を使います（{status}）")
            prev = previous[name]
            title, description, icon = prev.get("title", ""), prev.get("pageDescription", ""), prev.get("pageIcon", "")
        else:
            print(f"  {name}: 公開ページを読めませんでした（{status}）")
            title, description, icon = "", (repo.get("description") or "").strip(), ""

        apps.append({
            "repo": name,
            "name": o.get("name") or title or name,
            "description": o.get("description") or description,
            "icon": o.get("icon") or icon,
            "category": o.get("category") or "other",
            # 開発中の印（config.json の dev: true）
            "dev": bool(o.get("dev")),
            "url": url,
            # 並べ替え用: リポジトリを作った日時（登場順）と、最後にプッシュした日時（更新順）
            "created": repo.get("created_at", ""),
            "updated": repo.get("pushed_at", ""),
            # 公開ページから取った元の値（読めなかったときの予備）
            "title": title,
            "pageDescription": description,
            "pageIcon": icon,
        })
        if "category" not in o:
            print(f"  {name}: config.json に分類（tool / game / companion）がありません。「その他」に出します")

    apps.sort(key=lambda a: a["repo"].lower())
    names = {a["repo"] for a in apps}
    pinned = [r for r in config.get("pinned", []) if r in names]
    for r in config.get("pinned", []):
        if r not in names:
            print(f"  pinned の {r} は一覧にありません")
    text = json.dumps({"owner": owner, "pinned": pinned, "apps": apps}, ensure_ascii=False, indent=2) + "\n"
    old = OUTPUT.read_text(encoding="utf-8") if OUTPUT.exists() else ""
    if text == old:
        print(f"変更なし（{len(apps)} 個）")
    else:
        OUTPUT.write_text(text, encoding="utf-8", newline="\n")
        print(f"apps.json を更新しました（{len(apps)} 個）")
    return 0


if __name__ == "__main__":
    sys.exit(main())
