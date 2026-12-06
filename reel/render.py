"""Render reel.html to a 1080x1920 (9:16) MP4.

Usage:  python render.py            -> full video (reel.mp4)
        python render.py --stills   -> a few preview PNGs only
"""
import subprocess, sys, pathlib
from playwright.sync_api import sync_playwright

HERE = pathlib.Path(__file__).resolve().parent
FPS = 30
URL = (HERE / "reel.html").as_uri() + "?render"

with sync_playwright() as p:
    browser = p.chromium.launch(channel="msedge")
    page = browser.new_page(viewport={"width": 1080, "height": 1920}, device_scale_factor=1)
    page.goto(URL)
    page.wait_for_timeout(800)
    total = page.evaluate("TOTAL")

    if "--stills" in sys.argv:
        out = HERE / "stills"; out.mkdir(exist_ok=True)
        times = [int(t) for t in sys.argv[sys.argv.index("--stills") + 1:]] or [1800]
        for t in times:
            page.evaluate(f"seek({t})")
            page.screenshot(path=str(out / f"t{t:05d}.png"))
        print("stills written to", out)
    else:
        frames = int(total / 1000 * FPS)
        ff = subprocess.Popen([
            "ffmpeg", "-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", str(FPS), "-i", "-",
            "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "18", "-preset", "medium",
            "-movflags", "+faststart", str(HERE / "reel.mp4")], stdin=subprocess.PIPE)
        for f in range(frames):
            page.evaluate(f"seek({f * 1000 / FPS})")
            ff.stdin.write(page.screenshot(type="png"))
            if f % 150 == 0:
                print(f"frame {f}/{frames}", flush=True)
        ff.stdin.close(); ff.wait()
        print("done:", HERE / "reel.mp4", f"{total/1000:.1f}s")
    browser.close()
