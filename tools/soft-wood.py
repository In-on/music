"""木の中の部屋で使う、やわらかい木目を作る: python tools/soft-wood.py
草原の板と幹の画像を、木目の向きに長くぼかして、濃淡を弱め、少し明るくする。くり返してもつなぎ目は出ない"""
import os
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'assets', 'meadow')
# 元, 出力, ぼかす幅(画像の一辺に対する割合。縦, 横), 残す濃淡, 明るさ, 明るくする先の色と割合
for src, out, blur, keep, gain, (tone, mix) in [
    ('bark_c', 'bark_soft', (.050, .018), .30, 1.20, ((156, 108, 70), .45)),
    ('plank_c', 'plank_soft', (.045, .0075), .34, 1.10, ((222, 174, 120), .50)),
]:
    a = np.asarray(Image.open(f'{D}/{src}.webp').convert('RGB')).astype(float); h, w = a.shape[:2]
    b = gaussian_filter(a, (blur[0] * h, blur[1] * w, 0), mode='wrap'); mid = b.mean((0, 1))
    spread = a.std((0, 1)).mean() / max(1e-6, b.std((0, 1)).mean())      # ぼかすと薄くなる濃淡を戻してから、弱める
    c = (mid + (b - mid) * min(3., spread) * keep) * gain; c = c * (1 - mix) + np.array(tone) * mix + (c - c.mean((0, 1))) * mix
    Image.fromarray(np.clip(c, 0, 255).astype('uint8')).resize((512, 512), Image.LANCZOS).save(f'{D}/{out}.webp', quality=88)
    print(out, (h, w), c.mean((0, 1)).round(), os.path.getsize(f'{D}/{out}.webp'))
