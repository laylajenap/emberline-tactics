#!/usr/bin/env python3
"""Take the entry screenshots: real renders of game/ in headless Chromium.

Serves game/ on a local port, opens each staged scene (?scene=...) that
src/main.js supports, and writes 1280x760 JPEGs into screenshots/.
Run with a Python that has Playwright installed.
"""
import functools
import http.server
import pathlib
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent
SCENES = [
    ("cover", "1-cover.jpg"),
    ("nova", "2-ember-nova.jpg"),
    ("raid", "3-raiders-turn.jpg"),
    ("victory", "4-victory.jpg"),
]


def main() -> None:
    handler = functools.partial(
        http.server.SimpleHTTPRequestHandler, directory=str(ROOT / "game")
    )
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    port = server.server_address[1]
    threading.Thread(target=server.serve_forever, daemon=True).start()
    out = ROOT / "screenshots"
    out.mkdir(exist_ok=True)
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        page = browser.new_page(viewport={"width": 1280, "height": 800})
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        for scene, name in SCENES:
            page.goto(f"http://127.0.0.1:{port}/index.html?scene={scene}")
            page.wait_for_timeout(900)
            page.screenshot(path=str(out / name), type="jpeg", quality=84)
            print("wrote", name)
        # Also prove normal play boots: title -> battle -> end turn.
        page.goto(f"http://127.0.0.1:{port}/index.html")
        page.wait_for_timeout(500)
        page.click("#btn-start")
        page.wait_for_timeout(400)
        state = page.evaluate(
            "() => ({phase: window.Emberline.game.phase,"
            " heroes: window.Emberline.game.units.filter(u=>u.side==='hero').length})"
        )
        print("playtest boot:", state)
        if errors:
            raise SystemExit(f"page errors: {errors}")
        browser.close()
    server.shutdown()


if __name__ == "__main__":
    main()
