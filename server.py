#!/usr/bin/env python3
"""
Hitster Happy Hardcore - lokale webserver
Draai dit script en open http://localhost:8888 in je browser.
"""
import http.server
import socketserver
import webbrowser
import os
import threading

PORT = 8888
HOST = "localhost"

os.chdir(os.path.dirname(os.path.abspath(__file__)))

class SilentHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        # Verberg rommel in de console, toon alleen fouten
        if int(args[1]) >= 400:
            print(f"  [{args[1]}] {args[0]}")

def open_browser():
    import time
    time.sleep(0.8)
    webbrowser.open(f"http://{HOST}:{PORT}/")

print("=" * 50)
print("  HITSTER - Happy Hardcore Edition")
print("=" * 50)
print(f"\n  Server draait op: http://{HOST}:{PORT}")
print(f"\n  Gebruik als Spotify Redirect URI:")
print(f"  http://{HOST}:{PORT}/")
print(f"\n  Sluit af met Ctrl+C")
print("=" * 50 + "\n")

threading.Thread(target=open_browser, daemon=True).start()

with socketserver.TCPServer((HOST, PORT), SilentHandler) as httpd:
    httpd.allow_reuse_address = True
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\nServer gestopt.")
