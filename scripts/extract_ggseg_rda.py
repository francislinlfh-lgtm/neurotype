#!/usr/bin/env python3
"""Extract 2D polygons from a ggseg R atlas data file (.rda) into plain JSON.

Used for atlases that ggseg distributes only as R data (Destrieux from ggsegFreeSurfer,
TRACULA from ggsegTracula). Requires the pure-Python R data reader:

    python -m venv .venv && .venv/bin/pip install rdata
    .venv/bin/python scripts/extract_ggseg_rda.py <file.rda> <object> <out.json>

<object> is the atlas object name inside the file, e.g. ".destrieux" or "tracula".

Output: {"rows": [{"label", "region", "hemi", "side"?, "polygons"}]} where polygons is
either a list of polygons (each a list of rings, outer ring first, then holes) or, for
atlases that tag every vertex with a view, a dict view -> polygons. Coordinates are the
atlas's own, y pointing up. Nothing is simplified or edited here.
"""
import sys, json, warnings
import numpy as np
import rdata
warnings.simplefilter('ignore')
conv = dict(rdata.conversion.DEFAULT_CLASS_MAP)
for k in ['sf', 'sfc', 'sfc_MULTIPOLYGON', 'sfc_POLYGON', 'XY', 'MULTIPOLYGON', 'POLYGON', 'ggseg_atlas', 'brain_atlas', 'ggseg_atlas_2d', 'tbl_df', 'tbl', 'crs', 'bbox', 'cortical_atlas', 'subcortical_atlas', 'tract_atlas']:
    conv[k] = lambda o, a: o

def is_ring(x):
    return isinstance(x, np.ndarray) and x.ndim == 2 and x.shape[1] == 2

def polygons(geom):
    """Return a list of polygons, each a list of rings (outer first, then holes).

    Coordinate-table geometry (columns view/x/y/group/subgroup) returns a dict
    view -> polygons instead.
    """
    if isinstance(geom, dict) and 'x' in geom and 'y' in geom:
        views = {}
        n = len(geom['x'])
        sub = geom.get('subgroup')
        for i in range(n):
            v = str(geom['view'][i]) if 'view' in geom else 'all'
            g = str(geom['group'][i])
            sg = str(sub[i]) if sub is not None else '1'
            views.setdefault(v, {}).setdefault(g, {}).setdefault(sg, []).append([float(geom['x'][i]), float(geom['y'][i])])
        return {v: [list(rings.values()) for rings in groups.values()] for v, groups in views.items()}
    if isinstance(geom, (str, bytes)) or np.isscalar(geom):
        return []
    if is_ring(geom):
        return [[geom.tolist()]]
    if isinstance(geom, (list, tuple)) and geom and all(is_ring(g) for g in geom):
        return [[g.tolist() for g in geom]]
    out = []
    for g in (geom.values() if isinstance(geom, dict) else geom):
        out.extend(polygons(g))
    return out

def val(v):
    if v is None: return None
    if isinstance(v, float) and np.isnan(v): return None
    v = v.item() if hasattr(v, 'item') else v
    return None if (isinstance(v, float) and np.isnan(v)) else str(v)

path, key, out = sys.argv[1], sys.argv[2], sys.argv[3]  # noqa: E501
obj = rdata.read_rda(path, constructor_dict=conv)
for part in key.split('/'):
    obj = obj[part]

rows = []
if 'core' in obj:  # new-style ggseg_atlas: core table + geom table joined by label
    core = obj['core']
    info = {val(core['label'][i]): {'region': val(core['region'][i]), 'hemi': val(core['hemi'][i])} for i in range(len(core['label']))}
    geom = obj['data']['geom']
    for i in range(len(geom['label'])):
        lab = val(geom['label'][i])
        rows.append({'label': lab, **info.get(lab, {'region': None, 'hemi': None}), 'polygons': polygons(geom['geometry'][i])})
else:  # old-style: one table with hemi/region/side/label/geometry
    d = obj['data']
    for i in range(len(d['geometry'])):
        rows.append({'label': val(d['label'][i]), 'region': val(d['region'][i]), 'hemi': val(d['hemi'][i]), 'side': val(d['side'][i]), 'polygons': polygons(d['geometry'][i])})

json.dump({'rows': rows}, open(out, 'w'))
def allpolys(p):
    return [poly for v in p.values() for poly in v] if isinstance(p, dict) else p
pts = np.array([pt for r in rows for poly in allpolys(r['polygons']) for ring in poly for pt in ring])
views = sorted({v for r in rows if isinstance(r['polygons'], dict) for v in r['polygons']})
print('views:', views)
print(f'{len(rows)} rows; x {pts[:,0].min():.2f}..{pts[:,0].max():.2f}; y {pts[:,1].min():.2f}..{pts[:,1].max():.2f}; holes: {sum(len(poly) > 1 for r in rows for poly in allpolys(r["polygons"]))}')
