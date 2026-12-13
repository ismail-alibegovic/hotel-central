#!/usr/bin/env python3
"""Read-only check of the live site: legacy URL map, internal pages, assets, sitemap, SEO tags, private files.

usage: python3 wordpress/qa/live-check.py wordpress/qa/redirect-map.csv   (exit code 1 on any failure)
"""
import csv, re, sys, http.client, ssl, concurrent.futures as cf
from urllib.parse import urljoin, urlsplit, quote

SITE = "https://www.hotelcentral.ba"
CTX = ssl.create_default_context()


def get(url, method="GET"):
    p = urlsplit(url)
    path = quote(p.path or "/", safe="/%:@!$&'()*+,;=-._~") + ("?" + p.query if p.query else "")
    cls = http.client.HTTPSConnection if p.scheme == "https" else http.client.HTTPConnection
    kw = {"context": CTX} if p.scheme == "https" else {}
    c = cls(p.netloc, timeout=60, **kw)
    try:
        c.request(method, path, headers={"User-Agent": "site-check/1.0"})
        r = c.getresponse()
        body = r.read()
        return r.status, r.getheader("Location"), body, (r.getheader("Content-Type") or "")
    except Exception as e:
        return 0, None, str(e).encode(), ""
    finally:
        c.close()


def follow(url):
    for hops in range(6):
        s, loc, body, ct = get(url)
        if s in (301, 302, 307, 308) and loc:
            url = urljoin(url, loc)
            continue
        return s, url, hops, body, ct
    return -1, url, 6, b"", ""


pool = cf.ThreadPoolExecutor(6)

# 1. legacy URL map
rows = list(csv.DictReader(open(sys.argv[1], encoding="utf-8")))


def check_row(r):
    src, action, tgt = r["source"], r["action"], r["wordpress_target"]
    s, loc, _, _ = get(SITE + src)
    if action == "410":
        return None if s == 410 else (src, action, s, loc)
    if action == "keep":
        fs, final, _, body, _ = follow(SITE + src)
        return None if fs == 200 else (src, action, fs, final)
    s2, final, hops, _, _ = follow(SITE + src)
    want = SITE + tgt
    ok = s == 301 and s2 == 200 and final.split("#")[0].rstrip("/") == want.split("#")[0].rstrip("/")
    return None if ok else (src, action, s, f"loc={loc} final={final} {s2} want={tgt}")


bad = [x for x in pool.map(check_row, rows) if x]
counts = {}
for r in rows:
    counts[r["action"]] = counts.get(r["action"], 0) + 1
print("LEGACY", len(rows), counts, "failures:", len(bad))
for b in bad[:25]:
    print("  ", b)

# 2. crawl internal pages
seen, queue, pages, assets, external = set(), [SITE + "/", SITE + "/bs/pocetna/"], {}, set(), {}
errors = []
PHPERR = re.compile(rb"(Fatal error|Parse error|Warning</b>|Deprecated</b>|Notice</b>|critical error|Error establishing)", re.I)
while queue:
    batch = [u for u in dict.fromkeys(queue) if u not in seen][:30]
    queue = [u for u in queue if u not in seen and u not in batch]
    if not batch:
        break
    seen.update(batch)
    for u, (s, final, hops, body, ct) in zip(batch, pool.map(follow, batch)):
        if s != 200:
            errors.append(("page", u, s))
            continue
        if "html" not in ct:
            continue
        pages[final] = body
        if PHPERR.search(body):
            errors.append(("php", u, PHPERR.search(body).group(0).decode()))
        html = body.decode("utf-8", "replace")
        for href in re.findall(r'<a\b[^>]*?href=["\']([^"\'#]+)', html):
            href = href.replace("&amp;", "&")
            if href.startswith(("mailto:", "tel:", "javascript:")):
                continue
            full = urljoin(final, href)
            h = urlsplit(full).netloc
            if h in ("www.hotelcentral.ba", "hotelcentral.ba"):
                if not re.search(r"wp-admin|wp-login|\.(jpg|jpeg|png|webp|pdf)$", full) and full not in seen:
                    queue.append(full)
            elif h:
                external.setdefault(h, set()).add(full)
        for src in re.findall(r'(?:src|href)=["\']([^"\']+\.(?:css|js|jpg|jpeg|png|webp|svg|woff2|ico)(?:\?[^"\']*)?)["\']', html):
            assets.add(urljoin(final, src.replace("&amp;", "&")))
        for ss in re.findall(r'srcset=["\']([^"\']+)', html):
            for part in ss.split(","):
                if part.strip():
                    assets.add(urljoin(final, part.strip().split()[0]))

