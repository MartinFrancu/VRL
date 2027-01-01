# Backlog

Things noticed and deliberately not done. A chunk has exactly one intention
(see `.claude/skills/chunks/SKILL.md`), so anything found along the way that
belongs to a different one lands here instead of riding along.

Unordered. Nothing here is a commitment.

## Settled

- **Should BACK discard the bout without asking?** No. A bout is now several
  exchanges, and BACK from review keeps the exchange and goes on to film the
  next; END ends the bout and opens the summary. Decided in 1.1.16.

## Open questions — decide before building

- **How does a bout saved as snippets read back?** Serialisation was left out of
  the Bout layer on purpose, because the snippets case does not model cleanly
  yet. `StoredTake.media` is a list of pieces, but `Take.media` is one handle.
  Reading back a bout kept as marked windows therefore wants one of:
  - `Take.media` becomes a list, and a take is assembled from pieces; or
  - each snippet reads back as its own short take, positioned by `startedAtMs`
    — which is tidier, except that `clock: { kind: 'take', take: t1 }` then
    names a take that no longer exists on its own.

  Neither is obviously right, and the answer depends on the whole-versus-windows
  decision below. `toRecord` and `fromRecord` should be written with Store, once
  that is settled, rather than guessed at now. Whole-footage serialisation is
  straightforward either way.

- **What does a mark mean?** A mark is now an instant and the hits placed on it. A point per mark was added in 1.1.17 and taken out again in 1.1.20, pending a choice of rule set. The rest below is still open. Before that, a mark was only an instant — the millisecond
  the referee pressed. Saving bouts and annotating hits will both want more from
  it (which fighter, what kind of hit, valid or not), and the save format has to
  have room for that before any phone writes a file in it. This is the question
  that shapes the next feature bundle.

## After the release — ideas, smallest first

Raised once every screen had been polished (1.1.76), and left for after the
first release on purpose: none is needed to referee a bout, and each wants its
own design round before anything is built.

- **How much of each mark goes into the cut, mark by mark.** It can already be
  set for every mark at once: Settings & help → Settings → "How much to show
  either side of a mark" sets both what Review shows and what Save cut takes.
  What is missing is changing it for one mark — a longer run-up on this one, a
  shorter tail on that. The smallest of the three, but it changes what a mark
  holds (a `Mark` would carry its own before and after, over the bout's
  default), and that is a core structure, so it is discussed before it is
  built. See also *Carry a manual trim forward* below. About one session.

- **Open an ordinary video and annotate or cut it** as if this phone had filmed
  it — a recording from another phone, a camera, the gallery. Opening the file
  is the easy part: Open saved already reads a zip back into a bout, and one
  video makes a bout of one exchange. The rest is that such a video has no
  marks, and Review and the cut are both built around them, so it wants a way
  to make marks on a video that is playing — Filming, with the file in place of
  the camera: play it, tap to mark. Risk: what a phone's browser can play. An
  iPhone's HEVC video may not play in Chrome on some Android phones, so it
  needs trying on real phones and a clear message where it will not open. A
  few sessions.

- **More title cards, between the shots, and the order to be changed.** Today a
  cut is fixed: the chosen moments in order, a quick fade between them, and the
  title card — if a title was given — at the end. Cards anywhere, and moments
  that can be moved, want the cut kept as a list of its own (moments and cards,
  in order) rather than worked out from the ticks every time — a new core
  structure, so again discussed first — and a screen for putting it in order.
  Saving it with the bout means the raw zip's `bout.json` grows with it. The
  largest of the three: several sessions.

## Improvements

- **Carry a manual trim forward.** From the multi-camera version: an offset set
  on one bookmark becomes the default for every later bookmark nobody has
  touched yet. Belongs there rather than here, but the reasoning is the same if
  this version ever grows per-mark adjustment.

- **Single-source the version.** It is written by hand in four places:
  `package.json`, twice in `package-lock.json`, and the `VERSION` constant in
  `solo.js`. A browser test checks the last against the first, which catches
  drift but does not prevent it. A build step, or the page fetching its own
  `package.json`, would — at the cost of a build step in an app that currently
  has none, which is most of its charm.

- **Narrow the live service worker's cache cleanup to its own caches.** `sw.js`
  deletes every cache that is not its own on activate. Caches belong to an
  origin rather than a scope, so anything else of ours published under
  `martinfrancu.github.io` shares that store — the test build at `/VRL/next/`
  did, and had to be patched by `tools/make-preview.mjs` so that opening it
  would not wipe the real app's offline cache. The patch only protects one
  direction: opening the real app still clears the test build's cache, which
  is harmless but will keep being mildly confusing. Filtering on a `vrl-`
  prefix fixes it properly, and wants doing next time `sw.js` is touched —
  it is a change to production code, so not slipped in alongside something
  else.

- **Derive the service-worker cache name from the version.** `sw.js` holds
  `vrl-v2`, bumped by hand. A chunk that renames a file without bumping it
  serves half an old app on the next launch.


## Known rough edges

- **`onCameraLost` after a bout.** It returns early when there is no recorder,
  but `recorder` is never set back to `null` once a bout has been filmed. So
  losing the camera while idle, after at least one bout, shows the "reload the
  page" note and forces idle, where losing it before any bout says nothing.
  Harmless either way; the message is just wrong in one of the two cases.

- **A bout lives only in memory.** Every exchange's footage is held until the
  bout ends, at roughly a megabyte a second of filming. A long bout could be
  more than a phone will hold, and the app being closed loses all of it.
  Diagnostics shows how much is held (it was on the summary until 1.1.70), so a
  real tournament can say whether this bites before Store is built.

- **The camera-clock test fails now and then on GitHub.** "places the marks by
  the camera's clock where it runs" failed once (1.1.84's run, passed when run
  again): on GitHub's slower machine the test camera's clock was judged not to
  run, so the app — rightly — placed the marks by the page clock, and the test
  expects the camera's. Not to be fixed by teaching the test both answers (a
  fork in a test is a test that cannot fail); better to find why the test
  camera's clock does not always run there, and make it run — or give that
  test a camera whose clock is known to.

- **Video quality.** A saved cut is 1080×1920 at about 7 Mbps, baseline H.264,
  and close up it is soft and blocky. The one complaint so far came from a clip
  seen in a Signal chat, which compresses it again — sending it as a file
  instead avoids that. Options, cheapest first: record the cut at 12–16 Mbps
  rather than 6 (it is compressed twice — once filming, once cutting — and
  loses each time; files about double); film at about 16 Mbps rather than 8
  (sharper source for the cut and for Save raw, but a bout is held in memory,
  so it halves how long one can run — try on a phone first); and only if the
  hall is dark, 30 fps rather than 60 (cleaner pictures, more blur in fast
  moves, fewer frames to step through).
