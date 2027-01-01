"""Fish Kit(CC0)の紅いアロワナの絵を、金色に塗り替える。うろこの線や陰影は元のまま、色だけを金の濃淡に置きかえる。
使い方: python tools/gold-arowana.py 元のフォルダ(asianarowana.glb と _head.webp、_cover.webp) 出力フォルダ"""
import io, json, struct, sys
import numpy as np
from PIL import Image, ImageFilter

src, out = sys.argv[1], sys.argv[2]
# 暗い所から明るい所への、金の濃淡
KEYS = np.array([0, .14, .32, .52, .72, .88, 1])
GOLD = np.array([[14, 9, 4], [66, 38, 8], [138, 86, 14], [204, 142, 28], [238, 186, 62], [253, 224, 128], [255, 246, 205]], float)


def gold(im, eye=None):
    a = np.asarray(im.convert('RGBA')).astype(float); rgb, r, g, b = a[..., :3] / 255, *(a[..., k] / 255 for k in range(3))
    # 赤は目で見るより暗く数えられるので、赤を重くした明るさを使う。黄みのある縁は、いっそう明るく
    v = .50 * r + .55 * g + .12 * b
    soft = np.asarray(Image.fromarray((np.clip(v, 0, 1) * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(26))).astype(float) / 255
    lit = .60 + (soft - .45) * .42 + (v - soft) * 1.45            # 大きな色むらは控えめに、うろこの細かい陰影は強めに
    dark = np.clip((.16 - rgb.max(-1)) / .10, 0, 1)               # ひとみなどの黒は、黒のまま
    lit = np.clip(lit, 0.04, .97)
    new = np.stack([np.interp(lit, KEYS, GOLD[:, k]) for k in range(3)], -1)
    new = new * (1 - dark[..., None]) + a[..., :3] * dark[..., None]
    if eye is not None:
        x0, y0, x1, y1 = eye; new[y0:y1, x0:x1] = new[y0:y1, x0:x1] * .6 + a[y0:y1, x0:x1, :3] * [.30, .42, .4]   # 目は、金に少しだけ元の色を残す
    return Image.fromarray(np.dstack([np.clip(new, 0, 255), a[..., 3]]).astype('uint8'), 'RGBA')


def webp(im, q=86):
    f = io.BytesIO(); im.save(f, 'WEBP', quality=q, method=6, exact=True); return f.getvalue()


raw = open(f'{src}/asianarowana.glb', 'rb').read(); n = struct.unpack('<I', raw[12:16])[0]
j = json.loads(raw[20:20 + n]); data = raw[28 + n:]; at = j['images'][0]['bufferView']; parts, off = [], 0
for k, v in enumerate(j['bufferViews']):
    d = data[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']]
    if k == at:
        d = webp(gold(Image.open(io.BytesIO(d))))
    v['byteOffset'], v['byteLength'] = off, len(d); d += b'\0' * (-len(d) % 4); parts.append(d); off += len(d)
j['buffers'][0]['byteLength'] = off; body = b''.join(parts); head = json.dumps(j, separators=(',', ':')).encode(); head += b' ' * (-len(head) % 4)
open(f'{out}/goldarowana.glb', 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(head) + len(body)) + struct.pack('<I4s', len(head), b'JSON') + head + struct.pack('<I4s', len(body), b'BIN\0') + body)
for s in ('head', 'cover'):
    open(f'{out}/goldarowana_{s}.webp', 'wb').write(webp(gold(Image.open(f'{src}/asianarowana_{s}.webp')), 90))
