"""DIINAL logo generator. Run: python3 build.py <Montserrat-500.woff2>
All artwork is exported as filled paths (no strokes, masks or live fonts)."""
import math, sys, pathlib
from shapely.geometry import Point, Polygon, LineString, box
from shapely.ops import unary_union
from shapely import affinity
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen

NAVY, BLUE, WHITE, NIGHT, RED = "#0B1F3A", "#2F7DE1", "#FFFFFF", "#081527", "#E5484D"
OUT = pathlib.Path(__file__).resolve().parent.parent

def circ(x, y, r): return Point(x, y).buffer(r, 96)
def ring(x, y, r, w): return circ(x, y, r).difference(circ(x, y, r - w))
def bar(a, b, w, cap="flat"): return LineString([a, b]).buffer(w / 2, 32, cap_style=cap)
def rrect(x0, y0, x1, y1, r): return box(x0 + r, y0 + r, x1 - r, y1 - r).buffer(r, 32)
def polar(cx, cy, r, deg): return (cx + r * math.cos(math.radians(deg)), cy + r * math.sin(math.radians(deg)))

def path(g):
    if g.is_empty: return ""
    polys = getattr(g, "geoms", [g])
    d = ""
    for p in polys:
        for r in [p.exterior, *p.interiors]:
            c = list(r.simplify(0.05).coords)[:-1]
            d += "M" + "L".join(f"{x:.2f} {y:.2f}" for x, y in c) + "Z"
    return d
def P(g, fill): return f'<path fill="{fill}" fill-rule="evenodd" d="{path(g)}"/>'

def aperture(cx, cy, R, r, gap, rot=0):
    """Six-blade iris: disc minus hexagonal opening minus tangential blade seams."""
    v = [polar(cx, cy, r, rot + 60 * i) for i in range(6)]
    seams = []
    for i in range(6):
        (ax, ay), (bx, by) = v[i], v[(i + 1) % 6]
        dx, dy = bx - ax, by - ay; n = math.hypot(dx, dy)
        seams.append(bar((ax, ay), (bx + dx / n * R * 2, by + dy / n * R * 2), gap))
    return circ(cx, cy, R).difference(unary_union([Polygon(v), *seams]))

# ---------- marks, each on a 1000 x 1000 canvas ----------
def prop(x, y, ang, L, w):
    blade = unary_union([circ(0, 0, w * .16), circ(L * .7, 0, w * .36)]).convex_hull
    blade = unary_union([blade, circ(L * .7, 0, w * .36).union(circ(L - w * .14, 0, w * .14)).convex_hull])
    g = unary_union([blade, affinity.rotate(blade, 180, origin=(0, 0)), circ(0, 0, w * .44)])
    g = g.difference(circ(0, 0, w * .15))
    return affinity.translate(affinity.rotate(g, ang, origin=(0, 0)), x, y)

def mark_rotor(ink, acc):
    """A: top-down quadcopter whose body is a lens."""
    c = 500; rot = [(c - 292, c - 292), (c + 292, c - 292), (c + 292, c + 292), (c - 292, c + 292)]
    arms = unary_union([bar((c, c), p, 62) for p in rot])
    arms = arms.difference(unary_union([circ(*p, 150) for p in rot] + [circ(c, c, 222)]))
    rings = unary_union([ring(*p, 164, 28) for p in rot])
    props = unary_union([prop(*p, a, 100, 44) for p, a in zip(rot, (-45, 45, -45, 45))])
    body = ring(c, c, 204, 34)
    iris = aperture(c, c, 146, 66, 13, 10)
    return P(unary_union([arms, rings, body]), ink) + P(props, acc) + P(iris, acc)

def mark_iris(ink, acc):
    """B: camera iris framing a drone with a gimbal camera."""
    c = 500
    blades = aperture(c, c, 430, 300, 24, 0)
    rim = ring(c, c, 478, 24)
    half = [bar((500, 476), (338, 448), 26, "round"), rrect(324, 420, 354, 466, 8),
            affinity.scale(circ(339, 410, 50), 1.16, .17),
            circ(339, 412, 12),
            LineString([(456, 505), (425, 540), (425, 602)]).buffer(10, 32)]
    drone = unary_union(half + [affinity.scale(g, -1, 1, origin=(c, c)) for g in half]
                        + [rrect(420, 454, 580, 516, 30), box(486, 510, 514, 542), rrect(458, 534, 542, 610, 22)])
    drone = drone.difference(circ(500, 572, 25))
    lens = circ(500, 572, 13)
    fit = lambda g: affinity.translate(affinity.scale(g, 1.1, 1.1, origin=(c, c)), 0, 8)
    drone, lens = fit(drone), fit(lens)
    return P(rim, ink) + P(blades, ink) + P(drone, ink) + P(lens, acc)

