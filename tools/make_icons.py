"""Gera os ícones PNG do app (sem dependências externas)."""
import struct, zlib, os, math

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "icons")
os.makedirs(OUT, exist_ok=True)

BG = (11, 13, 16)
BLUE = (29, 155, 240)
WHITE = (255, 255, 255)


def shape(x, y, scale, rounded):
    """x,y em [0,1]. Retorna cor do ponto."""
    # fundo: quadrado arredondado (ou cheio p/ maskable)
    if rounded:
        r = 0.22
        dx = max(abs(x - 0.5) - (0.5 - r), 0)
        dy = max(abs(y - 0.5) - (0.5 - r), 0)
        if dx * dx + dy * dy > r * r:
            return None
    # coordenadas relativas ao centro, escaladas
    u = (x - 0.5) / scale
    v = (y - 0.5) / scale
    # círculo azul
    if u * u + v * v <= 0.40 ** 2:
        # seta: haste + ponta
        if abs(u) <= 0.055 and -0.22 <= v <= 0.06:
            return WHITE
        if -0.02 <= v <= 0.20 and abs(u) <= (0.20 - v) * 0.95 and v >= 0.02 - 0.0:
            return WHITE
        # barra base
        if 0.24 <= v <= 0.30 and abs(u) <= 0.20:
            return WHITE
        return BLUE
    return BG


def render(size, scale, rounded, path, ss=3):
    rows = []
    for py in range(size):
        row = bytearray([0])
        for px in range(size):
            acc = [0, 0, 0, 0]
            for sy in range(ss):
                for sx in range(ss):
                    c = shape((px + (sx + 0.5) / ss) / size, (py + (sy + 0.5) / ss) / size, scale, rounded)
                    if c:
                        acc[0] += c[0]; acc[1] += c[1]; acc[2] += c[2]; acc[3] += 255
            n = ss * ss
            a = acc[3] / 255
            if a:
                row += bytes([round(acc[0] / a), round(acc[1] / a), round(acc[2] / a), round(acc[3] / n)])
            else:
                row += bytes(4)
        rows.append(bytes(row))
    raw = b"".join(rows)

    def chunk(t, d):
        return struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xFFFFFFFF)

    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0))
    png += chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b"")
    with open(path, "wb") as f:
        f.write(png)
    print("ok", path)


render(192, 1.0, True, os.path.join(OUT, "icon-192.png"))
render(512, 1.0, True, os.path.join(OUT, "icon-512.png"))
render(512, 0.75, False, os.path.join(OUT, "icon-maskable-512.png"))
