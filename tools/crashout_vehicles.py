"""Bake Crashout COV2 bodies for Three.js. Pass the Unity Resources/Vehicles directory."""
from pathlib import Path
import struct
import sys

OUT = Path(__file__).resolve().parents[1] / "public/assets/crashout"
ROLES = "paint framePaint matteBlack accent gold glass trim underbody interior chrome steel headlight tail indicator plate".split()


def convert(path):
    with path.open('rb') as f:
        def read(fmt):
            fmt = '<' + fmt
            return struct.unpack(fmt, f.read(struct.calcsize(fmt)))

        def text():
            return f.read(read('I')[0]).decode()

        assert f.read(4) == b'COV2'
        ground, _, radius, track, tyre, *_, sections = read('11fI')
        # Cluster dense panels in small cells. Keep seams between parts and
        # materials, drop collapsed triangles and retain authored smooth normals.
        cell = .008 if path.stem.startswith('Player') else .068
        vertices, faces = [], []
        for _ in range(sections):
            part, role = text(), text()
            count, indices = read('II')
            local, groups = [], {}
            for _ in range(count):
                x, y, z, nx, ny, nz, _, _ = read('8f')
                key = tuple(round(v / cell) for v in (x, y, z))
                groups.setdefault(key, []).append((x, y, -z, nx, ny, -nz))
                local.append(key)
            ids = {}
            for key, points in groups.items():
                x, y, z, nx, ny, nz = [sum(values) / len(values) for values in zip(*points)]
                ids[key] = len(vertices)
                vertices.append(struct.pack('<3hB3b', round(x*1000), round(y*1000), round(z*1000),
                                            ROLES.index(role), round(127*nx), round(127*ny), round(127*nz)))
            triangles = read(f'{indices}I')
            for i in range(0, indices, 3):
                face = tuple(ids[local[j]] for j in triangles[i:i+3])
                if len(set(face)) == 3:
                    faces.append(struct.pack('<3H', *reversed(face)))  # Z reflection flips winding
        assert not f.read(1)
        header = struct.pack('<I3f', len(vertices), radius, track, tyre)
        (OUT / (path.stem + '.bin')).write_bytes(header + b''.join(vertices + faces))


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    for asset in Path(sys.argv[1]).glob('*.bytes'):
        convert(asset)
