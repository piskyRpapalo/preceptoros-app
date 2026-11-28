#!/usr/bin/env python3
"""canales.py · el adaptador de la app sobre el canal ÚNICO: `eventos.db` del registro.

**Solo biblioteca estándar. Sin sockets.**

POR QUÉ CAMBIÓ (2026-10-04, regla de unificación del Soberano)
---------------------------------------------------------------
Este módulo nació escribiendo sus propios `<casa>/canales/<canal>.jsonl`, y eso
hacía cuatro canales de mensajes en la misma casa (la Sala, el Acta, estos
ficheros y el registro). El canal canónico es UNO: `<casa>/registro/eventos.db`,
de solo anexar, saneado, y que leen todos los agentes. Así que esto ya no es un
almacén: es la VISTA de la app sobre ese canal. Un mensaje es un evento de tipo
`mensaje` cuyo cuerpo dice en qué hilo va (orquesta, app, web, lab). Los
`.jsonl` viejos quedan como archivo, en lectura.

    python3 canales.py di <hilo> <voz> "texto" [--sello S] [--rol R] [--maquina JSON]
    python3 canales.py lee <hilo> [--desde N]

LAS GARANTÍAS, QUE NO CAMBIAN
-----------------------------
* **Un mensaje no es autoridad.** No concede permisos ni cuenta como firma. Este
  módulo solo toca la tabla `eventos`; la base de autoridad no la nombra.
* **El actor `soberano` no se toma, se tiene.** `di()` lo rechaza siempre, con
  mayúsculas, tildes o un cero por o. Solo `di_soberano()` lo usa, y solo la
  llama la puerta de la app a la que escribe la persona.
* **Nada entra sin pasar por guardrails**, y después por los patrones privados
  del registro: si aún quedara algo privado, no se anexa (falla cerrado).
* **Una fila entera o ninguna.** Se anexa bajo `flock` exclusivo sobre el
  fichero de la base y dentro de una transacción inmediata de SQLite; el `n`
  lo da la propia tabla. Dos escritores a la vez no se pisan.
"""
from __future__ import annotations

import argparse
import datetime as _dt
import hashlib
import json
import os
import re
import sqlite3
import sys
import unicodedata
from pathlib import Path

import casa as _casa
import guardrails as G

try:
    import fcntl
except ImportError:                                  # pragma: no cover
    fcntl = None

ESQUEMA = "preceptoros.canal/2"
TIPO = "mensaje"
CANALES = ("orquesta", "app", "web", "lab", "cli")   # hilos dentro del canal único; cli: preguntas de agentes a Hexelion
SELLOS = ("MEDIDO", "EMULADO", "NO_DATA", "PROPUESTA", "REQUIERE_FIRMA", "DECLARADO")
VOZ_RESERVADA = "soberano"
_SLUG = re.compile(r"^[a-z0-9][a-z0-9-]{0,60}$")     # el mismo `SLUG` del registro
_SOLICITUD_APP = re.compile(r"app-[0-9a-f]{32}")
_CONVERSATION_ID = re.compile(r"[A-Za-z0-9][A-Za-z0-9._:-]{0,63}")
_SHA256 = re.compile(r"[0-9a-f]{64}")
TALK_AGENT_SOURCE = "talk-agent-sshsig"
TALK_OPERATION_ID = re.compile(r"[0-9a-f]{32}")
TOPE_TEXTO = 8000
TOPE_MAQUINA = 4000
TOPE_LECTURA = 200

