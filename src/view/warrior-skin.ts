import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData'

// Pivot coordinates from the Blender bind pose, in thousandths of a tile.
export const bind = [
  [0, 520, 0],
  [0, 868, 10],
  [-175, 786, 0],
  [175, 786, 0],
  [-290, 540, 198],
  [-85, 520, -36],
  [85, 520, 36],
  [-188, 600, 10],
  [188, 600, 10],
  [-95, 705, 205],
  [65, 541, 191],
  [0, 520, 0],
  [-138, 306, -27],
  [138, 306, 45],
  [-170, 145, -36],
  [170, 145, 36],
]

let geometry: VertexData

// Packed little-endian stream from art/export-cyan.py, one rigid joint per vertex.
export async function loadWarrior() {
  const response = await fetch('/cyan/guard.bin', { signal: AbortSignal.timeout(20000) })
  if (!response.ok) throw Error('Warrior armor failed to load')
  const bytes = await response.arrayBuffer()
  const data = new DataView(bytes)
  const count = data.getUint32(0, true),
    indices = data.getUint32(4, true)
  const start = 8 + count * 18
  if (bytes.byteLength !== start + indices * 2) throw Error('Incomplete warrior mesh')
  const positions = new Float32Array(3 * count),
    normals = new Float32Array(3 * count)
  const colors = new Float32Array(4 * count),
    joints = new Float32Array(4 * count)
  const lamps = new Float32Array(2 * count),
    uv = new Float32Array(2 * count)
  const weights = new Float32Array(4 * count)
  for (let i = 0; i < count; i++) {
    const p = 8 + i * 18
    for (let k = 0; k < 3; k++) {
      positions[3 * i + k] = data.getInt16(p + k * 2, true) / 16000
      normals[3 * i + k] = data.getInt8(p + 6 + k) / 127
      colors[4 * i + k] = (data.getUint8(p + 9 + k) / 255) ** 2.2
    }
    colors[4 * i + 3] = 1
    joints[i * 4] = data.getUint8(p + 13)
    weights[i * 4] = 1
    lamps[i * 2] = (data.getUint8(p + 12) + 0.5) / 8
    lamps[i * 2 + 1] = 0.5
    uv[2 * i] = data.getInt16(p + 14, true) / 4096
    uv[2 * i + 1] = data.getInt16(p + 16, true) / 4096
  }
  geometry = new VertexData()
  Object.assign(geometry, {
    positions,
    normals,
    colors,
    matricesIndices: joints,
    matricesWeights: weights,
    uvs: lamps,
    uvs2: uv,
    indices: new Uint16Array(bytes, start, indices),
  })
}
export function warriorGeometry() {
  return geometry
}
