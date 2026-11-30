#!/usr/bin/env python3
# Cartas "Verão" dos três oráculos (30/11/2026).
#
# Pedido do Bruno: "a versão Yugh-Oh, que deve ser convertida em uma versão
# 'verão', ou descontraída, onde você lapidará as novas cartas com as
# características de design equivalentes as originais e a blood Mary."
#
# Este script DESENHA as três cartas: parte da carta original
# (public/assets/BOGART.webp, FINCHER.webp, CYPHER.webp) e pinta, na MESMA grade
# de pixels da arte (86 x 128 "pixels" de ~19,8 px), os acessórios de verão e a
# decoração dos cantos. O resto da carta (papel, moldura, letras, lua, a
# cabeça) fica exatamente como está. O paralelo com a Bloody Mary:
#   chapéu de mago  -> palheta de palha        sangue no canto -> sol no canto
#   olhos vermelhos -> óculos escuros          poça de sangue  -> mar, areia e estrela
#   corrente        -> colar de flores
# Bogart: palheta, óculos escuros e colar de flores. Fincher: aviador azul e
# uma plumeria na orelha. Cypher: máscara de mergulho e snorkel (o 🤿 da tag
# Trailblazer, que libera o conjunto).
#
# Uso (precisa de Pillow e numpy):
#   python3 scripts/cosmetics/cartas-verao.py            # grava public/assets/*4.webp
#   python3 scripts/cosmetics/cartas-verao.py /tmp/saida # grava em outra pasta
# Grava também as miniaturas dos TRÊS conjuntos (public/assets/cartas-mini/, 240 px
# de largura): a vitrine da Coleção do pôquer mostra as nove cartas de uma vez e as
# originais pesam de 120 a 250 KB cada.
# Para mexer num acessório, edite build_bogart / build_fincher / build_cypher:
# as coordenadas são as células da grade (x de 0 a 85, y de 0 a 127).
import math, os, sys
import numpy as np
from PIL import Image, ImageFilter

REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
# A grade de cada carta, medida na arte original (passo e começo, em pixels da
# imagem). Não é exatamente 20: as três imagens foram ampliadas com folga.
META = {
    'BOGART': {'px': 19.765, 'phx': -2.265, 'py': 19.84, 'phy': -6.34},
    'FINCHER': {'px': 19.86, 'phx': -2.36, 'py': 19.87, 'phy': -8.37},
    'CYPHER': {'px': 19.775, 'phx': -1.275, 'py': 19.85, 'phy': -7.35},
}
W, H = 86, 128
K = (10, 8, 10)          # o preto do contorno das cartas originais


def logical(name):
    # a carta original lida na grade: a cor do miolo de cada célula
    g = META[name]
    im = np.asarray(Image.open(f'{REPO}/public/assets/{name}.webp').convert('RGB'))
    h, w, _ = im.shape
    out = np.zeros((H, W, 3), dtype=np.uint8)
    for j in range(H):
        for i in range(W):
            cx = g['phx'] + (i + 0.5) * g['px']; cy = g['phy'] + (j + 0.5) * g['py']
            x0 = int(max(0, cx - 4)); x1 = int(min(w, cx + 4)); y0 = int(max(0, cy - 4)); y1 = int(min(h, cy + 4))
            if x1 > x0 and y1 > y0:
                out[j, i] = np.median(im[y0:y1, x0:x1].reshape(-1, 3), axis=0)
    return out


class Layer:
    def __init__(self):
        self.px = {}      # (x, y) -> (r, g, b) ou ('blend', (r,g,b), alpha)

    def put(self, x, y, c):
        if c is None or not (0 <= x < W and 0 <= y < H):
            return
        self.px[(x, y)] = c

    def sprite(self, x0, y0, rows, pal):
        for j, row in enumerate(rows):
            for i, ch in enumerate(row):
                if ch in pal:
                    self.put(x0 + i, y0 + j, pal[ch])

    def outline(self, color=K, only=None):
        # contorno de 1 célula em volta de tudo o que foi pintado
        cells = set(self.px) if only is None else set(only)
        for (x, y) in list(cells):
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                p = (x + dx, y + dy)
                if p not in self.px and 0 <= p[0] < W and 0 <= p[1] < H:
                    self.px[p] = color

    def merge(self, other):
        self.px.update(other.px)


