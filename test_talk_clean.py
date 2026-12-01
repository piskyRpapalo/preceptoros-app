"""v24 Talk clean: connection mark (green / red cross / grey with cause) and Copy on every message."""
import pathlib
import subprocess
import unittest

ROOT = pathlib.Path(__file__).resolve().parent


class TalkClean(unittest.TestCase):
    def test_cases(self):
        r = subprocess.run(['node', 'tests/talk_clean_cases.cjs'], cwd=ROOT, capture_output=True, text=True, timeout=20)
        self.assertEqual(r.returncode, 0, r.stderr + r.stdout)

    def test_wired(self):
        html = (ROOT / 'interface/app.html').read_text(encoding='utf-8')
        sw = (ROOT / 'interface/sw.js').read_text(encoding='utf-8')
        pub = (ROOT / 'bin/package_public_mini.py').read_text(encoding='utf-8')
        for name in ('connection_badge.js', 'talk_copy.js'):
            self.assertIn('<script src="/' + name + '?v=1" defer></script>', html)
            self.assertIn('"/' + name + '?v=1"', sw)
            self.assertIn('<script src="./' + name + '"></script>', pub)

    def test_never_claims_connection(self):
        js = (ROOT / 'interface/connection_badge.js').read_text(encoding='utf-8')
        self.assertNotIn("dataset.state = 'CONNECTED'", js)
        for word in ('fetch(', 'XMLHttpRequest', 'localStorage', 'innerHTML'):
            self.assertNotIn(word, js)
        self.assertNotIn('fetch(', (ROOT / 'interface/talk_copy.js').read_text(encoding='utf-8'))


if __name__ == '__main__':
    unittest.main()
