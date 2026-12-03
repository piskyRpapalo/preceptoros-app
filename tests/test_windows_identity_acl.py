"""Synthetic owner ACL tests for Windows; no actual identity or private data."""
import ctypes
from ctypes import wintypes as W
import os
from pathlib import Path
import subprocess
import tempfile
import unittest

from windows_identity_acl import _Api, _acl_is_private, private_windows_identity_handle


class Policy(unittest.TestCase):
    def test_owner_requires_read_write_and_no_other_user_grant(self):
        owner = "S-1-5-21-1"
        allowed = [(0, 0, 0x1F01FF, owner), (0, 0x10, 0x1F01FF, "S-1-5-18")]
        self.assertTrue(_acl_is_private(owner, owner, allowed))
        for candidate in (allowed + [(0, 0, 1, "S-1-1-0")],
                          allowed + [(1, 0, 1, owner)],
                          [(0, 8, 3, owner)], [(0, 0, 1, owner)], [], None):
            self.assertFalse(_acl_is_private(owner, owner, candidate))
        self.assertFalse(_acl_is_private("different", owner, allowed))
        self.assertFalse(private_windows_identity_handle(0, directory=False))


@unittest.skipUnless(os.name == "nt", "requires actual Windows handle APIs")
class WindowsHandles(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name)
        self.api = _Api()
        self.owner = self.api.current_sid()
        self.assertTrue(self.owner)
        self.create = ctypes.WinDLL("kernel32", use_last_error=True).CreateFileW
        self.create.argtypes = [W.LPCWSTR, W.DWORD, W.DWORD, ctypes.c_void_p,
                                W.DWORD, W.DWORD, W.HANDLE]
        self.create.restype = W.HANDLE

    def acl(self, path, *args):
        execution = subprocess.run(["icacls", str(path), *args], capture_output=True, check=False)
        self.assertEqual(execution.returncode, 0, "could not set synthetic fixture ACL")

    def private(self, path, *, directory):
        handle = self.create(str(path), 0x00020000, 7, None, 3, 0x02200000, None)
        self.assertNotEqual(handle, ctypes.c_void_p(-1).value,
                            f"could not open synthetic fixture: {ctypes.get_last_error()}")
        try:
            return private_windows_identity_handle(handle, directory=directory)
        finally:
            self.api.close(handle)

    def lock(self, path):
        self.acl(path, "/setowner", "*" + self.owner)
        self.acl(path, "/inheritance:r", "/grant:r", "*" + self.owner + ":(F)",
                 "*S-1-5-18:(F)", "*S-1-5-32-544:(F)")

    def test_real_private_owner_and_broad_acl_rejection(self):
        file = self.root / "synthetic.txt"
        file.write_text("synthetic", encoding="ascii")
        self.lock(file)
        self.assertTrue(self.private(file, directory=False))
        self.assertFalse(self.private(file, directory=True))
        self.acl(file, "/grant", "*S-1-1-0:(R)")
        self.assertFalse(self.private(file, directory=False))

    def test_real_private_directory_and_reparse_junction_rejection(self):
        target = self.root / "target"
        target.mkdir()
        self.lock(target)
        self.assertTrue(self.private(target, directory=True))
        junction = self.root / "junction"
        result = subprocess.run(["cmd.exe", "/d", "/c", "mklink", "/J", str(junction),
                                 str(target)], capture_output=True, check=False)
        self.assertEqual(result.returncode, 0, "could not create fixture junction")
        self.assertFalse(self.private(junction, directory=True))
