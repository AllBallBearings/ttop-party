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
                local.append((key, (nx, ny, -nz)))
            # Thin panels can have opposite faces within a single cell.
            # Weld their positions but keep separate normal groups so sunlight
            # and reflections never normalize a cancelled (zero) vector.
            ids = {}
            for key, points in groups.items():
                pos = [round(sum(axis) * 1000 / len(points)) for axis in list(zip(*points))[:3]]
                normals = []
                for point in points:
                    direction = point[3:]
                    for group in normals:
                        if sum(a*b for a, b in zip(group[0], direction)) > .55:
                            group.append(direction)
                            break
                    else:
                        normals.append([direction])
                for group in normals:
                    normal = [sum(axis) for axis in zip(*group)]
                    length = sum(a*a for a in normal) ** .5
                    for direction in group:
                        ids[key, direction] = len(vertices)
                    vertices.append(struct.pack('<3hB3b', *pos, ROLES.index(role),
                                                *(round(127*a/length) for a in normal)))
            triangles = read(f'{indices}I')
            for i in range(0, indices, 3):
                keys = [local[j] for j in triangles[i:i+3]]
                if len({key for key, _ in keys}) < 3:
                    continue
                face = tuple(ids[k] for k in keys)
                faces.append(struct.pack('<3H', *reversed(face)))  # Z reflection flips winding
        assert not f.read(1)
        header = struct.pack('<I3f', len(vertices), radius, track, tyre)
        (OUT / (path.stem + '.bin')).write_bytes(header + b''.join(vertices + faces))


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    for asset in Path(sys.argv[1]).glob('*.bytes'):
        convert(asset)