def mix(a, b, t):
    return tuple(int(round(a[i] + (b[i] - a[i]) * t)) for i in range(3))


# ---------- decoração dos cantos (igual nas três cartas) ----------
def sun():
    L = Layer()
    cx, cy, r = 82.0, 4.0, 10.0
    core, mid, rim = (255, 232, 120), (255, 204, 64), (245, 150, 30)
    for y in range(4, 16):
        for x in range(70, 82):
            d = math.hypot(x + 0.5 - cx, y + 0.5 - cy)
            if d <= r:
                L.put(x, y, core if d < r - 4.2 else mid if d < r - 1.6 else rim)
    # raios: cinco traços curtos em leque, alternando comprido e curto
    ray = (245, 150, 30)
    for n, ang in enumerate((97, 117, 135, 153, 173)):
        t = math.radians(ang)
        a, b = 12.2, (17.2 if n % 2 == 0 else 15.2)
        ax, ay = cx + math.cos(t) * a, cy + math.sin(t) * a
        bx, by = cx + math.cos(t) * b, cy + math.sin(t) * b
        for y in range(4, 26):
            for x in range(60, 82):
                px_, py_ = x + 0.5, y + 0.5
                vx, vy = bx - ax, by - ay
                u = max(0.0, min(1.0, ((px_ - ax) * vx + (py_ - ay) * vy) / (vx * vx + vy * vy)))
                d = math.hypot(px_ - (ax + vx * u), py_ - (ay + vy * u))
                if d <= 0.95:
                    L.put(x, y, ray)
    return L


