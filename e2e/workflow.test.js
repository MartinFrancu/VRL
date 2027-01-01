// What the app does, pinned from the outside.
//
// These tests were written against an app that already worked, to be the net
// under a refactor rather than the design pressure that shaped it. So they
// assert only what a referee could notice, and nothing about how any of it is
// arranged inside — see `e2e/harness.js`, which is the only file here that
// knows an element id.
//
// Every assertion about time is about a relationship. The recording is real and
// filmed live, so the millisecond a mark lands on differs every run; "the
// second mark is later than the first" is true every time, and "the second mark
// is at 2.933s" is a coin toss wearing a number.

import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { zipSync } from 'fflate';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';

import { filmBout, launchBrowser, openApp, startServer, uprightCamera, versionInManifest } from './harness.js';

let server;
let browser;

beforeAll(async () => {
  server = await startServer();
  browser = await launchBrowser();
});

afterAll(async () => {
  await browser?.close();
  server?.stop();
});

/** A fresh app, pointed at the camera, closed again when the test ends. */
async function freshApp(onCleanup) {
  const app = await openApp(browser, { url: server.url });
  onCleanup(() => app.close());
  return app;
}

describe('getting a bout filmed', () => {
  test('comes up idle, with the camera live and START offered', async ({ onTestFinished }) => {
    const app = await freshApp(onTestFinished);

    expect(await app.screen()).toBe('idle');
    expect(await app.note()).toBe('Point it at the fight, then press Start.');
    expect(app.faults).toEqual([]);
  });

  test('starts filming, and the elapsed clock runs', async ({ onTestFinished }) => {
    const app = await freshApp(onTestFinished);

    await app.start();
    expect(await app.screen()).toBe('recording');
    expect(await app.elapsed()).toBe('0:00');

    // Not a stopwatch test — only that it is a clock rather than a label.
    await app.page.waitForFunction(() => document.getElementById('elapsed').textContent === '0:01');
  });

  test('refuses to review a bout with nothing marked in it', async ({ onTestFinished }) => {
    const app = await freshApp(onTestFinished);

    await app.start();
    expect(await app.reviewOffered()).toBe(false);

    await app.mark();
    expect(await app.reviewOffered()).toBe(true);
  });

  test('takes a mark from a tap on the picture, and shows how many', async ({ onTestFinished }) => {
    const app = await freshApp(onTestFinished);

    await app.start();
    expect(await app.markCount()).toBe(0);

    await app.mark();
    expect(await app.markCount()).toBe(1);

    await app.film(400);
    await app.mark();
    expect(await app.markCount()).toBe(2);
  });

  /** A red dot beside the clock, on a pill of its own: filming, at a glance. */
  test('shows it is filming with a red dot beside the clock', async ({ onTestFinished }) => {
    const app = await freshApp(onTestFinished);
    await app.start();

    const rec = await app.page.evaluate(() => {
      const dot = getComputedStyle(document.getElementById('elapsed'), '::before');
      return { colour: dot.backgroundColor, width: parseFloat(dot.width), pill: getComputedStyle(document.getElementById('elapsed')).borderRadius };
    });
    expect(rec.colour).toBe('rgb(229, 72, 77)');
    expect(rec.width).toBeGreaterThan(8);
    expect(parseFloat(rec.pill)).toBeGreaterThan(10);
  });

  /** Nothing before the first; a white dot each up to four; from five, the number in words. */
  test('shows the marks as dots, and as a number from five', async ({ onTestFinished }) => {
    const app = await freshApp(onTestFinished);
    await app.start();
    expect((await app.marksShown()).showing).toBe(false);

    await app.mark();
    await app.film(300);
    await app.mark();
    expect(await app.marksShown()).toEqual({ dots: 2, words: '', showing: true });
    expect(await app.page.evaluate(() => getComputedStyle(document.querySelector('#dots i')).backgroundColor)).toBe('rgb(255, 255, 255)');

    for (let i = 0; i < 3; i++) {
      await app.film(300);
      await app.mark();
    }
    expect(await app.marksShown()).toEqual({ dots: 0, words: '5 marks', showing: true });
    expect(await app.markCount()).toBe(5);
  });

  /** Said once, until it has been done: after the first mark the referee knows. */
  test('stops saying "tap anywhere to mark" once a mark is taken', async ({ onTestFinished }) => {
    const app = await freshApp(onTestFinished);
    await app.start();
    expect(await app.tapHintShowing()).toBe(true);

    await app.mark();

    await app.page.waitForFunction(() => getComputedStyle(document.getElementById('tapHint')).opacity === '0');
    expect(await app.tapHintShowing()).toBe(false);
  });

  /** Review and End in the start screen's lettering; Review faded until there is something to review. */
  test('fades Review until there is a mark, then shows it as every button is', async ({ onTestFinished }) => {
    const app = await freshApp(onTestFinished);
    await app.start();
    const look = (id) =>
      app.page.evaluate((id) => {
        const style = getComputedStyle(document.getElementById(id));
        return { background: style.backgroundColor, font: `${style.fontWeight} ${style.textTransform}`, faded: style.opacity !== '1' };
      }, id);
    const accent = await app.page.evaluate(() => {
      const probe = document.createElement('i');
      probe.style.color = 'var(--accent)';
      document.body.append(probe);
      const colour = getComputedStyle(probe).color;
      probe.remove();
      return colour;
    });
    expect((await look('toReview')).faded).toBe(true);

    await app.mark();

    expect(await look('toReview')).toEqual({ background: accent, font: '700 none', faded: false });
    expect((await look('end')).font).toBe('700 none');
  });

  /**
   * The recording keeps the shape it started in, so a phone turned halfway
   * through films the rest sideways. Shown so huge it cannot be missed: a
   * red ! over a phone with a turning arrow.
   *
   * Each starts with the phone held upright, as a referee would: left alone,
   * the test browser reports a desktop's landscape screen whatever shape its
   * window is.
   */
  test('warns, the moment the phone is turned while filming', async ({ onTestFinished }) => {
    const app = await freshApp(onTestFinished);
    await app.rotate('portrait');
    await app.start();
    expect(await app.turnedWarningShowing()).toBe(false);

    await app.rotate('landscape');

    await app.page.waitForFunction(() => getComputedStyle(document.getElementById('turned')).display !== 'none');
    expect(await app.turnedWarningShowing()).toBe(true);
    // Pictures, not words: a sentence is one more thing to read mid-exchange.
    expect(await app.turnedWarningLooks()).toEqual({ text: '!', icon: true, label: 'Turn the phone back' });
  });

  /** The warning is over the picture, and the picture is what takes the marks. */
  test('still takes a mark while warning', async ({ onTestFinished }) => {
    const app = await freshApp(onTestFinished);
    await app.rotate('portrait');
    await app.start();
    await app.rotate('landscape');
    await app.page.waitForFunction(() => getComputedStyle(document.getElementById('turned')).display !== 'none');

    await app.mark();

    expect(await app.markCount()).toBe(1);
  });

  test('stops warning once the phone is turned back', async ({ onTestFinished }) => {
    const app = await freshApp(onTestFinished);
    await app.rotate('portrait');
    await app.start();
    await app.rotate('landscape');
    await app.page.waitForFunction(() => getComputedStyle(document.getElementById('turned')).display !== 'none');

    await app.rotate('portrait');

    await app.page.waitForFunction(() => getComputedStyle(document.getElementById('turned')).display === 'none');
    expect(await app.turnedWarningShowing()).toBe(false);
  });

  /**
   * Away from filming the camera is free to follow the phone round, so turning
   * it is nothing wrong. Checked back on the idle screen after a bout, where
   * the camera is on show again and there is a START to compare with.
   */
  test('says nothing about a phone turned while not filming', async ({ onTestFinished }) => {
    const app = await freshApp(onTestFinished);
    await app.rotate('portrait');
    await filmBout(app, 1);
    await app.openSummary();
    await app.endBout();

    await app.rotate('landscape');
    await app.film(600);

    expect(await app.screen()).toBe('idle');
    expect(await app.turnedWarningShowing()).toBe(false);
  });

  /**
   * START in the middle of the camera's picture — the one thing to press, on
   * what is about to be filmed — and gone once filming, when the picture is
   * the mark button.
   */
  test('offers START in the middle of the picture', async ({ onTestFinished }) => {
    const app = await freshApp(onTestFinished);

    const start = await app.boxOf('start');
    const camera = await app.boxOf('camera');
    expect(Math.abs(start.x - camera.x)).toBeLessThan(2);
    expect(Math.abs(start.y - camera.y)).toBeLessThan(2);
    expect(start.width).toBeGreaterThan(100);

    await app.start();
    expect(await app.boxOf('start')).toBeNull();
  });

  /** Held sideways, it is still the middle of the picture. */
  test('keeps START in the middle of the picture held sideways', async ({ onTestFinished }) => {
    const app = await freshApp(onTestFinished);
    await app.rotate('landscape');

    const start = await app.boxOf('start');
    const camera = await app.boxOf('camera');
    expect(Math.abs(start.x - camera.x)).toBeLessThan(2);
    expect(Math.abs(start.y - camera.y)).toBeLessThan(2);
  });

  /**
   * Opening a saved bout and help, across the top, the whole width between
   * them: big enough to hit with a thumb, the two side by side.
   */
  test('offers opening a saved bout and help across the top, side by side', async ({ onTestFinished }) => {
    const app = await freshApp(onTestFinished);

    const open = await app.boxOf('open-saved');
    const help = await app.boxOf('help-open');
    const camera = await app.boxOf('camera');
    expect(open.left - camera.left).toBeLessThan(20);
    expect(camera.left + camera.width - (help.left + help.width)).toBeLessThan(20);
    expect(help.left - (open.left + open.width)).toBeLessThan(20);
    expect(Math.abs(open.width - help.width)).toBeLessThan(1);
    expect(open.height).toBeGreaterThanOrEqual(44);
    expect(Math.abs(open.height - help.height)).toBeLessThan(1);
    expect(Math.abs(open.y - help.y)).toBeLessThan(1);
    expect(open.top - camera.top).toBeLessThan(20);
  });

  /** Out of the way at the bottom, under the hint, rather than among the buttons. */
  test('shows the version at the bottom, under the hint', async ({ onTestFinished }) => {
    const app = await freshApp(onTestFinished);

    const version = await app.boxOf('version');
    const note = await app.boxOf('live-note');
    expect(version).not.toBeNull();
    expect(version.top).toBeGreaterThanOrEqual(note.top + note.height - 1);
  });

  /** The SBA's mark, small, bottom left: who made it, without shouting. */
  test('signs the start screen with the logo and the name, bottom left', async ({ onTestFinished }) => {
    const app = await freshApp(onTestFinished);

    const logo = await app.boxOf('sig-logo');
    const note = await app.boxOf('live-note');
    expect(logo).not.toBeNull();
    expect(logo.left).toBeLessThan(30);
    expect(logo.top).toBeGreaterThanOrEqual(note.top + note.height - 1);
    expect(await app.page.locator('#sig').textContent()).toContain('SBA Replay Lite');
    expect(await app.page.evaluate(() => document.getElementById('sig-logo').naturalWidth)).toBeGreaterThan(0);
  });

  /** Three buttons, one look: START's colours and lettering, START still round; Settings with its gear. */
  test('gives the start screen\'s buttons one look, START still round', async ({ onTestFinished }) => {
    const app = await freshApp(onTestFinished);

    const looks = await app.page.evaluate(() =>
      ['open-saved', 'help-open', 'start'].map((id) => {
        const button = document.getElementById(id);
        const style = getComputedStyle(button);
        return {
          text: button.textContent.trim(),
          icons: button.children.length,
          background: style.backgroundColor,
          color: style.color,
          font: `${style.fontFamily} ${style.fontWeight} ${style.textTransform}`,
          round: style.borderRadius,
        };
      })
    );
    const [open, help, start] = looks;
    expect([open.text, help.text]).toEqual(['Open saved', 'Settings']);
    expect(open.icons).toBe(0);
    for (const button of [open, help]) {
      expect(button.background).toBe(start.background);
      expect(button.color).toBe(start.color);
      expect(button.font).toBe(start.font);
    }
    expect(start.round).toBe('50%');
  });
});

/**
 * Settings and help are one screen, opened by the gear wherever it is. Report
 * a problem first, a tap away; then Settings, How to use it, Diagnostics and
 * the beer, each folded, so the screen is short until something is asked for.
 */
