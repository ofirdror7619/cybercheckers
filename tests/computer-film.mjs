// Playwright records the whole browser, including the menus and HUD.
// The soundtrack is a tap on the game's normal Web Audio output.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdir, writeFile } from 'node:fs/promises'
import { launch } from './harness.mjs'
import { beforeCrown } from './computer-position.mjs'

const dir = 'evidence/phase3/'
await mkdir(dir, { recursive: true })
const { page: p, close } = await launch(false, true, true)
const video = p.video()
const track = '.local/computer-audio.webm'
let soundtrack, end
const start = Date.now()
try {
  await p.waitForTimeout(1200)
  await p.hover('#vsComputer')
  await p.waitForTimeout(380)
  await p.click('#vsComputer')
  await p.waitForTimeout(700)
  await p.click('#level5')
  await p.waitForTimeout(480)
  await p.click('#blue')
  await p.waitForTimeout(740)
  await p.click('#play')
  await p.waitForFunction(() => window.arenaTest && document.querySelector('#loading').hidden)
  await p.evaluate(() => {
    const { ctx, master } = arenaTest.audio
    const mix = ctx.createMediaStreamDestination()
    master.connect(mix)
    const rec = new MediaRecorder(mix.stream, { mimeType: 'audio/webm;codecs=pcm' })
    const data = []
    rec.ondataavailable = (e) => data.push(e.data)
    window.stopAudio = () =>
      new Promise((resolve) => {
        rec.onstop = () => {
          master.disconnect(mix)
          const reader = new FileReader()
          reader.onload = () => resolve(reader.result.split(',')[1])
          reader.readAsDataURL(new Blob(data))
        }
        rec.stop()
      })
    rec.start()
  })
  await p.waitForFunction(() => arenaTest.game.position.turn === 2)
  await p.waitForTimeout(950)
  // Cut to turn 14 of a tournament game. From here, the human plays
  // the next walk and the real worker chooses and plays the response.
  await p.evaluate((position) => arenaTest.game.reset(position), beforeCrown())
  await p.waitForTimeout(800)
  const click = async (i) =>
    p.mouse.click(...(await p.evaluate((i) => arenaTest.view.project(i), i)))
  await click(21)
  await p.waitForTimeout(980)
  await click(28)
  await p.mouse.move(5, 5)
  await p.waitForFunction(() => arenaTest.game.position.turn === 16)
  assert(await p.evaluate(() => arenaTest.game.position.board[5]?.king))
  await p.waitForTimeout(1400)
  end = Date.now()
  // Mark the actual end in the browser. Encoder flush time can otherwise
  // leave an unpredictable number of held frames at the end of the WebM.
  soundtrack = await p.evaluate(() => {
    document.body.style.backgroundColor = 'black'
    document.getElementById('match').hidden = true
    return window.stopAudio()
  })
  await p.waitForTimeout(500)
} finally {
  await close()
}
await writeFile(track, Buffer.from(soundtrack, 'base64'))
const raw = await video.path()
const frames = execFileSync('ffmpeg', [
  '-v',
  'error',
  '-i',
  raw,
  '-vf',
  'blackdetect=d=0.1:pix_th=0.01:pic_th=0.99,metadata=print:key=lavfi.black_start:file=-',
  '-an',
  '-f',
  'null',
  '-',
]).toString()
const total = Number(
  frames
    .match(/lavfi.black_start=([\d.]+)/g)
    ?.at(-1)
    ?.split('=')[1],
)
assert(total > 10)
const trim = Math.max(0, total - (end - start) / 1000)
const audioDuration = Number(
  execFileSync('ffprobe', [
    '-v',
    'error',
    '-show_entries',
    'format=duration',
    '-of',
    'csv=p=0',
    track,
  ])
    .toString()
    .trim(),
)
const audioOffset = total - trim - audioDuration
console.log({ total, trim, audioOffset })
execFileSync('ffmpeg', [
  '-loglevel',
  'error',
  '-y',
  '-ss',
  String(trim),
  '-i',
  raw,
  '-itsoffset',
  String(audioOffset),
  '-i',
  track,
  '-t',
  String(total - trim),
  '-c:v',
  'libx264',
  '-crf',
  '17',
  '-pix_fmt',
  'yuv420p',
  '-preset',
  'fast',
  '-af',
  'aresample=async=1:first_pts=0',
  '-c:a',
  'aac',
  '-movflags',
  '+faststart',
  dir + 'gameplay.mp4',
])
