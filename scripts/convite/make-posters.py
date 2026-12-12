# Os cartazes do convite (12/12/2026): um com o Robô Pipoqueiro, outro com o Zima Blue.
# 12/12/2026, noite: cada convite dá o seu personagem aos dois, sem ordem de amigos.
# Como refazer: esbuild de scripts/convite/dump-sprites.ts -> node -> sprites.json;
# fontes Limelight e Pixelify (public/fonts) convertidas para .ttf com fontTools;
# ajuste a pasta D abaixo e rode: python3 make-posters.py public/convite/

import json, math, sys, random
from PIL import Image, ImageDraw, ImageFont, ImageFilter

D = '/home/user/scratch/poster/'
OUT = sys.argv[1] if len(sys.argv) > 1 else D
W, H = 1080, 1350
SPR = json.load(open(D + 'sprites.json'))

LIME = D + 'limelight-latin-400-normal.ttf'
PIX = D + 'pixelify-sans-latin-wght-normal.ttf'


def pix(size, weight=600):
    f = ImageFont.truetype(PIX, size, layout_engine=ImageFont.Layout.BASIC)
    try:
        f.set_variation_by_axes([weight])
    except Exception:
        pass
    return f


def lime(size):
    return ImageFont.truetype(LIME, size, layout_engine=ImageFont.Layout.BASIC)


def parse(c):
    if c.startswith('rgba'):
        r, g, b, a = [float(x) for x in c[5:-1].split(',')]
        return (int(r), int(g), int(b), int(a * 255))
    c = c.lstrip('#')
    return (int(c[0:2], 16), int(c[2:4], 16), int(c[4:6], 16), 255)


