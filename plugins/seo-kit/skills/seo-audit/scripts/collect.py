#!/usr/bin/env python3
"""Collect raw SEO evidence for a site. Stdlib only, no API keys.

Usage:
  python3 collect.py https://example.com [--pages 10] [--psi] [--out report.json]

Prints (or writes) one JSON document with:
  site      - https/www redirects, robots.txt, sitemap, llms.txt
  pages     - per-page status, redirect chain, headers, title, meta, canonical,
              hreflang, headings, images, links, JSON-LD types, word count
  duplicates- titles / descriptions shared by several sampled pages
  psi       - PageSpeed Insights lab + field data (only with --psi)

It sees raw HTML only. Anything injected by JavaScript (JSON-LD, client-side
meta tags, SPA content) shows as missing here: confirm it in a rendering browser
before reporting it as a defect.
"""
import argparse
import gzip
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from html.parser import HTMLParser

UA = "Mozilla/5.0 (compatible; seo-audit-skill/1.0)"
TIMEOUT = 20
AI_BOTS = ["GPTBot", "OAI-SearchBot", "ChatGPT-User", "ClaudeBot", "Claude-SearchBot",
           "PerplexityBot", "Google-Extended", "CCBot", "Applebot-Extended", "Bytespider"]


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *a, **k):
        return None


OPENER = urllib.request.build_opener(NoRedirect)


def fetch(url, max_hops=10, method="GET"):
    """Fetch following redirects by hand so the chain is visible."""
    chain = []
    cur = url
    start = time.time()
    for _ in range(max_hops):
        req = urllib.request.Request(cur, method=method, headers={
            "User-Agent": UA, "Accept-Encoding": "gzip", "Accept": "text/html,application/xml;q=0.9,*/*;q=0.8"})
        try:
            resp = OPENER.open(req, timeout=TIMEOUT)
            status, headers, body = resp.status, resp.headers, resp.read()
        except urllib.error.HTTPError as e:
            status, headers, body = e.code, e.headers, e.read() if method == "GET" else b""
        except Exception as e:  # DNS, TLS, timeout
            return {"url": url, "error": f"{type(e).__name__}: {e}", "chain": chain}
        if 300 <= status < 400 and headers.get("Location"):
            nxt = urllib.parse.urljoin(cur, headers["Location"])
            chain.append({"url": cur, "status": status, "location": nxt})
            cur = nxt
            continue
        if headers.get("Content-Encoding") == "gzip" and body:
            try:
                body = gzip.decompress(body)
            except OSError:
                pass
        charset = headers.get_content_charset() or "utf-8"
        return {
            "url": url, "final_url": cur, "status": status, "chain": chain,
            "ms": int((time.time() - start) * 1000),
            "headers": {k.lower(): v for k, v in headers.items()},
            "text": body.decode(charset, errors="replace"), "bytes": len(body),
        }
    return {"url": url, "error": "too many redirects", "chain": chain}


