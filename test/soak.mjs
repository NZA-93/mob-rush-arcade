import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const LEVELS = 20;

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".webmanifest": "application/manifest+json",
  ".json": "application/json",
  ".png": "image/png",
};

function startServer() {
  const server = http.createServer((req, res) => {
    const clean = decodeURIComponent((req.url || "/").split("?")[0]);
    const rel = clean === "/" ? "index.html" : clean.replace(/^\/+/, "");
    const full = path.resolve(ROOT, rel);
    if (!full.startsWith(ROOT)) {
      res.writeHead(403).end();
      return;
    }
    fs.readFile(full, (err, data) => {
      if (err) {
        res.writeHead(404).end("not found");
        return;
      }
      const ext = path.extname(full);
      res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
      res.end(data);
    });
  });
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      resolve({ server, url: `http://127.0.0.1:${addr.port}` });
    });
  });
}

async function loadPlaywright() {
  const req = createRequire(import.meta.url);
  for (const mod of ["playwright", "playwright-core"]) {
    try {
      return await import(mod);
    } catch {
      try {
        return req(mod);
      } catch {
        /* try next */
      }
    }
  }
  throw new Error("Install playwright or playwright-core to run test/soak.mjs");
}

function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    "/usr/local/bin/google-chrome",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
  ].filter(Boolean);
  return candidates.find((p) => fs.existsSync(p));
}

const { chromium } = await loadPlaywright();
const { server, url } = await startServer();
const executablePath = findChrome();
const browser = await chromium.launch({
  headless: true,
  ...(executablePath ? { executablePath } : {}),
  args: [
    "--use-gl=angle",
    "--use-angle=swiftshader",
    "--enable-webgl",
    "--ignore-gpu-blocklist",
    "--no-sandbox",
  ],
});

const errors = [];
try {
  const context = await browser.newContext({ viewport: { width: 412, height: 860 } });
  const page = await context.newPage();
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(`console.error: ${msg.text()}`);
  });

  await page.goto(url, { waitUntil: "networkidle" });
  await page.waitForFunction(() => Boolean(window.__MOBRUSH && window.__MOBRUSH.view));

  // Verify manifest & service worker assets resolve cleanly.
  const manifestRes = await page.request.get(`${url}/manifest.webmanifest`);
  assert.equal(manifestRes.status(), 200, "manifest.webmanifest serves 200");
  const swRes = await page.request.get(`${url}/sw.js`);
  assert.equal(swRes.status(), 200, "sw.js serves 200");

  // Start the game and exercise pause, resume, colour-blind mode, and 20 consecutive level transitions.
  await page.click("#start");
  await page.waitForFunction(() => window.__MOBRUSH.state.phase === "play");

  await page.click("#pause");
  await page.waitForFunction(() => document.body.dataset.phase === "paused");
  await page.click("#start");
  await page.waitForFunction(() => document.body.dataset.phase === "play");

  const samples = [];
  for (let lvl = 1; lvl <= LEVELS; lvl++) {
    const snap = await page.evaluate(async (targetLevel) => {
      const m = window.__MOBRUSH;
      // Toggle colour-blind mode halfway through to stress label/material redraw paths.
      if (targetLevel === 10) m.state.colorBlind = true;
      if (targetLevel === 15) m.state.colorBlind = false;

      // Clear current base HP to force a natural level clear + transition + releaseLevel().
      const prevEpoch = m.state.epoch;
      m.state.base.hp = 0;
      const t0 = performance.now();
      while (m.state.phase !== "clear" && performance.now() - t0 < 2000) {
        await new Promise((r) => requestAnimationFrame(r));
      }
      m.state.clearT = 0.01;
      const t1 = performance.now();
      while (m.state.epoch === prevEpoch && performance.now() - t1 < 2000) {
        await new Promise((r) => requestAnimationFrame(r));
      }
      // Let a few frames render in the new level.
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

      const info = m.view.renderer.info.memory;
      const heap = performance.memory ? performance.memory.usedJSHeapSize : 0;
      return {
        level: m.state.level,
        epoch: m.state.epoch,
        liveTextures: m.view.liveTextureCount(),
        gpuTextures: info.textures,
        gpuGeometries: info.geometries,
        heap,
        lost: m.view.isLost(),
      };
    }, lvl);
    samples.push(snap);
    assert.equal(snap.lost, false, `WebGL context stayed alive at step ${lvl}`);
    assert.ok(snap.liveTextures <= 45, `liveTextureCount bounded at step ${lvl}: ${snap.liveTextures}`);
    assert.ok(snap.gpuTextures <= 60, `GPU textures bounded at step ${lvl}: ${snap.gpuTextures}`);
    assert.ok(snap.gpuGeometries <= 60, `GPU geometries bounded at step ${lvl}: ${snap.gpuGeometries}`);
  }

  const first = samples[0];
  const last = samples[samples.length - 1];
  console.log(
    `Soak ${LEVELS} levels: level=${last.level} epoch=${last.epoch} liveTex=${first.liveTextures}->${last.liveTextures} gpuTex=${first.gpuTextures}->${last.gpuTextures} geo=${first.gpuGeometries}->${last.gpuGeometries}`
  );
  assert.ok(last.epoch >= LEVELS, `progressed through ${LEVELS} level epochs (got ${last.epoch})`);
  assert.ok(
    last.gpuTextures - first.gpuTextures <= 12,
    `GPU textures did not leak across ${LEVELS} levels (${first.gpuTextures} -> ${last.gpuTextures})`
  );
  assert.ok(
    last.gpuGeometries - first.gpuGeometries <= 8,
    `GPU geometries did not leak across ${LEVELS} levels (${first.gpuGeometries} -> ${last.gpuGeometries})`
  );
  assert.equal(errors.length, 0, `no browser errors: ${errors.join("; ")}`);
  console.log("soak ok");
} finally {
  await browser.close();
  server.close();
}