describe('settings and help, on one screen', () => {
  async function opened(onCleanup) {
    const app = await freshApp(onCleanup);
    await app.page.locator('#help-open').click();
    await app.page.waitForFunction(() => !document.getElementById('help').hidden);
    return app;
  }

  test('puts Report a problem first, then Settings, How to use it, Diagnostics and the beer, each folded', async ({
    onTestFinished,
  }) => {
    const app = await opened(onTestFinished);

    const screen = await app.page.evaluate(() => {
      const panels = ['settings-panel', 'how-to', 'diagnostics', 'beer'];
      const top = (id) => document.getElementById(id).getBoundingClientRect().top;
      return {
        order: ['report-open', ...panels].sort((a, b) => top(a) - top(b)),
        open: panels.filter((id) => document.getElementById(id).open),
        showing: ['scrub-flip', 'lead', 'hit-lead'].filter((id) => document.getElementById(id).checkVisibility()),
      };
    });
    expect(screen).toEqual({
      order: ['report-open', 'settings-panel', 'how-to', 'diagnostics', 'beer'],
      open: [],
      showing: [],
    });
  });

  /** Everything that can be set, in one place: no fold inside the fold. */
  test('opens Settings on asking: Drag or Step and every slider', async ({ onTestFinished }) => {
    const app = await opened(onTestFinished);

    await app.page.locator('#settings-panel summary').click();

    expect(
      await app.page.evaluate(() => ({
        showing: ['scrub-flip', 'lead', 'tail', 'hit-lead', 'hit-tail'].every((id) =>
          document.getElementById(id).checkVisibility()
        ),
        foldInside: document.querySelectorAll('#settings-panel details').length,
      }))
    ).toEqual({ showing: true, foldInside: 0 });
  });

  /** Like the app? A QR for another phone to scan, and the link itself for this one. */
  test('offers a beer: a QR and a link to Revolut', async ({ onTestFinished }) => {
    const app = await opened(onTestFinished);

    await app.page.locator('#beer summary').click();

    expect(await app.page.locator('#beer summary').textContent()).toBe('Like the app? Buy me a 🍺');
    expect(
      await app.page.evaluate(() => {
        const qr = document.querySelector('#beer img');
        const link = document.querySelector('#beer a');
        return {
          qr: qr.getAttribute('src'),
          drawn: qr.complete && qr.naturalWidth > 0,
          link: link.href,
          leaves: link.target,
          says: link.textContent,
        };
      })
    ).toEqual({
      qr: 'beer-qr.svg',
      drawn: true,
      link: 'https://revolut.me/marting9mh',
      leaves: '_blank',
      says: 'Open Revolut',
    });
  });

  /** A switch of two, the chosen one lit, and a picture of what it does. */
  test('switches between Drag and Step, showing what each does', async ({ onTestFinished }) => {
    const app = await opened(onTestFinished);
    const shown = () =>
      app.page.evaluate(() => ({
        on: document.querySelector('#scrub-flip button.on')?.dataset.mode,
        drag: document.getElementById('scrub-drawn-drag').getBoundingClientRect().height > 0,
        step: document.getElementById('scrub-drawn-step').getBoundingClientRect().height > 0,
      }));
    expect(await shown()).toEqual({ on: 'drag', drag: true, step: false });

    await app.openSettingsPanel();
    await app.page.locator('#scrub-flip button[data-mode="step"]').click();

    expect(await shown()).toEqual({ on: 'step', drag: false, step: true });
    expect(await app.scrubMode()).toBe('Step');
  });

  test('opens Report a problem in one tap', async ({ onTestFinished }) => {
    const app = await opened(onTestFinished);

    await app.page.locator('#report-open').click();

    expect(await app.reportShowing()).toBe(true);
  });

  /**
   * Marks go by the camera's own frame clock, which runs with the footage,
   * wherever it runs — the page's clock only where it does not (an iPhone's
   * reads zero, and the guard in clock.ts notices). No switch: nothing to choose.
   */
  test('places the marks by the camera\'s clock where it runs, with no switch', async ({ onTestFinished }) => {
    const app = await freshApp(onTestFinished);
    await filmBout(app, 2);
    await app.review();
    await app.page.evaluate(() => {
      document.getElementById('help').hidden = false;
      document.getElementById('diagnostics').open = true;
      document.getElementById('diagnostics').dispatchEvent(new Event('toggle'));
    });

    await app.page.waitForFunction(() => document.getElementById('diag-body').textContent.includes('clock'));
    expect(await app.page.locator('#diag-body').textContent()).toContain('placing the marks by the camera clock');
    expect(await app.page.locator('#diag-flip').count()).toBe(0);
    // And they still land where they were made: each tab opens on its mark.
    await app.page.locator('#help-close').click();
    for (const index of [0, 1]) {
      await app.selectTab(index);
      expect(await app.readout()).toBe('+0.00s');
    }
  });
});

/**
 * One bout, filmed once, looked at by several tests.
 *
 * They share it because none of them change anything — they are all
 * observations of the same reviewed bout, and filming a fresh one for each
 * would add half a minute to the suite to prove nothing extra.
 */
describe('reviewing a bout that was filmed with three marks', () => {
  const spacingMs = 700;
  let app;

  beforeAll(async () => {
    app = await openApp(browser, { url: server.url });
    await filmBout(app, 3, { spacingMs });
    await app.review();
  });

  afterAll(async () => {
    await app?.close();
  });

  test('shows one tab per mark, and opens on the first', async () => {
    expect(await app.tabCount()).toBe(3);
    expect(await app.activeTab()).toBe(0);
    expect(app.faults).toEqual([]);
  });

  /**
   * The test this suite was worth writing for.
   *
   * Three marks must be three different instants, in the order they were taken,
   * roughly as far apart as they were made. When the camera's frame clock read
   * zero and never moved — which is what a live stream does on iOS — every mark
   * computed to the same instant and all three tabs showed the first one. The
   * app looked like it was working. The positions are the only place it shows.
   */
  test('places the three marks in order, as far apart as they were taken', async () => {
    const positions = [];
    for (const index of [0, 1, 2]) {
      await app.selectTab(index);
      positions.push(await app.positionMs());
    }

    expect(positions[0]).toBeLessThan(positions[1]);
    expect(positions[1]).toBeLessThan(positions[2]);

    // Generously loose, on purpose: tapping takes time and encoding lags, so
    // the gaps run a little over the spacing. What this refuses is a gap of
    // nothing, and a gap out by an order of magnitude.
    for (const gap of [positions[1] - positions[0], positions[2] - positions[1]]) {
      expect(gap).toBeGreaterThan(spacingMs / 2);
      expect(gap).toBeLessThan(spacingMs * 3);
    }
  });

  test('lands on the marked moment itself, not on the start of the run-up', async () => {
    for (const index of [0, 1, 2]) {
      await app.selectTab(index);
      expect(await app.readout()).toBe('+0.00s');
    }
  });

  test('moves the highlight and the footage when another mark is chosen, and back again', async () => {
    await app.selectTab(0);
    const first = await app.positionMs();

    await app.selectTab(2);
    expect(await app.activeTab()).toBe(2);
    expect(await app.positionMs()).toBeGreaterThan(first);

    // Choosing is not one-way: coming back has to come all the way back.
    await app.selectTab(0);
    expect(await app.activeTab()).toBe(0);
    expect(await app.positionMs()).toBeCloseTo(first, 1);
  });

  /**
   * The picture is the scrubber. Relative, not absolute — a touch must not
   * teleport the footage to wherever the thumb happened to land, because the
   * moment it is touched is the moment somebody is trying to look at it.
   *
   * `windows.test.js` has the arithmetic. What is left to go wrong here is the
   * gesture: the drag that was abandoned one move in, because the browser
   * claimed it as a selection of its own.
   */
  test('moves the footage when dragged across the picture, forwards and back', async () => {
    await app.selectTab(1);
    const start = await app.positionMs();

    await app.dragAcross(0.2);
    const forward = await app.positionMs();
    expect(forward).toBeGreaterThan(start);

    await app.dragAcross(-0.2);
    expect(await app.positionMs()).toBeLessThan(forward);
  });

  /** Deliberate: nothing plays, and a tap is not a seek to where it landed. */
  test('does nothing at all for a tap on the picture that has not moved', async () => {
    await app.selectTab(1);
    const resting = await app.positionMs();

    await app.tapPicture();

    expect(await app.positionMs()).toBe(resting);
    expect(await app.readout()).toBe('+0.00s');
  });
});

/**
 * Dragging through a moment on a phone that seeks slowly. Asked for a new
 * position before it has shown the last, a player starts over — so a thumb
 * moving faster than the phone can seek saw nothing until it stopped. One seek
 * at a time, the newest position winning, keeps the picture moving.
 */
describe('dragging faster than the phone can seek', () => {
  test('never asks the player for a new position while it is still finding one', async ({ onTestFinished }) => {
    const app = await freshApp(onTestFinished);
    await filmBout(app, 1, { spacingMs: 1500 });
    await app.review();
    await app.watchSeeks();

    await app.flickAcross(0.4);
    const seeks = await app.seeks();

    expect(seeks.sets).toBeGreaterThan(0);
    expect(seeks.mostInFlight).toBe(1);
  });

  /** Steps skipped on the way, but not the last: it ends where the thumb did. */
  test('ends exactly where the thumb stopped', async ({ onTestFinished }) => {
    const app = await freshApp(onTestFinished);
    await filmBout(app, 1, { spacingMs: 1500 });
    await app.review();
    // To the end of the window, slowly, to learn where that is.
    await app.dragAcross(1);
    await app.seeks();
    const end = await app.positionMs();
    await app.dragAcross(-1);
    await app.seeks();
    expect(await app.positionMs()).toBeLessThan(end - 500);

    await app.flickAcross(1);
    await app.seeks();

    expect(await app.positionMs()).toBeCloseTo(end, 0);
  });
});

/**
 * Step mode: frame by frame. A switch in the corner of the review picture —
 * and the same choice in Settings — turns taps into steps: a tap on the left
 * half goes back a frame, one on the right forward a frame. Dragging still
 * works. The choice is kept on the phone.
 */
describe('stepping frame by frame', () => {
  async function reviewing(onCleanup) {
    const app = await freshApp(onCleanup);
    await filmBout(app, 1, { spacingMs: 1500 });
    await app.review();
    return app;
  }

  test('starts in Drag, where a tap does nothing', async ({ onTestFinished }) => {
    const app = await reviewing(onTestFinished);
    const before = await app.positionMs();

    await app.tapPictureAt(0.8, 0.5);

    expect(await app.scrubMode()).toBe('Drag');
    expect(await app.positionMs()).toBe(before);
  });

  test('steps a frame forward for a tap on the right, back for one on the left', async ({ onTestFinished }) => {
    const app = await reviewing(onTestFinished);
    await app.switchScrubMode();
    expect(await app.scrubMode()).toBe('Step');
    const start = await app.positionMs();

    await app.tapPictureAt(0.8, 0.5);
    const forward = await app.positionMs();
    await app.tapPictureAt(0.2, 0.5);
    await app.tapPictureAt(0.2, 0.5);
    const back = await app.positionMs();

    // One frame of the test camera's 30 a second, give or take its rounding.
    expect(forward - start).toBeGreaterThan(10);
    expect(forward - start).toBeLessThan(70);
    expect(start - back).toBeCloseTo(forward - start, 0);
  });

  test('still drags in Step mode', async ({ onTestFinished }) => {
    const app = await reviewing(onTestFinished);
    await app.switchScrubMode();
    const before = await app.positionMs();

    await app.dragAcross(0.3);

    expect(await app.positionMs()).toBeGreaterThan(before + 200);
  });

  /** While placing hits, a tap places a hit — in Step mode as in Drag. */
  test('places a hit for a tap while placing, not a step', async ({ onTestFinished }) => {
    const app = await reviewing(onTestFinished);
    await app.switchScrubMode();
    await app.annotate('red');
    const before = await app.positionMs();

    await app.tapPictureAt(0.8, 0.5);

    expect(await app.hitCount()).toBe(1);
    expect(await app.positionMs()).toBe(before);
  });

  /** No switch on the picture: the gear under it opens Settings, where Drag and Step are. */
  test('is chosen in Settings, by the gear under the picture', async ({ onTestFinished }) => {
    const app = await reviewing(onTestFinished);
    expect(await app.page.locator('#scrub-mode').count()).toBe(0);

    await app.page.locator('#review-settings').click();
    await app.openSettingsPanel();
    await app.page.locator('#scrub-flip button[data-mode="step"]').click();
    await app.page.locator('#help-close').click();
    const start = await app.positionMs();
    await app.tapPictureAt(0.8, 0.5);

    expect(await app.positionMs()).toBeGreaterThan(start + 10);
  });

  /**
   * Switched in Settings, the change is shown on the picture as Settings
   * closes: for a moment, what a tap or a drag now does — then out of the way.
   */
  test('shows on the picture, for a moment, what the new mode does', async ({ onTestFinished }) => {
    const app = await reviewing(onTestFinished);
    const shown = () =>
      app.page.evaluate(() => {
        const show = document.getElementById('scrub-show');
        return show.hidden ? null : show.dataset.mode;
      });

    await app.page.locator('#review-settings').click();
    await app.openSettingsPanel();
    await app.page.locator('#scrub-flip button[data-mode="step"]').click();
    expect(await shown()).toBeNull();
    await app.page.locator('#help-close').click();

    expect(await shown()).toBe('step');
    await app.page.waitForFunction(() => document.getElementById('scrub-show').hidden, undefined, { timeout: 3000 });

    await app.page.locator('#review-settings').click();
    await app.openSettingsPanel();
    await app.page.locator('#scrub-flip button[data-mode="drag"]').click();
    await app.page.locator('#help-close').click();
    expect(await shown()).toBe('drag');
  });

  /** Nothing changed, nothing to show. */
  test('shows nothing when Settings closes with the mode unchanged', async ({ onTestFinished }) => {
    const app = await reviewing(onTestFinished);

    await app.page.locator('#review-settings').click();
    await app.page.locator('#help-close').click();

    expect(await app.page.evaluate(() => document.getElementById('scrub-show').hidden)).toBe(true);
  });

  /** It is a picture over the picture, not in its way: a tap through it still steps. */
  test('lets taps through while it shows', async ({ onTestFinished }) => {
    const app = await reviewing(onTestFinished);
    await app.page.locator('#review-settings').click();
    await app.openSettingsPanel();
    await app.page.locator('#scrub-flip button[data-mode="step"]').click();
    await app.page.locator('#help-close').click();
    const start = await app.positionMs();

    await app.tapPictureAt(0.8, 0.5);

    expect(await app.positionMs()).toBeGreaterThan(start + 10);
  });

  /** What the picture does, said under it, for the mode it is in. */
  test('says under the picture what a drag or a tap does', async ({ onTestFinished }) => {
    const app = await reviewing(onTestFinished);
    const hint = () => app.page.locator('.dragHint').textContent();
    expect(await hint()).toMatch(/drag/);

    await app.switchScrubMode();

    expect(await hint()).toMatch(/tap left or right/);
  });

  test('is remembered on the phone', async ({ onTestFinished }) => {
    const app = await reviewing(onTestFinished);
    await app.switchScrubMode();

    await app.reload();

    expect(await app.scrubSetting()).toBe('step');
  });
});

/**
 * The review screen's buttons. The marks along the top, and BACK; what acts on
 * the mark on screen — annotating — below the picture, beside the gear.
 */
describe('the review screen\'s buttons', () => {
  async function reviewing(onCleanup) {
    const app = await freshApp(onCleanup);
    await filmBout(app, 2, { spacingMs: 900 });
    await app.review();
    return app;
  }
  const looks = (app, selector) =>
    app.page.evaluate((selector) => {
      const style = getComputedStyle(document.querySelector(selector));
      return { background: style.backgroundColor, color: style.color, font: `${style.fontWeight} ${style.textTransform}` };
    }, selector);
  const accent = (app) =>
    app.page.evaluate(() => {
      const probe = document.createElement('i');
      probe.style.color = 'var(--accent)';
      document.body.append(probe);
      const colour = getComputedStyle(probe).color;
      probe.remove();
      return colour;
    });

  test('fills the chosen mark in cyan, as every button to press is', async ({ onTestFinished }) => {
    const app = await reviewing(onTestFinished);

    expect((await looks(app, '#tabs button.on')).background).toBe(await accent(app));
    expect((await looks(app, '#tabs button:not(.on)')).background).not.toBe(await accent(app));
  });

  /** BACK is not a warning — it keeps the exchange — so it looks like the others. */
  test('dresses BACK as the other buttons are, not in red', async ({ onTestFinished }) => {
    const app = await reviewing(onTestFinished);

    const back = await looks(app, '#toRecord');
    expect(back.font).toBe('700 none');
    expect(back.background).toBe(await accent(app));
  });

  test('puts the pencil and the gear in a bar under the picture', async ({ onTestFinished }) => {
    const app = await reviewing(onTestFinished);

    const stage = await app.boxOf('stage');
    for (const id of ['annotate', 'review-settings']) {
      const box = await app.boxOf(id);
      expect(box.top).toBeGreaterThanOrEqual(stage.top + stage.height - 1);
    }
    expect(await app.page.locator('#annotate').textContent()).toBe('Mark');
  });

  /** Called Settings, as on the start screen, and opening the same screen. */
  test('opens Settings from the button of that name, as on the start screen', async ({ onTestFinished }) => {
    const app = await reviewing(onTestFinished);
    expect(await app.page.locator('#review-settings').textContent()).toBe('Settings');
    expect(await app.page.locator('#help-open').textContent()).toBe('Settings');

    await app.page.locator('#review-settings').click();

    expect(await app.page.evaluate(() => !document.getElementById('help').hidden)).toBe(true);
  });
});