class PageParser(HTMLParser):
    def __init__(self, base):
        super().__init__(convert_charrefs=True)
        self.base = base
        self.title, self.in_title = "", False
        self.meta, self.links, self.hreflang = {}, [], []
        self.canonical, self.html_lang = None, None
        self.headings = {f"h{i}": [] for i in range(1, 7)}
        self.cur_h = None
        self.imgs, self.imgs_no_alt, self.imgs_no_dims = 0, 0, 0
        self.anchors = []
        self.jsonld, self.in_jsonld, self.buf = [], False, []
        self.skip, self.text = 0, []
        self.cur_a = None

    def handle_starttag(self, tag, attrs):
        a = {k: (v or "") for k, v in attrs}
        if tag == "html":
            self.html_lang = a.get("lang")
        elif tag == "title":
            self.in_title = True
        elif tag == "meta":
            key = (a.get("name") or a.get("property") or a.get("http-equiv") or "").lower()
            if key:
                self.meta[key] = a.get("content", "")
        elif tag == "link":
            rel = a.get("rel", "").lower().split()
            if "canonical" in rel:
                self.canonical = urllib.parse.urljoin(self.base, a.get("href", ""))
            if "alternate" in rel and a.get("hreflang"):
                self.hreflang.append({"lang": a["hreflang"], "href": urllib.parse.urljoin(self.base, a.get("href", ""))})
        elif tag in self.headings:
            self.cur_h = tag
            self.headings[tag].append("")
        elif tag == "img":
            self.imgs += 1
            if "alt" not in a:
                self.imgs_no_alt += 1
            if not (a.get("width") and a.get("height")):
                self.imgs_no_dims += 1
        elif tag == "a" and a.get("href"):
            self.cur_a = {"href": urllib.parse.urljoin(self.base, a["href"]), "rel": a.get("rel", ""), "text": ""}
            self.anchors.append(self.cur_a)
        elif tag == "script" and a.get("type", "").lower() == "application/ld+json":
            self.in_jsonld, self.buf = True, []
        if tag in ("script", "style", "noscript", "template"):
            self.skip += 1

    def handle_endtag(self, tag):
        if tag == "title":
            self.in_title = False
        elif tag == self.cur_h:
            self.cur_h = None
        elif tag == "a":
            self.cur_a = None
        if tag == "script" and self.in_jsonld:
            self.in_jsonld = False
            self.jsonld.append("".join(self.buf))
        if tag in ("script", "style", "noscript", "template") and self.skip:
            self.skip -= 1

    def handle_data(self, data):
        if self.in_jsonld:
            self.buf.append(data)
            return
        if self.in_title:
            self.title += data
        if self.skip:
            return
        if self.cur_h:
            self.headings[self.cur_h][-1] += data
        if self.cur_a is not None:
            self.cur_a["text"] += data
        self.text.append(data)


def jsonld_types(blocks):
    types, errors, parsed = [], [], []

    def walk(node):
        if isinstance(node, dict):
            t = node.get("@type")
            if t:
                types.extend(t if isinstance(t, list) else [t])
            for v in node.values():
                walk(v)
        elif isinstance(node, list):
            for v in node:
                walk(v)

    for raw in blocks:
        try:
            obj = json.loads(raw)
            parsed.append(obj)
            walk(obj)
        except json.JSONDecodeError as e:
            errors.append(str(e))
    return sorted(set(types)), errors, parsed


def analyze_page(url):
    r = fetch(url)
    if "error" in r:
        return r
    out = {k: r[k] for k in ("url", "final_url", "status", "chain", "ms", "bytes")}
    h = r["headers"]
    out["content_type"] = h.get("content-type")
    out["x_robots_tag"] = h.get("x-robots-tag")
    out["cache_control"] = h.get("cache-control")
    out["hsts"] = bool(h.get("strict-transport-security"))
    if "html" not in (h.get("content-type") or ""):
        return out
    p = PageParser(r["final_url"])
    try:
        p.feed(r["text"])
    except Exception as e:
        out["parse_error"] = str(e)
    host = urllib.parse.urlparse(r["final_url"]).netloc
    internal = [a for a in p.anchors if urllib.parse.urlparse(a["href"]).netloc == host]
    external = [a for a in p.anchors if a["href"].startswith("http") and a not in internal]
    types, ld_err, ld_parsed = jsonld_types(p.jsonld)
    words = re.findall(r"\w+", " ".join(p.text), flags=re.UNICODE)
    title = " ".join(p.title.split())
    desc = " ".join(p.meta.get("description", "").split())
    out.update({
        "title": title, "title_len": len(title),
        "description": desc, "description_len": len(desc),
        "meta_robots": p.meta.get("robots"), "viewport": p.meta.get("viewport"),
        "html_lang": p.html_lang, "canonical": p.canonical,
        "canonical_self": (p.canonical or "").rstrip("/") == r["final_url"].rstrip("/") if p.canonical else None,
        "hreflang": p.hreflang,
        "h1": [" ".join(x.split()) for x in p.headings["h1"]],
        "heading_counts": {k: len(v) for k, v in p.headings.items()},
        "h2_sample": [" ".join(x.split()) for x in p.headings["h2"][:8]],
        "images": p.imgs, "images_missing_alt": p.imgs_no_alt, "images_missing_dimensions": p.imgs_no_dims,
        "links_internal": len(internal), "links_external": len(external),
        "links_nofollow": sum(1 for a in p.anchors if "nofollow" in a["rel"]),
        "empty_anchor_text": sum(1 for a in internal if not a["text"].strip()),
        "internal_targets": sorted({a["href"].split("#")[0] for a in internal})[:200],
        "open_graph": {k: v for k, v in p.meta.items() if k.startswith("og:") or k.startswith("twitter:")},
        "jsonld_types": types, "jsonld_errors": ld_err, "jsonld_blocks": len(p.jsonld),
        "jsonld": json.loads(json.dumps(ld_parsed)[:20000]) if len(json.dumps(ld_parsed)) <= 20000 else "truncated: >20KB, fetch the page to read it",
        "word_count": len(words),
        "mixed_content": len(re.findall(r'(?:src|href)=["\']http://', r["text"])) if r["final_url"].startswith("https") else 0,
        "looks_client_rendered": len(words) < 80 and bool(re.search(r'id=["\'](root|__next|app)["\']', r["text"])),
    })
    return out


