# Convierte el .glb del barco a un binario compacto para globo.js:
# por vértice 12 bytes: int16 x,y,z (×4096) · int8 nx,ny,nz (×127) · uint8 r,g,b (sRGB).
# Los triángulos van sueltos (sin índices), en el orden del glb.
import struct, json, sys, math
src, dst = sys.argv[1], sys.argv[2]
d = open(src, 'rb').read()
off = 12; ch = []
while off < len(d):
    cl, ct = struct.unpack('<II', d[off:off+8]); ch.append(d[off+8:off+8+cl]); off += 8 + cl
j = json.loads(ch[0]); B = ch[1]
def acc(i):
    a = j['accessors'][i]; bv = j['bufferViews'][a['bufferView']]
    o = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
    n = {'SCALAR': 1, 'VEC3': 3, 'VEC4': 4}[a['type']]
    f = {5126: 'f', 5123: 'H', 5125: 'I'}[a['componentType']]
    sz = struct.calcsize(f); st = bv.get('byteStride', sz * n)
    return [struct.unpack_from('<' + f * n, B, o + k * st) for k in range(a['count'])]
# transformaciones de nodos (solo traslaciones en este modelo)
nodes = j['nodes']
def walk(i, t):
    nd = nodes[i]
    assert 'rotation' not in nd and 'scale' not in nd and 'matrix' not in nd, nd
    tr = nd.get('translation', [0, 0, 0]); t = [t[0]+tr[0], t[1]+tr[1], t[2]+tr[2]]
    out = []
    if 'mesh' in nd: out.append((nd['mesh'], t))
    for c in nd.get('children', []): out += walk(c, t)
    return out
inst = walk(j['scenes'][0]['nodes'][0], [0, 0, 0])
def srgb(c):
    c = max(0.0, min(1.0, c)); return 12.92 * c if c <= 0.0031308 else 1.055 * c ** (1 / 2.4) - 0.055
out = bytearray(); n = 0; lo = [9e9]*3; hi = [-9e9]*3
for m, t in inst:
    pr = j['meshes'][m]['primitives'][0]
    P = acc(pr['attributes']['POSITION']); N = acc(pr['attributes']['NORMAL']); C = acc(pr['attributes']['COLOR_0'])
    I = [x[0] for x in acc(pr['indices'])] if 'indices' in pr else list(range(len(P)))
    for i in I:
        p = [P[i][k] + t[k] for k in range(3)]
        for k in range(3): lo[k] = min(lo[k], p[k]); hi[k] = max(hi[k], p[k])
        out += struct.pack('<hhhbbbBBB', *[round(v * 4096) for v in p], *[round(max(-1, min(1, v)) * 127) for v in N[i]], *[round(srgb(v) * 255) for v in C[i][:3]])
        n += 1
open(dst, 'wb').write(out)
print('vértices', n, 'bytes', len(out), 'min', [round(v, 3) for v in lo], 'max', [round(v, 3) for v in hi])
