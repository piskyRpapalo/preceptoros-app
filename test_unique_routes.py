#!/usr/bin/env python3
"""Each PWA method and route must occur only once.

Offline, standard library only. Parse the PWA entry point with ast.
In Python a second definition of the same method silently wins, and a
repeated route comparison in do_GET/do_POST is unreachable dead code.
"""
from __future__ import annotations

import ast
import collections
import os
import unittest

ROOT = os.path.dirname(os.path.abspath(__file__))
PWA = os.path.join(ROOT, "bin", "preceptoros-pwa")


def _syntax_tree():
    with open(PWA, encoding="utf-8") as f:
        return ast.parse(f.read(), filename=PWA)


def _duplicates(values):
    counts = collections.Counter(values)
    return sorted(k for k, n in counts.items() if n > 1)


class TestUniqueRoutes(unittest.TestCase):

    def test_no_class_defines_a_method_twice(self):
        duplicates = []
        for class_node in [n for n in ast.walk(_syntax_tree()) if isinstance(n, ast.ClassDef)]:
            methods = [n.name for n in class_node.body if isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef))]
            for name in _duplicates(methods):
                duplicates.append(f"{class_node.name}.{name}")
        self.assertEqual(duplicates, [], "method defined twice in the same class")

    def test_no_duplicate_route_literal_in_do_get_or_do_post(self):
        duplicates = []
        for fn in [n for n in ast.walk(_syntax_tree()) if isinstance(n, ast.FunctionDef) and n.name in ("do_GET", "do_POST")]:
            routes = []
            for node in ast.walk(fn):
                if (isinstance(node, ast.Compare) and len(node.ops) == 1
                        and isinstance(node.ops[0], ast.Eq)
                        and isinstance(node.left, ast.Name) and node.left.id == "ruta"
                        and isinstance(node.comparators[0], ast.Constant)
                        and isinstance(node.comparators[0].value, str)):
                    routes.append(node.comparators[0].value)
            for r in _duplicates(routes):
                duplicates.append(f"{fn.name}: {r}")
        self.assertEqual(duplicates, [], "duplicate route literal in do_GET/do_POST")


if __name__ == "__main__":
    unittest.main()
