"""Größen für iOS/Android aus /tmp/hoptrack-icon-1024.png (siehe native-assets.cjs) schreiben."""
import glob
from PIL import Image

src = Image.open('/tmp/hoptrack-icon-1024.png').convert('RGBA')
black = (0, 0, 0)

def opaque(img, size):
    bg = Image.new('RGB', img.size, black)
    bg.paste(img, mask=img.split()[3])
    return bg.resize((size, size), Image.LANCZOS)

# iOS: ein 1024er Icon ohne Transparenz (verlangt Apple)
opaque(src, 1024).save('ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png')

# Android: klassisches + rundes Icon, adaptives Vordergrundbild (Inhalt in der sicheren Mitte)
for d, s in {'mdpi': 48, 'hdpi': 72, 'xhdpi': 96, 'xxhdpi': 144, 'xxxhdpi': 192}.items():
    base = f'android/app/src/main/res/mipmap-{d}/'
    opaque(src, s).save(base + 'ic_launcher.png')
    r = opaque(src, s).convert('RGBA')
    mask = Image.new('L', (s, s), 0)
    from PIL import ImageDraw
    ImageDraw.Draw(mask).ellipse((0, 0, s - 1, s - 1), fill=255)
    r.putalpha(mask)
    r.save(base + 'ic_launcher_round.png')
    fg = round(s * 108 / 48)
    canvas = Image.new('RGBA', (fg, fg), (0, 0, 0, 0))
    inner = round(fg * 0.62)
    canvas.paste(opaque(src, inner).convert('RGBA'), ((fg - inner) // 2, (fg - inner) // 2))
    canvas.save(base + 'ic_launcher_foreground.png')

# Startbildschirme: schwarz, Icon mittig
for f in glob.glob('android/app/src/main/res/drawable*/splash.png') + glob.glob('ios/App/App/Assets.xcassets/Splash.imageset/*.png'):
    w, h = Image.open(f).size
    out = Image.new('RGB', (w, h), black)
    s = round(min(w, h) * 0.28)
    out.paste(opaque(src, s), ((w - s) // 2, (h - s) // 2))
    out.save(f)
print('ok')
