#!/usr/bin/env python3
"""Closed inventory of routes and identity labels served by the PWA."""
from __future__ import annotations

import json
import os
import re
from html.parser import HTMLParser
from importlib.machinery import SourceFileLoader
from importlib.util import module_from_spec, spec_from_loader
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CATALOG = ROOT / "docs/naming/app-public-names-allowlist.json"
ROUTES = ROOT / "bin/preceptoros-pwa"


class Labels(HTMLParser):
    """Collect titles, accessible names and headings, not prose or translations."""
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.active: list[str] = []
        self.values: set[str] = set()

    def handle_starttag(self, tag, attributes):
        attrs = dict(attributes)
        if tag in {"title", "h1", "h2", "h3", "h4", "button", "summary", "label"}:
            self.active.append(tag)
        for key in ("aria-label", "alt", "title", "placeholder"):
            value = attrs.get(key, "").strip()
            if value:
                self.values.add(value)

    def handle_endtag(self, tag):
        if tag in self.active:
            self.active.remove(tag)

    def handle_data(self, data):
        value = " ".join(data.split())
        if value and self.active:
            self.values.add(value)


def served_routes():
    loader = SourceFileLoader("pwa_names", str(ROUTES))
    spec = spec_from_loader("pwa_names", loader)
    module = module_from_spec(spec)
    loader.exec_module(module)
    output = {}
    for route, (filename, mime) in sorted(module.ESTATICOS.items()):
        local = Path(filename)
        if local.is_absolute():
            local = local.resolve().relative_to(ROOT)
        else:
            local = Path("interface") / local
        output[route] = local.as_posix()
    return output


def served_names():
    sources = sorted({source for source in served_routes().values() if source.endswith(".html")})
    values = {}
    for source in sources:
        parser = Labels()
        parser.feed((ROOT / source).read_text(encoding="utf-8"))
        values[source] = sorted(parser.values, key=lambda value: (value.casefold(), value))
    manifest = json.loads((ROOT / "interface/manifest.json").read_text(encoding="utf-8"))
    values["interface/manifest.json"] = sorted(
        (x for x in (manifest.get("name"), manifest.get("short_name")) if x),
        key=lambda value: (value.casefold(), value),
    )
    return dict(sorted(values.items()))


def observed():
    route_text = ROUTES.read_text(encoding="utf-8")
    api_routes = sorted(set(re.findall(r"['\"](/api/[a-z0-9/_-]+/?)[\"]", route_text)))
    commands = sorted(p.name for p in (ROOT / "bin").iterdir() if p.is_file() and os.access(p, os.X_OK))
    return {
        "routes": served_routes(),
        "api_routes": api_routes,
        "commands": commands,
        "names_by_source": served_names(),
    }


def matches(expected, actual):
    return expected == actual


def main():
    actual = observed()
    expected = json.loads(CATALOG.read_text(encoding="utf-8"))
    if not matches(expected, actual):
        print("RED · public surface changed; classify each new route or name in the catalog")
        return 1
    count = sum(len(v) for v in actual["names_by_source"].values())
    print(f"PASS · {len(actual['routes'])} routes · {count} source-bound name entries")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
