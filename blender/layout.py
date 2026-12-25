"""ホールの寸法と配置。Blenderのモデルとブラウザの当たり判定は、両方ここから作る。

座標はBlender式 (x=右, y=ステージ方向, z=上)、単位はメートル。
単体で実行すると public/assets/layout.json (Three.js座標) を書き出す。
"""
import json
import math
import os

HALL_X = 6.0          # 幅12m
HALL_Y = 9.0          # 奥行き18m
HALL_H = 6.0
WALL_T = 0.2

STAGE_X = 4.0         # 幅8m
STAGE_Y0 = 5.0        # 前縁(中央)
STAGE_BOW = 0.6       # 両端で後ろに下がる量
STAGE_H = 0.5
PROSC_Y = 7.4         # 舞台袖の壁の前面
CURTAIN_Y = 8.55
STEP_N = 2            # 床とステージの間の段数
STEP_D = 0.3
STAIR_Y = (5.75, 6.95)

BALC_IN = 4.9         # バルコニー内側のx
BALC_Z = (2.9, 3.15)

DOOR_W = 0.95         # 片開き1枚の幅
DOOR_H = 2.35
LOBBY_X = 3.6
LOBBY_Y = (-13.2, -9.2)
LOBBY_H = 3.1

SEAT_W = 0.55
SEAT_X = [-4.125, -3.575, -3.025, -1.375, -.825, -.275, .275, .825, 1.375, 3.025, 3.575, 4.125]
SEAT_BLOCKS = [(-4.4, -2.75), (-1.65, 1.65), (2.75, 4.4)]
ROW_Y0 = 3.3
ROW_PITCH = 0.95
ROWS = 11

PIANO = (-0.95, 7.05)       # 鍵盤の手前端の中央。胴は+x方向へ伸びる
BENCH = (-1.42, 7.05)
PIANO_LEN = 2.1

# 舞台裏: 客席から見て左の袖の奥。床はステージと同じ高さ
BACK_X = (-9.6, -4.15)
BACK_Y = (7.5, 11.9)
BACK_H = 3.7          # 天井の高さ(ホールの床から)
WING_Y = (7.5, 8.36)  # ステージへの出入口
WING_H = 2.65         # 出入口の上端(ホールの床から)
VANITY = [(-4.15, 9.75), (-4.15, 10.85)]
RACK = (-7.95, 7.92)
CASES = (-6.05, 7.85)
SOFA = (-7.75, 11.42)
STANDS = [(-6.25, 11.35), (-5.6, 11.45)]
SPOT = (-9.05, 11.35)
BACK_SPAWN = (-7.6, 10.35)

STAGE_PLANTS = [(-5.5, 7.0), (3.45, 7.75)]      # 左は出入口をふさがないよう、客席の床に置く
SPEAKERS = [(-2.85, 8.0), (2.85, 8.0)]
LOBBY_PLANTS = [(-2.1, -9.85), (2.1, -9.85), (-3.0, -12.6), (3.0, -12.6)]


def stage_front(x):
    return STAGE_Y0 + STAGE_BOW * (x / STAGE_X) ** 2


def rows_y():
    return [ROW_Y0 - i * ROW_PITCH for i in range(ROWS)]


def seats():
    return [(x, y) for y in rows_y() for x in SEAT_X]


def seat_ends():
    return [(b[1], y) for y in rows_y() for b in SEAT_BLOCKS]


