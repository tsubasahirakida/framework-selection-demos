# api.py の仕様と、項目名を subject から title に変えた版の仕様を書き出す
import json
from pathlib import Path

here = Path(__file__).parent
source = (here / "api.py").read_text()

for name, code in [
    ("openapi.json", source),
    ("openapi-renamed.json", source.replace("subject: str", "title: str").replace("subject=", "title=")),
]:
    scope: dict = {}
    exec(code, scope)
    spec = scope["app"].openapi()
    (here / name).write_text(json.dumps(spec, ensure_ascii=False, indent=2) + "\n")
