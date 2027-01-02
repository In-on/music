"""コマと音を1本の動画(mp4)にまとめる。
blender -b -P tools/film/join.py -- コマのフォルダ 出力.mp4 [1秒のコマ数=60] [スマホ用に軽くするなら kbps]"""
import os
import sys

import bpy

a = sys.argv[sys.argv.index('--') + 1:]
src, out, fps, light = a + ['60', '0'][len(a) - 2:]
src, out = os.path.abspath(src), os.path.abspath(out)
names = sorted(f for f in os.listdir(src) if f.endswith('.jpg'))
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
size = bpy.data.images.load(os.path.join(src, names[0])).size
r = sc.render
r.resolution_x, r.resolution_y, r.resolution_percentage, r.fps = size[0], size[1], 100, int(fps)
sc.view_settings.view_transform = 'Standard'
sc.frame_start, sc.frame_end = 1, len(names)
ed = sc.sequence_editor_create()
st = ed.strips.new_image('film', os.path.join(src, names[0]), 1, 1)
for n in names[1:]:
    st.elements.append(n)
st.colorspace_settings.name = 'sRGB'
if os.path.exists(os.path.join(src, 'sound.wav')):
    ed.strips.new_sound('sound', os.path.join(src, 'sound.wav'), 2, 1)
if hasattr(r.image_settings, 'media_type'):
    r.image_settings.media_type = 'VIDEO'
r.image_settings.file_format = 'FFMPEG'
f = r.ffmpeg
f.format, f.codec, f.audio_codec, f.audio_bitrate, f.audio_mixrate = 'MPEG4', 'H264', 'AAC', 256, 48000
f.constant_rate_factor, f.ffmpeg_preset, f.gopsize = 'MEDIUM', 'GOOD', int(fps)
f.audio_channels = 'STEREO'
if int(light):      # 720pに縮めて、決めた重さにおさめる
    k = 720 / size[1]
    r.resolution_x, r.resolution_y = round(size[0] * k / 2) * 2, 720
    st.transform.scale_x = st.transform.scale_y = k
    st.transform.filter = 'BOX'
    f.constant_rate_factor, f.video_bitrate, f.maxrate, f.buffersize = 'NONE', int(light), int(light) * 2, int(light) // 2
r.filepath = out
r.use_file_extension = False
bpy.ops.render.render(animation=True)
print('JOINED', len(names), os.path.getsize(out))
