#!/bin/sh
# Builds dist/worker.js: rules + API + the whole app (HTML/JS/CSS) in one file, for pasting into the Cloudflare editor.
cd "$(dirname "$0")/.."
python3 - <<'PY'
import json, pathlib, re, datetime
root = pathlib.Path(".")
files = ["index.html", "config.js", "manifest.webmanifest", "sw.js", "assets/css/app.css", "assets/js/app.js", "assets/js/i18n.js", "assets/js/courses.js", "assets/js/offline.js", "assets/icon.svg"]
types = {".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".webmanifest": "application/manifest+json", ".svg": "image/svg+xml"}
assets = {("/" + f): {"t": types[pathlib.Path(f).suffix], "b": (root / f).read_text()} for f in files}
rules = re.sub(r"^export const ", "const ", (root / "worker/src/rules.js").read_text(), flags=re.M)
api = "\n".join(l for l in (root / "worker/src/index.js").read_text().splitlines() if not l.startswith("import ") and not l.startswith("export { "))
out = f"// SafeGuard NG Worker (built {datetime.datetime.utcnow():%Y-%m-%dT%H:%MZ}). Edit worker/src/*.js and assets/, then run tools/bundle.sh.\n" + rules + "\nconst ASSETS = " + json.dumps(assets, ensure_ascii=False) + ";\n" + api + "\n"
(root / "dist").mkdir(exist_ok=True); (root / "dist/worker.js").write_text(out)
PY
node --check dist/worker.js && echo "dist/worker.js: $(wc -c < dist/worker.js) bytes"
