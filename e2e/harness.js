// Driving the real app in a real browser.
//
// Everything here exists so the tests next door can be sentences about what a
// referee does — `start`, `mark`, `review` — rather than about element ids.
// That is not tidiness: the refactor these tests are being written to protect
// will move most of `solo.js` around, and a suite that knows about `#toReview`
// would have to be rewritten by the very change it is supposed to be guarding.
// This file is the one place allowed to know the ids.
//
// The browser is real Chromium with a synthetic camera, serving the app over
// https from a sub-path, because that is what GitHub Pages does and the camera
// will not start without it.
//
// What this cannot see is in `.claude/skills/tdd/SKILL.md`, and it is worth
// knowing before trusting a green run: headless Chromium on a desktop would
// have passed both of the worst bugs this app has had.

import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = fileURLToPath(new URL('../', import.meta.url));

/**
 * Where to find a Chromium.
 *
 * Normally Playwright's own, put there by `npx playwright install chromium`.
 * The override is for machines that already have one at a known path and
 * cannot download another — a CI image, or a container whose browser build
 * does not match the npm package.
 */
const EXECUTABLE = process.env['VRL_CHROMIUM'] || undefined;

function freePort() {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.on('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

/** The app served the way Pages serves it. Returns its base URL and a stop. */
export async function startServer() {
  const port = await freePort();
  const server = spawn('node', ['tools/serve.js'], {
    cwd: ROOT,
    env: { ...process.env, VRL_PORT: String(port) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  const url = `https://localhost:${port}/VRL/`;
  await new Promise((resolve, reject) => {
    const failed = (error) => reject(new Error(`the test server did not start: ${error}`));
    server.once('error', failed);
    server.once('exit', (code) => failed(`it exited with ${code}`));
    // Its own banner is the only honest signal that the port is bound.
    server.stdout.on('data', (data) => {
      if (String(data).includes(url)) resolve();
    });
    server.stderr.on('data', (data) => failed(String(data)));
    setTimeout(() => failed('it never said it was listening'), 10_000);
  });

  return { url, stop: () => server.kill() };
}

/**
 * A camera held upright, for the browser to film from: a short video file in
 * the raw format Chromium's fake camera reads, taller than it is wide, green
 * like the built-in fake, with a lighter band near the top so which way up it
 * is can be told. The built-in fake camera is always landscape, and a phone
 * held upright is not.
 */
export function uprightCamera({ width = 360, height = 640, frames = 15 } = {}) {
  const path = join(mkdtempSync(join(tmpdir(), 'vrl-camera-')), 'upright.y4m');
  const lumaSize = width * height;
  const chromaSize = (width / 2) * (height / 2);
  const frame = Buffer.alloc(lumaSize + 2 * chromaSize);
  for (let y = 0; y < height; y++) {
    frame.fill(y < height * 0.1 ? 200 : 140, y * width, (y + 1) * width);
  }
  frame.fill(60, lumaSize, lumaSize + chromaSize); // U: towards green
  frame.fill(60, lumaSize + chromaSize); // V: towards green
  const header = Buffer.from(`YUV4MPEG2 W${width} H${height} F30:1 Ip A1:1 C420jpeg\n`);
  const marker = Buffer.from('FRAME\n');
  const parts = [header];
  for (let i = 0; i < frames; i++) parts.push(marker, frame);
  writeFileSync(path, Buffer.concat(parts));
  return path;
}

export function launchBrowser({ camera } = {}) {
  // `npm run test:e2e:headed` opens a window and slows the gestures down, which
  // is the quickest way to see what the suite actually does to the app.
  const watching = Boolean(process.env['VRL_HEADED']);

  return chromium.launch({
    ...(EXECUTABLE ? { executablePath: EXECUTABLE } : {}),
    headless: !watching,
    ...(watching ? { slowMo: 250 } : {}),
    args: [
      // A synthetic camera, and permission granted without a prompt to click.
      '--use-fake-device-for-media-stream',
      '--use-fake-ui-for-media-stream',
      // A camera from a file, when a test needs one the built-in fake is not.
      ...(camera ? [`--use-file-for-fake-video-capture=${camera}`] : []),
      // The server's certificate is self-signed. Without this the service
      // worker refuses to register, which is not the app's fault.
      '--ignore-certificate-errors',
      '--autoplay-policy=no-user-gesture-required',
      '--no-sandbox',
    ],
  });
}

/** What `package.json` says the version is — see `theVersionOnScreen`. */
export function versionInManifest() {
  return JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;
}

/**
 * The app, open and pointed at a camera, as a set of things a referee can do.
 *
 * Every wait in here is for an event or a state, never for a duration — except
 * `film`, where the passage of recording time is the thing being waited for
 * rather than a stand-in for synchronisation.
 */
export async function openApp(browser, { url, shareSheet = false }) {
  const context = await browser.newContext({
    ignoreHTTPSErrors: true,
    permissions: ['camera'],
    // A phone, roughly. The picture is the control surface, so its shape is
    // part of what is being tested.
    viewport: { width: 420, height: 860 },
  });

  // Every download link the page clicks, so a test can say none was — on an
  // iPhone a download link to a video opens it in place of the app.
  //
  // Caught on the element's own click() as well as on the document, because
  // a link made on the fly and never added to the page is clicked without the
  // document ever hearing of it.
  await context.addInitScript(() => {
    window.__downloadClicks = [];
    const note = (link) => {
      if (link?.hasAttribute?.('download')) window.__downloadClicks.push(link.getAttribute('download'));
    };
    const click = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () {
      if (!this.isConnected) note(this);
      return click.call(this);
    };
    document.addEventListener(
      'click',
      (event) => note(event.target instanceof Element ? event.target.closest('a[download]') : null),
      true
    );
  });

  if (shareSheet) {
    // A share sheet like a phone's: it takes files, and it refuses unless the
    // page is still inside the moment of a tap. Desktop Chromium has no share
    // sheet at all, which is how an app that shared too late passed here and
    // left an iPhone on a black screen.
    //
    // Two stricter kinds besides, as `shareSheet` says: 'android' turns down a
    // file whose type carries codec details — as Chrome on Android does, with
    // "Permission denied" — and 'refusing' turns everything down.
    await context.addInitScript((kind) => {
      window.__shared = [];
      navigator.canShare = (data) => Boolean(data?.files?.length);
      navigator.share = async (data) => {
        // A test can have the referee close the sheet without choosing.
        if (window.__cancelShare) throw new DOMException('closed', 'AbortError');
        if (!navigator.userActivation?.isActive) {
          window.__shareRefused = (window.__shareRefused ?? 0) + 1;
          throw new DOMException('share must follow a tap', 'NotAllowedError');
        }
        // Words alone — a problem report — rather than a file.
        if (!data.files?.length) {
          window.__shared.push({ title: data.title, text: data.text });
          return;
        }
        const file = data.files[0];
        if (kind === 'refusing' || (kind === 'android' && file.type.includes(';'))) {
          throw new DOMException('Permission denied', 'NotAllowedError');
        }
        window.__shared.push({ name: file.name, type: file.type, bytes: file.size });
      };
    }, shareSheet);
  }
  const page = await context.newPage();

  const faults = [];
  page.on('pageerror', (error) => faults.push(String(error.message)));

  await page.goto(url);
  // The camera coming up is what makes START pressable; until then there is no
  // app to speak of.
  await page.waitForFunction(() => {
    const preview = document.getElementById('preview');
    return preview.videoWidth > 0 && !document.getElementById('start').disabled;
  });

  const read = (fn) => page.evaluate(fn);
  const screen = () => read(() => document.body.dataset['screen']);

  const app = {
    page,
    /** Anything the page threw since it opened. Asserted empty by the tests. */
    faults,
    screen,
    version: () => read(() => document.getElementById('version').textContent),
    note: () => read(() => document.getElementById('live-note').textContent),
    elapsed: () => read(() => document.getElementById('elapsed').textContent),
    markCount: () => read(() => Number(document.getElementById('dots').dataset.count ?? 0)),
    reviewOffered: () => read(() => !document.getElementById('toReview').disabled),

    async start() {
      await page.locator('#start').click();
      await page.waitForFunction(() => document.body.dataset['screen'] === 'recording');
    },

    /**
     * Turn the phone, as far as the page can tell: the page's shape and
     * `screen.orientation` both change, and the change event fires — which is
     * what a real phone does, and what a resized desktop window does not.
     */
    async rotate(held) {
      const cdp = await page.context().newCDPSession(page);
      const landscape = held === 'landscape';
      await cdp.send('Emulation.setDeviceMetricsOverride', {
        width: landscape ? 860 : 420,
        height: landscape ? 420 : 860,
        deviceScaleFactor: 1,
        mobile: true,
        screenOrientation: landscape ? { type: 'landscapePrimary', angle: 90 } : { type: 'portraitPrimary', angle: 0 },
      });
      await page.waitForFunction((want) => screen.orientation.type.startsWith(want), held);
    },

    /** Whether the warning that the phone has been turned is up. */
    turnedWarningShowing: () =>
      read(() => {
        const warning = document.getElementById('turned');
        return !!warning && getComputedStyle(warning).display !== 'none' && warning.offsetWidth > 0;
      }),

    /**
     * What the warning shows: every bit of visible text in it, whether it has
     * a drawn icon that is actually on screen, and what it says to a screen
     * reader instead of words.
     */
    turnedWarningLooks: () =>
      read(() => {
        const warning = document.getElementById('turned');
        const icon = warning.querySelector('svg');
        const box = icon?.getBoundingClientRect();
        return {
          text: warning.innerText.replace(/\s+/g, ' ').trim(),
          icon: !!box && box.width > 40 && box.height > 40,
          label: warning.getAttribute('aria-label'),
        };
      }),

    /** Let the bout run. The only wait here that is actually about time. */
    film: (ms) => page.waitForTimeout(ms),

    /**
     * Tap the picture, as a referee does — not a button, the picture itself.
     * Away from the corners the controls sit in — and inside the picture
     * whichever way up the phone is, since a turned phone has a short one.
     */
    async mark() {
      const before = await app.markCount();
      const camera = page.locator('#camera');
      const box = await camera.boundingBox();
      await camera.click({ position: { x: Math.min(150, box.width * 0.36), y: Math.min(520, box.height * 0.6) } });
      await page.waitForFunction((was) => Number(document.getElementById('dots').dataset.count ?? 0) > was, before);
    },

    /** Tap one of the buttons that sits on top of the picture. */
    tapButtonOnPicture: (id) => page.locator(`#${id}`).click(),

    /** How the marks taken so far are shown while filming: dots, or words. */
    marksShown: () =>
      read(() => {
        const dots = document.getElementById('dots');
        return { dots: dots.querySelectorAll('i').length, words: dots.querySelector('b')?.textContent ?? '', showing: dots.offsetWidth > 0 };
      }),
    tapHintShowing: () => read(() => getComputedStyle(document.getElementById('tapHint')).opacity !== '0'),

    /**
     * Stop filming and look at the marks. Waits for the recording to have been
     * measured, since a window cannot be computed before there is a duration.
     */
    async review() {
      await page.locator('#toReview').click();
      await page.waitForFunction(
        () =>
          document.body.dataset['screen'] === 'review' &&
          document.getElementById('tabs').children.length > 0 &&
          Number.isFinite(document.getElementById('clip').duration),
        undefined,
        { timeout: 20_000 }
      );
    },

    async back() {
      await page.locator('#toRecord').click();
      await page.waitForFunction(() => document.body.dataset['screen'] === 'recording');
    },

    end: () => page.locator('#end').click(),
    confirmShowing: () => read(() => !document.getElementById('confirm').hidden),
    confirmTitle: () => read(() => document.getElementById('confirm-title').textContent),
    keepFilming: () => page.locator('#confirm-cancel').click(),
    async discard() {
      // Same reasoning as selectTab: if the asking never happened, say so now
      // rather than waiting out a timeout on a dialog that is not there.
      if (!(await app.confirmShowing())) {
        throw new Error('nothing to discard — the app never asked');
      }
      await page.locator('#confirm-end').click();
      await page.waitForFunction(() => document.body.dataset['screen'] === 'idle', undefined, {
        timeout: 5_000,
      });
    },
    async waitForIdle() {
      await page.waitForFunction(() => document.body.dataset['screen'] === 'idle');
    },

    tabCount: () => read(() => document.getElementById('tabs').children.length),
    activeTab: () =>
      read(() => [...document.getElementById('tabs').children].findIndex((b) => b.classList.contains('on'))),

    /**
     * Choose a mark. Waits for the highlight to move rather than for the
     * footage to arrive somewhere, so that where it arrives stays something a
     * test can assert rather than something the harness has already assumed.
     */
    async selectTab(index) {
      // Checked rather than waited for: a tab that is missing is missing, and
      // waiting thirty seconds to discover it turns one broken thing into a
      // suite that looks hung.
      const available = await app.tabCount();
      if (index >= available) {
        throw new Error(`asked for mark ${index + 1}, but there are only ${available} tabs`);
      }
      await page.locator('#tabs button').nth(index).click();
      await page.waitForFunction(
        (wanted) => document.getElementById('tabs').children[wanted]?.classList.contains('on'),
        index,
        { timeout: 5_000 }
      );
    },

    /**
     * Where the footage is, once the player has got there. Seeks are paced —
     * one at a time — so a position just asked for can be a moment behind.
     */
    async positionMs() {
      // Settled means not seeking now and not a moment later either: the
      // player stops seeking just before it says so, and only then does the
      // app send the seek it was holding back, so one look can land between.
      const stillSeeking = () => read(() => document.getElementById('clip').seeking);
      do {
        await page.waitForFunction(() => !document.getElementById('clip').seeking);
        await page.waitForTimeout(50);
      } while (await stillSeeking());
      return read(() => document.getElementById('clip').currentTime * 1000);
    },
    durationMs: () => read(() => document.getElementById('clip').duration * 1000),
    readout: () => read(() => document.getElementById('readout').textContent),
    shortfall: () => read(() => document.getElementById('shortfall').textContent),

    /**
     * Drag across the picture, as a fraction of its width. Positive is
     * forwards. One gesture, held down, because the bug this guards against was
     * the browser claiming the gesture and abandoning ours one move in.
     */
    async dragAcross(fraction) {
      const box = await page.locator('#stage').boundingBox();
      const y = box.y + box.height / 2;
      const from = box.x + box.width / 2;
      await page.mouse.move(from, y);
      await page.mouse.down();
      await page.mouse.move(from + fraction * box.width, y, { steps: 12 });
      await page.mouse.up();
    },

    /**
     * Drag across the picture as fast as a thumb flicks: many movements, no
     * waiting between them for the picture to keep up.
     */
    async flickAcross(fraction, moves = 60) {
      const box = await page.locator('#stage').boundingBox();
      const y = box.y + box.height / 2;
      const from = box.x + box.width / 2;
      await page.mouse.move(from, y);
      await page.mouse.down();
      await page.mouse.move(from + fraction * box.width, y, { steps: moves });
      await page.mouse.up();
    },

    /**
     * Start counting, from outside, how the review player is asked to seek:
     * every position set on it, and how many were set while it was still
     * finding the one before.
     */
    watchSeeks: () =>
      page.evaluate(() => {
        const clip = document.getElementById('clip');
        const own = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'currentTime');
        const seen = { sets: 0, inFlight: 0, mostInFlight: 0 };
        window.__seeks = seen;
        Object.defineProperty(clip, 'currentTime', {
          configurable: true,
          get() {
            return own.get.call(this);
          },
          set(value) {
            seen.sets += 1;
            seen.inFlight += 1;
            seen.mostInFlight = Math.max(seen.mostInFlight, seen.inFlight);
            own.set.call(this, value);
          },
        });
        // Capturing, so this hears a seek finish before the app does — the app
        // may start the next one in its own listener.
        clip.addEventListener(
          'seeked',
          () => {
            seen.inFlight = 0;
          },
          { capture: true }
        );
      }),

    /** What `watchSeeks` has counted, once the player has stopped seeking. */
    async seeks() {
      await page.waitForFunction(() => !document.getElementById('clip').seeking);
      return read(() => ({ ...window.__seeks }));
    },

    /** Touch the picture without moving. Deliberately expected to do nothing. */
    async tapPicture() {
      const box = await page.locator('#stage').boundingBox();
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.mouse.up();
    },

    saveOffered: () => read(() => !document.getElementById('save').disabled),
    savingShowing: () => read(() => !document.getElementById('saving').hidden),
    savingTitle: () => read(() => document.getElementById('saving-title').textContent),
    savingText: () => read(() => document.getElementById('saving-text').textContent),
    /** Whether the panel is saying the video was saved. */
    savedShowing: () =>
      read(() => !document.getElementById('saving').hidden && document.getElementById('saving').classList.contains('saved')),

    /** Set the run-up or the tail, as the sliders in diagnostics do. */
    async setWindow(which, ms) {
      await page.evaluate(
        ({ which, ms }) => {
          const control = document.getElementById(which);
          control.value = String(ms);
          control.dispatchEvent(new Event('input', { bubbles: true }));
        },
        { which, ms }
      );
    },

    /**
     * End the bout and go to the summary — by END, from wherever filming is. From
     * review that means BACK first, which keeps the exchange and starts the
     * next; ending with nothing marked in that one simply lets it go.
     */
    async openSummary() {
      if ((await screen()) === 'review') await app.back();
      await page.locator('#end').click();
      await page.waitForFunction(() => document.body.dataset['screen'] === 'export', undefined, {
        timeout: 20_000,
      });
    },

    /** BACK from the summary: carry on filming the same bout. */
    async leaveSummary() {
      await page.locator('#export-back').click();
      await page.waitForFunction(() => document.body.dataset['screen'] === 'recording');
    },

    /** Discard on the summary, and confirm it. */
    async endBout() {
      await page.locator('#export-discard').click();
      await page.locator('#confirm-end').click();
      await page.waitForFunction(() => document.body.dataset['screen'] === 'idle');
    },

    /**
     * The pencil: open the annotating bar for the mark on screen, with
     * `side` chosen on it if given.
     */
    async annotate(side) {
      if (!(await app.placing())) await page.locator('#annotate').click();
      if (side) await app.chooseHitSide(side);
    },

    /** ✎ beside mark `n` of exchange `exchange` on the summary, both from 1. */
    async annotateFromSummary(n, exchange = 1) {
      await page.locator(`#picks button.edit[data-exchange="${exchange}"][data-mark="${n}"]`).click();
      await page.waitForFunction(() => document.body.dataset['screen'] === 'review' && !document.getElementById('placing').hidden, undefined, {
        timeout: 10_000,
      });
    },

    /** BACK from annotating opened on the summary: back to the summary. */
    async backToSummary() {
      await page.locator('#toRecord').click();
      await page.waitForFunction(() => document.body.dataset['screen'] === 'export');
    },

    /** Which review tabs show the dot for a mark with hits, in order. */
    tabsAnnotated: () =>
      read(() => [...document.getElementById('tabs').children].map((tab) => tab.classList.contains('annotated'))),

    /** On the summary, each mark's hits as the colours of its dots, in order. */
    summaryHits: () =>
      read(() =>
        [...document.querySelectorAll('#picks label')].map((label) =>
          [...label.querySelectorAll('.hits i')].map((dot) => dot.className)
        )
      ),

    /** Tick every mark on the summary that is not already ticked. */
    async tickAll() {
      const boxes = page.locator('#picks input:not(:checked)');
      while ((await boxes.count()) > 0) await boxes.first().click();
    },

    /** Whether the bar for placing hits is showing. */
    placing: () => read(() => !document.getElementById('placing').hidden),
    placingSide: () =>
      read(() => (document.getElementById('hit-red').classList.contains('on') ? 'red' : document.getElementById('hit-blue').classList.contains('on') ? 'blue' : null)),

    /** How many hits the mark on screen has, as the bar says. */
    hitCount: () =>
      read(() => {
        const said = document.getElementById('placing-text').textContent;
        const count = /^(\d+) hits? /.exec(said);
        return count ? Number(count[1]) : 0;
      }),

    /**
     * Where on the screen a point of the picture is — `fx`, `fy` as fractions
     * of the video frame, allowing for the bars the picture sits between.
     */
    pictureSpot: (fx, fy) =>
      page.evaluate(
        ({ fx, fy }) => {
          const stage = document.getElementById('stage').getBoundingClientRect();
          const clip = document.getElementById('clip');
          const scale = Math.min(stage.width / clip.videoWidth, stage.height / clip.videoHeight);
          const width = clip.videoWidth * scale;
          const height = clip.videoHeight * scale;
          const left = stage.left + (stage.width - width) / 2;
          const top = stage.top + (stage.height - height) / 2;
          return { x: left + fx * width, y: top + fy * height, barY: top / 2 + stage.top / 2 };
        },
        { fx, fy }
      ),

    /** Tap the picture at a spot without moving — a tap, not a drag. */
    async tapPictureAt(fx, fy) {
      const at = await app.pictureSpot(fx, fy);
      await page.mouse.move(at.x, at.y);
      await page.mouse.down();
      await page.mouse.up();
    },

    /** Set how long a hit shows before and after its moment, as the Settings sliders do. */
    setHitTiming: (leadMs, tailMs) =>
      page.evaluate(
        ({ leadMs, tailMs }) => {
          for (const [id, value] of [
            ['hit-lead', leadMs],
            ['hit-tail', tailMs],
          ]) {
            const slider = document.getElementById(id);
            slider.value = String(value);
            slider.dispatchEvent(new Event('input'));
          }
        },
        { leadMs, tailMs }
      ),

    /** What the Settings sliders for a hit's timing say, in ms. */
    hitTiming: () =>
      read(() => ({
        leadMs: Number(document.getElementById('hit-lead').value),
        tailMs: Number(document.getElementById('hit-tail').value),
      })),

    /**
     * Make the review player stall, the way an iPhone's did while a video was
     * being saved (issue #1): from its `from`-th call to play() on, play()
     * says it worked and nothing plays. `times` such stalls, then it plays
     * normally again — or never does, if `times` is Infinity. With `hang`,
     * play() does not even say it worked: it never answers at all.
     */
    stallPlayback: ({ from = 2, times = 1, hang = false } = {}) =>
      page.evaluate(
        ({ from, times, hang }) => {
          const clip = document.getElementById('clip');
          const play = HTMLMediaElement.prototype.play;
          let calls = 0;
          let stalls = 0;
          window.__stalls = 0;
          clip.play = function () {
            calls += 1;
            if (calls >= from && stalls < times) {
              stalls += 1;
              window.__stalls = stalls;
              return hang ? new Promise(() => {}) : Promise.resolve();
            }
            return play.call(this);
          };
        },
        { from, times: times === Infinity ? 1e9 : times, hang }
      ),

    /**
     * Make the player's pictures start late, the way a phone's did while a cut
     * was being saved: told to play, its clock runs but no new picture comes
     * for `ms` — the canvas keeps getting the one it had, and no frame is
     * reported as shown. Played again once that is over, it is on time.
     *
     * Notes, for a test to look at: `__late` (when the pictures were last held,
     * and where the clock was), `__recordingAt` (when the recorder started, and
     * where the clock was then), and `__ghost` (whether a red hit was ever on
     * the cut's canvas at fx, fy while the pictures were held).
     */
    latePictures: ({ ms, fx, fy }) =>
      page.evaluate(
        ({ ms, fx, fy }) => {
          const clip = document.getElementById('clip');
          const reel = document.getElementById('reel');
          const play = HTMLMediaElement.prototype.play;
          const askFrame = HTMLVideoElement.prototype.requestVideoFrameCallback;
          const draw = CanvasRenderingContext2D.prototype.drawImage;
          let until = 0;
          let held = null;
          let over = false;
          window.__ghost = false;
          clip.play = function () {
            // Until a hold has run its full length, every play of the save is
            // held afresh — so it lands on the play that starts the moment,
            // whether or not one was played for a moment before it.
            if (until && performance.now() >= until) over = true;
            if (!over && document.body.classList.contains('saving-cut')) {
              held = document.createElement('canvas');
              held.width = clip.videoWidth;
              held.height = clip.videoHeight;
              draw.call(held.getContext('2d'), clip, 0, 0);
              until = performance.now() + ms;
              window.__late = { from: performance.now(), until, clockAt: clip.currentTime };
            }
            return play.call(this);
          };
          clip.requestVideoFrameCallback = function (callback) {
            return askFrame.call(this, (now, shown) => {
              if (performance.now() < until) this.requestVideoFrameCallback(callback);
              else callback(now, shown);
            });
          };
          CanvasRenderingContext2D.prototype.drawImage = function (source, ...rest) {
            return draw.call(this, source === clip && performance.now() < until ? held : source, ...rest);
          };
          const Recorder = window.MediaRecorder;
          const start = Recorder.prototype.start;
          Recorder.prototype.start = function (...args) {
            window.__recordingAt = { at: performance.now(), clockAt: clip.currentTime };
            return start.apply(this, args);
          };
          const watch = () => {
            if (performance.now() < until && reel.width) {
              const [r, g, b] = reel
                .getContext('2d')
                .getImageData(Math.round(fx * reel.width), Math.round(fy * reel.height), 1, 1).data;
              if (r > 150 && g < 140 && b < 140) window.__ghost = true;
            }
            requestAnimationFrame(watch);
          };
          watch();
        },
        { ms, fx, fy }
      ),

    /**
     * Open the Settings panel on the Settings & help screen, by its heading —
     * unless it is open already: it stays as it was left.
     */
    async openSettingsPanel() {
      if (!(await page.evaluate(() => document.getElementById('settings-panel').open))) {
        await page.locator('#settings-panel summary').click();
      }
    },

    /** The review player plays normally again. */
    unstall: () => page.evaluate(() => delete document.getElementById('clip').play),

    /** Press Save cut on the summary, without waiting for anything after. */
    startSavingCut: () => page.locator('#export-save').click(),

    /** The saving panel's title, once it says one of `titles`. */
    async savingSettlesOn(titles, timeout = 30_000) {
      await page.waitForFunction((titles) => titles.includes(document.getElementById('saving-title').textContent), titles, {
        timeout,
      });
      return read(() => ({
        title: document.getElementById('saving-title').textContent,
        text: document.getElementById('saving-text').textContent,
      }));
    },

    /** Open "Report a problem" from Settings, at the top of it. */
    async openReportFromSettings() {
      await page.locator('#help-open').click();
      await page.locator('#report-open').click();
      await page.waitForFunction(() => !document.getElementById('report').hidden);
    },

    /** Press and hold something on the screen, as a referee does to open a report there. */
    async holdOn(id, ms = 1000) {
      const box = await page.locator(`#${id}`).boundingBox();
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.waitForTimeout(ms);
      await page.mouse.up();
    },

    reportShowing: () => read(() => !document.getElementById('report').hidden),

    /** Say what happened, in the report's box. */
    typeReport: (words) => page.locator('#report-note').fill(words),

    /** The report as it would be sent. */
    reportText: () => read(() => document.getElementById('report-text').textContent),

    /** Where "GitHub" goes: a new issue, filled in. */
    reportIssueUrl: () => read(() => document.getElementById('report-issue').href),

    /** Which way the review screen moves through a moment: 'Drag' or 'Step'. */
    scrubMode: () =>
      read(() => (document.querySelector('#scrub-flip button.on')?.dataset.mode === 'step' ? 'Step' : 'Drag')),

    /** Turn Drag to Step or back, with the switch in Settings, without opening it. */
    switchScrubMode: () =>
      page.evaluate(() => document.querySelector('#scrub-flip button:not(.on)').click()),

    /** The same choice, made in Settings instead. */
    chooseScrubInSettings: (value) =>
      page.evaluate((value) => document.querySelector(`#scrub-flip button[data-mode="${value}"]`).click(), value),

    /** What Settings says, whether or not it is open. */
    scrubSetting: () => read(() => document.querySelector('#scrub-flip button.on')?.dataset.mode),

    /** Tap the black bar above the picture. */
    async tapBar() {
      const at = await app.pictureSpot(0.5, 0.5);
      await page.mouse.move(at.x, at.barY);
      await page.mouse.down();
      await page.mouse.up();
    },

    chooseHitSide: (side) => page.locator(side === 'red' ? '#hit-red' : '#hit-blue').click(),
    undoHit: () => page.locator('#hit-undo').click(),
    doneHits: () => page.locator('#hit-done').click(),

    /** The colour drawn over the picture at a spot of it, from the hit layer. */
    hitLayerAt: (fx, fy) =>
      page.evaluate(
        ({ fx, fy }) => {
          const layer = document.getElementById('hit-layer');
          const clip = document.getElementById('clip');
          const scale = Math.min(layer.width / clip.videoWidth, layer.height / clip.videoHeight);
          const width = clip.videoWidth * scale;
          const height = clip.videoHeight * scale;
          const x = Math.round((layer.width - width) / 2 + fx * width);
          const y = Math.round((layer.height - height) / 2 + fy * height);
          const [r, g, b, a] = layer.getContext('2d').getImageData(x, y, 1, 1).data;
          return { r, g, b, a };
        },
        { fx, fy }
      ),

    /** How many marks each exchange on the summary lists, in order. */
    sections: () =>
      read(() => [...document.querySelectorAll('#picks details')].map((section) => section.querySelectorAll('input').length)),

    /** Which marks are ticked on the summary, in order, across every exchange. */
    ticked: () =>
      read(() => [...document.querySelectorAll('#picks input')].map((box) => box.checked)),

    /** Tick or untick mark `n` of exchange `exchange`, both counting from 1. */
    async toggleMark(n, exchange = 1) {
      await page.locator(`#picks input[data-exchange="${exchange}"][data-mark="${n}"]`).click();
    },

    exportSaveOffered: () => read(() => !document.getElementById('export-save').disabled),

    /**
     * Save from the summary, and catch the file that comes out.
     *
     * Ends the bout first if the summary is not already showing. On a phone the
     * file goes to the share sheet; with no share sheet there is a Download link
     * instead, which is what a desktop browser gets and what can be caught.
     */
    /** Type a title for the saved video, on the Save screen. */
    async typeTitle(text) {
      if ((await screen()) !== 'export') await app.openSummary();
      await page.locator('#export-title').fill(text);
    },

    /** How long the summary says the saved video will be, in seconds. */
    lengthShown: () =>
      read(() => Number(/([\d.]+)s/.exec(document.getElementById('export-length').textContent)?.[1] ?? NaN)),

    /** What the title field on the Save screen holds. */
    titleTyped: () => read(() => document.getElementById('export-title').value),

    /**
     * Open a saved bout from the start screen, as picking the zip in the
     * phone's file picker does. Waits until it has opened, or been refused.
     */
    async openSaved(path) {
      await page.setInputFiles('#open-file', path);
      await page.waitForFunction(
        () =>
          document.body.dataset['screen'] === 'export' ||
          document.getElementById('live-note').textContent.startsWith('Could not open it')
      );
    },

    /** Where an element is on screen, or null when it is not showing. */
    boxOf: (id) =>
      page.evaluate((id) => {
        const element = document.getElementById(id);
        if (!element || element.offsetWidth === 0) return null;
        const { left, top, width, height } = element.getBoundingClientRect();
        return { left, top, width, height, x: left + width / 2, y: top + height / 2 };
      }, id),

    /** Whether the start screen is offering to open a saved bout. */
    openSavedOffered: () => read(() => document.getElementById('open-saved').offsetWidth > 0),

    /** Save raw, from the summary, and catch the zip the way `save` catches the video. */
    saveRaw: () => app.save('#export-raw'),

    async save(button = '#export-save') {
      if ((await screen()) !== 'export') await app.openSummary();
      await page.locator(button).click();
      await page.waitForFunction(() => !document.getElementById('saving-download').hidden, undefined, {
        timeout: 60_000,
      });
      const coming = page.waitForEvent('download', { timeout: 30_000 });
      await page.locator('#saving-download').click();
      const download = await coming;
      const path = await download.path();
      await page.locator('#saving-stop').click();
      return { name: download.suggestedFilename(), path, bytes: statSync(path).size };
    },

    /**
     * How bright a saved video is along its length — the mean brightness of a
     * frame every `stepMs`, from 0 (black) to 255. The only honest way to show
     * a fade made it into the file rather than just into the code.
     */
    async brightnessAlong(path, stepMs = 50) {
      const base64 = readFileSync(path).toString('base64');
      return page.evaluate(
        async ({ data, stepMs }) => {
          const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
          const url = URL.createObjectURL(new Blob([bytes]));
          const probe = document.createElement('video');
          probe.muted = true;
          probe.preload = 'auto';
          probe.src = url;
          await new Promise((resolve) => probe.addEventListener('loadedmetadata', resolve, { once: true }));
          if (!Number.isFinite(probe.duration)) {
            // A recorder's file carries no duration until something asks to
            // seek past its end; the same trick the app itself uses.
            await new Promise((resolve) => {
              probe.addEventListener('durationchange', () => Number.isFinite(probe.duration) && resolve(), { once: false });
              probe.currentTime = 1e6;
            });
          }
          const canvas = document.createElement('canvas');
          canvas.width = 32;
          canvas.height = 18;
          const paper = canvas.getContext('2d', { willReadFrequently: true });
          const seek = (seconds) =>
            new Promise((resolve) => {
              probe.addEventListener('seeked', resolve, { once: true });
              probe.currentTime = seconds;
            });

          const samples = [];
          const lengthMs = probe.duration * 1000;
          for (let atMs = 0; atMs < lengthMs; atMs += stepMs) {
            await seek(atMs / 1000);
            paper.drawImage(probe, 0, 0, canvas.width, canvas.height);
            const pixels = paper.getImageData(0, 0, canvas.width, canvas.height).data;
            let sum = 0;
            for (let i = 0; i < pixels.length; i += 4) {
              sum += 0.299 * pixels[i] + 0.587 * pixels[i + 1] + 0.114 * pixels[i + 2];
            }
            samples.push({ atMs, luma: sum / (pixels.length / 4) });
          }
          URL.revokeObjectURL(url);
          return { lengthMs, samples };
        },
        { data: base64, stepMs }
      );
    },

    /**
     * The colour of a saved video at one spot of its frame — `fx`, `fy` as
     * fractions of it — every `stepMs` along its length.
     */
    async colourAlong(path, fx, fy, stepMs = 40) {
      const base64 = readFileSync(path).toString('base64');
      return page.evaluate(
        async ({ data, fx, fy, stepMs }) => {
          const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
          const url = URL.createObjectURL(new Blob([bytes]));
          const probe = document.createElement('video');
          probe.muted = true;
          probe.preload = 'auto';
          probe.src = url;
          await new Promise((resolve) => probe.addEventListener('loadedmetadata', resolve, { once: true }));
          if (!Number.isFinite(probe.duration)) {
            await new Promise((resolve) => {
              probe.addEventListener('durationchange', () => Number.isFinite(probe.duration) && resolve());
              probe.currentTime = 1e6;
            });
          }
          // Big enough that the dot at the centre of a hit is several pixels
          // across, so the one read is the dot and not its edge.
          const canvas = document.createElement('canvas');
          canvas.width = 480;
          canvas.height = Math.round((480 * probe.videoHeight) / probe.videoWidth);
          const paper = canvas.getContext('2d', { willReadFrequently: true });
          const seek = (seconds) =>
            new Promise((resolve) => {
              probe.addEventListener('seeked', resolve, { once: true });
              probe.currentTime = seconds;
            });
          const samples = [];
          const lengthMs = probe.duration * 1000;
          for (let atMs = 0; atMs < lengthMs; atMs += stepMs) {
            await seek(atMs / 1000);
            paper.drawImage(probe, 0, 0, canvas.width, canvas.height);
            const [r, g, b] = paper.getImageData(Math.round(fx * canvas.width), Math.round(fy * canvas.height), 1, 1).data;
            samples.push({ atMs, r, g, b });
          }
          URL.revokeObjectURL(url);
          return { lengthMs, samples, width: probe.videoWidth, height: probe.videoHeight };
        },
        { data: base64, fx, fy, stepMs }
      );
    },

    /**
     * Whether a video file on disk has any soundtrack at all — even a silent
     * one. Asks the browser to decode its audio: a file with no audio track has
     * none to decode and is refused, where one with a soundtrack decodes.
     */
    async hasSoundtrack(path) {
      const base64 = readFileSync(path).toString('base64');
      return page.evaluate(async (data) => {
        const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
        const context = new OfflineAudioContext(1, 1, 44_100);
        try {
          const sound = await context.decodeAudioData(bytes.buffer);
          return sound.length > 0;
        } catch {
          return false;
        }
      }, base64);
    },

    /**
     * How many near-white, red and blue pixels there are along one row of the
     * video, frame by frame, `fy` down from the top as a fraction of its
     * height. Read at 480 pixels across. The test camera films only green, so
     * any of these along a row is something drawn over the footage.
     */
    async rowAlong(path, fy, stepMs = 100) {
      const base64 = readFileSync(path).toString('base64');
      return page.evaluate(
        async ({ data, fy, stepMs }) => {
          const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
          const url = URL.createObjectURL(new Blob([bytes]));
          const probe = document.createElement('video');
          probe.muted = true;
          probe.preload = 'auto';
          probe.src = url;
          await new Promise((resolve) => probe.addEventListener('loadedmetadata', resolve, { once: true }));
          if (!Number.isFinite(probe.duration)) {
            await new Promise((resolve) => {
              probe.addEventListener('durationchange', () => Number.isFinite(probe.duration) && resolve());
              probe.currentTime = 1e6;
            });
          }
          const canvas = document.createElement('canvas');
          canvas.width = 480;
          canvas.height = Math.round((480 * probe.videoHeight) / probe.videoWidth);
          const paper = canvas.getContext('2d', { willReadFrequently: true });
          const seek = (seconds) =>
            new Promise((resolve) => {
              probe.addEventListener('seeked', resolve, { once: true });
              probe.currentTime = seconds;
            });
          const samples = [];
          const lengthMs = probe.duration * 1000;
          for (let atMs = 0; atMs < lengthMs; atMs += stepMs) {
            await seek(atMs / 1000);
            paper.drawImage(probe, 0, 0, canvas.width, canvas.height);
            const row = paper.getImageData(0, Math.round(fy * canvas.height), canvas.width, 1).data;
            let white = 0;
            let red = 0;
            let blue = 0;
            for (let at = 0; at < row.length; at += 4) {
              const [r, g, b] = [row[at], row[at + 1], row[at + 2]];
              if (r > 200 && g > 200 && b > 200) white += 1;
              else if (r > 150 && g < 110 && b < 110) red += 1;
              else if (b > 150 && r < 110) blue += 1;
            }
            samples.push({ atMs, white, red, blue });
          }
          URL.revokeObjectURL(url);
          return { lengthMs, samples, width: probe.videoWidth, height: probe.videoHeight };
        },
        { data: base64, fy, stepMs }
      );
    },

    /** The width and height of a video file on disk, as a player shows it. */
    async shapeOfVideo(path) {
      const base64 = readFileSync(path).toString('base64');
      return page.evaluate(async (data) => {
        const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
        const url = URL.createObjectURL(new Blob([bytes]));
        const probe = document.createElement('video');
        probe.muted = true;
        probe.src = url;
        await new Promise((resolve) => probe.addEventListener('loadedmetadata', resolve, { once: true }));
        URL.revokeObjectURL(url);
        return { width: probe.videoWidth, height: probe.videoHeight };
      }, base64);
    },

    /** How long a video file on disk actually runs, in ms. */
    async lengthOfVideo(path) {
      const base64 = readFileSync(path).toString('base64');
      return page.evaluate(async (data) => {
        const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
        const url = URL.createObjectURL(new Blob([bytes], { type: 'video/mp4' }));
        const probe = document.createElement('video');
        probe.preload = 'metadata';
        probe.src = url;
        const seconds = await new Promise((resolve) => {
          const done = () => Number.isFinite(probe.duration) && probe.duration > 0 && resolve(probe.duration);
          probe.addEventListener('durationchange', done);
          probe.addEventListener('loadedmetadata', () => {
            if (Number.isFinite(probe.duration)) return done();
            probe.currentTime = 1e6;
          });
          setTimeout(() => resolve(0), 8000);
        });
        URL.revokeObjectURL(url);
        return seconds * 1000;
      }, base64);
    },

    serviceWorkers: () => read(() => navigator.serviceWorker.getRegistrations().then((all) => all.length)),

    /** Wait until the app is being served by its own service worker. */
    async waitForOfflineReady() {
      try {
        await page.waitForFunction(() => navigator.serviceWorker.controller !== null, undefined, {
          timeout: 10_000,
        });
      } catch {
        const registrations = await app.serviceWorkers();
        throw new Error(
          `the app never took control of itself — ${registrations} service worker(s) registered. ` +
            'Without one it cannot open in a hall with no signal.'
        );
      }
    },

    /** Cut the network, as a sports hall does. */
    setOffline: (offline) => context.setOffline(offline),

    /** Reload and wait for the app to be up, without assuming a network. */
    async reload() {
      await page.reload();
      await page.waitForFunction(() => document.body.dataset['screen'] !== undefined);
    },

    close: () => context.close(),
  };

  return app;
}

/** Film a bout with `count` marks in it, spaced far enough apart to tell apart. */
export async function filmBout(app, count, { spacingMs = 700 } = {}) {
  await app.start();
  for (let i = 0; i < count; i++) {
    await app.film(spacingMs);
    await app.mark();
  }
  // A little tail, so the last mark is not sitting on the end of the recording.
  await app.film(1200);
}
