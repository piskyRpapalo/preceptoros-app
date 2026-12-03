#!/usr/bin/env python3
"""Lanzador · doble clic, y Preceptor abre. Solo biblioteca estándar.

Esto NO es una capa nueva sobre el producto: es la puerta para quien no abre
una terminal. Arranca el mismo servidor de `bin/preceptoros-pwa`, en el mismo
puerto, contra la misma memoria. Si algo falla, lo dice en una ventana del
navegador en vez de en una consola que esta persona no va a mirar.

LO QUE VA DENTRO Y LO QUE NO
----------------------------
Dentro va el producto entero, y cabe porque es biblioteca estándar: sin esa
disciplina no habría un fichero único que empaquetar. Fuera se quedan las dos
piezas grandes, y el lanzador **lo dice en vez de fingir**:

* el motor (`llama-completion`), que es código ejecutable de terceros;
* el cerebro (2,3 GiB), que se descarga con su licencia y su huella delante,
  y lo acepta la persona.

Sin ellos, Preceptor **pregunta y recuerda pero no conversa**. Es exactamente la
descripción honesta que ya está en el README, y esta puerta no promete más.
"""
from __future__ import annotations

import http.client
import json
import os
import sys
import threading
import time
import webbrowser
import entorno as _entorno

PUERTO = int(_entorno.leer("PWA_PUERTO", "8740"))

# PIEZAS DECLARADAS PARA EL EMPAQUETADOR, Y NO ES CEREMONIA.
# El servidor se carga desde un fichero de datos, asi que el analizador
# estatico de PyInstaller no ve NINGUNO de sus imports: construia un binario
# de 13 MB que moria con "No module named 'json'". Nombrarlas aqui es lo que
# hace que entren en el paquete, y de paso deja escrito de que depende esta
# puerta -- que es una lista corta, y esa es la gracia.
if False:                                    # nunca se ejecuta; se analiza
    import argparse, contextlib, hashlib, json, re, shutil, sqlite3   # noqa
    import subprocess, unicodedata, urllib.request, uuid, datetime    # noqa
    import http.server, socketserver, sqlite3, base64, difflib        # noqa


def raiz_empaquetada():
    """Donde vive el producto: dentro del paquete, o al lado del guion."""
    if getattr(sys, "frozen", False):
        return getattr(sys, "_MEIPASS", os.path.dirname(sys.executable))
    return os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def estado_puerto(puerto):
    """Recognize the local APP protocol without writing data or following redirects."""
    conexion = http.client.HTTPConnection("127.0.0.1", puerto, timeout=0.4)
    try:
        try:
            conexion.connect()
        except ConnectionRefusedError:
            return "free"
        conexion.request("GET", "/api/estado", headers={"Connection": "close"})
        respuesta = conexion.getresponse()
        servidor = (respuesta.getheader("Server") or "").split()
        tipo = (respuesta.getheader("Content-Type") or "").split(";", 1)[0].strip().lower()
        if (respuesta.status != 200 or servidor[:1] != ["preceptoros-pwa"]
                or tipo != "application/json"):
            return "unrecognized"
        datos = respuesta.read(16385)
        if len(datos) > 16384:
            return "unrecognized"
        cuerpo = json.loads(datos)
        if not isinstance(cuerpo, dict):
            return "unrecognized"
        memoria = cuerpo.get("memoria_estado")
        if cuerpo.get("estado") == "ok" and memoria == "READY" and type(cuerpo.get("turnos")) is int:
            return "preceptoros"
        if (cuerpo.get("estado") == "NO_DATA" and memoria in ("MISSING", "UNINITIALIZED", "UNKNOWN")
                and cuerpo.get("turnos") is None and isinstance(cuerpo.get("causa"), str)):
            return "preceptoros"
        return "unrecognized"
    except (OSError, ValueError, http.client.HTTPException):
        return "unrecognized"
    finally:
        conexion.close()


def informar_puerto_ocupado():
    print(f"PreceptorOS no reconoce el servicio en 127.0.0.1:{PUERTO}. "
          "No se abrió ni se detuvo ese servicio.", file=sys.stderr)


def main():
    raiz = raiz_empaquetada()
    sys.path.insert(0, raiz)

    # Ya hay uno: se abre el navegador y no se arranca un segundo. Dos
    # servidores sobre la misma memoria es la forma mas rapida de que la
    # persona vea una cosa y el fichero diga otra.
    estado = estado_puerto(PUERTO)
    if estado == "preceptoros":
        webbrowser.open(f"http://127.0.0.1:{PUERTO}/")
        print("Preceptor ya estaba abierto.")
        return 0
    if estado != "free":
        informar_puerto_ocupado()
        return 1

    os.chdir(raiz)
    try:
        import importlib.util
        from importlib.machinery import SourceFileLoader
        ruta = os.path.join(raiz, "bin", "preceptoros-pwa")
        spec = importlib.util.spec_from_loader(
            "preceptoros_pwa", SourceFileLoader("preceptoros_pwa", ruta))
        modulo = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(modulo)
    except Exception as e:
        print(f"No pude arrancar PreceptorOS: {type(e).__name__}: {e}",
              file=sys.stderr)
        input("Pulsa Enter para cerrar. ")
        return 1

    hilo = threading.Thread(target=lambda: modulo.main([]), daemon=True)
    hilo.start()

    # Se espera a que RESPONDA antes de abrir el navegador. Abrirlo antes
    # ensena un error de conexion a quien no sabe que eso es normal, y la
    # primera impresion del producto pasa a ser una pagina rota.
    for _ in range(40):
        time.sleep(0.25)
        estado = estado_puerto(PUERTO)
        if estado == "preceptoros":
            break
        if estado != "free":
            informar_puerto_ocupado()
            return 1
        if not hilo.is_alive():
            print("No se pudo iniciar el servicio local de PreceptorOS.", file=sys.stderr)
            return 1
    else:
        print("El servidor no llegó a responder.", file=sys.stderr)
        input("Pulsa Enter para cerrar. ")
        return 1

    webbrowser.open(f"http://127.0.0.1:{PUERTO}/")
    print(f"Preceptor está abierto en http://127.0.0.1:{PUERTO}")
    print("Cierra esta ventana para apagarlo.")
    try:
        while hilo.is_alive():
            hilo.join(timeout=1)
    except KeyboardInterrupt:
        pass
    return 0


if __name__ == "__main__":
    sys.exit(main())
