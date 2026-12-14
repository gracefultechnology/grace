// spec/shared/calling.md, "Story: Call someone from the tablet"; spec/shared/calling.md, "Story: Answer a call"
import { strict as assert } from "node:assert"
import { spawn } from "node:child_process"
import { createHmac } from "node:crypto"
import { once } from "node:events"
import { createServer } from "node:http"
import { createRequire } from "node:module"
import { setTimeout } from "node:timers/promises"
import { fileURLToPath } from "node:url"
const { build } = createRequire(new URL("../../../../apps/cloud/package.json", import.meta.url))("esbuild")
const { chromium } = createRequire(new URL("../../../../apps/app/package.json", import.meta.url))("playwright")

const binary = process.argv[2]
assert(binary, "Pass the path to the LiveKit server binary")
const room = "grace-media-fixture"
const livekitPort = 17880
const livekitUrl = `http://127.0.0.1:${livekitPort}`

const tokenFor = (identity, video) => {
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url")
  const unsigned = [
    encode({ alg: "HS256", typ: "JWT" }),
    encode({
      iss: "devkey",
      sub: identity,
      exp: Math.floor(Date.now() / 1000) + 300,
      video,
    }),
  ].join(".")
  return `${unsigned}.${createHmac("sha256", "secret").update(unsigned).digest("base64url")}`
}

const bundle = await build({
  entryPoints: [fileURLToPath(new URL("../../src/livekitClient.ts", import.meta.url))],
  bundle: true,
  write: false,
  format: "esm",
  platform: "browser",
})
const js = bundle.outputFiles[0].text
const site = createServer((req, res) => {
  if (req.url === "/bridge.js") {
    res.setHeader("content-type", "text/javascript")
    res.end(js)
    return
  }
  res.setHeader("content-type", "text/html")
  res.end('<video muted autoplay playsinline></video><audio muted autoplay></audio>')
}).listen(0, "127.0.0.1")
await once(site, "listening")

const livekit = spawn(binary, ["--dev", "--bind", "127.0.0.1", "--port", String(livekitPort)], {
  stdio: ["ignore", "ignore", "pipe"],
})
let serverLog = ""
livekit.stderr.on("data", (chunk) => { serverLog = (serverLog + chunk.toString()).slice(-4096) })
let browser
try {
  for (let ready = false, attempt = 0; !ready; attempt += 1) {
    assert(attempt < 80 && livekit.exitCode === null, "LiveKit did not start")
    try {
      ready = (await fetch(livekitUrl, { signal: AbortSignal.timeout(2000) })).ok
    } catch {
      await setTimeout(125)
    }
    if (!ready) await setTimeout(125)
  }
  browser = await chromium.launch({
    args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", "--autoplay-policy=no-user-gesture-required"],
  })
  const participantGrant = { room, roomJoin: true, canPublish: true, canSubscribe: true }
  const tokens = ["tablet", "companion"].map((identity) => tokenFor(identity, participantGrant))
  const pages = await Promise.all(tokens.map(async (token) => {
    const page = await browser.newPage()
    await page.goto(`http://127.0.0.1:${site.address().port}`)
    await page.evaluate(async ({ livekitUrl, room, token }) => {
      const { connectLiveKitRoom } = await import("/bridge.js")
      window.graceSession = connectLiveKitRoom({
        connection: { url: livekitUrl, roomName: room, token, transport: "livekit" },
        microphoneEnabled: true,
        cameraEnabled: true,
        remoteVideoEl: document.querySelector("video"),
        remoteAudioEl: document.querySelector("audio"),
      })
    }, { livekitUrl, room, token })
    return page
  }))
  for (const page of pages) {
    await page.waitForFunction(() => window.graceSession.state() === "connected")
    await page.waitForFunction(() => {
      const video = document.querySelector("video")
      const audio = document.querySelector("audio")
      return video.srcObject?.getVideoTracks().length === 1 && video.videoWidth > 0 &&
        audio.srcObject?.getAudioTracks().length === 1
    })
    await page.evaluate(async () => {
      const context = new AudioContext()
      await context.resume()
      const analyser = context.createAnalyser()
      const silent = context.createGain()
      silent.gain.value = 0
      context.createMediaStreamSource(document.querySelector("audio").srcObject).connect(analyser)
      analyser.connect(silent).connect(context.destination)
      window.graceAnalyser = analyser
    })
    await page.waitForFunction(() => {
      const analyser = window.graceAnalyser
      const samples = new Float32Array(analyser.fftSize)
      analyser.getFloatTimeDomainData(samples)
      return samples.some((sample) => Math.abs(sample) > 0.002)
    })
    assert.equal(await page.evaluate(() => window.graceSession.wsUrl.includes("access_token")), false)
  }
  await pages[0].evaluate(() => window.graceSession.setMediaEnabled(false, false))
  const roomAdmin = tokenFor("fixture-observer", { room, roomAdmin: true })
  for (let observed = false, attempt = 0; !observed; attempt += 1) {
    assert(attempt < 80, "LiveKit did not observe that Tablet muted its audio and video")
    const result = await fetch(new URL("/twirp/livekit.RoomService/ListParticipants", livekitUrl), {
      method: "POST",
      headers: { authorization: `Bearer ${roomAdmin}`, "content-type": "application/json" },
      body: JSON.stringify({ room }),
    })
    assert(result.ok, `LiveKit ListParticipants returned ${result.status}`)
    const { participants } = await result.json()
    assert.equal(participants.length, 2)
    const tracks = participants.find(({ identity }) => identity === "tablet")?.tracks ?? []
    observed = tracks.length === 2 && tracks.every(({ muted }) => muted)
    if (!observed) await setTimeout(125)
  }
  await Promise.all(pages.map(async (page) => {
    await page.evaluate(() => window.graceSession.disconnect())
    await page.waitForFunction(() => window.graceSession.state() === "disconnected" &&
      document.querySelector("video").srcObject === null && document.querySelector("audio").srcObject === null)
  }))
  process.stdout.write("Two browsers joined LiveKit and exchanged audio/video. LiveKit observed muted tracks and both browsers disconnected.\n")
} catch (cause) {
  process.stderr.write(serverLog)
  throw cause
} finally {
  await browser?.close()
  livekit.kill()
  site.close()
}
