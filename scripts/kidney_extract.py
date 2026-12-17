# Turns NephroRx's bundled KiTS sample mask into line drawings for the website figure (Fig. 6):
# axial outlines (the slices a scan arrives as), sagittal outlines (lines over the surface),
# the sharpest bends on each axial outline, and the volume NephroRx reports for this file.
#
# Run with NephroRx's backend environment (numpy, scipy, scikit-image, nibabel, trimesh):
#   ../NephroRx/backend/.venv/Scripts/python.exe scripts/kidney_extract.py \
#     ../NephroRx/backend/samples/segmentation.nii.gz ../NephroRx/backend \
#     src/components/figures/kidneyData.json
# It also writes kidneySample.json (the headline numbers) next to the output file.
import sys, json, math
import numpy as np, nibabel as nib
from scipy import ndimage
from skimage import measure

seg_path, backend_dir, out_path = sys.argv[1], sys.argv[2], sys.argv[3]
sys.path.insert(0, backend_dir)
from calculations import process_seg_file

img = nib.load(seg_path)
d = np.asanyarray(img.dataobj)
sz, sy, sx = [float(z) for z in img.header.get_zooms()[:3]]   # 0.5, 0.92, 0.92 mm
mask = d > 0

# Keep the two kidneys, drop stray voxels.
lab, n = ndimage.label(mask)
sizes = ndimage.sum(mask, lab, range(1, n + 1))
keep = [i + 1 for i in np.argsort(-sizes)[:2]]
mask = np.isin(lab, keep)

zs, ys, xs = np.nonzero(mask)
cz, cy, cx = zs.mean() * sz, ys.mean() * sy, xs.mean() * sx

MIN_LOOP_MM = 30   # smaller loops are holes in the mask (sinus fat), which read as specks

def resample(poly, step):
    """Closed polyline (N,2) in mm -> points every `step` mm."""
    p = np.vstack([poly, poly[:1]])
    seg = np.hypot(*np.diff(p, axis=0).T)
    L = seg.sum()
    if L < MIN_LOOP_MM:
        return None
    t = np.concatenate([[0], np.cumsum(seg)])
    n = max(8, int(L / step))
    u = np.linspace(0, L, n, endpoint=False)
    return np.column_stack([np.interp(u, t, p[:, 0]), np.interp(u, t, p[:, 1])])

def smooth_closed(p, k=2):
    q = p.copy()
    for _ in range(k):
        q = (np.roll(q, 1, 0) + 2 * q + np.roll(q, -1, 0)) / 4
    return q

def curvature(p):
    a, b, c = np.roll(p, 1, 0), p, np.roll(p, -1, 0)
    ab = np.hypot(*(b - a).T); bc = np.hypot(*(c - b).T); ca = np.hypot(*(a - c).T)
    cross = np.abs((b - a)[:, 0] * (c - b)[:, 1] - (b - a)[:, 1] * (c - b)[:, 0])
    return 2 * cross / np.maximum(ab * bc * ca, 1e-9)

def contours2d(img2d, sig, spacing):
    f = ndimage.gaussian_filter(img2d.astype(np.float32), sig)
    out = []
    for c in measure.find_contours(f, 0.5):
        mm = c * np.array(spacing)
        out.append(mm)
    return out

# Axial outlines: 30 slices spread over the kidneys' height.
z_idx = np.linspace(zs.min() + 3, zs.max() - 3, 30).round().astype(int)
slices, allk = [], []
for zi in z_idx:
    loops = []
    for c in contours2d(mask[zi], 1.2, (sy, sx)):
        r = resample(c, 2.5)
        if r is None:
            continue
        r = smooth_closed(r, 2)
        k = curvature(r)
        loops.append({'yx': r, 'k': k})
        allk.append(k)
    if loops:
        slices.append({'z': zi * sz, 'loops': loops})

# The sharpest 14% of bends, across every outline, are marked.
cut = np.quantile(np.concatenate(allk), 0.86)

# Sagittal outlines: planes across each kidney, drawn as lines over the surface.
ribs = []
for k_id in keep:
    kx = np.nonzero(lab == k_id)[2]
    for xi in np.linspace(kx.min() + 4, kx.max() - 4, 9).round().astype(int):
        plane = mask[:, :, xi]
        for c in contours2d(plane, (2.2, 1.2), (sz, sy)):
            r = resample(c, 3.0)
            if r is None:
                continue
            r = smooth_closed(r, 2)
            ribs.append({'x': xi * sx, 'zy': r})

H = lambda v: int(round(v * 2))   # store half-millimetres as integers

out = {
    'source': 'NephroRx backend/samples/segmentation.nii.gz (KiTS kidney-tumor CT, expert mask)',
    'unit': 0.5,
    'slices': [
        {
            'z': H(cz - s['z']),   # up is superior
            'loops': [
                {
                    'p': [v for (y, x) in L['yx'] for v in (H(x - cx), H(y - cy))],
                    'h': [i for i, kk in enumerate(L['k']) if kk >= cut],
                }
                for L in s['loops']
            ],
        }
        for s in sorted(slices, key=lambda s: -s['z'])   # inferior first, so slices stack upward
    ],
    'ribs': [
        {'x': H(r['x'] - cx), 'p': [v for (z, y) in r['zy'] for v in (H(cz - z), H(y - cy))]}
        for r in ribs
    ],
}

res = process_seg_file(seg_path, 1.0)
vox_cm3 = float(mask.sum() * sz * sy * sx / 1000)
out['stats'] = {
    'slices': int(d.shape[0]),
    'sliceMm': sz,
    'pixelMm': round(sy, 2),
    'kidneys': 2,
    'meshCm3': res['volume_cm3'],
    'voxelCm3': round(vox_cm3, 2),
    'errPct': round(abs(res['volume_cm3'] - vox_cm3) / vox_cm3 * 100, 3),
    'tumorCm3': round(float((d == 2).sum() * sz * sy * sx / 1000), 1),
}
json.dump(out, open(out_path, 'w'), separators=(',', ':'))
import os
json.dump(out['stats'], open(os.path.join(os.path.dirname(out_path), 'kidneySample.json'), 'w'), indent=2)
n_pts = sum(len(l['p']) // 2 for s in out['slices'] for l in s['loops']) + sum(len(r['p']) // 2 for r in out['ribs'])
print('slices', len(out['slices']), 'loops', sum(len(s['loops']) for s in out['slices']), 'ribs', len(out['ribs']), 'points', n_pts)
print('stats', out['stats'])