/**
 * One kind of button, everywhere: cyan, in the same lettering, with a word on
 * it and no icon, the first letter a capital and no more. A choice lights only
 * what is chosen; Discard is red; what cannot be pressed yet is faded.
 */
/**
 * The summary, kept to what choosing needs: each mark's number and a tick,
 * Mark beside it — to mark the hits on it — the other half, what the video will come to, and Save
 * cut first — Discard and Save raw under it.
 */
/**
 * The saving panel, in three stages: creating the video (Stop, red — it throws
 * away what is made so far), the video ready (Share or Download, and Discard,
 * red), and handed over (New bout, Back). "Saved" only once it is.
 */
describe('the saving panel, in three stages', () => {
  async function saving(onCleanup, shareSheet = true) {
    const app = await openApp(browser, { url: server.url, shareSheet });
    onCleanup(() => app.close());
    await filmBout(app, 2, { spacingMs: 1200 });
    await app.openSummary();
    await app.startSavingCut();
    return app;
  }
  const panel = (app) =>
    app.page.evaluate(() => {
      const probe = (name) => {
        const i = document.createElement('i');
        i.style.color = `var(${name})`;
        document.body.append(i);
        const colour = getComputedStyle(i).color;
        i.remove();
        return colour;
      };
      const stop = document.getElementById('saving-stop');
      return {
        title: document.getElementById('saving-title').textContent,
        text: document.getElementById('saving-text').textContent,
        stop: stop.textContent,
        stopRed: getComputedStyle(stop).backgroundColor === probe('--mark'),
        bar: document.getElementById('saving-bar').checkVisibility(),
        width: document.querySelector('#saving .box').getBoundingClientRect().width,
        behind: document.getElementById('review-bar').checkVisibility({ visibilityProperty: true }),
      };
    });
  const readyFor = (app) =>
    app.page.waitForFunction(() => document.getElementById('saving').dataset.stage === 'ready', undefined, { timeout: 60_000 });

  test('says it is creating the video, with a red Stop, and nothing of the review behind', async ({ onTestFinished }) => {
    const app = await saving(onTestFinished);

    const now = await panel(app);
    expect(now.title).toBe('Creating the video');
    expect(now.stop).toBe('Stop');
    expect(now.stopRed).toBe(true);
    expect(now.bar).toBe(true);
    expect(now.behind).toBe(false);
  });

  test('says the video is ready, with its name, Share and a red Discard', async ({ onTestFinished }) => {
    const app = await saving(onTestFinished);
    const creating = await panel(app);
    await readyFor(app);

    const now = await panel(app);
    expect(now.title).toBe('Video ready');
    expect(now.text).toMatch(/SBA 2 marks\.(mp4|webm)/);
    expect(now.stop).toBe('Discard');
    expect(now.stopRed).toBe(true);
    expect(now.bar).toBe(false);
    expect(now.width).toBe(creating.width);
    expect(await app.page.locator('#saving-share').isVisible()).toBe(true);
  });

  /** Where it downloads instead, the box keeps its width. */
  test('keeps one width where it offers Download', async ({ onTestFinished }) => {
    const app = await saving(onTestFinished, false);
    const creating = await panel(app);
    await readyFor(app);

    expect(await app.page.locator('#saving-download').isVisible()).toBe(true);
    expect((await panel(app)).width).toBe(creating.width);
  });

  test('says Saved only once it is handed over, then offers New bout and Back', async ({ onTestFinished }) => {
    const app = await saving(onTestFinished);
    await readyFor(app);
    expect((await panel(app)).title).not.toMatch(/Saved/);

    await app.page.locator('#saving-share').click();
    await app.page.waitForFunction(() => document.getElementById('saving').dataset.stage === 'saved');

    const now = await panel(app);
    expect(now.title).toBe('✓ Saved');
    expect(now.stop).toBe('Back');
    expect(now.stopRed).toBe(false);
    expect(await app.page.locator('#saving-new').isVisible()).toBe(true);
  });

  /** The cut itself, playing over and over, so it is seen before it is handed over. */
  test('plays the finished cut in the panel, on a loop, above Share and Discard', async ({ onTestFinished }) => {
    const app = await saving(onTestFinished);
    expect(await app.page.locator('#saving-preview').isVisible()).toBe(false);
    await readyFor(app);

    await app.page.waitForFunction(() => {
      const preview = document.getElementById('saving-preview');
      return !preview.paused && preview.currentTime > 0;
    });
    const preview = await app.page.evaluate(() => {
      const video = document.getElementById('saving-preview');
      return {
        loop: video.loop,
        muted: video.muted,
        bottom: video.getBoundingClientRect().bottom,
        share: document.getElementById('saving-share').getBoundingClientRect().top,
      };
    });
    expect(preview).toMatchObject({ loop: true, muted: true });
    expect(preview.bottom).toBeLessThanOrEqual(preview.share);
  });

  /** Gone with the panel: nothing left playing, nothing held for it. */
  test('stops the cut and lets it go when the panel is closed', async ({ onTestFinished }) => {
    const app = await saving(onTestFinished);
    await readyFor(app);

    await app.page.locator('#saving-stop').click();

    const left = await app.page.evaluate(() => {
      const video = document.getElementById('saving-preview');
      return { paused: video.paused, src: video.getAttribute('src') };
    });
    expect(left).toEqual({ paused: true, src: null });
  });

  /** What the preview did, for a report to say: it loaded, at what size, and showed a picture. */
  test('says in the report what the preview of the cut did', async ({ onTestFinished }) => {
    const app = await saving(onTestFinished);
    await readyFor(app);
    await app.page.waitForFunction(() => document.getElementById('saving-preview').currentTime > 0);
    await app.page.locator('#saving-stop').click();

    await app.holdOn('export-heading');

    const report = await app.reportText();
    expect(report).toMatch(/preview: loaded {2}\d+×\d+/);
    expect(report).toMatch(/preview: picture/);
  });

  /**
   * A phone showed the preview black from start to end. One that shows no
   * picture is taken away rather than left as a black box — Share is there
   * either way — and the report says so.
   */
  test('takes away a preview that shows no picture', async ({ onTestFinished }) => {
    const app = await saving(onTestFinished);
    await app.page.evaluate(() => {
      const preview = document.getElementById('saving-preview');
      preview.play = () => Promise.resolve();
      preview.requestVideoFrameCallback = () => 0;
    });
    await readyFor(app);
    expect(await app.page.locator('#saving-preview').isVisible()).toBe(true);

    await app.page.waitForFunction(() => document.getElementById('saving-preview').hidden, undefined, {
      timeout: 6000,
    });
    expect(await app.page.locator('#saving-share').isVisible()).toBe(true);
    await app.page.locator('#saving-stop').click();
    await app.holdOn('export-heading');
    expect(await app.reportText()).toMatch(/preview: no picture/);
  });

  /**
   * An iPhone starts a video on its own only straight after a touch, and the
   * cut is ready seconds after Save cut was tapped: it said no, and the
   * preview went. Refused like that, it waits with a Play button — a tap on
   * which is a touch — rather than being taken away.
   */
  test('offers Play when the phone will not start the preview on its own', async ({ onTestFinished }) => {
    const app = await saving(onTestFinished);
    await app.page.evaluate(() => {
      const preview = document.getElementById('saving-preview');
      const play = HTMLMediaElement.prototype.play;
      let asked = 0;
      preview.play = function () {
        asked += 1;
        if (asked === 1) {
          return Promise.reject(new DOMException('The request is not allowed by the user agent', 'NotAllowedError'));
        }
        return play.call(this);
      };
    });
    await readyFor(app);

    await app.page.locator('#saving-play').waitFor({ state: 'visible' });
    // Not taken away for want of a picture: it is waiting for the tap.
    await app.page.waitForTimeout(3500);
    expect(await app.page.locator('#saving-preview').isVisible()).toBe(true);

    await app.page.locator('#saving-play').click();
    await app.page.waitForFunction(() => document.getElementById('saving-preview').currentTime > 0);
    expect(await app.page.locator('#saving-play').isVisible()).toBe(false);

    await app.page.locator('#saving-stop').click();
    await app.holdOn('export-heading');
    const report = await app.reportText();
    expect(report).toMatch(/preview: needs a tap/);
    expect(report).toMatch(/preview: playing {2}after a tap/);
  });

  /** And where it does start on its own, the report says so. */
  test('says in the report when the preview started on its own', async ({ onTestFinished }) => {
    const app = await saving(onTestFinished);
    await readyFor(app);
    await app.page.waitForFunction(() => document.getElementById('saving-preview').currentTime > 0);
    expect(await app.page.locator('#saving-play').isVisible()).toBe(false);
    await app.page.locator('#saving-stop').click();

    await app.holdOn('export-heading');

    expect(await app.reportText()).toMatch(/preview: playing {2}on its own/);
  });

  /**
   * Once a cut is saved, and only then — not while it is made, not before it
   * is handed over, never in the video — a small card: the beer, tappable.
   */
  test('asks for a beer once a cut is saved, and not before', async ({ onTestFinished }) => {
    const app = await saving(onTestFinished);
    expect(await app.page.locator('#saving-beer').isVisible()).toBe(false);
    await readyFor(app);
    expect(await app.page.locator('#saving-beer').isVisible()).toBe(false);

    await app.page.locator('#saving-share').click();
    await app.page.waitForFunction(() => document.getElementById('saving').dataset.stage === 'saved');

    expect(await app.page.locator('#saving-beer').isVisible()).toBe(true);
    expect(await app.page.locator('#saving-beer').textContent()).toContain('Like the app? Buy me a 🍺');
    expect(await app.page.evaluate(() => document.getElementById('saving-beer').href)).toBe(
      'https://revolut.me/marting9mh'
    );
    await app.page.locator('#saving-stop').click();
    expect(await app.page.locator('#saving-beer').isVisible()).toBe(false);
  });

  test('calls the raw files ready, not a video', async ({ onTestFinished }) => {
    const app = await openApp(browser, { url: server.url, shareSheet: true });
    onTestFinished(() => app.close());
    await filmBout(app, 1);
    await app.openSummary();
    await app.page.locator('#export-raw').click();
    await readyFor(app);

    expect((await panel(app)).title).toBe('Files ready');
    // A zip has nothing to play.
    expect(await app.page.locator('#saving-preview').isVisible()).toBe(false);
  });

  /** The beer is for a cut saved, not for the raw files handed over. */
  test('asks for no beer once the raw files are saved', async ({ onTestFinished }) => {
    const app = await openApp(browser, { url: server.url, shareSheet: true });
    onTestFinished(() => app.close());
    await filmBout(app, 1);
    await app.openSummary();
    await app.page.locator('#export-raw').click();
    await readyFor(app);

    await app.page.locator('#saving-share').click();
    await app.page.waitForFunction(() => document.getElementById('saving').dataset.stage === 'saved');

    expect(await app.page.locator('#saving-beer').isVisible()).toBe(false);
  });
});

describe('the summary, kept short', () => {
  async function summing(onCleanup, { wide = false } = {}) {
    const app = await freshApp(onCleanup);
    if (wide) await app.page.setViewportSize({ width: 860, height: 420 });
    await filmBout(app, 3);
    await app.openSummary();
    return app;
  }
  const box = (app, selector) =>
    app.page.evaluate((selector) => {
      const { left, right, top, bottom, width } = document.querySelector(selector).getBoundingClientRect();
      return { left, right, top, bottom, width };
    }, selector);

  /**
   * The whole left half is the tick, so the whole of it shows the tick: teal
   * when chosen, dark when not, its own box drawn to read on either.
   */
  test('fills a chosen mark teal, the whole of its half', async ({ onTestFinished }) => {
    const app = await summing(onTestFinished);
    // All start ticked, nothing having been annotated: untick the second.
    await app.toggleMark(2, 1);

    const looks = await app.page.evaluate(() =>
      [...document.querySelectorAll('#picks label')].slice(0, 2).map((label) => ({
        ticked: label.querySelector('input').checked,
        fill: getComputedStyle(label).backgroundColor,
        drawn: getComputedStyle(label.querySelector('input')).appearance,
      }))
    );
    expect(looks).toEqual([
      { ticked: true, fill: 'rgb(55, 200, 216)', drawn: 'none' },
      { ticked: false, fill: expect.not.stringMatching(/^rgb\(55, 200, 216\)$/), drawn: 'none' },
    ]);
  });

  test('names a mark by its number alone, with no time beside it', async ({ onTestFinished }) => {
    const app = await summing(onTestFinished);

    const labels = await app.page.evaluate(() => [...document.querySelectorAll('#picks ul label')].map((label) => label.textContent.trim()));
    expect(labels).toEqual(['1', '2', '3']);
  });

  /** Mark, a verb: marking the hits on it now, and maybe drawing on it later. */
  /** Review: it opens the mark on the review screen, to look at or to mark its hits. */
  test('gives the tick and Review half a row each', async ({ onTestFinished }) => {
    const app = await summing(onTestFinished);

    const tick = await box(app, '#picks ul li label');
    const mark = await box(app, '#picks ul li .edit');
    expect(Math.abs(mark.width - tick.width)).toBeLessThan(2);
    expect(await app.page.locator('#picks ul li .edit').first().textContent()).toBe('Review');
  });

  test('says how many of an exchange\'s marks are chosen', async ({ onTestFinished }) => {
    const app = await summing(onTestFinished);

    expect(await app.page.locator('#picks summary .at').first().textContent()).toBe('3 of 3 chosen');
  });

  /** How much it holds is for the diagnostics, not the referee. */
  test('says what is chosen and how long the video lasts, and nothing else', async ({ onTestFinished }) => {
    const app = await summing(onTestFinished);

    expect(await app.page.locator('#export-length').textContent()).toMatch(/^3 marks chosen · the video lasts [\d.]+s$/);
  });

  test('puts Save cut on a row of its own, above Discard and Save raw', async ({ onTestFinished }) => {
    const app = await summing(onTestFinished);

    const save = await box(app, '#export-save');
    const raw = await box(app, '#export-raw');
    const discard = await box(app, '#export-discard');
    expect(save.bottom).toBeLessThanOrEqual(raw.top);
    expect(Math.abs(raw.top - discard.top)).toBeLessThan(2);
    expect(save.width).toBeGreaterThan(raw.width + discard.width);
  });

  /** A problem met while saving is one tap from reporting: Settings, then Report a problem. */
  test('opens Settings from the top of the summary, and comes back to it as it was', async ({ onTestFinished }) => {
    const app = await summing(onTestFinished);
    await app.toggleMark(2);
    const nav = await box(app, '#export nav');
    const settings = await box(app, '#export-settings');
    expect(settings.top).toBeGreaterThanOrEqual(nav.top - 1);
    expect(settings.bottom).toBeLessThanOrEqual(nav.bottom + 1);
    expect(await app.page.locator('#export-settings').textContent()).toBe('Settings');

    await app.page.locator('#export-settings').click();
    expect(await app.page.evaluate(() => !document.getElementById('help').hidden)).toBe(true);
    await app.page.locator('#help-close').click();

    expect(await app.screen()).toBe('export');
    expect(await app.ticked()).toEqual([true, false, true]);
  });

  /** What the screen is for: choosing what goes in, and saving it. */
  test('is headed Cut & save', async ({ onTestFinished }) => {
    const app = await summing(onTestFinished);

    expect(await app.page.locator('#export-heading').textContent()).toBe('Cut & save');
  });

  /** Sideways the list keeps the height, and the saving goes beside it. */
  test('puts the saving beside the list, held sideways', async ({ onTestFinished }) => {
    const app = await summing(onTestFinished, { wide: true });

    const picks = await box(app, '#picks');
    const save = await box(app, '#export-save');
    expect(save.left).toBeGreaterThanOrEqual(picks.right);
  });
});

