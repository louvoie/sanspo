"""Petit serveur local pour tester l'app dans Chrome sur le PC.

Usage : python tools/serve.py        puis ouvrir http://localhost:8000/
Il n'écoute que sur cette machine (127.0.0.1) : rien n'est accessible depuis le réseau.
"""

import functools
import http.server
import os
import sys

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "docs"))

TYPES = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".json": "application/json",
    ".webmanifest": "application/manifest+json",
    ".svg": "image/svg+xml",
    ".png": "image/png",
}


class Handler(http.server.SimpleHTTPRequestHandler):
    # Types fixés ici : sous Windows, le registre peut annoncer .js en text/plain, ce qui casse les modules.
    def guess_type(self, path):
        return TYPES.get(os.path.splitext(path)[1].lower()) or super().guess_type(path)

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()


def main():
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
    handler = functools.partial(Handler, directory=ROOT)
    with http.server.ThreadingHTTPServer(("127.0.0.1", port), handler) as srv:
        print(f"App servie sur http://localhost:{port}/  (Ctrl+C pour arrêter)")
        srv.serve_forever()


if __name__ == "__main__":
    main()
