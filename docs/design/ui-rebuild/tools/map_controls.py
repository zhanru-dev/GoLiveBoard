"""Phase 0: map the design package's 405 controls to the current code and its tests."""
import csv, collections, html, os, re, sys
PKG, REPO, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
PHASE = {}
for pages, phase in [
    (["events", "new"], "P2 shell and Events"),
    (["control"], "P3 Launch Control"),
    (["ops"], "P4 Operations room"),
    (["public", "verify", "watch", "inbox", "unsubscribe"], "P5 Attendee"),
    (["reports", "report", "audit", "eventaudit", "team", "account", "integrations", "admin", "help"], "P6 Reports, audit, settings"),
    (["signin", "signup", "forgot", "reset", "request", "accept", "home", "how"], "P7 Auth and marketing"),
]:
    for p in pages:
        PHASE[p] = phase

tests = []
for root, _, files in os.walk(os.path.join(REPO, "apps/web/src")):
    tests += [os.path.join(root, f) for f in files if f.endswith((".test.tsx", ".test.ts"))]
tests += [os.path.join(REPO, "e2e", f) for f in os.listdir(os.path.join(REPO, "e2e")) if f.endswith(".spec.ts")]
TEXT = {t: open(t, encoding="utf-8").read().split("\n") for t in tests}
rel = lambda p: os.path.relpath(p, REPO)

def label_of(control):
    c = html.unescape(control).strip()
    if "{" in c or "<" in c or "…" in c:
        lits = re.findall(r"`([^`$]{4,})", c) + re.findall(r'"([A-Za-z][^"{}<]{3,})"', c)
        return None, (lits[0].strip() if lits else None)
    return c, None

GENERIC = {"input", "button", "status", "alert", "none", "cancel", "show", "use", "move", "edit", "check", "due",
           "option", "delete", "title", "starts", "ends", "owner", "done", "search", "filters", "hide", "dismiss",
           "open:", "close:", "invite", "audience", "reopen", "keep it", "try again", "withdraw", "add task"}

def find(text, limit=3, only=None):
    hits = []
    for t, lines in TEXT.items():
        if only is not None and rel(t) not in only:
            continue
        for i, line in enumerate(lines, 1):
            if text in line:
                hits.append(f"{rel(t)}:{i}")
                break
        if len(hits) >= limit:
            break
    return hits

def importers(src):
    base = os.path.splitext(os.path.basename(src))[0]
    pat = re.compile(r"""from\s+["'][^"']*/%s["']""" % re.escape(base))
    return [rel(t) for t, lines in TEXT.items() if any(pat.search(l) for l in lines)][:3]

rows = list(csv.DictReader(open(os.path.join(PKG, "control-inventory.csv"), encoding="utf-8-sig")))
out, stats = [], collections.Counter()
for r in rows:
    m = re.search(r"blob/[0-9a-f]{40}/(.+?)#L(\d+)", r["source_location"])
    path, line = m.group(1).replace("%28", "(").replace("%29", ")"), int(m.group(2))
    full = os.path.join(REPO, path)
    if not os.path.exists(full):
        check = "FILE MISSING"
    else:
        src = open(full, encoding="utf-8").read().split("\n")
        window = "\n".join(src[max(0, line - 15): line + 15])
        ids = re.findall(r"[A-Za-z_][A-Za-z0-9_.]{3,}", html.unescape(r["binding"]))
        check = "source line confirmed" if (not ids or any(i in window for i in ids[:4])) else "binding not at line: re-locate"
    exact, hint = label_of(r["original_control"])
    label = exact or hint or ""
    imp = importers(path)
    if label.lower() in GENERIC or len(label) < 4:
        # A generic name matches everywhere: count only this component's own tests and its feature's.
        feature = os.path.dirname(path)
        only = set(imp) | {rel(t) for t in TEXT if rel(t).startswith(feature)}
        label_scope = "component"
    else:
        only, label_scope = None, "repository"
    unit = [h for h in (find(label, 3, only) if len(label) >= 3 else []) if not h.startswith("e2e/")]
    e2e = [h for h in (find(label, 10, only) if len(label) >= 3 else []) if h.startswith("e2e/")][:3]
    if unit or e2e:
        status = "Mapped; label exercised by tests"
    elif imp:
        status = "Mapped; component tested, this control not by name: add an assertion"
    else:
        status = "Mapped; no test found: add one in its phase"
    stats[status] += 1
    stats[check] += 1
    out.append({
        "control_id": r["control_id"], "route": r["route"], "page": r["page"],
        "phase": PHASE.get(r["page"], "?"), "current_source": f"{path}:{line}", "source_check": check,
        "label_or_hint": label, "label_search": label_scope if label else "", "binding": html.unescape(r["binding"])[:160],
        "unit_tests": " ; ".join(unit), "e2e_tests": " ; ".join(e2e), "component_tests": " ; ".join(imp),
        "design_destination": r["new_design_destination"][:200], "design_mapping_status": r["design_mapping_status"],
        "status": status, "rebuilt_in": "", "verified_by": "",
    })
with open(OUT, "w", newline="", encoding="utf-8") as f:
    w = csv.DictWriter(f, fieldnames=list(out[0].keys()))
    w.writeheader(); w.writerows(out)
for k, v in sorted(stats.items()):
    print(f"{v:4} {k}")
per = collections.Counter((o["phase"], o["status"].split(";")[1].strip()[:30]) for o in out)
for k in sorted(per):
    print(per[k], k)
