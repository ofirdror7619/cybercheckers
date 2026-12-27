import { search, type Request } from './search.ts'

self.onmessage = ({ data }: MessageEvent<Request>) => {
  // Structured cloning preserves both flags but drops Object.freeze.
  Object.freeze(data.position.rules)
  self.postMessage(search(data))
}