def mark_focus(ink, acc):
    """C: drone locked inside a viewfinder, with REC dot."""
    c = 500; parts = []
    for sx in (-1, 1):
        for sy in (-1, 1):
            x, y = c + sx * 400, c + sy * 400
            parts.append(LineString([(x - sx * 170, y), (x - sx * 40, y), (x - sx * 12, y - sy * 12),
                                     (x, y - sy * 40), (x, y - sy * 170)]).buffer(22, 32))
    rot = [(c + sx * 188, c + sy * 188) for sx in (-1, 1) for sy in (-1, 1)]
    arms = unary_union([bar((c, c), p, 48) for p in rot]).difference(circ(c, c, 132))
    arms = arms.difference(unary_union([circ(*p, 86) for p in rot]))
    drone = unary_union([arms] + [ring(*p, 100, 26) for p in rot] + [circ(*p, 30) for p in rot] + [ring(c, c, 118, 30)])
    return P(unary_union(parts), ink) + P(drone, ink) + P(circ(c, c, 52), acc) + P(circ(778, 222, 34), RED)

# ---------- hand-built wordmark, cap height 100 ----------
def wordmark(ink, acc):
    S = 23; gap = 36; x = 0; shapes = []; accent = []
    def D(x):
        o = unary_union([box(x, 0, x + 40, 100), circ(x + 40, 50, 50).intersection(box(x + 40, 0, x + 90, 100))])
        i = unary_union([box(x + S, S, x + 40, 100 - S), circ(x + 40, 50, 50 - S).intersection(box(x + 40, 0, x + 90, 100))])
        return o.difference(i), 90
    def I(x): return box(x, 0, x + S, 100), S
    def N(x):
        w = 92
        return unary_union([box(x, 0, x + S, 100), box(x + w - S, 0, x + w, 100),
                            Polygon([(x, 0), (x + 28, 0), (x + w, 100), (x + w - 28, 100)])]), w
    def A(x):
        w = 108
        o = Polygon([(x, 100), (x + 41, 0), (x + 67, 0), (x + w, 100), (x + w - 25, 100), (x + 54, 27), (x + 25, 100)])
        accent.append(Polygon([(x + 54, 62), (x + 70, 100), (x + 38, 100)]))
        return o, w
    def L(x): return unary_union([box(x, 0, x + S, 100), box(x, 100 - S, x + 70, 100)]), 70
    for f in (D, I, I, N, A, L):
        g, w = f(x); shapes.append(g); x += w + gap
    return P(unary_union(shapes), ink) + P(unary_union(accent), acc), x - gap

def tagline(fontfile, text, width, cap, ink):
    f = TTFont(fontfile); gs = f.getGlyphSet(); cmap = f.getBestCmap()
    s = cap / f["OS/2"].sCapHeight
    names = [cmap[ord(c)] for c in text]
    natural = sum(gs[n].width for n in names) * s
    track = (width - natural) / (len(text) - 1)
    x = 0; out = ""
    for n in names:
        pen = SVGPathPen(gs); gs[n].draw(pen)
        if pen.getCommands():
            out += f'<path fill="{ink}" transform="translate({x:.2f} {cap}) scale({s:.5f} {-s:.5f})" d="{pen.getCommands()}"/>'
        x += gs[n].width * s + track
    return out

def svg(w, h, body, bg=None):
    b = f'<rect width="{w}" height="{h}" fill="{bg}"/>' if bg else ""
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}">{b}{body}</svg>\n'
def G(x, y, s, body): return f'<g transform="translate({x:.2f} {y:.2f}) scale({s:.5f})">{body}</g>'

def main(font):
    themes = {"color": (NAVY, BLUE, None), "dark": (WHITE, "#5AA2FF", NIGHT), "mono-black": ("#000000", "#000000", None),
              "mono-white": (WHITE, WHITE, None)}
    for key, mark in {"A-rotor-lens": mark_rotor, "B-iris": mark_iris, "C-viewfinder": mark_focus}.items():
        d = OUT / key; d.mkdir(exist_ok=True)
        for t, (ink, acc, bg) in themes.items():
            wm, ww = wordmark(ink, acc)
            tg = lambda width, cap: tagline(font, "PHOTOGRAPHY & VIDEOGRAPHY", width, cap, ink)
            # stacked
            s = 1100 / ww
            body = G(350, 100, .9, mark(ink, acc)) + G(250, 1090, s, wm) + G(252, 1090 + 100 * s + 62, 1, tg(1096, 34))
            (d / f"diinal-stacked-{t}.svg").write_text(svg(1600, 1600, body, bg))
            # horizontal
            s = 2.1; wpx = ww * s
            body = G(80, 80, .44, mark(ink, acc)) + G(620, 161, s, wm) + G(622, 161 + 100 * s + 43, 1, tg(wpx - 4, 30))
            (d / f"diinal-horizontal-{t}.svg").write_text(svg(int(620 + wpx + 100), 600, body, bg))
            # symbol only
            (d / f"diinal-symbol-{t}.svg").write_text(svg(1000, 1000, mark(ink, acc), bg))

if __name__ == "__main__":
    main(sys.argv[1])
