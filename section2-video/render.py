"""Render section2.html to a 1920x1080 MP4 + WebM + poster.

python render.py                 -> full video
python render.py --stills 3000 9000   -> preview PNGs at those ms
"""
import subprocess, sys, pathlib
from playwright.sync_api import sync_playwright

HERE = pathlib.Path(__file__).resolve().parent
FPS = 30
URL = (HERE / "section2.html").as_uri() + "?render"
OUT = HERE / "scoutly-section2.mp4"

with sync_playwright() as p:
    browser = p.chromium.launch(channel="msedge")
    page = browser.new_page(viewport={"width": 1920, "height": 1080}, device_scale_factor=1)
    page.goto(URL, wait_until="networkidle")
    page.evaluate("document.fonts.ready")
    page.wait_for_timeout(500)
    page.evaluate("measure()")
    total = page.evaluate("TOTAL")
    if "--stills" in sys.argv:
        out = HERE / "stills"; out.mkdir(exist_ok=True)
        for t in [int(x) for x in sys.argv[sys.argv.index("--stills") + 1:]]:
            page.evaluate(f"seek({t})")
            page.screenshot(path=str(out / f"t{t:05d}.png"))
        print("stills ->", out)
    else:
        frames = int(total / 1000 * FPS)
        ff = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", str(FPS), "-i", "-",
            "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "20", "-preset", "slow", "-movflags", "+faststart", str(OUT)],
            stdin=subprocess.PIPE)
        for f in range(frames):
            page.evaluate(f"seek({f * 1000 / FPS})")
            ff.stdin.write(page.screenshot(type="jpeg", quality=95))
            if f % 150 == 0: print(f"frame {f}/{frames}", flush=True)
        ff.stdin.close(); ff.wait()
        print("done:", OUT)
    browser.close()
