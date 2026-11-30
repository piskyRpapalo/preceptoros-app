"""v24 Talk first: one thin «All» row; the existing tools live under it (same nodes, never clones)."""
import pathlib
import subprocess
import unittest

ROOT = pathlib.Path(__file__).resolve().parent


class TalkAll(unittest.TestCase):
    def test_cases(self):
        r = subprocess.run(['node', 'tests/talk_all_cases.cjs'], cwd=ROOT, capture_output=True, text=True, timeout=20)
        self.assertEqual(r.returncode, 0, r.stderr + r.stdout)
        self.assertIn('PASS', r.stdout)

    def test_wired_and_cached(self):
        html = (ROOT / 'interface/app.html').read_text(encoding='utf-8')
        sw = (ROOT / 'interface/sw.js').read_text(encoding='utf-8')
        pwa = (ROOT / 'bin/preceptoros-pwa').read_text(encoding='utf-8')
        self.assertIn('<script src="/talk_all.js?v=1" defer></script>', html)
        self.assertIn('"/talk_all.js?v=1"', sw)
        self.assertIn('"/talk_all.js": ("talk_all.js"', pwa)
        self.assertEqual(html.count('id="talk-all"'), 1)

    def test_no_network_or_storage(self):
        js = (ROOT / 'interface/talk_all.js').read_text(encoding='utf-8')
        for word in ('fetch(', 'localStorage', 'sessionStorage', 'XMLHttpRequest', 'cloneNode', 'innerHTML'):
            self.assertNotIn(word, js)


if __name__ == '__main__':
    unittest.main()
