"""Phase 0: every e2e test whose assertions depend on layout (viewport, position, overflow)."""
import os, re, sys
REPO = sys.argv[1]
KEYS = ["setViewportSize", "boundingBox", "toBeInViewport", "scrollWidth", "scrollY", "innerHeight", "clientWidth"]
out = []
for f in sorted(os.listdir(os.path.join(REPO, "e2e"))):
    if not f.endswith(".spec.ts"):
        continue
    lines = open(os.path.join(REPO, "e2e", f)).read().split("\n")
    starts = [i for i, l in enumerate(lines) if re.match(r"\s*(test|test\.(?:only|skip|fixme))\(", l)]
    describe_vp = {}
    for i, l in enumerate(lines):
        m = re.search(r"test\.use\(\{\s*viewport:\s*\{\s*width:\s*(\d+),\s*height:\s*(\d+)", l)
        if m:
            describe_vp[i] = f"{m.group(1)}x{m.group(2)}"
    for n, s in enumerate(starts):
        e = starts[n + 1] if n + 1 < len(starts) else len(lines)
        body = "\n".join(lines[s:e])
        title = re.search(r"""["`]([^"`]+)["`]""", "\n".join(lines[s:s + 3]))
        vps = {f"{w}x{h}" for w, h in re.findall(r"width:\s*(\d+),\s*height:\s*(\d+)", body)}
        inherited = [v for i, v in describe_vp.items() if i < s]
        if inherited:
            vps.add(inherited[-1] + " (describe)")
        keys = [k for k in KEYS if k in body]
        if keys or any(v for v in vps if not v.startswith("1280x900")):
            out.append((f"e2e/{f}:{s + 1}", title.group(1) if title else "?", ", ".join(sorted(vps)) or "-", ", ".join(keys) or "-"))
print("| Test | Viewports | Layout checks |")
print("|---|---|---|")
for loc, t, v, k in out:
    print(f"| `{loc}` {t} | {v} | {k} |")
print(f"\n{len(out)} tests", file=sys.stderr)