describe('one kind of button', () => {
  const showing = (app) =>
    app.page.evaluate(() => {
      const probe = document.createElement('i');
      probe.style.color = 'var(--accent)';
      document.body.append(probe);
      const accent = getComputedStyle(probe).color;
      probe.remove();
      return [...document.querySelectorAll('button, a.button')]
        .filter((button) => button.checkVisibility() && button.getBoundingClientRect().width > 0)
        .map((button) => {
          const style = getComputedStyle(button);
          return {
            id: button.id || button.className || button.textContent,
            text: button.textContent.trim(),
            transform: style.textTransform,
            weight: style.fontWeight,
            cyan: style.backgroundColor === accent,
            choice: !!button.closest('#tabs, .flip, #placing .row') && button.matches('#tabs button, .flip button, .side-pick'),
            on: button.classList.contains('on'),
            red: button.matches('.danger, #export-discard'),
            side: button.matches('.side-pick'),
            disabled: button.disabled,
          };
        });
    });
  async function expectOneKind(app, where) {
    const buttons = await showing(app);
    expect(buttons.length, where).toBeGreaterThan(0);
    for (const button of buttons) {
      const at = `${where}: ${button.id} "${button.text}"`;
      expect(button.text, at).toMatch(/^(\d+|[A-Z][a-z]*( [a-z]+)*)$/);
      expect(button.transform, at).toBe('none');
      expect(button.weight, at).toBe('700');
      // A fighter's side lit in the fighter's colour; Discard red; the rest cyan.
      const stands = !button.disabled && !(button.choice && !button.on) && !button.red && !button.side;
      if (stands) expect(button.cyan, at).toBe(true);
    }
  }

  test('on the start screen, filming, reviewing and annotating', async ({ onTestFinished }) => {
    const app = await freshApp(onTestFinished);
    await expectOneKind(app, 'start');
    await app.start();
    // Footage before each mark and after the last, as filmBout leaves it: a
    // mark at the very start of a recording can leave Review nothing to show.
    await app.film(700);
    await app.mark();
    await expectOneKind(app, 'filming');
    await app.film(700);
    await app.mark();
    await app.film(1200);
    await app.review();
    await expectOneKind(app, 'review');
    await app.page.locator('#annotate').click();
    await expectOneKind(app, 'annotating');
  });

  test('in Settings, on the summary and when asked about discarding', async ({ onTestFinished }) => {
    const app = await freshApp(onTestFinished);
    await app.page.locator('#help-open').click();
    await expectOneKind(app, 'settings');
    await app.page.locator('#help-close').click();
    await filmBout(app, 2);
    await app.openSummary();
    await expectOneKind(app, 'summary');
    await app.page.locator('#export-discard').click();
    await expectOneKind(app, 'discarding');
  });

  /** Discarding loses the bout: the one button in red. */
  test('dresses Discard in red, on the summary and when asked again', async ({ onTestFinished }) => {
    const app = await freshApp(onTestFinished);
    await filmBout(app, 1);
    await app.openSummary();
    const red = (id) => app.page.evaluate((id) => getComputedStyle(document.getElementById(id)).backgroundColor, id);
    const mark = await app.page.evaluate(() => {
      const probe = document.createElement('i');
      probe.style.color = 'var(--mark)';
      document.body.append(probe);
      const colour = getComputedStyle(probe).color;
      probe.remove();
      return colour;
    });

    expect(await red('export-discard')).toBe(mark);
    await app.page.locator('#export-discard').click();
    expect(await red('confirm-end')).toBe(mark);
  });
});

describe('moving between the modes', () => {
  /**
   * BACK keeps the exchange: it is part of the bout now, and will be on the
   * summary when the bout ends. This settles the question docs/BACKLOG.md had
   * open about whether BACK should throw it away.
   */
  test('goes back to filming from review, keeping the exchange', async ({ onTestFinished }) => {
    const app = await freshApp(onTestFinished);
    await filmBout(app, 2);
    await app.review();

    await app.back();
    expect(await app.screen()).toBe('recording');
    expect(await app.markCount()).toBe(0);

    await app.openSummary();
    expect(await app.sections()).toEqual([2]);
  });

  /**
   * END is the end of the bout, not of an exchange. What is being filmed when
   * it is pressed becomes the last exchange, so nothing marked is lost and
   * nothing needs asking.
   */
  test('ends the bout on END, keeping what was being filmed as its last exchange', async ({ onTestFinished }) => {
    const app = await freshApp(onTestFinished);
    await filmBout(app, 2);

    await app.openSummary();

    expect(await app.confirmShowing()).toBe(false);
    expect(await app.screen()).toBe('export');
    expect(await app.sections()).toEqual([2]);
  });

  test('sums up every exchange of the bout, in the order they were filmed', async ({ onTestFinished }) => {
    const app = await freshApp(onTestFinished);
    await filmBout(app, 2);
    await app.review();
    await app.back();
    await app.film(700);
    await app.mark();
    await app.film(800);

    await app.openSummary();

    expect(await app.sections()).toEqual([2, 1]);
  });

  /** The summary's BACK means the bout was not over after all. */
  test('carries on the same bout from the summary', async ({ onTestFinished }) => {
    const app = await freshApp(onTestFinished);
    await filmBout(app, 2);
    await app.openSummary();

    await app.leaveSummary();
    await app.film(700);
    await app.mark();
    await app.film(800);
    await app.openSummary();

    expect(await app.sections()).toEqual([2, 1]);
  });

  /**
   * A bout's footage is the one thing here that cannot be got back, so ending
   * it asks first — and the asking can be called off.
   */
  test('asks before discarding the bout, and keeps it if told to', async ({ onTestFinished }) => {
    const app = await freshApp(onTestFinished);
    await filmBout(app, 2);
    await app.openSummary();

    await app.page.locator('#export-discard').click();
    expect(await app.confirmShowing()).toBe(true);
    expect(await app.confirmTitle()).toBe('Discard this bout?');

    await app.keepFilming();
    expect(await app.confirmShowing()).toBe(false);
    expect(await app.screen()).toBe('export');
    expect(await app.sections()).toEqual([2]);
  });

  test('discards the bout when the asking is answered, leaving nothing behind', async ({ onTestFinished }) => {
    const app = await freshApp(onTestFinished);
    await filmBout(app, 2);
    await app.openSummary();

    await app.endBout();

    expect(await app.screen()).toBe('idle');
    expect(await app.markCount()).toBe(0);
    expect(await app.elapsed()).toBe('0:00');
    expect(await app.reviewOffered()).toBe(false);
    expect(await app.note()).toBe('Point it at the fight, then press Start.');

    // And the next bout starts clean rather than inheriting the last one.
    await filmBout(app, 1);
    await app.openSummary();
    expect(await app.sections()).toEqual([1]);
  });

  /** Nothing filmed and nothing marked is nothing to sum up. */
  test('goes straight back to idle when a bout ends with nothing marked in it', async ({ onTestFinished }) => {
    const app = await freshApp(onTestFinished);
    await app.start();

    await app.end();
    await app.waitForIdle();

    expect(await app.confirmShowing()).toBe(false);
    expect(await app.screen()).toBe('idle');
  });

  /**
   * There are no buttons on the picture while filming — the `?` is hidden and
   * the three controls sit below it — so nothing can be pressed there by
   * accident. This pins that: a control is a control, and pressing one must
   * never also mark.
   */
  test('does not take a mark when a control is pressed while filming', async ({ onTestFinished }) => {
    const app = await freshApp(onTestFinished);
    await filmBout(app, 1);

    await app.openSummary();

    expect(await app.sections()).toEqual([1]);
  });
});

/**
 * The two things that are not about a bout at all, and would both be noticed
 * only in a sports hall on a Saturday morning.
 */
describe('getting onto a phone and staying there', () => {
  /**
   * A venue's Wi-Fi is not something to depend on, and neither is a signal in
   * a hall full of people. After the first visit there is meant to be no
   * network call at all — so cut the network and see.
   */
  test('still opens with the network cut, once it has been opened once', async ({ onTestFinished }) => {
    const app = await freshApp(onTestFinished);
    await app.waitForOfflineReady();

    expect(await app.serviceWorkers()).toBe(1);

    await app.setOffline(true);
    await app.reload();

    // The version is read off `solo.js`, so its being there at all is the
    // evidence: the page, its script and its module all came from the phone.
    expect(await app.version()).toBe(versionInManifest());
    expect(await app.screen()).toBe('idle');
  });

  /**
   * The version on the idle screen is what a referee reads out when something
   * has gone wrong, so it has to be the version they are actually running.
   * It is written by hand in `solo.js` and in `package.json`, and this is what
   * stops the two drifting apart — see the backlog for single-sourcing it.
   */
  test('shows the same version it was released as', async ({ onTestFinished }) => {
    const app = await freshApp(onTestFinished);

    expect(await app.version()).toBe(versionInManifest());
  });
});

/**
 * Annotating: the pencil opens a bar, and tapping the picture puts a hit where
 * it landed, at the moment on screen — any number of them, each in the colour
 * chosen on the bar. The hit is drawn over the picture by the same code that
 * draws it into the saved video.
 */
describe('placing hits', () => {
  async function reviewing(onCleanup) {
    const app = await freshApp(onCleanup);
    await filmBout(app, 2, { spacingMs: 700 });
    await app.review();
    return app;
  }

  const isRed = ({ r, g, b, a }) => a > 200 && r > 180 && g < 130 && b < 130;
  const isBlue = ({ r, g, b, a }) => a > 200 && b > 180 && r < 120;

  test('opens from the pencil, and closes from it again', async ({ onTestFinished }) => {
    const app = await reviewing(onTestFinished);
    expect(await app.placing()).toBe(false);

    await app.page.locator('#annotate').click();
    expect(await app.placing()).toBe(true);
    expect(await app.hitCount()).toBe(0);

    await app.page.locator('#annotate').click();
    expect(await app.placing()).toBe(false);
  });

  /** The colour stays on whichever was used last. */
  test('keeps the colour last used', async ({ onTestFinished }) => {
    const app = await reviewing(onTestFinished);
    await app.annotate('blue');
    await app.doneHits();

    await app.annotate();

    expect(await app.placingSide()).toBe('blue');
  });

  /** A dot on the tab says the mark has hits; undone to none, the dot goes. */
  test('puts a dot on the tab of a mark with hits, and takes it off again', async ({ onTestFinished }) => {
    const app = await reviewing(onTestFinished);
    await app.selectTab(1);
    await app.annotate('red');

    await app.tapPictureAt(0.3, 0.4);
    expect(await app.tabsAnnotated()).toEqual([false, true]);

    await app.undoHit();
    expect(await app.tabsAnnotated()).toEqual([false, false]);
  });

  test('places a hit for every tap, takes back the last on Undo, and ends on Done', async ({
    onTestFinished,
  }) => {
    const app = await reviewing(onTestFinished);
    await app.annotate('red');

    await app.tapPictureAt(0.3, 0.4);
    expect(await app.hitCount()).toBe(1);
    await app.tapPictureAt(0.7, 0.6);
    expect(await app.hitCount()).toBe(2);

    await app.undoHit();
    expect(await app.hitCount()).toBe(1);

    await app.doneHits();
    expect(await app.placing()).toBe(false);
  });

  /** The bars beside the picture are not the picture. */
  test('places nothing for a tap on the black bar beside the picture', async ({ onTestFinished }) => {
    const app = await reviewing(onTestFinished);
    await app.annotate('red');

    await app.tapBar();

    expect(await app.hitCount()).toBe(0);
  });

  /**
   * Drawn where it was tapped, at the moment it was placed — and gone again a
   * second later, since a hit shows for half a second after its moment.
   */
  test('shows the hit over the picture at its moment, and not a second later', async ({ onTestFinished }) => {
    const app = await reviewing(onTestFinished);
    await app.annotate('red');
    await app.tapPictureAt(0.3, 0.4);

    expect(isRed(await app.hitLayerAt(0.3, 0.4))).toBe(true);
    expect((await app.hitLayerAt(0.8, 0.8)).a).toBe(0);

    await app.dragAcross(0.6);
    expect((await app.hitLayerAt(0.3, 0.4)).a).toBe(0);
  });

  test('places each hit in the colour chosen for it', async ({ onTestFinished }) => {
    const app = await reviewing(onTestFinished);
    await app.annotate('red');

    await app.chooseHitSide('blue');
    await app.tapPictureAt(0.6, 0.5);

    expect(isBlue(await app.hitLayerAt(0.6, 0.5))).toBe(true);
  });

  /**
   * The point of the whole thing: the hit is in the saved video, where it was
   * tapped and when. Read off the file itself, at that spot of the frame. The
   * test camera's picture is green all over, so red there can only be the
   * hit — and it must not be there at the start, a good while before the
   * moment it was placed at.
   */
  test('draws the hit into the saved video, where and when it was placed', async ({ onTestFinished }) => {
    const app = await freshApp(onTestFinished);
    await filmBout(app, 1, { spacingMs: 1500 });
    await app.review();
    await app.annotate('red');
    await app.tapPictureAt(0.3, 0.4);
    await app.doneHits();

    const saved = await app.save();
    const { lengthMs, samples } = await app.colourAlong(saved.path, 0.3, 0.4);

    const red = samples.filter(({ r, g, b }) => r > 120 && r > g + 50 && r > b + 50);
    expect(red.length).toBeGreaterThan(0);
    const firstRed = Math.min(...red.map((sample) => sample.atMs));
    expect(firstRed).toBeGreaterThan(lengthMs * 0.25);
  });

  /** Where nothing was tapped, nothing is drawn. */
  test('draws nothing into the saved video where no hit was placed', async ({ onTestFinished }) => {
    const app = await freshApp(onTestFinished);
    await filmBout(app, 1, { spacingMs: 1500 });
    await app.review();
    await app.annotate('red');
    await app.tapPictureAt(0.3, 0.4);
    await app.doneHits();

    const saved = await app.save();
    const { samples } = await app.colourAlong(saved.path, 0.8, 0.8);

    expect(samples.some(({ r, g, b }) => r > 120 && r > g + 50 && r > b + 50)).toBe(false);
  });

  /**
   * A hit shows only just before its moment — 0.08s, two or three frames —
   * unless Settings says otherwise. Three frames back (a tenth of a second at
   * the test camera's 30 a second) it is not there yet; with 0.3s before set,
   * it is.
   */
  test('shows a hit only just before its moment, or as long before as Settings says', async ({ onTestFinished }) => {
    const app = await reviewing(onTestFinished);
    await app.switchScrubMode();
    await app.annotate('red');
    await app.tapPictureAt(0.3, 0.4);
    await app.doneHits();
    for (let i = 0; i < 3; i++) await app.tapPictureAt(0.2, 0.5);

    expect((await app.hitLayerAt(0.3, 0.4)).a).toBe(0);

    await app.setHitTiming(300, 500);
    expect((await app.hitLayerAt(0.3, 0.4)).a).toBeGreaterThan(0);
  });

  test('keeps the hit timing set in Settings on the phone', async ({ onTestFinished }) => {
    const app = await freshApp(onTestFinished);
    expect(await app.hitTiming()).toEqual({ leadMs: 80, tailMs: 500 });

    await app.setHitTiming(150, 900);
    await app.reload();

    expect(await app.hitTiming()).toEqual({ leadMs: 150, tailMs: 900 });
  });

  /** Outside placing, a tap on the picture is still nothing at all. */
  test('places nothing once placing is done', async ({ onTestFinished }) => {
    const app = await reviewing(onTestFinished);
    await app.annotate('red');
    await app.doneHits();

    await app.tapPictureAt(0.3, 0.4);

    expect((await app.hitLayerAt(0.3, 0.4)).a).toBe(0);
  });
});

