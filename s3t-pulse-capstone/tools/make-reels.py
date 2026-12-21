"""Renders the four fictional handcam POV reels as 60 fps VP9 WebM.

Frames are drawn with Pillow and piped as JPEG to an ffmpeg that has the
libvpx-vp9 encoder (Playwright's bundled ffmpeg works):

    python tools/make-reels.py <path-to-ffmpeg>

Synthetic footage only: no real player, match or recording.
"""
import io
import math
import subprocess
import sys

from PIL import Image, ImageDraw

W, H, FPS, SECONDS = 360, 640, 60, 4
REELS = [  # tint, vertical recoil (deg) from the seed data
    ((24, 52, 40), 14.2),
    ((52, 40, 24), 12.8),
    ((24, 36, 60), 15.6),
    ((60, 24, 36), 18.9),
]


def frame(i, tint, recoil):
    t = i / FPS
    img = Image.new('RGB', (W, H), tint)
    d = ImageDraw.Draw(img)
    # Monitor glow, with a slow pan like a handheld camera.
    sway = math.sin(t * 2.1) * 6
    d.rectangle([30 + sway, 90, 330 + sway, 330], fill=(12, 14, 18), outline=(90, 96, 110), width=3)
    # Spray: the crosshair climbs with each shot (10 shots a second), then resets.
    shot = int(t * 10) % 20
    climb = shot * recoil * 0.45
    kick = 4 if (i % 6) < 2 else 0
    cx, cy = 180 + sway + math.sin(shot) * 3, 250 - climb - kick
    d.line([cx - 14, cy, cx + 14, cy], fill=(240, 240, 240), width=2)
    d.line([cx, cy - 14, cx, cy + 14], fill=(240, 240, 240), width=2)
    # Hands on mouse and keyboard, moving with each shot.
    d.ellipse([200 + kick, 470 - kick, 320 + kick, 560 - kick], fill=(196, 150, 120))
    d.ellipse([40 - sway, 480, 150 - sway, 570], fill=(186, 140, 112))
    d.rectangle([215 + kick, 500 - kick, 290 + kick, 600 - kick], fill=(40, 40, 46))
    # Overlay text: frame counter proves the 60 fps cadence.
    d.text((12, 12), f'HANDCAM POV (hu cau)  REC {t:05.2f}s  f{i % FPS:02d}', fill=(255, 255, 255))
    d.text((12, H - 24), 'S3T Pulse training footage', fill=(220, 220, 220))
    return img


def main(ffmpeg):
    for n, (tint, recoil) in enumerate(REELS, start=1):
        out = f'apps/web/public/reels/reel-{n}.webm'
        proc = subprocess.Popen(
            [ffmpeg, '-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', str(FPS),
             '-c:v', 'mjpeg', '-i', 'pipe:0', '-c:v', 'libvpx-vp9', '-b:v', '500k',
             '-deadline', 'good', '-r', str(FPS), '-an', out],
            stdin=subprocess.PIPE,
        )
        for i in range(FPS * SECONDS):
            buf = io.BytesIO()
            frame(i, tint, recoil).save(buf, 'JPEG', quality=88)
            proc.stdin.write(buf.getvalue())
        proc.stdin.close()
        if proc.wait() != 0:
            raise SystemExit(f'ffmpeg failed for {out}')
        print(out)


if __name__ == '__main__':
    main(sys.argv[1])