def parse_robots(text):
    groups, cur, sitemaps = {}, [], []
    last_was_agent = False
    for line in text.splitlines():
        line = line.split("#", 1)[0].strip()
        if ":" not in line:
            continue
        k, v = [x.strip() for x in line.split(":", 1)]
        k = k.lower()
        if k == "sitemap":
            sitemaps.append(v)
            continue
        if k == "user-agent":
            if not last_was_agent:
                cur = []
            cur.append(v)
            groups.setdefault(v, [])
            last_was_agent = True
            continue
        last_was_agent = False
        if k in ("disallow", "allow"):
            for ua in cur:
                groups[ua].append(f"{k}: {v}")
    blocked_all = {ua: "disallow: /" in rules for ua, rules in groups.items()}
    ai = {bot: next((("blocked" if blocked_all[ua] else "rules: " + "; ".join(groups[ua]))
                     for ua in groups if ua.lower() == bot.lower()), "no specific group")
          for bot in AI_BOTS}
    return {"sitemaps": sitemaps, "groups": groups, "star_blocks_all": blocked_all.get("*", False), "ai_bots": ai}


def sitemap_urls(url, depth=0):
    r = fetch(url)
    if "error" in r or r.get("status") != 200:
        return {"url": url, "status": r.get("status"), "error": r.get("error")}, []
    try:
        root = ET.fromstring(r["text"].encode("utf-8"))
    except ET.ParseError as e:
        return {"url": url, "status": 200, "error": f"XML parse: {e}"}, []
    ns = {"s": "http://www.sitemaps.org/schemas/sitemap/0.9"}
    if root.tag.endswith("sitemapindex"):
        children = [e.text.strip() for e in root.findall(".//s:sitemap/s:loc", ns) if e.text]
        urls = []
        if depth < 1:
            for c in children[:20]:
                urls += sitemap_urls(c, depth + 1)[1]
        return {"url": url, "status": 200, "type": "index", "children": len(children)}, urls
    urls = [e.text.strip() for e in root.findall(".//s:url/s:loc", ns) if e.text]
    lm = [e.text.strip() for e in root.findall(".//s:url/s:lastmod", ns) if e.text]
    info = {"url": url, "status": 200, "type": "urlset", "urls": len(urls), "with_lastmod": len(lm),
            "distinct_lastmod": len(set(lm))}
    if len(lm) > 3 and len(set(lm)) == 1:
        info["warning"] = f"all {len(lm)} lastmod values identical ({lm[0]}): likely build time, not real modification dates"
    return info, urls