/**
 * The summary: every exchange of the bout, a checkbox per mark, and nothing
 * playing behind the list.
 */
describe('the summary', () => {
  const leadMs = 500;
  const tailMs = 200;

  /**
   * Two exchanges — three marks reviewed, then two more — with short windows.
   * No points are given, so nothing starts ticked; `tick` ticks everything.
   */
  async function summedUp(onCleanup, { tick = true } = {}) {
    const app = await freshApp(onCleanup);
    await filmBout(app, 3, { spacingMs: 700 });
    await app.review();
    await app.setWindow('lead', leadMs);
    await app.setWindow('tail', tailMs);
    await app.back();
    for (let i = 0; i < 2; i++) {
      await app.film(700);
      await app.mark();
    }
    await app.film(800);
    await app.openSummary();
    if (tick) await app.tickAll();
    return app;
  }

  /** Nothing was annotated here, so every mark starts ticked. */
  test('opens with one section per exchange, every mark ticked when none was annotated', async ({
    onTestFinished,
  }) => {
    const app = await summedUp(onTestFinished, { tick: false });

    expect(await app.sections()).toEqual([3, 2]);
    expect(await app.ticked()).toEqual([true, true, true, true, true]);
    expect(await app.exportSaveOffered()).toBe(true);
  });

  /**
   * Annotated marks are the ones that matter, so with any annotated only those
   * start ticked — and each shows its hits, one dot per hit in its colour.
   */
  test('starts with only the annotated marks ticked, showing their hits', async ({ onTestFinished }) => {
    const app = await freshApp(onTestFinished);
    await filmBout(app, 3, { spacingMs: 700 });
    await app.review();
    await app.selectTab(1);
    await app.annotate('red');
    await app.tapPictureAt(0.3, 0.4);
    await app.chooseHitSide('blue');
    await app.tapPictureAt(0.7, 0.6);
    await app.doneHits();

    await app.openSummary();

    expect(await app.ticked()).toEqual([false, true, false]);
    expect(await app.summaryHits()).toEqual([[], ['red', 'blue'], []]);
  });

  test('saves a video of the annotated moments alone', async ({ onTestFinished }) => {
    const app = await freshApp(onTestFinished);
    await filmBout(app, 3, { spacingMs: 700 });
    await app.review();
    await app.setWindow('lead', 500);
    await app.setWindow('tail', 200);
    await app.selectTab(2);
    await app.annotate('red');
    await app.tapPictureAt(0.5, 0.5);
    await app.doneHits();
    await app.openSummary();

    const saved = await app.save();

    expect(saved.name).toMatch(/ SBA 1 mark\./);
  });

  /**
   * Nothing plays behind the list: a moment at double speed behind a list
   * could not be watched, only distract. Review, beside a mark, is where a
   * moment is looked at.
   */
  test('plays nothing behind the list', async ({ onTestFinished }) => {
    const app = await summedUp(onTestFinished);
    await app.toggleMark(2, 2);

    const behind = await app.page.evaluate(() => ({
      videos: document.querySelectorAll('#export video').length,
      canvases: document.querySelectorAll('#export canvas').length,
      highlighted: document.querySelectorAll('#picks label.showing').length,
    }));
    expect(behind).toEqual({ videos: 0, canvases: 0, highlighted: 0 });
  });

  test('offers nothing to save when nothing is ticked', async ({ onTestFinished }) => {
    const app = await summedUp(onTestFinished);

    for (const n of [1, 2, 3]) await app.toggleMark(n, 1);
    for (const n of [1, 2]) await app.toggleMark(n, 2);

    expect(await app.ticked()).toEqual([false, false, false, false, false]);
    expect(await app.exportSaveOffered()).toBe(false);
  });
});

/**
 * Annotating from the summary: ✎ beside a mark opens it on the review screen
 * with the annotating bar open, and BACK or Done brings it back.
 */
describe('annotating from the summary', () => {
  /** Two exchanges, two marks then one, nothing annotated yet. */
  async function onTheSummary(onCleanup) {
    const app = await freshApp(onCleanup);
    await filmBout(app, 2, { spacingMs: 700 });
    await app.review();
    await app.back();
    await app.film(1500);
    await app.mark();
    await app.film(800);
    await app.openSummary();
    return app;
  }

  test('opens the mark on review, with the bar open, among its own exchange\'s marks', async ({
    onTestFinished,
  }) => {
    const app = await onTheSummary(onTestFinished);

    await app.annotateFromSummary(1, 2);

    expect(await app.screen()).toBe('review');
    expect(await app.placing()).toBe(true);
    expect(await app.tabCount()).toBe(1);
    expect(await app.readout()).toBe('+0.00s');
  });

  /**
   * The footage on screen has to be the mark's own exchange. The hits would be
   * stored right either way — where and when do not depend on the picture —
   * so without this, an earlier exchange could be annotated over the last
   * one's footage and nothing else would notice. The two exchanges here are
   * different lengths, which is how the player says which it holds.
   */
  test('shows the mark\'s own exchange, not the last one filmed', async ({ onTestFinished }) => {
    const app = await freshApp(onTestFinished);
    await filmBout(app, 2, { spacingMs: 700 });
    await app.review();
    const firstMs = await app.durationMs();
    await app.back();
    await app.film(3000);
    await app.mark();
    await app.film(800);
    await app.openSummary();

    await app.annotateFromSummary(1, 1);

    expect(Math.abs((await app.durationMs()) - firstMs)).toBeLessThan(150);
  });

  test('comes back to the summary on Done, showing the hits placed', async ({ onTestFinished }) => {
    const app = await onTheSummary(onTestFinished);
    await app.annotateFromSummary(2, 1);
    await app.tapPictureAt(0.4, 0.4);

    await app.doneHits();

    expect(await app.screen()).toBe('export');
    expect(await app.summaryHits()).toEqual([[], ['red'], []]);
  });

  test('comes back to the summary on BACK, too, not to filming', async ({ onTestFinished }) => {
    const app = await onTheSummary(onTestFinished);
    await app.annotateFromSummary(1, 1);

    await app.backToSummary();

    expect(await app.screen()).toBe('export');
    expect(await app.sections()).toEqual([2, 1]);
  });

  /**
   * The ticks are the referee's choices and are left alone — except that a
   * mark just annotated is ticked, since annotating it says it matters.
   */
  test('keeps the ticks as they were, and ticks the mark just annotated', async ({ onTestFinished }) => {
    const app = await onTheSummary(onTestFinished);
    await app.toggleMark(1, 1);
    await app.toggleMark(1, 2);
    expect(await app.ticked()).toEqual([false, true, false]);

    await app.annotateFromSummary(1, 2);
    await app.tapPictureAt(0.5, 0.5);
    await app.doneHits();

    expect(await app.ticked()).toEqual([false, true, true]);
  });

  /** A hit placed from the summary is in the saved video like any other. */
  test('puts a hit placed from the summary into the saved video', async ({ onTestFinished }) => {
    const app = await onTheSummary(onTestFinished);
    await app.annotateFromSummary(1, 2);
    await app.tapPictureAt(0.3, 0.4);
    await app.doneHits();
    for (const n of [1, 2]) await app.toggleMark(n, 1);
    expect(await app.ticked()).toEqual([false, false, true]);

    const saved = await app.save();
    const { samples } = await app.colourAlong(saved.path, 0.3, 0.4);

    expect(samples.some(({ r, g, b }) => r > 120 && r > g + 50 && r > b + 50)).toBe(true);
  });
});

/**
 * Saving the bout: one short video of the chosen moments of every exchange,
 * in order, with a quick dip to black between each.
 *
 * It is recorded by playing it, so these take as long as the footage they
 * produce. Short windows keep them quick, and make the point: the saved file
 * is a fraction of what was filmed.
 */
