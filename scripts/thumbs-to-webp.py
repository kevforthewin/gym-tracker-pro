"""PNG-Vorschaubilder → public/technik/<key>.webp (256×256, Qualität 76)"""
import glob, os, sys
from PIL import Image
src = sys.argv[1]
dst = os.path.join(os.path.dirname(__file__), '..', 'public', 'technik')
os.makedirs(dst, exist_ok=True)
total = 0
for f in sorted(glob.glob(os.path.join(src, '*.png'))):
    im = Image.open(f).convert('RGB').resize((256, 256), Image.LANCZOS)
    o = os.path.join(dst, os.path.basename(f)[:-4] + '.webp')
    im.save(o, 'WEBP', quality=76, method=6)
    total += os.path.getsize(o)
print('Bilder', len(glob.glob(os.path.join(src, '*.png'))), 'gesamt', total // 1024, 'kB')
