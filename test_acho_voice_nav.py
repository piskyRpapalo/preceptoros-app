"""v24 voice first: spoken or typed «abre X» navigates through local UI only; everything else stays a Talk message."""
import pathlib
import subprocess
import unittest

ROOT = pathlib.Path(__file__).resolve().parent


class AchoVoiceNav(unittest.TestCase):
    def test_cases(self):
        r = subprocess.run(['node', 'tests/acho_voice_nav_cases.cjs'], cwd=ROOT, capture_output=True, text=True, timeout=20)
        self.assertEqual(r.returncode, 0, r.stderr + r.stdout)

    def test_wired_and_cached(self):
        html = (ROOT / 'interface/app.html').read_text(encoding='utf-8')
        self.assertIn('<script src="/acho_voice_nav.js?v=1" defer></script>', html)
        self.assertIn('"/acho_voice_nav.js?v=1"', (ROOT / 'interface/sw.js').read_text(encoding='utf-8'))

    def test_bounded(self):
        js = (ROOT / 'interface/acho_voice_nav.js').read_text(encoding='utf-8')
        for word in ('fetch(', 'localStorage', 'XMLHttpRequest', 'innerHTML', 'eval('):
            self.assertNotIn(word, js)
        self.assertIn("row.policy === 'local UI'", js)
        # must run before the Android model bridge, which listens on document capture
        self.assertIn("(root.addEventListener ? root : form).addEventListener('submit'", js)


if __name__ == '__main__':
    unittest.main()