describe('saving the bout', () => {
  const leadMs = 500;
  const tailMs = 200;
  /** The logo's card and the way back to the start, at the end of every saved video. */
  const endCardMs = 1100;

  /** One exchange of `first` marks reviewed, then one of `second` marks. */
  async function twoExchanges(onCleanup, first = 2, second = 1, { spacingMs = 700 } = {}) {
    const app = await freshApp(onCleanup);
    await filmBout(app, first, { spacingMs: 700 });
    await app.review();
    await app.setWindow('lead', leadMs);
    await app.setWindow('tail', tailMs);
    await app.back();
    for (let i = 0; i < second; i++) {
      await app.film(spacingMs);
      await app.mark();
    }
    await app.film(800);
    await app.openSummary();
    await app.tickAll();
    return app;
  }

  test('is not offered until there is a bout to sum up', async ({ onTestFinished }) => {
    const app = await freshApp(onTestFinished);
    expect(await app.screen()).toBe('idle');
    expect(await app.exportSaveOffered()).toBe(false);
  });

  test('produces a video file named for the bout and its moments', async ({ onTestFinished }) => {
    const app = await twoExchanges(onTestFinished);

    const saved = await app.save();

    expect(saved.name).toMatch(/^\d{4}-\d{2}-\d{2} SBA 3 marks\.(mp4|webm)$/);
    expect(saved.bytes).toBeGreaterThan(1000);
    expect(app.faults).toEqual([]);
  });

  /**
   * The point of the feature: the moments of every exchange, and nothing else.
   * Three moments of 0.7s are about two seconds, against several seconds of
   * filming across the two exchanges.
   */
  test('saves the chosen moments of every exchange, not the footage', async ({ onTestFinished }) => {
    const app = await twoExchanges(onTestFinished);

    const saved = await app.save();
    const reelMs = await app.lengthOfVideo(saved.path);

    const wanted = 3 * (leadMs + tailMs);
    expect(reelMs - endCardMs).toBeGreaterThan(wanted * 0.5);
    expect(reelMs - endCardMs).toBeLessThan(wanted * 2);
  });

  /**
   * Each moment is taken from its own exchange's recording, switching between
   * them as the video goes. One moment from each exchange; the second one's
   * mark is later than the whole first exchange is long, so played from the
   * first exchange's recording there would be nothing there to show — the
   * back half of the saved video would be missing or black.
   *
   * It has to be one from each. With a single moment the first recording
   * loaded is the right one by luck, and a recorder that never switched would
   * pass — which is how an earlier version of this test let exactly that
   * through.
   */
  test('switches to each exchange\'s own recording for its moments', async ({ onTestFinished }) => {
    const app = await twoExchanges(onTestFinished, 2, 3, { spacingMs: 1500 });
    await app.toggleMark(2, 1);
    for (const n of [1, 2]) await app.toggleMark(n, 2);
    expect(await app.ticked()).toEqual([true, false, false, false, true]);

    const saved = await app.save();
    const { lengthMs, samples } = await app.brightnessAlong(saved.path, 40);

    const oneMoment = leadMs + tailMs;
    expect(lengthMs - endCardMs).toBeGreaterThan(2 * oneMoment * 0.7);
    expect(lengthMs - endCardMs).toBeLessThan(2 * oneMoment * 2.2);
    // Measured along the footage, which stops where the end card begins.
    const footageMs = lengthMs - endCardMs;
    const backHalf = samples.filter((sample) => sample.atMs > footageMs * 0.6 && sample.atMs < footageMs * 0.9);
    expect(Math.max(...backHalf.map((sample) => sample.luma))).toBeGreaterThan(40);
  });

  test('leaves an unticked mark out of the saved video', async ({ onTestFinished }) => {
    const app = await twoExchanges(onTestFinished);
    await app.toggleMark(2, 1);

    const saved = await app.save();
    const reelMs = await app.lengthOfVideo(saved.path);

    expect(saved.name).toMatch(/ SBA 2 marks\./);
    expect(reelMs - endCardMs).toBeGreaterThan(2 * (leadMs + tailMs) * 0.5);
    expect(reelMs - endCardMs).toBeLessThan(3 * (leadMs + tailMs));
  });

  /**
   * The fades, in the file. Brightness is read off the saved video itself: at
   * the joins there has to be a frame close to black, while the moments are as
   * bright as they were filmed. Without the fades nothing in the middle of the
   * file would be dark at all.
   */
  test('dips to black between the moments', async ({ onTestFinished }) => {
    const app = await twoExchanges(onTestFinished);

    const saved = await app.save();
    const { lengthMs, samples } = await app.brightnessAlong(saved.path, 40);

    const brightest = Math.max(...samples.map((sample) => sample.luma));
    const middle = samples.filter((sample) => sample.atMs > lengthMs * 0.2 && sample.atMs < lengthMs * 0.8);
    const darkest = Math.min(...middle.map((sample) => sample.luma));

    expect(brightest).toBeGreaterThan(40);
    expect(darkest).toBeLessThan(brightest * 0.25);
  });

  /**
   * A download is the browser's to finish, and on a phone it can still fail
   * after the tap — so it says the download started, and where to look.
   */
  test('says the download started once it is, and where to find it', async ({ onTestFinished }) => {
    const app = await twoExchanges(onTestFinished);
    await app.page.locator('#export-save').click();
    await app.page.waitForFunction(() => !document.getElementById('saving-download').hidden, undefined, {
      timeout: 60_000,
    });
    expect(await app.savedShowing()).toBe(false);

    const coming = app.page.waitForEvent('download');
    await app.page.locator('#saving-download').click();
    await coming;

    await app.page.waitForFunction(() => document.getElementById('saving').classList.contains('saved'));
    expect(await app.savingTitle()).toBe('✓ Download started');
    expect(await app.savingText()).toMatch(/Downloads/);
  });

  test('leaves the summary as it was, and the bout still going', async ({ onTestFinished }) => {
    const app = await twoExchanges(onTestFinished);

    await app.save();
    expect(await app.savingShowing()).toBe(false);
    expect(await app.screen()).toBe('export');
    expect(await app.sections()).toEqual([2, 1]);

    await app.leaveSummary();
    expect(await app.screen()).toBe('recording');
  });

  /**
   * No sound at all: the camera is opened without the microphone, and the
   * saved video is drawn frame by frame with nothing alongside it. Kept that
   * way on purpose — a phone's microphone in a training hall is mostly noise —
   * until something better is chosen to go there.
   */
  test('saves a video with no soundtrack', async ({ onTestFinished }) => {
    const app = await freshApp(onTestFinished);
    await filmBout(app, 1);

    const saved = await app.save();

    expect(await app.hasSoundtrack(saved.path)).toBe(false);
  });

  /**
   * The title typed on the Save screen goes on the end card, big and white
   * across its middle — in place of the hit count, which is there below only
   * when no title is. And not over the start of the video: that is the
   * action's.
   */
  test('puts the title typed on the Save screen on the end card, in place of the hit count', async ({ onTestFinished }) => {
    const app = await freshApp(onTestFinished);
    await filmBout(app, 1, { spacingMs: 1500 });
    await app.review();
    await app.annotate('red');
    await app.tapPictureAt(0.3, 0.4);
    await app.chooseHitSide('blue');
    await app.tapPictureAt(0.6, 0.4);
    await app.doneHits();
    await app.typeTitle('Spring camp');

    const saved = await app.save();
    const { width, height } = await app.colourAlong(saved.path, 0.5, 0.5, 1e9);
    const { lengthMs, samples } = await app.rowAlong(saved.path, 0.5, 50);
    const top = await app.rowAlong(saved.path, (0.24 * Math.min(width, height)) / height);

    const card = samples.filter(({ atMs }) => atMs >= lengthMs - 1800 && atMs <= lengthMs - 1200);
    expect(card.length).toBeGreaterThan(5);
    expect(card.filter(({ white, red, blue }) => white < 10 || red + blue > 0)).toEqual([]);
    const start = top.samples.filter(({ atMs }) => atMs >= 200 && atMs <= 1500);
    expect(start.filter(({ white }) => white > 0)).toEqual([]);
  });

  /** Nothing typed, nothing there. */
  test('puts no title on the video when none was typed', async ({ onTestFinished }) => {
    const app = await freshApp(onTestFinished);
    await filmBout(app, 1, { spacingMs: 1500 });

    const saved = await app.save();
    const { width, height } = await app.colourAlong(saved.path, 0.5, 0.5, 1e9);
    const { samples } = await app.rowAlong(saved.path, (0.24 * Math.min(width, height)) / height);

    const early = samples.filter(({ atMs }) => atMs >= 200 && atMs <= 1500);
    expect(early.length).toBeGreaterThan(3);
    expect(early.filter(({ white }) => white > 0)).toEqual([]);
  });

  /** A title gets a card of its own at the end, so it makes the video longer. */
  test('counts the title\'s card in the length it shows', async ({ onTestFinished }) => {
    const app = await freshApp(onTestFinished);
    await filmBout(app, 1);
    await app.openSummary();
    const before = await app.lengthShown();

    await app.typeTitle('Spring camp');

    expect(await app.lengthShown()).toBeCloseTo(before + 0.8, 1);
  });

  /** A title belongs to its bout: the next one starts without it. */
  test('forgets the title when the bout is let go of', async ({ onTestFinished }) => {
    const app = await freshApp(onTestFinished);
    await filmBout(app, 1);
    await app.typeTitle('Spring camp');
    await app.endBout();

    await filmBout(app, 1);
    await app.openSummary();

    expect(await app.titleTyped()).toBe('');
  });

  /**
   * Before the logo, how many hits each side landed: a red number and a blue
   * one, big, on a card of their own — the same charcoal as the logo's, not
   * over the footage. The numbers themselves are the unit tests' business;
   * here, that both colours are drawn across the middle of that card, and
   * that the ground beside them is the card's, not the camera's.
   */
  test('shows each side\'s hit count on its own card, before the logo', async ({ onTestFinished }) => {
    const app = await freshApp(onTestFinished);
    await filmBout(app, 1, { spacingMs: 1500 });
    await app.review();
    await app.annotate('red');
    await app.tapPictureAt(0.3, 0.4);
    await app.tapPictureAt(0.6, 0.4);
    await app.chooseHitSide('blue');
    await app.tapPictureAt(0.5, 0.6);
    await app.doneHits();

    const saved = await app.save();
    const { lengthMs, samples } = await app.rowAlong(saved.path, 0.5, 50);
    const beside = await app.colourAlong(saved.path, 0.05, 0.5, 50);

    // The numbers card is the 0.8s before the logo's second and the way back.
    const card = ({ atMs }) => atMs >= lengthMs - 1800 && atMs <= lengthMs - 1200;
    const numbers = samples.filter(card);
    expect(numbers.length).toBeGreaterThan(5);
    expect(numbers.filter(({ red, blue }) => red < 3 || blue < 3)).toEqual([]);
    expect(beside.samples.filter(card).filter(({ r, g, b }) => g > r + 30 || g > b + 30)).toEqual([]);
  });

  /** Nothing annotated, no numbers: straight from the footage to the logo. */
  test('shows no hit count when nothing was annotated', async ({ onTestFinished }) => {
    const app = await freshApp(onTestFinished);
    await filmBout(app, 1, { spacingMs: 1500 });

    const saved = await app.save();
    const { lengthMs, samples } = await app.rowAlong(saved.path, 0.5, 50);

    const ending = samples.filter(({ atMs }) => atMs >= lengthMs - 2200);
    expect(ending.length).toBeGreaterThan(5);
    expect(ending.filter(({ red, blue }) => red + blue > 0)).toEqual([]);
  });

  /**
   * Nothing written over the footage: no "Exchange 2" as the video moves from
   * one exchange to the next. Read along the row a label sat on — 0.36 of the
   * shorter side down — and the row a title would, through all the footage of
   * two exchanges: no white on either.
   */
  test('writes no exchange label over the footage', async ({ onTestFinished }) => {
    const app = await twoExchanges(onTestFinished, 1, 1);

    const saved = await app.save();
    const { width, height } = await app.colourAlong(saved.path, 0.5, 0.5, 1e9);
    for (const share of [0.24, 0.36]) {
      const { lengthMs, samples } = await app.rowAlong(saved.path, (share * Math.min(width, height)) / height, 50);
      const footage = samples.filter(({ atMs }) => atMs < lengthMs - endCardMs - 100);
      expect(footage.length).toBeGreaterThan(5);
      expect(footage.filter(({ white }) => white > 0)).toEqual([]);
    }
  });

  /**
   * The saved video ends on the full logo, alone in the middle of a charcoal
   * card, for its last second. Read at a spot on the logo's gold kite — 70%
   * across and 60% down the logo, which is 60% of the shorter side, centred.
   * The camera films green and the card is grey, so gold there can only be the
   * logo; beside it, the card's charcoal.
   */
  test('ends on the full gold logo in the middle', async ({ onTestFinished }) => {
    const app = await freshApp(onTestFinished);
    await filmBout(app, 1, { spacingMs: 1500 });

    const saved = await app.save();
    const { width, height } = await app.colourAlong(saved.path, 0.5, 0.5, 1e9);
    const size = 0.6 * Math.min(width, height);
    const fx = ((width - size) / 2 + 0.7 * size) / width;
    const fy = ((height - size) / 2 + 0.6 * size) / height;
    const { lengthMs, samples } = await app.colourAlong(saved.path, fx, fy, 100);
    const beside = await app.colourAlong(saved.path, 0.05, 0.5, 100);

    // The logo's moment, before the split-second way back to the start.
    const endCard = ({ atMs }) => atMs >= lengthMs - 1000 && atMs <= lengthMs - 500;
    const card = samples.filter(endCard);
    expect(card.length).toBeGreaterThan(3);
    expect(card.filter(({ r, g, b }) => !(r > 150 && r > g && b < 100))).toEqual([]);
    // Beside it, the charcoal ground: a neutral grey, darker than the footage,
    // lighter than black.
    const charcoal = ({ r, g, b }) =>
      Math.abs(r - g) < 15 && Math.abs(g - b) < 15 && Math.max(r, g, b) > 15 && Math.max(r, g, b) < 110;
    expect(beside.samples.filter(endCard).filter((sample) => !charcoal(sample))).toEqual([]);
  });

  /**
   * And it opens straight on the action: from its very first frame, the same
   * spot in the middle is the camera's green, not a logo nor black — viewers
   * of a short video decide in its first second.
   */
  test('opens straight on the action', async ({ onTestFinished }) => {
    const app = await freshApp(onTestFinished);
    await filmBout(app, 1, { spacingMs: 1500 });

    const saved = await app.save();
    const { width, height } = await app.colourAlong(saved.path, 0.5, 0.5, 1e9);
    const size = 0.6 * Math.min(width, height);
    const fx = ((width - size) / 2 + 0.7 * size) / width;
    const fy = ((height - size) / 2 + 0.6 * size) / height;
    const { samples } = await app.colourAlong(saved.path, fx, fy, 100);

    // From the very first frame: no fade up from black.
    const opening = samples.filter(({ atMs }) => atMs <= 900);
    expect(opening.length).toBeGreaterThan(5);
    expect(opening.filter(({ r, g }) => !(g > 100 && g > r + 50))).toEqual([]);
  });

  /**
   * The last frame is the first: over the final split second the first
   * picture comes back as the logo shrinks into its corner, so a Short or a
   * Reel loops without a cut. Compared at the corner logo, at the middle and
   * near a corner of the picture.
   */
  test('ends on its own first picture, so it loops without a cut', async ({ onTestFinished }) => {
    const app = await freshApp(onTestFinished);
    await filmBout(app, 1, { spacingMs: 1500 });

    const saved = await app.save();
    const { width, height } = await app.colourAlong(saved.path, 0.5, 0.5, 1e9);
    const logo = 0.09 * Math.min(width, height);
    for (const [fx, fy] of [
      [logo / width, logo / height],
      [0.5, 0.5],
      [0.8, 0.8],
    ]) {
      const { samples } = await app.colourAlong(saved.path, fx, fy, 40);
      const first = samples[0];
      const last = samples[samples.length - 1];
      const apart = Math.max(Math.abs(first.r - last.r), Math.abs(first.g - last.g), Math.abs(first.b - last.b));
      expect(apart).toBeLessThan(40);
    }
  });

  /**
   * The SBA's logo in the top-left corner of every saved video, from the start
   * until it leaves for the end card — clear of the caption and buttons that
   * cover the bottom of a Short or a Reel. Read at the middle of the logo — 3%
   * + 6% of the shorter side in from the left and down from the top — which is
   * the hawk's black body. The test camera films the corners a bright green,
   * near full; with the logo over it at 85% it reads dark. The bottom-left,
   * where it used to be, is the camera's green.
   */
  test('stamps the logo in the top-left corner of the saved video', async ({ onTestFinished }) => {
    const app = await freshApp(onTestFinished);
    await filmBout(app, 1, { spacingMs: 1500 });

    const saved = await app.save();
    const { width, height } = await app.colourAlong(saved.path, 0.5, 0.5, 1e9);
    const middle = 0.09 * Math.min(width, height);
    const { lengthMs, samples } = await app.colourAlong(saved.path, middle / width, middle / height, 200);
    const below = await app.colourAlong(saved.path, middle / width, 1 - middle / height, 200);

    // From just after the first fade up to before the logo leaves its corner
    // for the end card, half a second before the end card's second.
    const between = ({ atMs }) => atMs >= 400 && atMs <= lengthMs - 1700;
    const inside = samples.filter(between);
    expect(inside.length).toBeGreaterThan(3);
    expect(inside.map(({ g }) => g).filter((g) => g > 120)).toEqual([]);
    expect(below.samples.filter(between).map(({ g }) => g).filter((g) => g < 120)).toEqual([]);
  });
});

/**
 * The bug that left an iPhone on a black screen.
 *
 * A phone only lets a page open its share sheet in the moment after a tap.
 * Saving takes as long as the video lasts — seconds — so asking for the share
 * sheet when the recording finished was asking too late. It was refused, and
 * the app fell back to a download link, which on an iPhone opens the video in
 * place of the app with no way back.
 *
 * So these use a share sheet that refuses late requests the way a phone's
 * does, and the default windows, so the video takes longer to make than the
 * tap lasts.
 */