local = sorted(a for a in assets if urlsplit(a).netloc.endswith("hotelcentral.ba"))
for a, (s, _, _, _) in zip(local, pool.map(lambda a: get(a, "HEAD"), local)):
    if s != 200:
        errors.append(("asset", a, s))
allhtml = b"".join(pages.values())
print("PAGES", len(pages), "ASSETS", len(local), "errors:", len(errors))
for e in errors[:25]:
    print("  ", e)
print("EXTERNAL", {k: len(v) for k, v in external.items()})
for h, v in external.items():
    if re.search(r"letsbook|lime|booking", h):
        print("  booking sample", h, sorted(v)[:3])
print("FOREIGN_LOCAL_REFS", len(re.findall(rb"localhost|127\.0\.0\.1|\.local[:/]|/new-site", allhtml)))
print("MIXED", sorted(set(re.findall(rb'(?:src|srcset|action)=["\']http://[^"\']+', allhtml)))[:5])

# 3. SEO
for u in (SITE + "/", SITE + "/bs/pocetna/"):
    h = next((b for k, b in pages.items() if k.rstrip("/") == u.rstrip("/")), b"").decode("utf-8", "replace")
    print("SEO", u.replace(SITE, ""),
          "lang=", re.findall(r'<html[^>]*lang="([^"]+)"', h)[:1],
          "canonical=", re.findall(r'rel="canonical" href="([^"]+)"', h)[:1],
          "hreflang=", sorted({x for t in re.findall(r'<link\b[^>]*hreflang=[^>]*>', h) for x in re.findall(r'hreflang="([^"]+)"', t)}),
          "robots=", re.findall(r'<meta name=[\'"]robots[\'"] content=[\'"]([^\'"]+)', h)[:1])
for p in ("/robots.txt", "/wp-sitemap.xml"):
    s, loc, body, _ = get(SITE + p)
    print(p, s, loc or "", body[:200].decode("utf-8", "replace").replace("\n", " | ") if p == "/robots.txt" else len(re.findall(rb"<loc>", body)))
for u in ("http://hotelcentral.ba/", "http://www.hotelcentral.ba/about", "https://hotelcentral.ba/"):
    s, loc, _, _ = get(u)
    print("CANON", u, s, loc)
for p in ("/wp-config.php", "/xmlrpc.php", "/readme.html", "/license.txt", "/.user.ini", "/.htaccess",
          "/wp-content/uploads/", "/wp-config.php.bak", "/web-root.zip", "/database.sql.gz", "/wp-snapshots/",
          "/error_log", "/?author=1", "/wp-json/wp/v2/users", "/nepostojeca-stranica-123/"):
    s, loc, _, _ = get(SITE + p)
    print("SEC", p, s, loc or "")
    ok = s == 404 or s == 403 or (p == "/?author=1" and s in (301, 404))
    if not ok:
        errors.append(("exposed", p, s))
for p in ("/wp-content/uploads/2016/05/wellness-day-spa-eng.pdf", "/wp-content/uploads/2016/05/wellness-day-spa-bos.pdf",
          "/wp-content/uploads/2019/07/iris-katalog.pdf", "/wp-content/uploads/2019/07/HC-BISTRO-MENI-ISPAVKA.pdf"):
    s, loc, _, _ = get(SITE + p)
    print("PDF", p.rsplit("/", 1)[1], s, loc, follow(SITE + p)[0])
print("RESULT", "FAIL" if bad or errors else "OK", len(bad), len(errors))
sys.exit(1 if bad or errors else 0)