def psi(url, strategy):
    params = {"url": url, "strategy": strategy}
    if os.environ.get("PSI_API_KEY"):
        params["key"] = os.environ["PSI_API_KEY"]
    q = urllib.parse.urlencode(params)
    cats = "&".join("category=" + c for c in ("performance", "seo", "accessibility", "best-practices"))
    try:
        with urllib.request.urlopen(f"https://www.googleapis.com/pagespeedonline/v5/runPagespeed?{q}&{cats}", timeout=120) as f:
            d = json.load(f)
    except urllib.error.HTTPError as e:
        return {"status": "not measured", "reason": f"HTTP {e.code} (429 = keyless quota hit: set PSI_API_KEY or use Lighthouse CLI)"}
    except Exception as e:
        return {"status": "not measured", "reason": str(e)}
    lh = d.get("lighthouseResult", {})
    audits = lh.get("audits", {})
    pick = lambda k: audits.get(k, {}).get("displayValue")
    field = d.get("loadingExperience", {}).get("metrics", {})
    return {
        "scores": {k: round((v.get("score") or 0) * 100) for k, v in lh.get("categories", {}).items()},
        "lab": {"LCP": pick("largest-contentful-paint"), "CLS": pick("cumulative-layout-shift"),
                "TBT": pick("total-blocking-time"), "FCP": pick("first-contentful-paint"), "SI": pick("speed-index")},
        "field_origin_fallback": d.get("loadingExperience", {}).get("origin_fallback", False),
        "field": {k: {"p75": v.get("percentile"), "category": v.get("category")} for k, v in field.items()} or "no CrUX field data",
        "failed_seo_audits": [a["title"] for k, a in audits.items()
                              if a.get("score") == 0 and k in {r["id"] for r in lh.get("categories", {}).get("seo", {}).get("auditRefs", [])}],
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("url")
    ap.add_argument("--pages", type=int, default=10, help="pages to sample (homepage + sitemap sample)")
    ap.add_argument("--psi", action="store_true", help="call PageSpeed Insights for the homepage (mobile+desktop)")
    ap.add_argument("--extra", nargs="*", default=[], help="extra URLs to include in the sample")
    ap.add_argument("--link-check", type=int, default=150, help="max unique internal link targets to HEAD-check")
    ap.add_argument("--out")
    a = ap.parse_args()

    url = a.url if "://" in a.url else "https://" + a.url
    u = urllib.parse.urlparse(url)
    if not u.path:
        url, u = url + "/", urllib.parse.urlparse(url + "/")
    origin = f"{u.scheme}://{u.netloc}"
    bare = u.netloc[4:] if u.netloc.startswith("www.") else u.netloc
    report = {"input": url, "collected_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "site": {}}

    variants = {}
    for v in (f"http://{bare}/", f"https://{bare}/", f"http://www.{bare}/", f"https://www.{bare}/"):
        r = fetch(v, method="HEAD")
        variants[v] = r.get("error") or {"final": r.get("final_url"), "status": r.get("status"), "hops": len(r.get("chain", []))}
    report["site"]["host_variants"] = variants

    rb = fetch(origin + "/robots.txt")
    robots = {"status": rb.get("status"), "error": rb.get("error")}
    if rb.get("status") == 200:
        robots.update(parse_robots(rb["text"]))
        robots["raw"] = rb["text"][:4000]
    report["site"]["robots"] = robots

    sm_list = robots.get("sitemaps") or [origin + "/sitemap.xml"]
    sitemaps, all_urls = [], []
    for s in sm_list[:5]:
        info, urls = sitemap_urls(s)
        sitemaps.append(info)
        all_urls += urls
    report["site"]["sitemaps"] = sitemaps
    report["site"]["sitemap_url_count"] = len(all_urls)

    for f in ("/llms.txt", "/.well-known/security.txt"):
        r = fetch(origin + f, method="HEAD")
        report["site"][f.strip("/")] = r.get("status") or r.get("error")
    r404 = fetch(origin + "/this-page-should-not-exist-" + str(int(time.time())))
    report["site"]["unknown_url_status"] = r404.get("status") or r404.get("error")

    sample = [url] + a.extra
    if all_urls and a.pages > len(sample):
        # stratify by locale + first section so every language and template gets sampled
        def bucket(x):
            segs = [s for s in urllib.parse.urlparse(x).path.split("/") if s]
            if segs and re.fullmatch(r"[a-z]{2}(-[a-zA-Z]{2})?", segs[0]):
                return "/".join(segs[:2] + [str(len(segs))])
            return "/".join(segs[:1] + [str(len(segs))])
        buckets = {}
        seen = {x.rstrip("/") for x in sample}
        for x in all_urls:
            if x.rstrip("/") not in seen:
                buckets.setdefault(bucket(x), []).append(x)
        queues = list(buckets.values())
        while len(sample) < a.pages and any(queues):
            for q in queues:
                if q and len(sample) < a.pages:
                    sample.append(q.pop(0))
    report["sample_note"] = f"{len(sample)} of {len(all_urls)} sitemap URLs, stratified by locale/section/depth"
    pages = [analyze_page(p) for p in sample]
    report["pages"] = pages

    sitemap_set = {x.rstrip("/") for x in all_urls}
    report["sitemap_problems"] = [
        {"url": p["url"], "status": p.get("status"), "chain": len(p.get("chain", [])),
         "noindex": "noindex" in ((p.get("meta_robots") or "") + (p.get("x_robots_tag") or "")).lower(),
         "canonical_elsewhere": p.get("canonical_self") is False}
        for p in pages if p["url"].rstrip("/") in sitemap_set and (
            p.get("status") != 200 or p.get("chain") or p.get("canonical_self") is False
            or "noindex" in ((p.get("meta_robots") or "") + (p.get("x_robots_tag") or "")).lower())]

    hl = []
    checked = set()
    for p in pages:
        for alt in p.get("hreflang", []):
            t = alt["href"]
            if t.rstrip("/") == p.get("final_url", "").rstrip("/") or t in checked or len(checked) >= 10:
                continue
            checked.add(t)
            tp = next((q for q in pages if q.get("final_url", "").rstrip("/") == t.rstrip("/")), None) or analyze_page(t)
            back = any(x["href"].rstrip("/") == p["final_url"].rstrip("/") for x in tp.get("hreflang", []))
            hl.append({"from": p["final_url"], "lang": alt["lang"], "to": t, "status": tp.get("status"),
                       "returns_link": back, "target_canonical_self": tp.get("canonical_self")})
    report["hreflang_checks"] = hl

    raw_links = set()
    for p in pages:
        raw_links.update(x.split("?")[0] for x in p.get("internal_targets", []))
    linked_norm = {x.rstrip("/") for x in raw_links}
    report["orphan_candidates"] = sorted(x for x in sitemap_set if x not in linked_norm)[:100]
    report["orphan_note"] = "sitemap URLs not linked from any SAMPLED page; confirm with a larger sample before calling them orphans"
    targets = sorted(raw_links)[: a.link_check]
    redirecting, broken = [], []
    for t in targets:
        r = fetch(t, max_hops=1, method="HEAD")
        st = r.get("status")
        if r.get("chain"):
            redirecting.append({"href": t, "status": r["chain"][0]["status"], "to": r["chain"][0]["location"]})
        elif st and st >= 400:
            broken.append({"href": t, "status": st})
    report["internal_links"] = {"checked": len(targets), "of": len(raw_links),
                                "redirecting": redirecting, "broken": broken}

    dup = {}
    for field in ("title", "description"):
        seen = {}
        for p in pages:
            if p.get(field):
                seen.setdefault(p[field], []).append(p["url"])
        dup[field] = {k: v for k, v in seen.items() if len(v) > 1}
    report["duplicates"] = dup

    if a.psi:
        report["psi"] = {s: psi(url, s) for s in ("mobile", "desktop")}
    else:
        report["psi"] = {"status": "not measured", "reason": "run with --psi"}

    out = json.dumps(report, ensure_ascii=False, indent=1)
    if a.out:
        with open(a.out, "w", encoding="utf-8") as f:
            f.write(out)
        print(f"wrote {a.out}: {len(pages)} pages, sitemap urls={len(all_urls)}", file=sys.stderr)
    else:
        print(out)


if __name__ == "__main__":
    main()
