import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader'
import type { Scene } from '@babylonjs/core/scene'

// The caller owns the returned container. Inspect skeletons and animation groups before adding to the scene.
export async function importModel(scene: Scene, url: string | File) {
  await import('@babylonjs/loaders/glTF/index.js')
  return LoadAssetContainerAsync(url, scene)
}
