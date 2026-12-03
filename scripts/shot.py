# Screenshots preview/*.html at 800x480 and makes a 2-bit grey copy like the panel.
import sys, glob, os
from playwright.sync_api import sync_playwright
from PIL import Image
d = sys.argv[1] if len(sys.argv) > 1 else 'preview'
with sync_playwright() as pw:
    b = pw.chromium.launch()
    pg = b.new_page(viewport={'width': 800, 'height': 480})
    for f in sorted(glob.glob(os.path.join(d, '*.html'))):
        pg.goto('file:///' + os.path.abspath(f).replace(os.sep, '/'))
        pg.wait_for_load_state('networkidle')
        png = f[:-5] + '.png'
        pg.screenshot(path=png)
        im = Image.open(png).convert('L').point(lambda v: round(v / 85) * 85)
        im.save(f[:-5] + '.2bit.png')
        print(png)
    b.close()