# Los mismos patrones que el registro usa para rechazar lo privado. Copia
# DECLARADA (el registro vive fuera de este repo público): test_canales cruza
# las dos listas cuando el registro está en la máquina.
PRIVADO = [
    (re.compile(r"\b100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.\d{1,3}\.\d{1,3}\b"), "IP de la tailnet"),
    (re.compile(r"/home/[A-Za-z0-9_.-]+"), "ruta /home/<usuario>"),
    (re.compile(r"ssh-(ed25519|rsa|ecdsa)\S*\s+AAAA"), "clave SSH"),
    (re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY-----"), "clave privada"),
    (re.compile(r"ed25519:[1-9A-HJ-NP-Za-km-z]{40,}"), "clave NEAR"),
]

# El esquema de la tabla, idéntico al del registro, por si la casa aún no lo
# tiene. Solo `create ... if not exists`: nunca se altera una tabla que exista.
ESQUEMA_EVENTOS = """
create table if not exists eventos (
  n            integer primary key autoincrement,
  ts           text not null,
  maquina      text not null,
  tipo         text not null,
  actor        text not null,
  cuerpo_json  text not null,
  no_data_json text not null,
  bloquea_json text
);
create trigger if not exists eventos_sin_update before update on eventos
  begin select raise(abort, 'canal: solo anexar'); end;
create trigger if not exists eventos_sin_delete before delete on eventos
  begin select raise(abort, 'canal: se archiva, no se borra'); end;
"""


_REGISTRO = {}


def _registro():
    """Load the optional registry only from an explicit setting.

    Without PRECEPTOROS_REGISTRO_PY, this module uses its local append-only
    adapter; it does not probe an implicit location outside the repository.
    """
    ruta = os.environ.get("PRECEPTOROS_REGISTRO_PY")
    if not ruta:
        return None
    if ruta in _REGISTRO:
        return _REGISTRO[ruta]
    mod = None
    if os.path.isfile(ruta):
        try:
            import importlib.util
            spec = importlib.util.spec_from_file_location("registro_unico", ruta)
            mod = importlib.util.module_from_spec(spec)
            spec.loader.exec_module(mod)
            if TIPO not in getattr(mod, "TIPOS_EVENTO", ()):
                mod = None
        except Exception:
            mod = None
    _REGISTRO[ruta] = mod
    return mod


class CanalRechazado(ValueError):
    """El mensaje no se anexa. La causa va en el texto de la excepción."""


class ConflictoSolicitud(CanalRechazado):
    """El identificador ya pertenece a otra solicitud o no tiene huella."""


def solicitud_app_valida(valor):
    return isinstance(valor, str) and _SOLICITUD_APP.fullmatch(valor) is not None


def ruta_canal(base=None):
    return Path(base or _casa.raiz()) / "registro" / "eventos.db"


def _hilo(canal):
    if canal not in CANALES:
        raise CanalRechazado(f"hilo desconocido: {canal!r} (son {', '.join(CANALES)})")
    return canal


def es_soberano(voz):
    t = unicodedata.normalize("NFKD", str(voz or "")).lower().strip()
    t = "".join(c for c in t if not unicodedata.combining(c))
    return t.replace("0", "o") == VOZ_RESERVADA


def _limpio(texto, casa):
    if casa and casa != "/" and casa in texto:
        texto = texto.replace(casa, "~")
    try:
        return G.redactar_salida(texto)[0]
    except Exception as e:                           # el filtro no terminó: no hay escritura
        raise CanalRechazado(f"el filtro no pudo terminar ({type(e).__name__})") from None


def _limpia_maquina(valor, casa):
    if isinstance(valor, str):
        return _limpio(valor, casa)
    if isinstance(valor, dict):
        return {str(k)[:64]: _limpia_maquina(v, casa) for k, v in valor.items()}
    if isinstance(valor, list):
        return [_limpia_maquina(v, casa) for v in valor]
    if valor is None or isinstance(valor, (bool, int, float)):
        return valor
    return _limpio(str(valor), casa)


def _solicitud_anterior(base, hilo, actor, via, request_id, huella):
    filas = _filas(base, """
        select n, ts, json_extract(cuerpo_json, '$.maquina.request_fingerprint')
          from eventos
         where tipo = ? and actor = ?
           and json_extract(cuerpo_json, '$.hilo') = ?
           and json_extract(cuerpo_json, '$.maquina.via') = ?
           and json_extract(cuerpo_json, '$.maquina.request_id') = ?
         limit 2
        """, (TIPO, actor, hilo, via, request_id))
    if filas is None or len(filas) > 1:
        raise CanalRechazado("no se puede determinar el acuse de la solicitud")
    if not filas:
        return None
    n, ts, anterior = filas[0]
    if anterior != huella:
        raise ConflictoSolicitud("el identificador ya está reservado")
    return n, ts


def _anexar(canal, actor, texto, sello, rol, maquina, base, *, deduplicar=False, existing_only=False):
    hilo = _hilo(canal)
    if not isinstance(texto, str) or not texto.strip():
        raise CanalRechazado("hace falta texto")
    if len(texto) > TOPE_TEXTO:
        raise CanalRechazado(f"el texto pasa de {TOPE_TEXTO} caracteres")
    if sello not in SELLOS:
        raise CanalRechazado(f"sello fuera del vocabulario: {sello!r}")
    maquina = maquina if maquina is not None else {}
    if not isinstance(maquina, dict):
        raise CanalRechazado("`maquina` es un objeto")
    if len(json.dumps(maquina, ensure_ascii=False)) > TOPE_MAQUINA:
        raise CanalRechazado(f"`maquina` pasa de {TOPE_MAQUINA} caracteres")
    if fcntl is None:
        raise CanalRechazado("esta plataforma no tiene flock: sin cerrojo no se escribe")
    casa = os.path.expanduser("~")
    cuerpo = {"hilo": hilo, "texto": _limpio(texto, casa),
              "rol": _limpio(str(rol or ""), casa)[:120], "sello": sello,
              "maquina": _limpia_maquina(maquina, casa)}
    if deduplicar:
        # Compare the accepted payload before redaction, even when two different
        # inputs would leave the same visible text. Bind the digest to this ID.
        request_payload = [maquina["request_id"], maquina.get("para"), texto]
        if "request_context" in maquina:
            request_payload.append(maquina["request_context"])
        payload = json.dumps(request_payload)
        huella = hashlib.sha256(payload.encode("ascii")).hexdigest()
        cuerpo["maquina"]["request_fingerprint"] = huella
    crudo = json.dumps(cuerpo, ensure_ascii=False, sort_keys=True)
    for patron, que in PRIVADO:                       # segunda puerta, la del registro
        if patron.search(crudo):
            raise CanalRechazado(f"lleva {que}: el canal no guarda lo privado")
    destino = ruta_canal(base)
    if not existing_only:
        destino.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    ts = _dt.datetime.now(_dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    no_data = [{"campo": "bloquea", "causa": "el adaptador de la app no calcula bloqueos"}]
    flags = os.O_RDWR if existing_only else os.O_RDWR | os.O_CREAT
    fd = os.open(destino, flags, 0o600)
    try:
        fcntl.flock(fd, fcntl.LOCK_EX)
        existe = os.fstat(fd).st_size > 0
        if existing_only and not existe:
            raise CanalRechazado("talk_ledger_uninitialized")
        anterior = None
        if deduplicar and existe:
            anterior = _solicitud_anterior(base, hilo, actor, maquina["via"], maquina["request_id"], huella)
            if anterior is not None and maquina["via"] == TALK_AGENT_SOURCE:
                raise ConflictoSolicitud("talk_operation_already_committed")
        # Un fichero vacío aún no es un registro: no llamar a inicializar,
        # porque podría crear también la base de autoridad.
        reg = _registro() if existe and anterior is None else None
        if anterior is not None:
            (n, ts), via = anterior, "acuse existente"
        elif reg is not None:
            r = reg.Registro(destino.parent).anexar_evento(TIPO, actor, cuerpo)
            if r.get("estado") != "OK":
                raise CanalRechazado(f"el registro no lo anexó: {r.get('causa')}")
            filas = _filas(base, "select n, ts from eventos where tipo = ? and actor = ? and cuerpo_json = ?"
                                 " order by n desc limit 1", (TIPO, actor, crudo))
            if not filas:
                raise CanalRechazado("el registro dijo OK y la fila no aparece")
            (n, ts), via = filas[0], "registro.anexar_evento"
        else:
            if existing_only:
                con = sqlite3.connect(destino.absolute().as_uri() + "?mode=rw", uri=True,
                                      timeout=30, isolation_level=None)
            else:
                con = sqlite3.connect(destino, timeout=30, isolation_level=None)
            try:
                if not existing_only:
                    con.executescript(ESQUEMA_EVENTOS)
                con.execute("begin immediate")
                cur = con.execute(
                    "insert into eventos (ts, maquina, tipo, actor, cuerpo_json, no_data_json, bloquea_json)"
                    " values (?,?,?,?,?,?,NULL)",
                    (ts, os.uname().nodename, TIPO, actor, crudo, json.dumps(no_data, ensure_ascii=False)))
                n = cur.lastrowid
                con.execute("commit")
            finally:
                con.close()
            via = "adaptador (mismo esquema; registro.py no disponible aquí)"
    finally:
        # Closing releases the flock. Do not let another thread start SQLite
        # work between unlocking and closing this descriptor for the same inode.
        os.close(fd)
    return {"n": n, "t": ts, "canal": hilo, "voz": actor, "via": via,
            **{k: cuerpo[k] for k in ("rol", "texto", "maquina", "sello")}}


def di(canal, voz, texto, sello="DECLARADO", rol="", maquina=None, base=None):
    """Un agente anexa un mensaje. Nunca con el actor `soberano`."""
    if not isinstance(voz, str) or es_soberano(voz):
        raise CanalRechazado("la voz soberano no la toma ningún agente")
    if not _SLUG.match(voz):
        raise CanalRechazado("el actor es un slug en minúsculas ([a-z0-9][a-z0-9-]*)")
    if isinstance(maquina, dict) and maquina.get("via") == TALK_AGENT_SOURCE:
        raise CanalRechazado("talk_agent_source_reserved")
    return _anexar(canal, voz, texto, sello, rol, maquina, base)


def _anexa_talk_agente(base, actor, task, task_sha256, auth_ref):
    """Internal append after the signed operation and grant claim were verified."""
    if not _SLUG.fullmatch(actor) or es_soberano(actor):
        raise CanalRechazado("invalid_talk_agent")
    machine = {"via": TALK_AGENT_SOURCE, "para": task["recipient"], "request_id": task["operation_id"],
               "mission_id": task["mission_id"], "in_reply_to": task["in_reply_to"],
               "request_context": task_sha256, "auth_ref": auth_ref}
    return _anexar("orquesta", actor, task["text"], "MEDIDO", "agent", machine, base,
                   deduplicar=True, existing_only=True)


def proyecta_talk_agente(n, ts, actor, text, machine):
    """Project verified correlation without exposing request or grant digests."""
    if not isinstance(machine, dict) or machine.get("via") != TALK_AGENT_SOURCE:
        return None
    recipient, operation, mission = (machine.get(key) for key in ("para", "request_id", "mission_id"))
    reply, claim = machine.get("in_reply_to"), machine.get("auth_ref")
    if (not all(isinstance(value, str) and _SLUG.fullmatch(value) for value in (actor, recipient))
            or not all(isinstance(value, str) and TALK_OPERATION_ID.fullmatch(value)
                       for value in (operation, mission))
            or "in_reply_to" not in machine or (reply is not None and (type(reply) is not int or reply <= 0))
            or type(claim) is not int or claim <= 0 or not isinstance(text, str)):
        return None
    return {"n": n, "t": ts, "from": actor, "to": recipient, "text": text, "seal": "MEDIDO",
            "message_id": n, "operation_id": operation, "mission_id": mission,
            "in_reply_to": reply, "source": TALK_AGENT_SOURCE, "auth_ref": claim}


def _lee_talk_agente(base, actor, peer, mission_id, *, since=0, limit=21, recover=None):
    """Read only verified events for this pair and mission, in ledger order."""
    operation_id, task_sha256 = recover or (None, None)
    rows = _filas(base, """
        select n, ts, actor, cuerpo_json from eventos
         where tipo = ? and n > ?
           and case when json_valid(cuerpo_json) then
             json_extract(cuerpo_json, '$.hilo') = 'orquesta'
             and json_extract(cuerpo_json, '$.maquina.via') = ?
             and json_extract(cuerpo_json, '$.maquina.mission_id') = ?
             and ((actor = ? and json_extract(cuerpo_json, '$.maquina.para') = ?)
               or (actor = ? and json_extract(cuerpo_json, '$.maquina.para') = ?))
             and (? is null or (actor = ?
               and json_extract(cuerpo_json, '$.maquina.request_id') = ?
               and json_extract(cuerpo_json, '$.maquina.request_context') = ?))
           else 0 end
         order by n limit ?
        """, (TIPO, since, TALK_AGENT_SOURCE, mission_id, actor, peer, peer, actor,
              operation_id, actor, operation_id, task_sha256, limit))
    if rows is None:
        raise FileNotFoundError("talk_ledger_missing")
    out = []
    for n, ts, voice, raw in rows:
        body = json.loads(raw)
        event = proyecta_talk_agente(n, ts, voice, body.get("texto"), body.get("maquina"))
        if event is None:
            raise CanalRechazado("invalid_talk_history_event")
        out.append(event)
    return out


def _check_talk_ledger(base):
    """Open the existing ledger read-only and check the columns used by Talk."""
    if _filas(base, "select n, ts, maquina, tipo, actor, cuerpo_json, no_data_json, bloquea_json from eventos limit 0",
              ()) is None:
        raise FileNotFoundError("talk_ledger_missing")


def di_soberano(canal, texto, sello="DECLARADO", base=None, para=None, request_id=None, request_context=None, *, deduplicar=False):
    """La persona escribe desde la app. Solo la llama la puerta de la PWA.
    Una frase no es firma ni permiso. para es opcional; request_id correlaciona
    el turno aunque la puerta sea directa (Hexelion) y request_context vincula
    contexto de ejecución adicional al mismo acuse. Ninguno prueba recepción."""
    if deduplicar and not solicitud_app_valida(request_id):
        raise CanalRechazado("la deduplicación requiere un identificador de solicitud")
    maquina = {"via": "app"}
    if para is not None:
        if not isinstance(para, str) or not _SLUG.match(para) or es_soberano(para):
            raise CanalRechazado("`para` es el slug de un agente")
        maquina["para"] = para
    if request_id is not None:
        if not solicitud_app_valida(request_id):
            raise CanalRechazado("`request_id` must be an app-generated opaque id")
        maquina["request_id"] = request_id
    if request_context is not None:
        if (request_id is None or not isinstance(request_context, str) or not request_context or
                len(request_context) > 128 or any(ord(char) < 32 for char in request_context)):
            raise CanalRechazado("`request_context` requires a request_id and <=128 printable characters")
        maquina["request_context"] = request_context
    return _anexar(canal, VOZ_RESERVADA, texto, sello, "persona", maquina, base, deduplicar=deduplicar)


VOZ_PUERTA = "hexelion-door"


def di_recibo_puerta(canal, pregunta_n, causa, base=None):
    """The Hexelion door records that a question got no answer, and why. Never Hexelion's voice, never a model:
    the actor is the door itself, the seal is NO_DATA, and the cause is a short code (slug-like) from the door."""
    if type(pregunta_n) is not int or pregunta_n <= 0:
        raise CanalRechazado("`pregunta_n` es el n de la pregunta")
    causa = re.sub(r"[^a-z0-9_;.:-]+", "_", str(causa or "").lower())[:80].strip("_") or "cause_not_given"
    return _anexar(canal, VOZ_PUERTA, "No answer · " + causa, "NO_DATA", "Hexelion door (not a model)",
                   {"via": "hexelion_door", "pregunta_n": pregunta_n, "causa": causa}, base)


def _filas(base, sql, args):
    destino = ruta_canal(base)
    if not destino.is_file():
        return None
    con = sqlite3.connect(destino.absolute().as_uri() + "?mode=ro", uri=True, timeout=5)
    try:
        return con.execute(sql, args).fetchall()
    finally:
        con.close()


def lee(canal, desde=0, base=None, tope=TOPE_LECTURA):
    """{canal, mensajes, corruptas, ultimo}. Solo lectura (mode=ro)."""
    hilo = _hilo(canal)
    try:
        filas = _filas(base, "select n, ts, actor, cuerpo_json from eventos where tipo = ?"
                             " order by n", (TIPO,))
    except sqlite3.Error as e:
        return {"canal": hilo, "estado": "NO_DATA", "causa": f"channel_unreadable_{type(e).__name__}",
                "mensajes": [], "corruptas": 0, "ultimo": 0}
    if filas is None:
        return {"canal": hilo, "estado": "NO_DATA", "causa": "channel_has_no_messages",  # a code: every surface words it in English
                "mensajes": [], "corruptas": 0, "ultimo": 0}
    mensajes, corruptas, ultimo = [], 0, 0
    for n, ts, actor, cj in filas:
        try:
            c = json.loads(cj)
        except ValueError:
            corruptas += 1
            continue
        if not isinstance(c, dict) or c.get("hilo") != hilo:
            continue
        ultimo = max(ultimo, n)
        if n > desde:
            maquina = c.get("maquina") or {}
            if actor == VOZ_RESERVADA and isinstance(maquina, dict):
                # The receipt fingerprint is internal to the ledger lookup.
                maquina.pop("request_fingerprint", None)
            mensajes.append({"n": n, "t": ts, "canal": hilo, "voz": actor,
                             "rol": c.get("rol", ""), "texto": c.get("texto", ""),
                             "maquina": maquina, "sello": c.get("sello")})
    return {"canal": hilo, "estado": "MEDIDO", "mensajes": mensajes[-tope:],
            "recortados": max(0, len(mensajes) - tope), "corruptas": corruptas, "ultimo": ultimo}


def _ledger_identity(base=None):
    """Opaque local identity of this SQLite file; stable across appends."""
    try:
        info = ruta_canal(base).stat()
    except FileNotFoundError:
        return None
    return hashlib.sha256(f"{info.st_dev}:{info.st_ino}".encode("ascii")).hexdigest()


def lee_pagina(canal, *, cursor=0, limite=20, max_bytes=8192,
               conversation_id=None, expected_ledger_id=None, base=None):
    """Internal local reader; never an authentication or export boundary.

    The cursor is the last delivered n, bound by the caller to conversation_id
    and ledger_id. A replaced ledger fails closed. No HTTP/MCP caller may use
    this without an independent read grant.
    """
    hilo = _hilo(canal)
    if (type(cursor) is not int or not 0 <= cursor <= 2**63 - 1
            or type(limite) is not int or not 1 <= limite <= 20
            or type(max_bytes) is not int or not 1024 <= max_bytes <= 8192):
        raise CanalRechazado("invalid_page_bounds")
    if (conversation_id is not None and
            (type(conversation_id) is not str or not _CONVERSATION_ID.fullmatch(conversation_id))):
        raise CanalRechazado("invalid_conversation_id")
    if (expected_ledger_id is not None and
            (type(expected_ledger_id) is not str or not _SHA256.fullmatch(expected_ledger_id))):
        raise CanalRechazado("invalid_expected_ledger_id")

    page = {"schema": ESQUEMA, "canal": hilo, "conversation_id": conversation_id,
            "ledger_id": None, "source": "eventos.db:mensaje",
            "observed_at": _dt.datetime.now(_dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "authority": "none", "estado": "MEDIDO", "causa": None,
            "cursor": cursor, "next_cursor": cursor, "complete": False, "mensajes": []}

    def refuse(cause):
        return dict(page, estado="NO_DATA", causa=cause, next_cursor=cursor,
                    complete=False, mensajes=[])

    def size(value):
        return len(json.dumps(value, ensure_ascii=False, separators=(",", ":"),
                              allow_nan=False).encode("utf-8"))

    try:
        ledger_id = _ledger_identity(base)
    except OSError:
        return refuse("channel_identity_unavailable")
    page["ledger_id"] = ledger_id
    if ledger_id is None:
        return refuse("channel_has_no_messages")
    if expected_ledger_id is not None and expected_ledger_id != ledger_id:
        return refuse("cursor_ledger_mismatch")

    try:
        if conversation_id is None:
            # Legacy unscoped view; preserve existing callers.
            filas = _filas(base, """
                select n, ts, actor, cuerpo_json from eventos
                 where tipo = ? and n > ?
                   and case when json_valid(cuerpo_json)
                            then case when json_type(cuerpo_json, '$.hilo') = 'text'
                                      then json_extract(cuerpo_json, '$.hilo') = ?
                                      else 1 end
                            else 1 end
                 order by n limit ?
            """, (TIPO, cursor, hilo, limite + 1))
        else:
            # A missing conversation_id is legacy/unscoped, not a member of
            # this private conversation. Unclassifiable rows remain barriers.
            filas = _filas(base, """
                select n, ts, actor, cuerpo_json from eventos
                 where tipo = ? and n > ?
                   and case when json_valid(cuerpo_json)
                            then case
                              when json_type(cuerpo_json, '$.hilo') = 'text' then
                                case when json_extract(cuerpo_json, '$.hilo') != ? then 0
                                  when json_type(cuerpo_json, '$.maquina') = 'object' then
                                    case
                                      when json_type(cuerpo_json, '$.maquina.conversation_id') is null then 0
                                      when json_type(cuerpo_json, '$.maquina.conversation_id') = 'text'
                                        then json_extract(cuerpo_json, '$.maquina.conversation_id') = ?
                                      else 1
                                    end
                                  else 1
                                end
                              else 1
                            end
                            else 1 end
                 order by n limit ?
            """, (TIPO, cursor, hilo, conversation_id, limite + 1))
    except (OSError, sqlite3.Error):
        return refuse("channel_unreadable")

    try:
        if _ledger_identity(base) != ledger_id:
            return refuse("channel_replaced_during_read")
    except OSError:
        return refuse("channel_identity_unavailable")
    if filas is None:
        return refuse("channel_has_no_messages")

    for n, ts, actor, raw in filas[:limite]:
        try:
            c = json.loads(raw)
            if (not isinstance(c, dict) or c.get("hilo") != hilo
                    or not isinstance(c.get("texto"), str)
                    or not isinstance(c.get("maquina"), dict)
                    or c.get("sello") not in SELLOS
                    or not isinstance(c.get("rol"), str)):
                raise ValueError()
            m = c["maquina"]
            if "conversation_id" in m:
                value = m["conversation_id"]
                if type(value) is not str or not _CONVERSATION_ID.fullmatch(value):
                    raise ValueError()
                if conversation_id is not None and value != conversation_id:
                    raise ValueError()
            elif conversation_id is not None:
                raise ValueError()
            if "ancla" in m and (type(m["ancla"]) is not str or not _SHA256.fullmatch(m["ancla"])):
                raise ValueError()

            # Only explicit correlation fields and shared event references
            # cross this local projection. Payloads and authority never do.
            machine = {k: m[k] for k in ("conversation_id", "ancla", "para", "request_id",
                                          "reply_to_request_id", "pregunta_n", "via") if k in m}
            row = {"n": n, "t": ts, "canal": hilo, "voz": actor,
                   "identity": "DECLARED", "rol": c["rol"], "texto": c["texto"],
                   "sello": c["sello"], "maquina": machine}
            candidate = dict(page, mensajes=page["mensajes"] + [row], next_cursor=n)
            fits = size(candidate) <= max_bytes
        except (ValueError, TypeError, UnicodeError, RecursionError):
            if page["mensajes"]:
                return page
            return refuse("channel_row_invalid")
        if not fits:
            if page["mensajes"]:
                return page
            return refuse("message_exceeds_budget")
        page = candidate
    page["complete"] = len(filas) <= limite
    return page

def resumen(base=None):
    return [{"canal": c, "ultimo": lee(c, desde=10 ** 12, base=base)["ultimo"], "corruptas": 0}
            for c in CANALES]


def archivo(base=None):
    """Los almacenes viejos, SOLO como archivo en lectura: la Sala, los
    `.jsonl` de la primera versión de este módulo y, si la casa lo declara con
    PRECEPTOROS_ACTA, el Acta. Nada de aquí se escribe."""
    raiz = Path(base or _casa.raiz())
    fuentes = [("sala", raiz / "laboratorio" / "sala.jsonl")]
    fuentes += [(f"canales-v1:{p.stem}", p) for p in sorted((raiz / "canales").glob("*.jsonl"))]
    acta = os.environ.get("PRECEPTOROS_ACTA")
    if acta:
        fuentes.append(("acta", Path(acta)))
    salida = []
    for nombre, ruta in fuentes:
        try:
            with open(ruta, "r", encoding="utf-8") as fh:
                lineas = fh.readlines()[-TOPE_LECTURA:]
        except OSError:
            continue
        for linea in lineas:
            try:
                m = json.loads(linea)
            except ValueError:
                continue
            if not isinstance(m, dict):
                continue
            salida.append({"origen": f"archivo:{nombre}", "n": m.get("n") or m.get("id"),
                           "t": m.get("t") or m.get("ts"), "voz": m.get("voz") or m.get("de"),
                           "texto": m.get("texto") or m.get("humano") or "",
                           "sello": m.get("sello") or "DECLARADO", "maquina": {"archivo": nombre}})
    return salida


def _cli(argv=None):
    p = argparse.ArgumentParser(prog="canales.py", description="la app sobre el canal único")
    sub = p.add_subparsers(dest="orden", required=True)
    d = sub.add_parser("di")
    d.add_argument("canal")
    d.add_argument("voz")
    d.add_argument("texto")
    d.add_argument("--sello", default="DECLARADO")
    d.add_argument("--rol", default="")
    d.add_argument("--maquina", default="{}")
    l_ = sub.add_parser("lee")
    l_.add_argument("canal")
    l_.add_argument("--desde", type=int, default=0)
    a = p.parse_args(argv)
    try:
        if a.orden == "di":
            try:
                maquina = json.loads(a.maquina)
            except ValueError:
                raise CanalRechazado("--maquina no es JSON") from None
            print(json.dumps(di(a.canal, a.voz, a.texto, a.sello, a.rol, maquina), ensure_ascii=False))
        else:
            print(json.dumps(lee(a.canal, a.desde), ensure_ascii=False, indent=1))
    except CanalRechazado as e:
        print(f"RECHAZADO · {e}", file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(_cli())