describe('handing a saved video to a phone', () => {
  async function savedOnAPhone(onCleanup, shareSheet = true) {
    const app = await openApp(browser, { url: server.url, shareSheet });
    onCleanup(() => app.close());
    await filmBout(app, 3, { spacingMs: 1000 });
    await app.openSummary();
    await app.tickAll();
    await app.page.locator('#export-save').click();
    // However long it takes, and then whatever the screen offers next.
    await app.page.waitForFunction(
      () => window.__shared.length > 0 || window.__downloadClicks.length > 0 || !!document.querySelector('#saving-share:not([hidden])'),
      undefined,
      { timeout: 60_000 }
    );
    return app;
  }

  test('reaches the share sheet even when the video took a while to make', async ({ onTestFinished }) => {
    const app = await savedOnAPhone(onTestFinished);

    // A tap of its own, so the share sheet is asked inside one.
    if (await app.page.locator('#saving-share').isVisible()) await app.page.locator('#saving-share').click();

    const shared = await app.page.evaluate(() => window.__shared);
    expect(shared).toHaveLength(1);
    expect(shared[0].name).toMatch(/^\d{4}-\d{2}-\d{2} SBA 3 marks\.(mp4|webm)$/);
    expect(shared[0].bytes).toBeGreaterThan(1000);
  });

  /**
   * Chrome on Android turns down a file whose type carries codec details —
   * "video/webm;codecs=vp9" — with "Permission denied". The plain type it takes.
   */
  test('hands the video over as a plain video type, which Android takes', async ({ onTestFinished }) => {
    const app = await savedOnAPhone(onTestFinished, 'android');

    await app.page.locator('#saving-share').click();

    const shared = await app.page.evaluate(() => window.__shared);
    expect(shared).toHaveLength(1);
    expect(shared[0].type).toMatch(/^video\/(mp4|webm)$/);
    expect(await app.savedShowing()).toBe(true);
  });

  /**
   * Android, with the raw files: its share sheet turned the zip down, Download
   * was tapped — and the download failed. The link Download hands over was
   * given back the moment the panel was left, while Android's download could
   * still be reading it. It now stays good for minutes afterwards.
   */
  test('keeps the download good after the panel is left', async ({ onTestFinished }) => {
    const app = await openApp(browser, { url: server.url, shareSheet: 'refusing' });
    onTestFinished(() => app.close());
    await filmBout(app, 1);
    await app.openSummary();
    await app.page.locator('#export-raw').click();
    await app.page.locator('#saving-share').click();
    await app.page.waitForFunction(() => !document.getElementById('saving-download').hidden);
    const href = await app.page.locator('#saving-download').getAttribute('href');

    await app.page.locator('#saving-download').click();
    await app.page.locator('#saving-stop').click();
    await app.page.waitForTimeout(500);

    const stillThere = await app.page.evaluate(async (href) => {
      try {
        return (await (await fetch(href)).blob()).size;
      } catch {
        return 0;
      }
    }, href);
    expect(stillThere).toBeGreaterThan(1000);
  });

  /** A share sheet that will not take it is not the end: Download is offered in its place. */
  test('offers Download when the share sheet turns the video down', async ({ onTestFinished }) => {
    const app = await savedOnAPhone(onTestFinished, 'refusing');

    await app.page.locator('#saving-share').click();

    expect(await app.page.locator('#saving-download').isVisible()).toBe(true);
    expect(await app.page.locator('#saving-share').isVisible()).toBe(false);
    expect(await app.page.locator('#saving-text').textContent()).toMatch(/Download/);
  });

  /**
   * Android turns the raw zip down every time, with "Permission denied". Once
   * it has, the phone is not asked again: Download straight away, saying why.
   */
  test('offers Download straight away for a kind of file the share sheet turned down before', async ({
    onTestFinished,
  }) => {
    const app = await openApp(browser, { url: server.url, shareSheet: 'refusing' });
    onTestFinished(() => app.close());
    await filmBout(app, 1);
    await app.openSummary();
    await app.page.locator('#export-raw').click();
    await app.page.locator('#saving-share').click();
    await app.page.waitForFunction(() => !document.getElementById('saving-download').hidden);
    await app.page.locator('#saving-stop').click();

    await app.page.locator('#export-raw').click();
    await app.page.waitForFunction(() => document.getElementById('saving-title').textContent === 'Files ready');

    expect(await app.page.locator('#saving-share').isVisible()).toBe(false);
    expect(await app.page.locator('#saving-download').isVisible()).toBe(true);
    expect(await app.savingText()).toMatch(/turned .* down before/);
  });

  /** Only that kind: a video is still offered to the share sheet. */
  test('still offers Share for a video after a zip was turned down', async ({ onTestFinished }) => {
    const app = await openApp(browser, { url: server.url, shareSheet: 'refusing' });
    onTestFinished(() => app.close());
    await app.page.evaluate(() => localStorage.setItem('vrl.shareRefused', JSON.stringify(['application/zip'])));
    await filmBout(app, 1);
    await app.openSummary();
    await app.tickAll();

    await app.page.locator('#export-save').click();
    await app.page.waitForFunction(() => document.getElementById('saving-title').textContent === 'Video ready', undefined, {
      timeout: 60_000,
    });

    expect(await app.page.locator('#saving-share').isVisible()).toBe(true);
  });

  /** Only once the share sheet is done with it — and then what comes next. */
  test('says it was saved once the share sheet is done, offering a new bout', async ({ onTestFinished }) => {
    const app = await savedOnAPhone(onTestFinished);
    expect(await app.savedShowing()).toBe(false);

    await app.page.locator('#saving-share').click();

    expect(await app.savedShowing()).toBe(true);
    expect(await app.savingTitle()).toBe('✓ Saved');
    expect(await app.page.locator('#saving-new').isVisible()).toBe(true);
  });

  /** Closing the sheet without choosing anything saved nothing, and says nothing. */
  test('does not say it was saved when the share sheet is closed', async ({ onTestFinished }) => {
    const app = await savedOnAPhone(onTestFinished);
    await app.page.evaluate(() => (window.__cancelShare = true));

    await app.page.locator('#saving-share').click();

    expect(await app.savedShowing()).toBe(false);
    expect(await app.page.locator('#saving-share').isVisible()).toBe(true);
  });

  /** Just saved, so starting again needs no asking. */
  test('starts a new bout from there without asking', async ({ onTestFinished }) => {
    const app = await savedOnAPhone(onTestFinished);
    await app.page.locator('#saving-share').click();

    await app.page.locator('#saving-new').click();

    expect(await app.confirmShowing()).toBe(false);
    expect(await app.screen()).toBe('idle');
    await filmBout(app, 1);
    await app.openSummary();
    expect(await app.sections()).toEqual([1]);
  });

  test('goes back to the bout from there, as it was', async ({ onTestFinished }) => {
    const app = await savedOnAPhone(onTestFinished);
    await app.page.locator('#saving-share').click();

    await app.page.locator('#saving-stop').click();

    expect(await app.savingShowing()).toBe(false);
    expect(await app.screen()).toBe('export');
    expect(await app.sections()).toEqual([3]);
  });

  test('never opens the video in place of the app', async ({ onTestFinished }) => {
    const app = await savedOnAPhone(onTestFinished);
    if (await app.page.locator('#saving-share').isVisible()) await app.page.locator('#saving-share').click();

    expect(await app.page.evaluate(() => window.__downloadClicks)).toEqual([]);
    expect(await app.screen()).toBe('export');
  });
});

/**
 * A phone held upright films an upright picture, and the saved video has to
 * come out upright too — whatever recording the review screen last had in it,
 * or whether it had any. The built-in fake camera is landscape, so these film
 * from a camera that is taller than it is wide.
 */
describe('saving what an upright phone filmed', () => {
  let upright;

  beforeAll(async () => {
    upright = await launchBrowser({ camera: uprightCamera() });
  });

  afterAll(async () => {
    await upright?.close();
  });

  async function uprightApp(onCleanup) {
    const app = await openApp(upright, { url: server.url });
    onCleanup(() => app.close());
    return app;
  }

  test('films upright, to begin with', async ({ onTestFinished }) => {
    const app = await uprightApp(onTestFinished);
    await filmBout(app, 1);
    await app.review();

    const shape = await app.page.evaluate(() => {
      const clip = document.getElementById('clip');
      return { width: clip.videoWidth, height: clip.videoHeight };
    });
    expect(shape.height).toBeGreaterThan(shape.width);
  });

  /** END straight from filming: the summary's first way in. */
  test('saves upright, saved straight from filming', async ({ onTestFinished }) => {
    const app = await uprightApp(onTestFinished);
    await filmBout(app, 1);
    await app.openSummary();

    const saved = await app.save();
    const shape = await app.shapeOfVideo(saved.path);

    expect(shape.height).toBeGreaterThan(shape.width);
  });

  /**
   * Reviewed, BACK, END — the review screen's player is empty by then. And
   * the right way up, not merely the right shape: the camera's lighter band
   * is still along the top, brighter there than lower down.
   */
  test('saves upright, saved after reviewing', async ({ onTestFinished }) => {
    const app = await uprightApp(onTestFinished);
    await filmBout(app, 1);
    await app.review();

    const saved = await app.save();
    const shape = await app.shapeOfVideo(saved.path);
    const top = await app.colourAlong(saved.path, 0.5, 0.04, 200);
    const lower = await app.colourAlong(saved.path, 0.5, 0.6, 200);

    expect(shape.height).toBeGreaterThan(shape.width);
    const middle = (samples) => samples[Math.floor(samples.length / 3)];
    expect(middle(top.samples).g).toBeGreaterThan(middle(lower.samples).g + 20);
  });

  /** Annotated from the summary and come back — the player is emptied again. */
  test('saves upright, saved after annotating from the summary', async ({ onTestFinished }) => {
    const app = await uprightApp(onTestFinished);
    await filmBout(app, 1);
    await app.openSummary();
    await app.annotateFromSummary(1);
    await app.tapPictureAt(0.5, 0.5);
    await app.backToSummary();

    const saved = await app.save();
    const shape = await app.shapeOfVideo(saved.path);

    expect(shape.height).toBeGreaterThan(shape.width);
  });
});

/**
 * Save raw: every exchange's whole recording, untouched, in one zip with the
 * bout written down beside them — opened here by Python's zipfile, which
 * checks every file in it against its checksum.
 */
describe('saving the raw files', () => {
  /** Unpack a zip with Python: its names, its check, its JSON and CSV, and a recording out to disk. */
  function unpack(path) {
    const out = mkdtempSync(join(tmpdir(), 'vrl-raw-'));
    const script = [
      'import json, sys, zipfile',
      'z = zipfile.ZipFile(sys.argv[1])',
      'names = z.namelist()',
      'video = next(n for n in names if n.startswith("exchange-1."))',
      'z.extract(video, sys.argv[2])',
      'print(json.dumps({"names": names, "check": z.testzip(), "bout": json.loads(z.read("bout.json")),',
      '  "csv": z.read("markers.csv").decode(), "video": sys.argv[2] + "/" + video}))',
    ].join('\n');
    return JSON.parse(execFileSync('python3', ['-c', script, path, out]).toString());
  }

  test('packs every recording, whole, with the bout written down beside them', async ({ onTestFinished }) => {
    const app = await freshApp(onTestFinished);
    await filmBout(app, 1, { spacingMs: 1500 });
    await app.review();
    await app.annotate('red');
    await app.tapPictureAt(0.3, 0.4);
    await app.doneHits();
    await app.back();
    await app.film(1500);
    await app.mark();
    await app.film(1200);
    await app.openSummary();
    await app.typeTitle('Spring camp');

    const saved = await app.saveRaw();
    const raw = unpack(saved.path);

    expect(saved.name).toMatch(/^\d{4}-\d{2}-\d{2} SBA bout raw\.zip$/);
    expect(raw.check).toBeNull();
    expect(raw.names.slice(0, 2)).toEqual(['bout.json', 'markers.csv']);
    expect(raw.names.slice(2).map((name) => name.replace(/\.\w+$/, ''))).toEqual(['exchange-1', 'exchange-2']);

    const bout = raw.bout;
    expect(bout).toMatchObject({ v: 1, title: 'Spring camp', window: { leadMs: expect.any(Number) } });
    expect(bout.exchanges).toHaveLength(2);
    const [hit] = bout.exchanges[0].marks[0].hits;
    expect(hit.side).toBe('red');
    expect(hit.x).toBeCloseTo(0.3, 1);
    expect(hit.y).toBeCloseTo(0.4, 1);
    expect(bout.chosen).toContain(bout.exchanges[0].marks[0].id);
    expect(raw.csv.split('\n').filter((row) => row.split(',')[2] === 'hit')).toHaveLength(1);

    // The recording is the whole exchange, as filmed — not a cut of it.
    const take = bout.exchanges[0].takes[0];
    expect(take.media[0].key).toBe(raw.names[2]);
    expect(Math.abs((await app.lengthOfVideo(raw.video)) - take.durationMs)).toBeLessThan(400);
  });

  /**
   * A keyframe every half second or so in what the camera records. Without
   * them Chrome writes one at the very start and none after, and every seek
   * while reviewing decodes from the start of the recording — the further in,
   * the slower. Read with ffprobe, where there is one to read with.
   */
  const ffprobe = (() => {
    try {
      execFileSync('ffprobe', ['-version']);
      return true;
    } catch {
      return false;
    }
  })();
  test.skipIf(!ffprobe)('records a keyframe every half second or so', async ({ onTestFinished }) => {
    const app = await freshApp(onTestFinished);
    await filmBout(app, 2, { spacingMs: 1500 });
    await app.openSummary();

    const raw = unpack((await app.saveRaw()).path);
    const keyframes = execFileSync('ffprobe', [
      '-v', 'error', '-select_streams', 'v', '-show_entries', 'frame=key_frame,pts_time', '-of', 'csv=p=0', raw.video,
    ])
      .toString()
      .trim()
      .split('\n')
      .map((line) => line.split(','))
      .filter(([key]) => key === '1')
      .map(([, at]) => Number(at));

    expect(keyframes.length).toBeGreaterThan(3);
    const gaps = keyframes.slice(1).map((at, n) => at - (keyframes[n] ?? 0));
    expect(Math.max(...gaps)).toBeLessThan(0.7);
  });

  /** Whatever is ticked, the raw files are the whole bout — even with nothing ticked. */
  test('can be saved with nothing ticked', async ({ onTestFinished }) => {
    const app = await freshApp(onTestFinished);
    await filmBout(app, 1);
    await app.openSummary();
    await app.toggleMark(1, 1);

    expect(await app.page.locator('#export-save').isDisabled()).toBe(true);
    expect(await app.page.locator('#export-raw').isDisabled()).toBe(false);
  });
});

/**
 * A bout saved with Save raw, opened again from the start screen — in a fresh
 * app, as on another day — and found as it was left: its exchanges, ticks,
 * hits and title, ready to re-cut.
 */