def colliders():
    c = []

    def box(x0, x1, y0, y1, z0, z1, tag=''):
        c.append(dict(x0=x0, x1=x1, z0=-y1, z1=-y0, y0=z0, y1=z1, tag=tag))

    f = 0.12
    box(-7, -HALL_X + f, -9.2, WING_Y[0], 0, 6, 'wall')
    box(HALL_X - f, 7, -9.2, 9.2, 0, 6, 'wall')
    for s in (-1, 1):
        a, b = sorted((s * DOOR_W, s * 7))
        box(a, b, -HALL_Y - WALL_T, -HALL_Y + .08, 0, 6, 'wall')
        if s > 0:
            box(STAGE_X, 7, PROSC_Y, 9.2, 0, 6, 'wall')
        for i in range(STEP_N):
            top = STAGE_H * (STEP_N - i) / (STEP_N + 1)
            a, b = sorted((s * (STAGE_X + i * STEP_D), s * (STAGE_X + (i + 1) * STEP_D)))
            box(a, b, *STAIR_Y, 0, top, 'step')
    box(-STAGE_X, 7, CURTAIN_Y - .22, 9.3, 0, 6, 'wall')
    # 舞台裏
    (bx0, bx1), (by0, by1) = BACK_X, BACK_Y
    box(bx0 - 1, -STAGE_X, PROSC_Y, WING_Y[0], 0, 6, 'wall')
    box(bx1, -STAGE_X, WING_Y[1], by1 + 1, 0, 6, 'wall')
    box(bx0 - 1, bx0 + .06, by0 - .1, by1 + 1, 0, 6, 'wall')
    box(bx0 - 1, -STAGE_X, by1 - .06, by1 + 1, 0, 6, 'wall')
    box(bx0 - 1, -STAGE_X, by0, by1 + 1, 0, STAGE_H, 'stage')
    for x, y in VANITY:
        box(x - .5, x, y - .55, y + .55, 0, 2.6, 'vanity')
        box(x - .92, x - .56, y - .18, y + .18, 0, 1.0, 'stool')
    box(RACK[0] - 1.0, RACK[0] + 1.0, RACK[1] - .4, RACK[1] + .28, 0, 2.3, 'rack')
    box(CASES[0] - .45, CASES[0] + .45, CASES[1] - .33, CASES[1] + .33, 0, 1.8, 'case')
    box(SOFA[0] - .85, SOFA[0] + .85, SOFA[1] - .42, SOFA[1] + .48, 0, 1.4, 'sofa')
    for x, y in STANDS:
        box(x - .2, x + .2, y - .2, y + .2, 0, 1.7, 'stand')
    box(SPOT[0] - .3, SPOT[0] + .3, SPOT[1] - .3, SPOT[1] + .3, 0, 2.5, 'spot')
    n = 20
    for i in range(n):
        x0 = -STAGE_X + 2 * STAGE_X * i / n
        x1 = x0 + 2 * STAGE_X / n
        box(x0, x1, stage_front((x0 + x1) / 2), 9, 0, STAGE_H, 'stage')
    for y in rows_y():
        for b in SEAT_BLOCKS:
            box(b[0] - .03, b[1] + .03, y - .30, y + .2, 0, .95, 'seat')
    # ピアノ: 曲がった胴を短冊で近似
    px, py = PIANO
    for i in range(7):
        u0, u1 = PIANO_LEN * i / 7, PIANO_LEN * (i + 1) / 7
        v0, v1 = piano_span((u0 + u1) / 2)
        box(px + u0, px + u1, py + v0, py + v1, STAGE_H, 2.4, 'piano')
    box(BENCH[0] - .2, BENCH[0] + .2, BENCH[1] - .38, BENCH[1] + .38, STAGE_H, 1.0, 'bench')
    for x, y in STAGE_PLANTS:
        box(x - .22, x + .22, y - .22, y + .22, 0, 2, 'plant')
    for x, y in SPEAKERS:
        box(x - .17, x + .17, y - .17, y + .17, 0, 1.2, 'speaker')
    for x, y in LOBBY_PLANTS:
        box(x - .24, x + .24, y - .24, y + .24, 0, 2, 'plant')
    y0, y1 = LOBBY_Y
    box(-LOBBY_X - 1, -LOBBY_X + .06, y0 - 1, y1, 0, 3, 'wall')
    box(LOBBY_X - .06, LOBBY_X + 1, y0 - 1, y1, 0, 3, 'wall')
    box(-5, 5, y0 - 1, y0 + .08, 0, 3, 'wall')
    return c


def piano_outline(n=14):
    """真上から見た外形。(u=鍵盤から奥, v=+が低音側/舞台奥, -が客席側)"""
    def bez(p, m):
        out = []
        for i in range(1, m + 1):
            t = i / m
            a = (1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t ** 3
            out.append(tuple(sum(a[k] * p[k][j] for k in range(4)) for j in (0, 1)))
        return out
    pts = [(0, -.75), (.62, -.75)]
    pts += bez([(.62, -.75), (1.12, -.75), (1.16, -.22), (1.62, -.16)], n)
    pts += bez([(1.62, -.16), (1.98, -.12), (2.1, .06), (2.1, .33)], n)
    pts += bez([(2.1, .33), (2.1, .62), (1.98, .75), (1.72, .75)], n)
    pts += [(0, .75)]
    return pts


def piano_span(u):
    p = piano_outline()
    vs = []
    for (a, b), (c, d) in zip(p, p[1:] + p[:1]):
        if min(a, c) <= u <= max(a, c) and abs(c - a) > 1e-9:
            vs.append(b + (d - b) * (u - a) / (c - a))
    return min(vs), max(vs)


def data():
    x, y = PIANO
    return dict(
        colliders=colliders(),
        seats=[[sx, 0, -sy] for sx, sy in seats()],
        seatEnds=[[sx, 0, -sy] for sx, sy in seat_ends()],
        door=dict(z=HALL_Y + WALL_T / 2, halfWidth=DOOR_W),
        piano=dict(x=x, z=-y, sit=[BENCH[0] + .08, STAGE_H + 1.18, -BENCH[1]],
                   leave=[BENCH[0] - .6, STAGE_H, -BENCH[1]]),
        spawn=[BACK_SPAWN[0], STAGE_H, -BACK_SPAWN[1]],
        spawnYaw=round(math.atan2(BACK_SPAWN[0] - BACK_X[1], WING_Y[1] - .1 - BACK_SPAWN[1]), 4),
        hall=dict(x=HALL_X, y=HALL_H, z=HALL_Y),
        lobby=dict(x=LOBBY_X, y=LOBBY_H, z0=-LOBBY_Y[1], z1=-LOBBY_Y[0]),
    )


def write():
    out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'assets', 'layout.json')
    with open(out, 'w', encoding='utf-8') as fh:
        json.dump(data(), fh, separators=(',', ':'))


if __name__ == '__main__':
    write()
