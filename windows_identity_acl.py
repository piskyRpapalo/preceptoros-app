"""Read-only Windows identity-storage policy ingredient. It grants no access.

Only inspect an already-open file/directory handle. A production caller must
open with FILE_FLAG_OPEN_REPARSE_POINT, validate a pinned storage directory,
and keep the same verified handle for the read/write; this does not implement
those operations or make a pathname safe to reopen.
"""
from __future__ import annotations

import os
import ctypes
from ctypes import wintypes as W

_SYSTEM = "S-1-5-18"
_ADMINS = "S-1-5-32-544"
_READ_AND_WRITE_DATA = 0x3
_GENERIC_ALL = 0x10000000
_GENERIC_READ_AND_WRITE = 0xC0000000


def _acl_is_private(owner, current, aces):
    """Review owner and all allow ACEs conservatively; deny/unknown fails closed."""
    if not current or owner != current or not aces:
        return False
    trusted = {current, _SYSTEM, _ADMINS}
    effective_owner_access = 0
    for kind, flags, access, sid in aces:
        if kind != 0 or flags & ~0x1F or sid not in trusted:
            return False
        if sid == current and not flags & 0x08:  # INHERIT_ONLY_ACE
            effective_owner_access |= access
    return (bool(effective_owner_access & _GENERIC_ALL)
            or (effective_owner_access & _READ_AND_WRITE_DATA) == _READ_AND_WRITE_DATA
            or (effective_owner_access & _GENERIC_READ_AND_WRITE) == _GENERIC_READ_AND_WRITE)


class _FileAttributeTagInfo(ctypes.Structure):
    _fields_ = [("attributes", W.DWORD), ("tag", W.DWORD)]


class _AclSizeInformation(ctypes.Structure):
    _fields_ = [("count", W.DWORD), ("used", W.DWORD), ("free", W.DWORD)]


class _AceHeader(ctypes.Structure):
    _fields_ = [("kind", W.BYTE), ("flags", W.BYTE), ("size", W.WORD)]


def _signature(dll, name, result, *parameters):
    function = getattr(dll, name)
    function.restype = result
    function.argtypes = parameters
    return function


class _Api:
    def __init__(self):
        kernel = ctypes.WinDLL("kernel32", use_last_error=True)
        advapi = ctypes.WinDLL("advapi32", use_last_error=True)
        P = ctypes.c_void_p
        PP = ctypes.POINTER(P)
        PD = ctypes.POINTER(W.DWORD)
        self.process = _signature(kernel, "GetCurrentProcess", W.HANDLE)
        self.close = _signature(kernel, "CloseHandle", W.BOOL, W.HANDLE)
        self.free = _signature(kernel, "LocalFree", P, P)
        self.file_type = _signature(kernel, "GetFileType", W.DWORD, W.HANDLE)
        self.file_info = _signature(kernel, "GetFileInformationByHandleEx", W.BOOL,
                                    W.HANDLE, ctypes.c_int, P, W.DWORD)
        self.token = _signature(advapi, "OpenProcessToken", W.BOOL, W.HANDLE, W.DWORD, PP)
        self.token_info = _signature(advapi, "GetTokenInformation", W.BOOL,
                                     W.HANDLE, ctypes.c_int, P, W.DWORD, PD)
        self.security = _signature(advapi, "GetSecurityInfo", W.DWORD, W.HANDLE,
                                   ctypes.c_int, W.DWORD, PP, PP, PP, PP, PP)
        self.acl_info = _signature(advapi, "GetAclInformation", W.BOOL, P, P,
                                   W.DWORD, ctypes.c_int)
        self.ace = _signature(advapi, "GetAce", W.BOOL, P, W.DWORD, PP)
        self.sid_to_string = _signature(advapi, "ConvertSidToStringSidW", W.BOOL, P, PP)

    def sid(self, raw):
        value = ctypes.c_void_p()
        if not raw or not self.sid_to_string(raw, ctypes.byref(value)):
            return None
        try:
            return ctypes.wstring_at(value)
        finally:
            self.free(value)

    def current_sid(self):
        token = ctypes.c_void_p()
        if not self.token(self.process(), 0x0008, ctypes.byref(token)):  # TOKEN_QUERY
            return None
        try:
            length = W.DWORD()
            self.token_info(token, 1, None, 0, ctypes.byref(length))  # TokenUser
            if not 0 < length.value <= 4096:
                return None
            value = ctypes.create_string_buffer(length.value)
            if not self.token_info(token, 1, value, length, ctypes.byref(length)):
                return None
            return self.sid(ctypes.c_void_p.from_buffer(value).value)
        finally:
            self.close(token)

    def private(self, handle, directory):
        if self.file_type(handle) != 1:  # FILE_TYPE_DISK
            return False
        info = _FileAttributeTagInfo()
        if not self.file_info(handle, 9, ctypes.byref(info), ctypes.sizeof(info)):
            return False
        if info.attributes & 0x400 or info.tag or bool(info.attributes & 0x10) != directory:
            return False  # FILE_ATTRIBUTE_REPARSE_POINT, FILE_ATTRIBUTE_DIRECTORY
        owner, dacl, descriptor = (ctypes.c_void_p() for _ in range(3))
        status = self.security(handle, 1, 0x5, ctypes.byref(owner), None,
                               ctypes.byref(dacl), None, ctypes.byref(descriptor))
        try:
            if status or not descriptor or not dacl or not owner:
                return False
            summary = _AclSizeInformation()
            if not self.acl_info(dacl, ctypes.byref(summary), ctypes.sizeof(summary), 2):
                return False  # AclSizeInformation
            if not 0 < summary.count <= 64:
                return False
            aces = []
            for index in range(summary.count):
                raw = ctypes.c_void_p()
                if not self.ace(dacl, index, ctypes.byref(raw)) or not raw:
                    return False
                header = _AceHeader.from_address(raw.value)
                # ACCESS_ALLOWED_ACE: 4-byte header, 4-byte mask, then SID.
                if header.kind != 0 or header.size < 20:
                    return False
                mask = W.DWORD.from_address(raw.value + 4).value
                sid = self.sid(raw.value + 8)
                aces.append((header.kind, header.flags, mask, sid))
            return _acl_is_private(self.sid(owner), self.current_sid(), aces)
        finally:
            if descriptor:
                self.free(descriptor)


def private_windows_identity_handle(handle: int, *, directory: bool) -> bool:
    """Return true only for the process user's private disk handle, never by path."""
    if os.name != "nt" or type(handle) is not int or handle <= 0 or type(directory) is not bool:
        return False
    try:
        return _Api().private(handle, directory)
    except (OSError, ValueError, ctypes.ArgumentError):
        return False