def sprite(name, scale):
    s = SPR[name]
    im = Image.new('RGBA', (s['w'], s['h']), (0, 0, 0, 0))
    for i, c in enumerate(s['cells']):
        if c:
            im.putpixel((i % s['w'], i // s['w']), parse(c))
    return im.resize((s['w'] * scale, s['h'] * scale), Image.NEAREST)


def background(glow):
    bg = Image.new('RGB', (W, H), (18, 13, 35))
    cx, cy = W / 2, 690
    # raios saindo do meio, como no cartaz do robô
    rays = Image.new('L', (W, H), 0)
    d = ImageDraw.Draw(rays)
    n = 36
    for i in range(n):
        if i % 2:
            continue
        a0 = math.radians(i * 360 / n)
        a1 = math.radians((i + 1) * 360 / n)
        R = 2000
        d.polygon([(cx, cy), (cx + R * math.cos(a0), cy + R * math.sin(a0)), (cx + R * math.cos(a1), cy + R * math.sin(a1))], fill=255)
    lighter = Image.new('RGB', (W, H), (30, 24, 58))
    bg = Image.composite(lighter, bg, rays)
    # escurece as bordas (vinheta)
    vig = Image.new('L', (W, H), 0)
    vd = ImageDraw.Draw(vig)
    for r in range(900, 0, -12):
        vd.ellipse((cx - r * 1.05, cy - r * 1.2, cx + r * 1.05, cy + r * 1.2), fill=int(255 * (1 - r / 900) ** 0.6))
    dark = Image.new('RGB', (W, H), (14, 10, 28))
    bg = Image.composite(bg, dark, vig.filter(ImageFilter.GaussianBlur(40)))
    # o brilho atrás do personagem
    g = Image.new('L', (W, H), 0)
    ImageDraw.Draw(g).ellipse((cx - 330, cy - 300, cx + 330, cy + 300), fill=150)
    g = g.filter(ImageFilter.GaussianBlur(120))
    bg = Image.composite(Image.new('RGB', (W, H), glow), bg, g)
    return bg.convert('RGBA')


def marquee(im):
    d = ImageDraw.Draw(im)
    gold = (244, 196, 84, 255)
    d.rounded_rectangle((26, 26, W - 27, H - 27), radius=46, outline=gold, width=4)
    d.rounded_rectangle((36, 36, W - 37, H - 37), radius=38, outline=(244, 196, 84, 150), width=2)
    glow = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    bulbs = []
    x0, y0, x1, y1 = 43, 43, W - 43, H - 43
    step = 38.4
    for i in range(int((x1 - x0) / step) + 1):
        x = x0 + i * (x1 - x0) / int((x1 - x0) / step)
        bulbs += [(x, y0), (x, y1)]
    ny = int((y1 - y0) / step)
    for j in range(1, ny):
        y = y0 + j * (y1 - y0) / ny
        bulbs += [(x0, y), (x1, y)]
    for x, y in bulbs:
        gd.ellipse((x - 13, y - 13, x + 13, y + 13), fill=(255, 205, 90, 110))
    glow = glow.filter(ImageFilter.GaussianBlur(7))
    im.alpha_composite(glow)
    d = ImageDraw.Draw(im)
    for x, y in bulbs:
        d.ellipse((x - 6, y - 6, x + 6, y + 6), fill=(255, 240, 196, 255))


def centered(d, y, text, font, fill, shadow=None, off=(0, 0), stroke=0):
    w = d.textlength(text, font=font)
    x = (W - w) / 2
    if shadow:
        d.text((x + off[0], y + off[1]), text, font=font, fill=shadow)
    d.text((x, y), text, font=font, fill=fill, stroke_width=stroke, stroke_fill=fill)
    return x, w


def glow_text(im, y, text, font, color, blur=18, alpha=140):
    g = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    gd = ImageDraw.Draw(g)
    w = gd.textlength(text, font=font)
    gd.text(((W - w) / 2, y), text, font=font, fill=color[:3] + (alpha,))
    im.alpha_composite(g.filter(ImageFilter.GaussianBlur(blur)))


def ticket(im, y, line1, line2):
    x0, x1, h = 120, W - 120, 112
    t = Image.new('RGBA', (x1 - x0, h), (0, 0, 0, 0))
    grad = Image.new('RGBA', (x1 - x0, h))
    for j in range(h):
        k = j / h
        c = (int(255 - 20 * k), int(226 - 48 * k), int(130 - 80 * k), 255)
        ImageDraw.Draw(grad).line([(0, j), (x1 - x0, j)], fill=c)
    mask = Image.new('L', (x1 - x0, h), 0)
    md = ImageDraw.Draw(mask)
    md.rounded_rectangle((0, 0, x1 - x0 - 1, h - 1), radius=18, fill=255)
    md.ellipse((-18, h / 2 - 18, 18, h / 2 + 18), fill=0)
    md.ellipse((x1 - x0 - 18, h / 2 - 18, x1 - x0 + 18, h / 2 + 18), fill=0)
    t.paste(grad, (0, 0), mask)
    sh = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    sh.paste((0, 0, 0, 150), (x0, y + 10), mask)
    im.alpha_composite(sh.filter(ImageFilter.GaussianBlur(12)))
    im.alpha_composite(t, (x0, y))
    d = ImageDraw.Draw(im)
    centered(d, y + 10, line1, lime(50), (42, 26, 8, 255))
    centered(d, y + 72, line2, pix(25, 700), (60, 38, 10, 255))


def footer(d, y, parts_lines):
    # cada linha: [(texto, destaque)]
    for line in parts_lines:
        fonts = [(t, pix(19, 700 if b else 400), (243, 231, 201, 255) if b else (176, 168, 196, 255)) for t, b in line]
        w = sum(d.textlength(t, font=f) for t, f, _ in fonts)
        x = (W - w) / 2
        for t, f, c in fonts:
            d.text((x, y), t, font=f, fill=c)
            x += d.textlength(t, font=f)
        y += 27


def float_items(im, items):
    for spr, x, y, rot in items:
        s = spr.rotate(rot, resample=Image.NEAREST, expand=True)
        im.alpha_composite(s, (int(x - s.width / 2), int(y - s.height / 2)))


def bubble(r):
    s = r * 2 + 4
    b = Image.new('RGBA', (s, s), (0, 0, 0, 0))
    small = Image.new('RGBA', (r * 2 + 2, r * 2 + 2), (0, 0, 0, 0))
    sd = ImageDraw.Draw(small)
    sd.ellipse((0, 0, r * 2, r * 2), outline=(160, 222, 250, 230), width=1)
    sd.point((r - r // 2, r - r // 2), fill=(240, 252, 255, 255))
    return small.resize(((r * 2 + 2) * 5, (r * 2 + 2) * 5), Image.NEAREST)


T = {
    'pt': {
        'presents': 'O CineOracle apresenta',
        'robot_title': ['Robô', 'Pipoqueiro'],
        'robot_tag': ['Estoura a pipoca do seu estúdio em dobro.', 'Para sempre.'],
        'robot_t1': 'Entre pelo meu convite',
        'robot_t2': 'e ganhe o robô em cineoracle.com',
        'robot_foot': [[('Robô Pipoqueiro, do filme ', 0), ('Robô Selvagem', 1), (' (2024).', 0)],
                       [('Ele trabalha na pipoqueira do seu estúdio, que aparece com 100 títulos avaliados.', 0)]],
        'zima_title': ['Zima', 'Blue'],
        'zima_tag': ['Limpa o aquário sozinho.', 'E ainda guarda a isca da pesca.'],
        'zima_t1': 'Entre pelo meu convite',
        'zima_t2': 'e ganhe o Zima Blue em cineoracle.com',
        'zima_foot': [[('Zima Blue, da série ', 0), ('Love, Death & Robots', 1), ('.', 0)],
                      [('Ele limpa o aquário do seu estúdio. Quem convida ganha também.', 0)]],
    },
    'en': {
        'presents': 'CineOracle presents',
        'robot_title': ['Popcorn', 'Robot'],
        'robot_tag': ["Pops your studio's popcorn twice as fast.", 'Forever.'],
        'robot_t1': 'Join with my invite',
        'robot_t2': 'and get the robot at cineoracle.com',
        'robot_foot': [[('The Popcorn Robot, from the film ', 0), ('The Wild Robot', 1), (' (2024).', 0)],
                       [('It works the popcorn cart in your studio, which shows up at 100 rated titles.', 0)]],
        'zima_title': ['Zima', 'Blue'],
        'zima_tag': ['Cleans the tank by itself.', 'And saves the bait for fishing.'],
        'zima_t1': 'Join with my invite',
        'zima_t2': 'and get Zima Blue at cineoracle.com',
        'zima_foot': [[('Zima Blue, from the series ', 0), ('Love, Death & Robots', 1), ('.', 0)],
                      [('It cleans the tank in your studio. Whoever invites gets one too.', 0)]],
    },
}


def robot_poster(lang):
    t = T[lang]
    im = background((150, 96, 40))
    marquee(im)
    d = ImageDraw.Draw(im)
    centered(d, 92, t['presents'], pix(34, 500), (232, 224, 208, 255))
    big = lime(136 if lang == 'pt' else 140)
    for i, line in enumerate(t['robot_title']):
        y = 132 + i * 136
        glow_text(im, y, line, big, (244, 196, 84))
        d = ImageDraw.Draw(im)
        centered(d, y, line, big, (244, 196, 84, 255), shadow=(200, 32, 47, 255), off=(7, 7))
    kernel = sprite('kernel', 5)
    float_items(im, [(kernel, 225, 480, 10), (kernel, 170, 640, -15), (kernel, 860, 470, -8), (kernel, 905, 640, 20), (kernel, 250, 830, 25), (kernel, 830, 815, -20)])
    robot = sprite('robot0', 10)
    im.alpha_composite(robot, (int((W - robot.width) / 2), 468))
    d = ImageDraw.Draw(im)
    for i, line in enumerate(t['robot_tag']):
        centered(d, 965 + i * 50, line, pix(41, 700), (243, 231, 201, 255))
    ticket(im, 1072, t['robot_t1'], t['robot_t2'])
    footer(ImageDraw.Draw(im), 1212, t['robot_foot'])
    return im.convert('RGB')


def zima_poster(lang):
    t = T[lang]
    im = background((40, 110, 160))
    marquee(im)
    d = ImageDraw.Draw(im)
    centered(d, 92, t['presents'], pix(34, 500), (232, 224, 208, 255))
    big = lime(170)
    for i, line in enumerate(t['zima_title']):
        y = 130 + i * 150
        glow_text(im, y, line, big, (79, 180, 232))
        d = ImageDraw.Draw(im)
        centered(d, y, line, big, (110, 200, 245, 255), shadow=(24, 64, 120, 255), off=(7, 7))
    float_items(im, [(bubble(3), 220, 500, 0), (bubble(2), 180, 650, 0), (bubble(4), 860, 480, 0), (bubble(2), 900, 640, 0), (bubble(3), 240, 830, 0), (bubble(2), 845, 820, 0), (bubble(2), 300, 560, 0)])
    zima = sprite('zima0', 14)
    im.alpha_composite(zima, (int((W - zima.width) / 2), 690 - zima.height // 2 + 40))
    d = ImageDraw.Draw(im)
    for i, line in enumerate(t['zima_tag']):
        centered(d, 965 + i * 50, line, pix(41, 700), (243, 231, 201, 255))
    ticket(im, 1072, t['zima_t1'], t['zima_t2'])
    footer(ImageDraw.Draw(im), 1212, t['zima_foot'])
    return im.convert('RGB')


for lang in ('pt', 'en'):
    for name, fn in (('robo-pipoqueiro', robot_poster), ('zima-blue', zima_poster)):
        img = fn(lang)
        img.save(f'{OUT}{name}-{lang}.jpg', quality=88, optimize=True, progressive=True)
        img.resize((240, 300), Image.LANCZOS).save(f'{OUT}{name}-{lang}-mini.jpg', quality=85, optimize=True)
print('ok')