def sea():
    L = Layer()
    deep, midc, light, foam = (22, 110, 168), (36, 160, 206), (110, 208, 226), (250, 252, 250)
    sand, sand2 = (238, 205, 140), (214, 172, 104)
    # a areia: uma faixa baixa no pé da carta
    for x in range(4, 67):
        top = 121 - (1 if (x // 7) % 2 == 0 else 0)
        if x >= 63:
            top = 122 + (x - 63) // 2
        for y in range(top, 124):
            L.put(x, y, sand2 if (x * 3 + y * 5) % 11 == 0 else sand)
    # o mar: um triângulo de maré que sobe no canto de baixo, à esquerda
    def crest(x):
        base = 107 + (x - 4) * 0.36
        return int(round(base + 1.6 * math.sin((x - 4) / 2.6)))
    for x in range(4, 44):
        c = crest(x)
        for y in range(c, 124):
            dd = y - c
            if dd == 0:
                col = foam
            elif dd <= 2:
                col = light
            elif dd <= 6:
                col = midc
            else:
                col = deep
            # ondinhas de dentro
            if dd > 2 and (x + 2 * y) % 9 == 0:
                col = light if dd <= 6 else midc
            L.put(x, y, col)
    # a espuma que lambe a areia na ponta
    for x, y in ((44, 122), (45, 122), (46, 123), (43, 121), (44, 121), (45, 123), (47, 123)):
        L.put(x, y, foam)
    return L


STAR = [
    '...O...',
    '...O...',
    'OOOoOOO',
    '.OOoOO.',
    '..OoO..',
    '.OO.OO.',
    '.O...O.',
]


def starfish(x0, y0):
    L = Layer()
    L.sprite(x0, y0, STAR, {'O': (255, 122, 69), 'o': (255, 176, 122)})
    L.outline((150, 62, 28))
    return L


# ---------- óculos ----------
WAYFARER = [
    'FFFFFFFFFFFF',
    'FaaaaaaaaaaF',
    'FawwaaaaaaaF',
    'FawaabbbbbbF',
    'FbbbbbbccccF',
    '.FccccddddF.',
    '..FFFFFFFF..',
]
AVIATOR = [
    '.FFFFFFFFF.',
    'FaaaaaaaaaF',
    'FaawaaaaaaF',
    'FawbbbbbbbF',
    'FbbbbbbbbbF',
    '.FbbccccF..',
    '..FccccF...',
    '...FFFF....',
]


def build_bogart():
    L = Layer()
    # chapéu de palha (palheta) pousado entre os olhos, como o chapéu de mago da Bloody Mary
    straw, straw2, straw3 = (243, 214, 132), (224, 184, 92), (184, 138, 58)
    band, band2 = (214, 64, 48), (158, 40, 32)
    hat = Layer()
    for y in range(32, 44):
        for x in range(34, 53):
            if y == 32 and x in (34, 52):
                continue
            c = straw if (x + y) % 2 == 0 else straw2
            if x >= 50:
                c = straw3 if (x + y) % 2 else straw2
            if 39 <= y <= 41:
                c = band if x < 50 else band2
            hat.put(x, y, c)
    for y in range(44, 47):
        x0, x1 = (27, 59) if y == 45 else (28, 58)
        for x in range(x0, x1 + 1):
            c = straw if (x + y) % 2 == 0 else straw2
            if y == 46:
                c = straw3 if (x + y) % 2 else straw2
            hat.put(x, y, c)
    hat.outline()
    L.merge(hat)
    # óculos escuros de armação grossa, com o pôr do sol refletido na lente
    pal = {'F': K, 'a': (34, 40, 72), 'b': (98, 56, 138), 'c': (226, 86, 112), 'd': (255, 164, 84), 'w': (255, 255, 255)}
    g = Layer()
    g.sprite(19, 47, WAYFARER, pal)
    g.sprite(55, 47, WAYFARER, pal)
    for x in range(31, 55):        # a ponte, grossa
        g.put(x, 47, K); g.put(x, 48, K)
    L.merge(g)
    # colar de flores
    lei = Layer()
    cols = [((255, 111, 165), (214, 60, 120)), ((255, 255, 255), (232, 214, 220)), ((255, 170, 60), (222, 120, 20))]
    xs = [22, 27, 32, 38, 44, 50, 56, 61, 66]
    pts = []
    for n, x in enumerate(xs):
        y = int(round(79 + 12.5 * (1 - ((x - 44) / 23.5) ** 2)))
        pts.append((x, y))
    leaf = (46, 158, 79)
    for (x1, y1), (x2, y2) in zip(pts, pts[1:]):
        for s in range(0, 9):
            t = s / 8
            lei.put(int(round(x1 + (x2 - x1) * t)), int(round(y1 + (y2 - y1) * t)), leaf)
    for n, (x, y) in enumerate(pts):
        petal, dark = cols[n % 3]
        lei.sprite(x - 2, y - 2, ['.PP.', 'PYYP', 'PYYp', '.pp.'], {'P': petal, 'p': dark, 'Y': (255, 224, 102)})
    lei.outline()
    L.merge(lei)
    return L


def build_fincher():
    L = Layer()
    # aviador de lente azul-turquesa
    pal = {'F': K, 'a': (120, 226, 222), 'b': (46, 176, 200), 'c': (27, 108, 168), 'w': (255, 255, 255)}
    g = Layer()
    g.sprite(27, 69, AVIATOR, pal)
    right = [list(r[::-1].replace('w', 'a')) for r in AVIATOR]
    right[2][2] = 'w'; right[3][1] = 'w'          # o brilho fica do mesmo lado nas duas lentes
    g.sprite(49, 69, [''.join(r) for r in right], pal)
    for x in range(38, 49):
        g.put(x, 70, K)
    for x in range(40, 47):
        g.put(x, 72, K)
    # as hastes, até a lateral da cabeça
    for i, x in enumerate(range(26, 19, -1)):
        g.put(x, 70 - (i // 3), K)
    for i, x in enumerate(range(60, 67)):
        g.put(x, 70 - (i // 3), K)
    L.merge(g)
    # plumeria na base da orelha
    fl = Layer()
    fl.sprite(21, 53, [
        '..PP.PP..',
        '.PPPPPPP.',
        'PPpPYPpPP',
        '.PPYOYPP.',
        'PPpPYPpPP',
        '.PPPPPPP.',
        '..PP.PP..',
    ], {'P': (255, 250, 246), 'p': (255, 190, 206), 'Y': (255, 214, 80), 'O': (245, 150, 30)})
    fl.outline()
    # duas folhas saindo por trás
    for x, y in ((19, 58), (18, 59), (19, 59), (18, 60), (30, 52), (31, 51), (31, 52), (32, 51)):
        if (x, y) not in fl.px:
            fl.put(x, y, (46, 158, 79))
    L.merge(fl)
    return L


def build_cypher(base):
    L = Layer()
    frame, frame2 = (26, 196, 190), (14, 140, 142)
    glass = (190, 236, 255)
    mask = Layer()
    for y in range(42, 51):
        for x in range(29, 58):
            edge_x = x in (29, 30, 56, 57)
            edge_y = y in (42, 50)
            corner = (x in (29, 57) and y in (42, 50))
            if corner:
                continue
            if edge_x or edge_y or x == 43:
                mask.put(x, y, frame2 if (y >= 49 or x in (30, 56)) else frame)
            else:
                under = tuple(int(v) for v in base[y, x])
                c = mix(under, glass, 0.72)
                mask.put(x, y, c)
    # o bolso do nariz
    for y in range(51, 54):
        for x in range(40, 47):
            if y == 53 and x in (40, 46):
                continue
            mask.put(x, y, frame2 if y == 53 or x in (40, 46) else frame)
    # os olhos, por trás do vidro (amarelos, de pupila em fenda)
    for ex in (34, 50):
        for y in (45, 46, 47, 48):
            for x in range(ex, ex + 4):
                if (y in (45, 48)) and x in (ex, ex + 3):
                    continue
                mask.put(x, y, (240, 214, 60))
        for y in (45, 46, 47, 48):
            mask.put(ex + (1 if ex == 34 else 2), y, K)
    # brilho do vidro
    for x, y in ((32, 44), (31, 45), (33, 44), (46, 44), (45, 45), (47, 44)):
        mask.put(x, y, (255, 255, 255))
    mask.outline()
    L.merge(mask)
    # a tira, só por cima do capuz (não passa da silhueta da cobra)
    body = base.astype(int).sum(axis=2) < 640
    strap = Layer()
    for i, x in enumerate(range(27, 14, -1)):
        for dy, c in ((0, (40, 40, 50)), (1, (86, 86, 100))):
            y = 46 + i // 4 + dy
            if body[y, x] and body[y, x - 1]:
                strap.put(x, y, c)
    for i, x in enumerate(range(59, 72)):
        for dy, c in ((0, (40, 40, 50)), (1, (86, 86, 100))):
            y = 46 + i // 4 + dy
            if body[y, x] and body[y, x + 1]:
                strap.put(x, y, c)
    for p, c in strap.px.items():
        if p not in L.px:
            L.px[p] = c
    # o snorkel
    tube, tube2, cap = (255, 112, 80), (204, 70, 48), (255, 224, 102)
    sn = Layer()
    for y in range(27, 57):
        for x in (61, 62, 63):
            sn.put(x, y, tube2 if x == 63 else tube)
    for y in (33, 34):
        for x in (61, 62, 63):
            sn.put(x, y, (255, 255, 255))
    for y in range(23, 27):
        for x in range(60, 65):
            sn.put(x, y, cap if y > 23 else (255, 240, 170))
    # a curva até a boca
    curve = [(60, 57), (59, 58), (58, 59), (57, 60), (56, 61), (55, 62), (54, 62), (53, 63), (52, 63), (51, 63), (50, 63)]
    for (x, y) in curve:
        for d in (0, 1, 2):
            sn.put(x + (1 if d == 0 else 0), y + d - 1, tube2 if d == 2 else tube)
            sn.put(x, y + d - 1, tube2 if d == 2 else tube)
    # o bocal
    for y in range(61, 66):
        for x in (47, 48, 49):
            sn.put(x, y, (40, 40, 50))
    sn.outline()
    L.merge(sn)
    return L


def interior(src):
    # o miolo da carta em pixels da imagem: do fim da moldura de um lado ao começo da do outro
    a = np.asarray(src.convert('RGB')).astype(int).sum(axis=2) < 150
    h, w = a.shape
    row = a[h // 2 - 40:h // 2 + 40].all(axis=0)
    col = a[:, w // 2 - 40:w // 2 + 40].all(axis=1)

    def first_run(v):
        i = int(np.argmax(v))
        j = i
        while j < len(v) and v[j]:
            j += 1
        return i, j   # [i, j)

    l0, l1 = first_run(row)
    r0, r1 = first_run(row[::-1]); right = w - r1
    t0, t1 = first_run(col)
    b0, b1 = first_run(col[::-1]); bottom = h - b1
    return int(l1), int(t1), int(right), int(bottom)


def render(name, layer, out_path):
    g = META[name]
    src = Image.open(f'{REPO}/public/assets/{name}.webp').convert('RGB')
    ix0, iy0, ix1, iy1 = interior(src)
    arr = np.zeros((src.size[1], src.size[0], 4), dtype=np.uint8)
    for (x, y), c in layer.px.items():
        x0 = int(round(g['phx'] + x * g['px'])); x1 = int(round(g['phx'] + (x + 1) * g['px']))
        y0 = int(round(g['phy'] + y * g['py'])); y1 = int(round(g['phy'] + (y + 1) * g['py']))
        # as células encostadas na moldura vão até ela (sem fresta e sem passar por cima)
        if x <= 4: x0 = ix0
        if x >= 81: x1 = ix1
        if y <= 4: y0 = iy0
        if y >= 123: y1 = iy1
        x0 = max(ix0, x0); y0 = max(iy0, y0); x1 = min(ix1, x1); y1 = min(iy1, y1)
        if x1 <= x0 or y1 <= y0:
            continue
        arr[y0:y1, x0:x1, :3] = c
        arr[y0:y1, x0:x1, 3] = 255
    over = Image.fromarray(arr, 'RGBA')
    # a mesma maciez das bordas da arte original
    soft = over.filter(ImageFilter.GaussianBlur(0.9))
    a = np.asarray(soft).copy()
    solid = np.asarray(over)[:, :, 3] > 0
    a[solid, 3] = np.maximum(a[solid, 3], 235)
    # nada vaza para cima da moldura
    clip = np.zeros(a.shape[:2], dtype=bool); clip[iy0:iy1, ix0:ix1] = True
    a[~clip, 3] = 0
    over = Image.fromarray(a, 'RGBA')
    out = src.convert('RGBA')
    # a estrela de cima, à direita, sai: o sol fica no lugar dela. O papel vem do
    # trecho liso ao lado dela (entre a lua e a estrela), com a textura de verdade.
    def cell(x, y):
        return (int(round(g['phx'] + x * g['px'])), int(round(g['phy'] + y * g['py'])))
    sx0, sy0 = cell(68, 6); sx1, sy1 = cell(81, 21)
    px0, py0 = cell(55, 6)
    patch = out.crop((px0, py0, px0 + (sx1 - sx0), py0 + (sy1 - sy0)))
    out.paste(patch, (sx0, sy0))
    out.alpha_composite(over)
    out = out.convert('RGB')
    out.save(out_path, 'WEBP', quality=86, method=6)
    return out


if __name__ == '__main__':
    outdir = sys.argv[1] if len(sys.argv) > 1 else f'{REPO}/public/assets'
    os.makedirs(outdir, exist_ok=True)
    for name in ('BOGART', 'FINCHER', 'CYPHER'):
        layer = Layer()
        layer.merge(sea())
        layer.merge(starfish(52, 113))
        layer.merge(sun())
        layer.merge(build_cypher(logical(name)) if name == 'CYPHER' else build_bogart() if name == 'BOGART' else build_fincher())
        img = render(name, layer, f'{outdir}/{name}4.webp')
        print(name, img.size, os.path.getsize(f'{outdir}/{name}4.webp'), 'bytes')
    # as miniaturas dos três conjuntos (clássico '', Bloody Mary '3', Verão '4')
    os.makedirs(f'{outdir}/cartas-mini', exist_ok=True)
    for name in ('BOGART', 'FINCHER', 'CYPHER'):
        for suffix in ('', '3', '4'):
            path = f'{outdir}/{name}{suffix}.webp' if suffix == '4' else f'{REPO}/public/assets/{name}{suffix}.webp'
            card = Image.open(path).convert('RGB')
            mini = card.resize((240, round(240 * card.size[1] / card.size[0])), Image.LANCZOS)
            mini.save(f'{outdir}/cartas-mini/{name}{suffix}.webp', 'WEBP', quality=82, method=6)
