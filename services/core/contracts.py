import json
import sys
from pathlib import Path

from main import Event, create

schema = create(None, "", "").openapi()
schema["components"]["schemas"]["Event"] = Event.model_json_schema()
target = Path(__file__).resolve().parents[2] / "packages/contracts/v1.json"
content = json.dumps(schema, indent=2, sort_keys=True)
if "--check" in sys.argv:
    assert target.read_text() == content
else:
    target.write_text(content)