describe('opening a saved bout', () => {
  /**
   * Two exchanges, a hit on the first mark, a title — and every mark ticked,
   * which is not what the summary would choose by itself (only the annotated
   * one), so the ticks found on opening can only be the ones saved.
   */
  async function savedBout(onCleanup) {
    const app = await freshApp(onCleanup);
    await filmBout(app, 1, { spacingMs: 1500 });
    await app.review();
    await app.annotate('red');
    await app.tapPictureAt(0.3, 0.4);
    await app.doneHits();
    await app.back();
    await app.film(1500);
    await app.mark();
    await app.film(1200);
    await app.openSummary();
    await app.tickAll();
    await app.typeTitle('Spring camp');
    return app;
  }

  test('finds it as it was left, ready to re-cut', async ({ onTestFinished }) => {
    const before = await savedBout(onTestFinished);
    const raw = await before.saveRaw();
    const cut = await before.save();
    const was = {
      sections: await before.sections(),
      ticked: await before.ticked(),
      hits: await before.summaryHits(),
    };

    const app = await freshApp(onTestFinished);
    expect(await app.openSavedOffered()).toBe(true);
    await app.openSaved(raw.path);

    expect(await app.screen()).toBe('export');
    expect(await app.sections()).toEqual(was.sections);
    expect(await app.ticked()).toEqual(was.ticked);
    expect(await app.summaryHits()).toEqual(was.hits);
    expect(await app.titleTyped()).toBe('Spring camp');

    // And it cuts the same video again, from the recordings in the zip.
    const recut = await app.save();
    expect(await app.shapeOfVideo(recut.path)).toEqual(await before.shapeOfVideo(cut.path));
    expect(Math.abs((await app.lengthOfVideo(recut.path)) - (await before.lengthOfVideo(cut.path)))).toBeLessThan(500);
  });

  /** BACK from the summary films on into the bout that was opened. */
  test('carries on filming into it', async ({ onTestFinished }) => {
    const before = await savedBout(onTestFinished);
    const raw = await before.saveRaw();

    const app = await freshApp(onTestFinished);
    await app.openSaved(raw.path);
    await app.leaveSummary();
    await app.film(800);
    await app.mark();
    await app.film(800);
    await app.openSummary();

    expect((await app.sections()).length).toBe(3);
  });

  /** Unpacked and zipped up again elsewhere, it is compressed: refused, saying so. */
  test('refuses a zip that is not as the app saved it, saying why', async ({ onTestFinished }) => {
    const app = await freshApp(onTestFinished);
    const path = join(mkdtempSync(join(tmpdir(), 'vrl-foreign-')), 'repacked.zip');
    writeFileSync(path, zipSync({ 'bout.json': new TextEncoder().encode(`{"v":1,"pad":"${'x'.repeat(400)}"}`) }, { level: 9 }));

    await app.openSaved(path);

    expect(await app.screen()).toBe('idle');
    expect(await app.note()).toMatch(/^Could not open it: .*compressed/);
  });

  test('is not offered while filming', async ({ onTestFinished }) => {
    const app = await freshApp(onTestFinished);
    await app.start();

    expect(await app.openSavedOffered()).toBe(false);
  });
});

/**
 * Report a problem: what the referee says happened, with what the app knows
 * and what it did in the last two minutes — handed over by Share, Copy or as
 * a GitHub issue. Opened from Settings, or by pressing and holding the version
 * (start screen), the time on the picture (review) or the title, Cut & save (summary).
 */
describe('reporting a problem', () => {
  test('opens on review by holding the time on the picture, knowing what led up to it', async ({ onTestFinished }) => {
    const app = await freshApp(onTestFinished);
    await filmBout(app, 1);
    await app.review();

    await app.holdOn('readout');

    expect(await app.reportShowing()).toBe(true);
    const text = await app.reportText();
    expect(text).toContain(`App: ${versionInManifest()}`);
    expect(text).toMatch(/s {2}START/);
    expect(text).toMatch(/s {2}mark/);
    expect(text).toMatch(/s {2}screen {2}review/);
    expect(text).toContain('1 exchange');
  });

  /** Share first and big; Copy and GitHub under it, as every button is. */
  test('puts Share on a row of its own, above Copy and GitHub', async ({ onTestFinished }) => {
    const app = await freshApp(onTestFinished);
    await app.openReportFromSettings();

    const looks = await app.page.evaluate(() => {
      const probe = document.createElement('i');
      probe.style.color = 'var(--accent)';
      document.body.append(probe);
      const accent = getComputedStyle(probe).color;
      probe.remove();
      const of = (id) => {
        const element = document.getElementById(id);
        const { top, bottom, width } = element.getBoundingClientRect();
        return { top, bottom, width, text: element.textContent.trim(), cyan: getComputedStyle(element).backgroundColor === accent };
      };
      return { share: of('report-share'), copy: of('report-copy'), issue: of('report-issue') };
    });
    expect(looks.share.bottom).toBeLessThanOrEqual(looks.copy.top);
    expect(Math.abs(looks.copy.top - looks.issue.top)).toBeLessThan(2);
    expect(looks.share.width).toBeGreaterThan(looks.copy.width + looks.issue.width);
    expect(looks.issue).toMatchObject({ text: 'GitHub', cyan: true });
  });

  /** What is sent can be looked at: a line to tap, not small print. */
  test('offers what will be sent as a line to tap, in the text\'s own size', async ({ onTestFinished }) => {
    const app = await freshApp(onTestFinished);
    await app.openReportFromSettings();

    const line = await app.page.evaluate(() => {
      const summary = document.querySelector('#report details summary');
      return { size: parseFloat(getComputedStyle(summary).fontSize), height: summary.getBoundingClientRect().height };
    });
    expect(line.size).toBeGreaterThanOrEqual(15);
    expect(line.height).toBeGreaterThanOrEqual(40);
  });

  test('opens from Settings, and carries what was typed', async ({ onTestFinished }) => {
    const app = await freshApp(onTestFinished);
    await app.openReportFromSettings();

    await app.typeReport('The picture froze after the second mark');

    expect(await app.reportText()).toContain('What happened: The picture froze after the second mark');
  });

  test('opens on the start screen by holding the version, and on the summary by holding its heading', async ({ onTestFinished }) => {
    const app = await freshApp(onTestFinished);
    await app.holdOn('version');
    expect(await app.reportShowing()).toBe(true);
    await app.page.locator('#report-close').click();

    await filmBout(app, 1);
    await app.openSummary();
    await app.holdOn('export-heading');
    expect(await app.reportShowing()).toBe(true);
  });

  /**
   * "Slow seek" is about the review screen's own seeks. Saving seeks the same
   * player, and those were timed from the review screen's last seek, minutes
   * before — so a report from a save was full of slow seeks of 300 seconds
   * that never happened (#1). Here every seek is quick: there should be none.
   */
  test('times only the review screen\'s own seeks as slow', async ({ onTestFinished }) => {
    const app = await freshApp(onTestFinished);
    await filmBout(app, 2, { spacingMs: 1500 });
    await app.review();
    await app.dragAcross(0.2);
    await app.page.waitForTimeout(1_200);
    await app.save();

    await app.holdOn('export-heading');

    expect(await app.reportText()).toMatch(/cut saved/);
    expect(await app.reportText()).not.toMatch(/slow seek/);
  });

  /** A tap is not a hold: the version and the time stay what they are. */
  test('does not open for a tap', async ({ onTestFinished }) => {
    const app = await freshApp(onTestFinished);

    await app.holdOn('version', 100);

    expect(await app.reportShowing()).toBe(false);
  });

  /** The errors nobody saw — they never reached the screen. */
  test('includes errors the page never showed', async ({ onTestFinished }) => {
    const app = await freshApp(onTestFinished);
    await app.page.evaluate(() => setTimeout(() => Promise.reject(new Error('lost somewhere in a test')), 0));
    await app.page.waitForTimeout(100);

    await app.openReportFromSettings();

    expect(await app.reportText()).toContain('lost somewhere in a test');
  });

  test('opens as a new GitHub issue, filled in', async ({ onTestFinished }) => {
    const app = await freshApp(onTestFinished);
    await app.openReportFromSettings();
    await app.typeReport('Saving said permission denied');

    const url = new URL(await app.reportIssueUrl());

    expect(url.origin + url.pathname).toBe('https://github.com/MartinFrancu/VRL/issues/new');
    expect(url.searchParams.get('title')).toBe('Saving said permission denied');
    expect(url.searchParams.get('body')).toContain(`App: ${versionInManifest()}`);
    expect(url.href.length).toBeLessThanOrEqual(7_500);
  });

  test('shares as words, from a tap on Share', async ({ onTestFinished }) => {
    const app = await openApp(browser, { url: server.url, shareSheet: true });
    onTestFinished(() => app.close());
    await app.openReportFromSettings();
    await app.typeReport('Hits show on the wrong mark');

    await app.page.locator('#report-share').click();

    const shared = await app.page.evaluate(() => window.__shared);
    expect(shared).toHaveLength(1);
    expect(shared[0].text).toContain('What happened: Hits show on the wrong mark');
  });

  test('copies, and says so', async ({ onTestFinished }) => {
    const app = await freshApp(onTestFinished);
    await app.page.evaluate(() => {
      window.__copied = null;
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { writeText: async (text) => void (window.__copied = text) },
      });
    });
    await app.openReportFromSettings();
    await app.typeReport('Step went the wrong way');

    await app.page.locator('#report-copy').click();

    expect(await app.page.evaluate(() => window.__copied)).toContain('What happened: Step went the wrong way');
    expect(await app.page.locator('#report-status').textContent()).toMatch(/Copied/);
  });
});

/**
 * Saving on a phone whose player stalls partway through a moment — as an
 * iPhone's did (issue #1): the bar stopped, and stayed stopped. A stall is now
 * nudged back into playing, and one that will not move ends the save with a
 * message rather than a bar that never finishes.
 */
describe('saving when the player stalls', () => {
  async function summaryOfThree(onCleanup) {
    const app = await freshApp(onCleanup);
    await filmBout(app, 3, { spacingMs: 1500 });
    await app.openSummary();
    await app.tickAll();
    return app;
  }

  /**
   * The player the cut is recorded from is on screen while it saves — behind
   * the panel, but there. Hidden, an iPhone neither prepares its picture nor
   * reliably plays it, and the saved video started on black.
   */
  test('keeps the player it records from on screen, behind the panel', async ({ onTestFinished }) => {
    const app = await summaryOfThree(onTestFinished);

    await app.startSavingCut();
    await app.page.waitForFunction(() => document.getElementById('saving-title').textContent === 'Creating the video');
    const shown = await app.page.evaluate(() => {
      const clip = document.getElementById('clip');
      const box = clip.getBoundingClientRect();
      return { width: box.width, height: box.height, visible: getComputedStyle(clip).visibility };
    });
    await app.savingSettlesOn(['Video ready', 'Could not save it'], 45_000);

    expect(shown.width).toBeGreaterThan(100);
    expect(shown.height).toBeGreaterThan(100);
    expect(shown.visible).toBe('visible');
    // And behind it, not instead of it: once saved, gone again.
    expect(await app.page.locator('#clip').isVisible()).toBe(false);
  });

  /** Whether the first picture was there before recording began, for a report to say. */
  test('says in the report when the first picture was ready', async ({ onTestFinished }) => {
    const app = await summaryOfThree(onTestFinished);

    await app.save();
    await app.holdOn('export-heading');

    expect(await app.reportText()).toMatch(/saving: first picture {2}ready/);
  });

  test('nudges a stalled moment back into playing, and finishes', async ({ onTestFinished }) => {
    const app = await summaryOfThree(onTestFinished);
    await app.stallPlayback({ from: 2, times: 1 });

    await app.startSavingCut();
    const panel = await app.savingSettlesOn(['Video ready', 'Could not save it'], 45_000);

    expect(panel.title).toBe('Video ready');
    expect(await app.page.evaluate(() => window.__stalls)).toBe(1);
  });

  /**
   * A phone's player can start its clock well before its pictures — about
   * 1.8s, on one. The cut held the still picture all that while, drew the hit
   * by the clock over it, and then jumped ahead, losing the run-up. Now the
   * hit goes by the picture shown, recording waits for pictures that move, and
   * a moment the player skipped into is started again from its beginning.
   */
  test('waits for a late player, with no hit before its picture and no run-up lost', async ({ onTestFinished }) => {
    const app = await freshApp(onTestFinished);
    await filmBout(app, 1, { spacingMs: 2000 });
    await app.review();
    await app.annotate('red');
    await app.tapPictureAt(0.3, 0.4);
    await app.doneHits();
    await app.openSummary();
    // Held past the hit: 1.5s of run-up before the mark, and then some.
    await app.latePictures({ ms: 2200, fx: 0.3, fy: 0.4 });

    await app.startSavingCut();
    const panel = await app.savingSettlesOn(['Video ready', 'Could not save it'], 45_000);
    const { late, recordingAt, ghost } = await app.page.evaluate(() => ({
      late: window.__late,
      recordingAt: window.__recordingAt,
      ghost: window.__ghost,
    }));

    expect(panel.title).toBe('Video ready');
    expect(late).toBeTruthy();
    // No hit drawn over a picture that had not got to it.
    expect(ghost).toBe(false);
    // Nothing recorded while the picture was held still…
    expect(recordingAt.at).toBeGreaterThanOrEqual(late.until);
    // …and the moment recorded from its beginning, not from where the clock had got to.
    expect(recordingAt.clockAt - late.clockAt).toBeLessThan(0.35);
  });

  /**
   * Stop means stop. A save stopped while it waits on a player that never
   * answers used to go on waiting — and, giving up later, tidied up the save
   * started after it: closing its panel and losing what it had made.
   */
  test('stops a stalled save for good, leaving the next one alone', async ({ onTestFinished }) => {
    const app = await summaryOfThree(onTestFinished);
    await app.stallPlayback({ from: 2, times: Infinity, hang: true });
    await app.startSavingCut();
    await app.page.waitForFunction(() => window.__stalls > 0);
    await app.page.locator('#saving-stop').click();

    await app.unstall();
    await app.startSavingCut();
    const panel = await app.savingSettlesOn(['Video ready', 'Could not save it'], 45_000);
    expect(panel.title).toBe('Video ready');

    // Long enough for anything the stopped save was still waiting on to give up.
    await app.page.waitForTimeout(9_000);
    expect(await app.page.locator('#saving').isVisible()).toBe(true);
    expect(await app.page.locator('#saving-title').textContent()).toBe('Video ready');
  });

  test('ends a save that will not move with a message, not a bar that never finishes', async ({ onTestFinished }) => {
    const app = await summaryOfThree(onTestFinished);
    await app.stallPlayback({ from: 2, times: Infinity });

    await app.startSavingCut();
    const panel = await app.savingSettlesOn(['Video ready', 'Could not save it'], 45_000);

    expect(panel.title).toBe('Could not save it');
    expect(panel.text).toMatch(/stalled/);
  });
});

