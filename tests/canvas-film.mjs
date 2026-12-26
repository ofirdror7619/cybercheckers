import { execFileSync } from 'node:child_process'
import { writeFile } from 'node:fs/promises'

export async function startFilm(p) {
  await p.evaluate(() => {
    const stream = document.querySelector('#arena').captureStream(60)
    const rec = new MediaRecorder(stream, {
      mimeType: 'video/webm;codecs=vp9',
      videoBitsPerSecond: 20000000,
    })
    const data = []
    rec.ondataavailable = (e) => data.push(e.data)
    window.finishMovie = () =>
      new Promise((resolve) => {
        rec.onstop = () => {
          for (const track of stream.getTracks()) track.stop()
          const reader = new FileReader()
          reader.onload = () => resolve(reader.result.split(',')[1])
          reader.readAsDataURL(new Blob(data))
        }
        rec.stop()
      })
    rec.start()
  })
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
    '-movflags',
    '+faststart',
    path,
  ])
}
