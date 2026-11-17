"""Validate the REST API specification against the OpenAPI 3.1 schema.

Run from the repo root: python3 scripts/validate_openapi.py
Needs: pip install openapi-spec-validator pyyaml
"""
import sys
from pathlib import Path

from openapi_spec_validator import validate
from openapi_spec_validator.readers import read_from_filename

SPEC = Path(__file__).resolve().parent.parent / "docs" / "api" / "letsgo-openapi.yaml"

try:
    spec, _ = read_from_filename(str(SPEC))
    validate(spec)
except Exception as error:  # report any validation or parse error and fail the build
    print(f"OpenAPI spec is invalid: {SPEC.name}\n{error}", file=sys.stderr)
    sys.exit(1)

operations = sum(
    1
    for path_item in spec.get("paths", {}).values()
    for method in path_item
    if method in {"get", "put", "post", "delete", "patch", "options", "head", "trace"}
)
print(f"OpenAPI spec is valid: {SPEC.name} ({operations} operations)")
