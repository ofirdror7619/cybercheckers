import { search, type Request } from './search.ts'

self.onmessage = ({ data }: MessageEvent<Request>) => {
  // Structured cloning preserves the flags but drops Object.freeze.
  Object.freeze(data.position.rules)
  self.postMessage(search(data))
}
