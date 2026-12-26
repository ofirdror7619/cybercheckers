import type { Scene } from '@babylonjs/core/scene'
import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { Texture } from '@babylonjs/core/Materials/Textures/texture'
import { warriorGeometry } from './warrior-skin.ts'
import { metal, texture } from './geometry.ts'

// The bind mesh, baked vertex occlusion, wear and normal maps are shared.
// UV1 indexes small paint and LED palettes. UV2 follows the metal surface.
export function forge(scene: Scene) {
  const model = new Mesh('guard', scene)
  const data = warriorGeometry()
  data.applyToMesh(model)
  // Each triangle belongs to one rigid joint. All clones share this index
  // buffer, so one swap also removes the weapon from shadows and picking.
  const geometry = model.geometry!
  const armed = data.indices! as Uint16Array
  const unarmed = armed.filter((index) => data.matricesIndices![4 * index] !== 4)
  model.isPickable = false
  const surface = (name: string, linear = false) => {
    const map = new Texture('/cyan/' + name + '.png', scene)
    map.coordinatesIndex = 1
    map.gammaSpace = !linear
    map.anisotropicFilteringLevel = 4
    return map
  }
  const wear = surface('titanium')
  const alloy = surface('alloy', true)
  const etch = surface('etch', true)
  etch.level = 0.62
  const palette = (name: string, base: string, colors: Record<number, string>) => {
    const map = texture(scene, name, 32, (g) => {
      for (let i = 0; i < 8; i++) {
        g.fillStyle = '#' + (colors[i] ?? base)
        g.fillRect(i * 4, 0, 4, 32)
      }
    })
    map.updateSamplingMode(Texture.NEAREST_SAMPLINGMODE)
    return map
  }
  const finish = (side: string, paint: string, ion: string, eye: string) => {
    const m = metal(scene, side + ' finish', 0.87, 1, false)
    m.albedoTexture = palette(side + ' enamel', 'ffffff', { 5: paint })
    m.emissiveTexture = palette(side + ' lights', '000000', { 1: ion, 3: eye })
    m.emissiveColor.set(1, 1, 1)
    m.ambientTexture = wear
    m.metallicTexture = alloy
    m.bumpTexture = etch
    m.useRoughnessFromMetallicTextureAlpha = false
    m.useRoughnessFromMetallicTextureGreen = true
    m.useMetallnessFromMetallicTextureBlue = true
    m.useAmbientOcclusionFromMetallicTextureRed = true
    m.albedoColor.setAll(1.68)
    m.environmentIntensity = 1.66
    m.emissiveIntensity = 1.18
    return m
  }
  return {
    model,
    equip: (hammer: boolean) => geometry.setIndices(hammer ? armed : unarmed),
    Cyan: finish('Cyan', '3477da', '1cdfff', 'bcfcff'),
    Amber: finish('Amber', 'ff6d12', 'ff6106', 'ffcd67'),
  }
}
