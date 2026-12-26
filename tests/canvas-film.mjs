import { execFileSync } from 'node:child_process'
import { writeFile } from 'node:fs/promises'

export async function startFilm(p, sound = false) {
  await p.evaluate((sound) => {
    const stream = document.querySelector('#arena').captureStream(60)
    const { ctx, master } = arenaTest.audio
    const mix = sound && ctx.createMediaStreamDestination()
    if (mix) {
      master.connect(mix)
      stream.addTrack(mix.stream.getAudioTracks()[0])
    }
    const rec = new MediaRecorder(stream, {
      mimeType: mix ? 'video/webm;codecs=vp9,pcm' : 'video/webm;codecs=vp9',
      videoBitsPerSecond: 20000000,
    })
    const data = []
    rec.ondataavailable = (e) => data.push(e.data)
    window.finishMovie = () =>
      new Promise((resolve) => {
        rec.onstop = () => {
          if (mix) master.disconnect(mix)
          for (const track of stream.getTracks()) track.stop()
          const reader = new FileReader()
          reader.onload = () => resolve(reader.result.split(',')[1])
          reader.readAsDataURL(new Blob(data))
        }
        rec.stop()
      })
    rec.start()
  }, sound)
}

export async function saveFilm(p, name, path) {
  const raw = '.local/' + name + '.webm'
  await writeFile(raw, Buffer.from(await p.evaluate(() => window.finishMovie()), 'base64'))
  execFileSync('ffmpeg', [
    '-loglevel',
    'error',
    '-y',
    '-i',
    raw,
    '-c:v',
    'libx264',
    '-crf',
    '16',
    '-pix_fmt',
    'yuv420p',
    '-r',
    '60',
    // Preserve silent gaps in Chrome's audio timestamps when encoding AAC.
    '-af',
    'aresample=async=1:first_pts=0',
    '-c:a',
    'aac',
    '-movflags',
    '+faststart',
    path,
  ])
}
