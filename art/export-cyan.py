"""Blender 5.3: blender -b art/cyan.blend -P art/export-cyan.py
Export the shared armor in bind space. Object locations are only an exploded
editing layout. Each component has a rigid joint number and sRGB finish.
"""
from pathlib import Path
from math import pi, sin, cos, sqrt
import struct
import zlib
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

out = Path(bpy.data.filepath).parent.parent / "public/cyan"
out.mkdir(exist_ok=True)
palette = {"eye": 3, "ion": 1}
armor = [o for o in bpy.context.scene.objects if o.type == 'MESH' and 'joint' in o]
trees = {}
for joint in {o["joint"] for o in armor}:
    points, polys = [], []
    for o in armor:
        if o['joint'] != joint:
            continue
        base = len(points)
        points.extend(v.co for v in o.data.vertices)
        polys.extend(tuple(i + base for i in p.vertices) for p in o.data.loop_triangles)
    trees[joint] = BVHTree.FromPolygons(points, polys, all_triangles=True)

def bake(p, n, tree):
    # Short hemispherical rays, confined to the same articulated segment.
    u = n.orthogonal().normalized()
    v = n.cross(u)
    occlusion = 0.0
    for k in range(18):
        r = sqrt((k + .5) / 18)
        theta = k * 2.39996
        d = u * (cos(theta) * r) + v * (sin(theta) * r) + n * sqrt(1-r*r)
        hit = tree.ray_cast(p + n * .0016, d, .046)[3]
        if hit is not None:
            occlusion += 1 - hit / .046
    return 1 - min(.58, occlusion * .057)

vertices, indices, lookup, baked = [], [], {}, {}
for o in armor:
    mesh = o.data
    j = o["joint"]
    for tri in mesh.loop_triangles:
        mat = mesh.materials[tri.material_index].name
        lamp = palette.get(mat, 0)
        color = bytes.fromhex("071323" if lamp else mat)
        # Separate enamel from unpainted steel before baking AO. Slot 5
        # is a tint lookup, with the same neutral luminance in both armies.
        r, g, b = color
        if not lamp and b >= 48 and b > 1.78 * r:
            lamp = 5
            color = bytes([min(255, round(b * 1.17))] * 3)
        # Stable planar UV islands in bind space. Do not stretch patterns over seams.
        axis = max(range(3), key=lambda i: abs(tri.normal[i]))
        for corner in tri.loops:
            idx = mesh.loops[corner].vertex_index
            p = mesh.vertices[idx].co
            n = mesh.corner_normals[corner].vector
            if n.length_squared < .5:
                n = tri.normal
            uv = (p[(axis+1)%3] * 4.9, p[(axis+2)%3] * 4.9)
            key = (tuple(p), tuple(n), j)
            if key not in baked:
                baked[key] = bake(p, n, trees[j])
            # Signed position and normal, tinted occlusion, lamp and joint, 12-bit fractional UVs.
            item = struct.pack('<3h3b3B2B2h',
                *(round(p[i]*16000) for i in [0,2,1]),
                *(round(n[i]*127) for i in [0,2,1]),
                *(min(255,round(c*baked[key])) for c in color),lamp,j,*(round(a*4096) for a in uv))
            if item not in lookup:
                lookup[item] = len(vertices)
                vertices.append(item)
            indices.append(lookup[item])
assert len(vertices) < 65536
with open(out/'guard.bin','wb') as f:
    f.write(struct.pack('<II',len(vertices),len(indices)))
    f.writelines(vertices)
    f.write(np.array(indices,dtype='<u2').tobytes())
print("Cyan:", len(vertices), "vertices,", len(indices)//3, "triangles")

# Tileable worn, brushed steel. Author maps at the final resolution, in linear
# space for normals and ORM. Encode PNGs without color-space conversions.
size=512
rng=np.random.default_rng(3452)
y,x=np.mgrid[:size,:size]
def grain(scale):
    n=size//scale
    grid=rng.normal(size=(n,n))
    ix,iy=x//scale,y//scale
    u,v=x%scale/scale,y%scale/scale
    return ((1-u)*grid[iy,ix]+u*grid[iy,(ix+1)%n])*(1-v)+v*((1-u)*grid[(iy+1)%n,ix]+u*grid[(iy+1)%n,(ix+1)%n])
def save(name, rgb):
    data=np.clip(rgb*255,0,255).astype('uint8')
    def chunk(tag,b):
        return struct.pack('>I',len(b))+tag+b+struct.pack('>I',zlib.crc32(tag+b))
    binary=b''.join(b'\0'+r.tobytes() for r in data)
    (out/name).write_bytes(b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',size,size,8,2,0,0,0))+chunk(b'IDAT',zlib.compress(binary,9))+chunk(b'IEND',b''))
fine=grain(1)
patina=grain(64)*.5+grain(16)*.38+grain(4)*.2
pits=np.maximum(0,patina+.45*fine-1.24)
scratches=np.zeros_like(fine)
for k in range(720):
    length=int(rng.uniform(2,44))
    angle=rng.random()*pi
    start=rng.integers(size,size=2)
    dist=np.arange(length)
    scratches[(start[0]+dist*sin(angle)).astype(int)%size,(start[1]+dist*cos(angle)).astype(int)%size]=np.sin(dist*pi/length)*rng.uniform(.18,1)
brush=rng.normal(size=(size,1))
value=.82+.051*patina+.029*fine+.019*brush-.16*pits+.28*scratches
save('titanium.png',np.stack([value+.06*pits,value,value-.12*pits],axis=2))
rough=.42+.095*patina+.06*fine+.035*brush+.2*pits-.16*scratches
save('alloy.png',np.stack([1-.23*pits,rough,.83-.17*pits+.1*scratches],axis=2))
height=.038*fine+.014*brush+.085*patina-.45*scratches-.37*pits
nx=np.roll(height,1,axis=1)-height
ny=np.roll(height,1,axis=0)-height
normal=np.stack([nx,ny,np.ones_like(fine)],axis=2)
save('etch.png',normal/np.linalg.norm(normal,axis=2,keepdims=True)*.5+.5)
