# Changelog

One entry per chunk, newest first, marked with the chunk's own letter:

- **R** — refactor: different structure, same behaviour
- **B** — bugfix: it now does what it was always supposed to do
- **D** — development: it does something new, or stops doing something

See `.claude/skills/chunks/SKILL.md` for the agreement these letters come from.

## 2.0.0

The first release since 1.1.1: everything from 1.1.2 to 1.1.88, together.
Marked **R** — this entry changes nothing but the number; what it gathers is
below, entry by entry. In short, since 1.1.1:

- A bout is filmed in **exchanges**; **Review** after each, **End** for the
  whole bout.
- **Review** moves by dragging or frame by frame (**Step**), and **Mark**
  marks where the hits landed, red or blue, drawn as rings on the picture.
- **Cut & save**: tick the moments that matter and save one short video —
  fades between them, the SBA logo in the corner, a title or the hit count
  at the end — which plays in the panel before it is handed over. **Save
  raw** keeps the whole bout, untouched, with its marks written down, and
  **Open saved** brings it back.
- **Report a problem** sends what the app did in the last two minutes, with
  the phone and the bout's marks, never the footage.
- **Settings & help** in folded parts — and, last, *Like the app? Buy me a 🍺*.
- Works offline once opened; on iPhone and Android, upright or sideways.

The sliders (how much either side of a mark, how long a hit shows) may go back
to their defaults once, on the first opening after 1.1.1.

- **R** — The version is 2.0.0, for the release. Nothing in the app changes.

## 1.1.88

- **D** — On an iPhone the cut's preview stayed black, then went: an iPhone
  starts a video on its own only straight after a touch, and the cut is ready
  seconds after Save cut was tapped — the report said so ("not allowed by
  the user agent"). Refused like that, the preview now waits with **▶ Play**
  over it, a tap on which is a touch, and loops from there; it is no longer
  taken away for want of a picture. Taken away still where the phone cannot
  play the file, or plays it and shows nothing. The report says whether it
  started on its own or after a tap.

## 1.1.87

- **B** — The test build had no beer QR: a question mark instead, on the
  phone. The script that makes the test build at /next/ copied the app's files
  from a list of its own, and the new QR was not on it — so the build was one
  file short, and its offline cache, which asks for that file, could not
  install. It now copies every file the service worker keeps for offline,
  from the service worker's own list, and fails the build if one is missing.
  The live app was never affected: it is published from the files as they are.

## 1.1.86

- **D** — Settings & help is short now: **Report a problem** on top, then four
  folded parts — **Settings** (Drag or Step, and every slider, with no fold
  inside it), **How to use it**, **Diagnostics**, and last **Like the app? Buy
  me a 🍺**, a QR for another phone to scan and **Open Revolut** for this one.
  A part left open stays open until the page reloads. Once a cut is saved —
  not while it is made, not for the raw files, never in the video — the saving
  panel shows the same as a small card, the whole of it a link. The offline
  cache takes the new QR.

## 1.1.85

- **R** — Two more in the backlog: the camera-clock test that fails now and
  then on GitHub (and why not to fix it by letting it accept either clock),
  and the options for better video quality. Nothing in the app changes.

## 1.1.84

- **D** — The cut playing in the saving panel says in the report what it did:
  loaded and at what size, the first picture shown (and whether the camera
  was on), or the error the phone gave. A phone showed it black from start to
  end with nothing to say why. One that shows no picture within 3 seconds, or
  will not play the file, is taken away rather than left as a black box —
  Share is there either way. And the review player is made sure to hold
  nothing while it plays, in case a phone has only so many players to give.

## 1.1.83

- **B** — A saved cut no longer opens on a still picture with a hit ring over
  it. A phone's player started its clock about 1.8s before its pictures came:
  the cut recorded the first picture standing still all that while, drew the
  hit by the clock over it, and then jumped ahead, losing the run-up. Now the
  hit is drawn by the picture actually shown, recording begins only once the
  first moment's pictures move, and a moment the player skipped into is
  started again from its beginning. A moment after the first waits in the
  black of the dip instead. The report says when a picture came late.

## 1.1.82

- **D** — On the summary, a chosen mark fills teal, the whole of its half —
  the whole half is the tick, so the whole of it shows it. Its box is drawn by
  the app now, not the phone: dark with a teal tick when chosen, an empty
  rounded outline when not.

## 1.1.81

- **D** — Once a cut is made, the saving panel plays it, muted and over and
  over, above Share (or Download) and Discard — so the cut is seen before it
  is handed over, and still playing once it has been. Sideways, it sits to the
  left of the words and the buttons. Closing the panel stops it and lets the
  video go. Save raw's zip has nothing to play, and shows none.

## 1.1.80

- **D** — The summary is headed **Cut & save**: what it is for — choosing
  what goes into the cut, and saving it. Pressing and holding the title still
  opens Report a problem.

## 1.1.79

- **D** — Nothing plays behind the summary's list any more. The last-touched
  moment looped there at double speed, which could not be watched — only
  distract. The list is on the plain dark ground now, and **Review**, beside
  a mark, is where a moment is looked at.

## 1.1.78

- **D** — On the summary, the button beside each mark says **Review**, not
  Mark: it opens the mark on the review screen, to look at it or to mark its
  hits. Mark under the review picture keeps its name.

## 1.1.77

- **R** — Three ideas for after the first release, in the backlog, smallest
  first: how much of each mark goes into the cut, mark by mark; opening an
  ordinary video to annotate and cut; and more title cards, between the shots,
  in an order that can be changed. Nothing in the app changes.

## 1.1.76

- **D** — Report a problem in the same dress as the rest. **Share** first, on
  a row of its own; **Copy** and **GitHub** (was "GitHub issue", an outlined
  link that wrapped) under it, both buttons like every other. "What will be
  sent" is a line to tap in the text's own size, not small print.

## 1.1.75

- **D** — The saving panel in three stages, saying "Saved" only once it is.
  **Creating the video** while it records, with a red **Stop** — stopping
  throws away what is made so far. Then **Video ready** (or **Files ready**,
  for Save raw), with the file's name, **Share** or **Download** big, and a red
  **Discard** where **Done** used to let the video go unsaved. Once handed
  over, **✓ Saved** or **✓ Download started**, with **New bout** and **Back**.
  The panel keeps one width, its buttons stacked; the bar only while creating;
  and the review's Mark and Settings no longer show behind it.

## 1.1.74

- **D** — The summary is headed **Save**, for what it is for — choosing what
  goes in, and saving it — instead of "The bout". Pressing and holding the
  title still opens Report a problem.

## 1.1.73

- **B** — A test of the buttons on every screen marked twice the moment filming
  started, with no footage between the marks, and Review could time out with
  nothing to show. It films before each mark and after the last now, as the
  other tests do.

## 1.1.72

- **D** — **Settings** at the top of the summary too, beside Back: the same
  button and the same screen as on the start screen and under the review
  picture, so a problem met while saving is two taps from Report a problem.
  Closing it comes back to the summary as it was.

## 1.1.71

- **D** — **Hits** is **Mark**, a verb: marking the hits on the mark on screen
  now, and room for drawing on it later. Under the review picture, and beside
  each mark on the summary — where the tick and Mark now have half a row each.

## 1.1.70

- **D** — The summary, kept to what choosing needs. A mark is its tick and its
  number, small — no "Mark", no time beside it — with **Hits** the wide button
  beside it. Each exchange says how many of its marks are chosen; under the list,
  how many are chosen and how long the video lasts (what the bout holds moves to
  Diagnostics). **Save cut** has a row of its own, with Discard and Save raw
  under it, so nothing wraps. Held sideways, the list keeps the height and the
  saving goes in a column beside it.

## 1.1.69

- **D** — One kind of button, everywhere: filled cyan, bold, a word on it and
  no icon, with only its first letter a capital — Start, Review, End, Back,
  Hits, Settings, Save cut. The gear and the pencil are words now (Settings,
  Hits), on the start screen, under the review picture and beside each mark on
  the summary. Only three look otherwise: in a choice — the marks' numbers,
  Drag | Step, Red | Blue — what is not chosen is dark, and a side chosen is in
  its fighter's colour; both Discard buttons are red; and what cannot be
  pressed yet is faded.

## 1.1.68

- **D** — Marks are placed by the camera's own frame clock, which runs with the
  footage, instead of the page's. Where a phone does not run it — an iPhone's
  reads zero — the guard that already noticed falls back to the page's clock,
  as before. Both are still recorded for every tap. The switch between them in
  Diagnostics is gone: there is nothing to choose.

## 1.1.67

- **D** — Choosing Drag or Step in Settings is shown on the picture as Settings
  closes, for about a second and a half: for Step, the two halves with
  "1 frame back" and "1 frame on", lighting up in turn as if tapped; for Drag,
  a thumb sliding back and on along an arrow. It never stands in the way of a
  tap, and shows nothing if the mode did not change.

## 1.1.66

- **D** — The review screen in the same dress as the rest. The chosen mark is
  filled cyan; BACK is plain, not red — it keeps the exchange, it is no
  warning. Annotating (**✎ Hits**) moves under the picture, apart from the
  marks it is not one of, beside **⚙**, which opens Settings — the same gear,
  the same screen, as on the start screen. The Drag/Step switch leaves the
  corner of the picture for Settings, where its drawing says what each does;
  the line under the picture still says what a drag or a tap does now. The
  time on the picture is bigger, on a pill.

## 1.1.65

- **D** — Settings and help are one screen, opened by **⚙ Settings** on the
  start screen (the gear the review screen is getting too). In the order they
  are needed: **Report a problem** first and big; **Drag | Step** as a switch,
  with a drawing of what the chosen one does; the sliders folded away under
  **More settings**, so nobody new lands on them; then how to use it; and
  diagnostics, folded, last. The marks' clock can now be switched only between
  bouts, since the screen opens mid-bout too and switching would drop the hits.

## 1.1.64

- **D** — Filming says so at a glance: the clock sits on a pill of its own,
  bigger, beside a red dot. The marks have a pill beside it — a white dot each
  (red is the clock's), and from five the number in words, since five dots and
  six are hard to tell apart mid-bout; nothing before the first. "tap anywhere
  to mark" is bigger and goes once the first mark is taken. REVIEW and END take
  the start screen's lettering, and REVIEW its cyan once there is a mark to
  review.

## 1.1.63

- **D** — The start screen has one kind of button: Open saved and Help lose
  their icons (the folder and the question mark said nothing the words did
  not) and take START's look — filled cyan, dark bold capitals. START stays
  round.

## 1.1.62

- **D** — The SBA's falcon on the start screen, small, at the bottom left
  beside the app's name, with the version on the right. A new check fails if
  the list of files kept offline names one that is not there, or misses a
  picture the page uses: one missing file is an app that never works offline.

## 1.1.61

- **D** — The start screen's two buttons, Open saved and Help, are now big and
  labelled, side by side across the whole top of the picture, rather than two
  small icons in the corner. The version has moved to the bottom, under the
  hint (bottom right, held sideways); holding it still opens a problem report.

## 1.1.60

- **B** — On Android the share sheet turns the raw zip down every time, with
  "Permission denied", yet Share was offered for it on every save. Once a kind
  of file has been turned down, the phone remembers it, and offers Download
  straight away for it after that, saying why. Videos are still offered to the
  share sheet. The problem report notes when Share was skipped.

## 1.1.59

- **B** — After Download the panel said "✓ Saved", though all it knew was that
  the download had begun — and on a phone it can still fail after that, as it
  did on Android. It now says "✓ Download started", and that the file goes to
  Downloads, with the phone's notification saying when it is there. After a
  share it still says "✓ Saved".

## 1.1.58

- **B** — A test that taps twice quickly in Step mode sometimes failed when
  the machine was busy: it read the position in the instant between the
  player finishing one seek and the app starting the next. The tests now wait
  until the player has stayed still. The app itself was right all along.

## 1.1.57

- **B** — A download on Android could fail after Download was tapped (Save
  raw, Android 10, the installed app). The link Download hands over was given
  back the moment the panel was left — here twelve seconds later — while the
  phone's download manager could still be reading it. It now stays good for
  five minutes. The problem report also notes each download's size, and each
  time the app goes to the background and comes back — which is how a share
  sheet or a download shows itself.

## 1.1.56

- **B** — A saved cut could start on black instead of its first picture (on
  an iPhone). The video the cut is recorded from was hidden behind the Save
  screen, and an iPhone prepares no picture for a hidden video that has not
  played — so recording began before there was one. It now plays on screen
  behind the saving panel (the moment being recorded shows faintly through
  it), and recording waits for a real first picture: if there is none, the
  video is played for a moment and taken back to the start. The problem
  report says when the first picture was ready. Hidden, the same video is
  also the likeliest reason a save stalled (#1).

## 1.1.55

- **B** — The problem report's "slow seek" lines were nonsense after saving
  (#1): the seeks saving makes on the review player were timed from the
  review screen's last seek, minutes before, so a save showed slow seeks of
  300 seconds that never happened. Only the review screen's own seeks are
  timed now.

## 1.1.54

- **B** — Stop did not always stop a save (#1). A save stopped while it was
  waiting on the video went on waiting; when it finally gave up, or what it
  waited for came, it carried on — driving the same player as the save
  started after it — or tidied up that later save, closing its panel and
  losing the video it had made. Now a stopped save gives up its waiting at
  once and leaves the panel alone, and a new save waits for the stopped one
  to let go of the player first. The same for Save raw.

## 1.1.53

- **B** — Saving a cut could stop partway, with the bar stuck for good (#1,
  on an iPhone). A phone can stop a video playing with no error and no
  event, and the save only ever waited for it to move. Now a moment that sits
  still for 1.5s is nudged to play again, and again; one still for 6s ends
  the save with a message saying it stalled, rather than a bar that never
  finishes. Loading, seeking and starting to play each get a time limit too,
  and each step of a save goes into the problem report's log.

## 1.1.52

- **D** — **Report a problem.** A form, from Settings & diagnostics or by
  pressing and holding the version (start screen), the time on the picture
  (review) or "The bout" (summary): say what happened, and the app adds its
  version, the phone and its settings, the bout's marks and hits (never the
  footage), and what it did in the last two minutes — screens, marks, drags,
  slow seeks, saves and shares and how they went, and every error, including
  those that never reached the screen. Sent by Share, Copy, or as a GitHub
  issue that opens filled in and labelled `bug`. Kept in memory only, and
  only ever sent by the referee. The help page says how, and links to the
  full README.

## 1.1.51

- **B** — The test build could not be built anywhere but this project's cloud
  sessions: `tools/make-icons.mjs` launched Chromium from the path those
  sessions keep it at, and nowhere else has it there — so the new `pages`
  workflow failed at "Build the test version". It now uses Playwright's own
  Chromium unless `VRL_CHROMIUM` names another, as the logo recolourer
  already did.

## 1.1.50

- **D** — The test build at `/VRL/next/` is no longer committed to `main`. A
  `pages` workflow builds the site instead: the live app from `main`, and the
  test build from the development branch through `npm run preview` — published
  once the branch's tests pass. Trying a change on a phone is now a push of the
  branch and nothing more. Written down in `.claude/skills/deploy/SKILL.md`.

## 1.1.49

- **D** — No "Exchange 2" over the saved video any more: nothing is written
  over the footage as the video moves from one exchange to the next.

## 1.1.48

- **D** — A moment shows only its own mark's hits. Two marks close together
  share footage, and the hits placed on the next mark used to show while
  looking at this one — on review, behind the summary and in the saved video.
  Now each mark's hits are its own.

## 1.1.47

- **D** — A hit's ring comes up only just before its moment — 0.08s, two or
  three frames, down from 0.2s — and still fades over the half-second after:
  before the hit, a ring is a spoiler. Both times are now settings, under
  Settings & diagnostics, kept on the phone, and the same on review, on the
  summary's background and in the saved video.

## 1.1.46

- **D** — Step mode, for going through a moment frame by frame. A switch in
  the top-left corner of the review picture turns **Drag** into **Step**: a
  tap on the left half of the picture then goes back one frame, on the right
  half forward one. Dragging still works in Step mode, and while placing hits
  a tap still places a hit. The same choice is under Settings & diagnostics,
  and the phone remembers it.

## 1.1.45

- **B** — Chrome, left to itself, writes a recording with a single keyframe at
  the very start, so every seek while reviewing decoded from the start of the
  recording: slower the further into an exchange, and on a phone slow enough
  to leave the picture behind the thumb. Recordings now carry a keyframe
  every half second where the browser takes the option (Chrome does), at the
  cost of slightly larger files. The saved cut gets them too.

## 1.1.44

- **B** — Dragging through a moment could leave the picture behind the thumb,
  or frozen until it stopped, on phones that seek slowly. Every movement asked
  the player for a new position, and a player asked again before it has shown
  the last one starts over. Now there is one seek at a time, and whatever the
  thumb asks for meanwhile replaces whatever was waiting: the picture moves in
  steps on a slow phone, but it always moves, and it ends exactly where the
  thumb stopped. The readout and the hits follow the thumb at once, as before.

## 1.1.43

- **B** — Saving on Android said "Permission denied". The video was handed to
  the share sheet with its full type — "video/webm;codecs=vp9" — and Chrome on
  Android turns down a file whose type carries codec details. It is now handed
  over as plain "video/webm" or "video/mp4". And if a share sheet turns the
  video down for any other reason, the panel offers Download in place of
  Share, so a saved video is never stuck.

## 1.1.42

- **D** — The start screen: START is a big round button in the middle of the
  camera's picture, and opening a saved bout is a 📂 button beside **?** at
  the top, the same size. The row of buttons below the picture is gone until
  filming starts, which gives the picture more room. Neither button shows
  while filming.

## 1.1.41

- **D** — **Open saved bout**, on the start screen (not while filming). It
  picks a zip saved with Save raw and puts the bout back on the summary as it
  was saved — every exchange, mark and hit, the ticks, the title, the lead and
  tail — to re-cut with Save cut, annotate with ✎, save raw again, discard, or
  carry on filming into with BACK. The recordings are read as slices of the
  file picked, not into memory. A zip that is not one the app saved — or one
  unpacked and zipped up again, which compresses it — is refused, saying why,
  as is a bout saved by a newer version of the app.

## 1.1.40

- **D** — **Save raw**, beside **Save cut** (the old SAVE) and Discard on the
  summary. One zip, named for the day: every exchange's whole recording,
  untouched; `bout.json`, the bout written down in full — every mark, every
  hit with its side and its x and y, which marks were ticked, the title, the
  lead and tail, when each exchange was filmed and the shape of its picture,
  and which version of the app wrote it; and `markers.csv`, the same marks and
  hits as a table, times in each file and on the clock, positions as
  fractions and in pixels. Nothing is played through or re-encoded, so it is
  quick. The zip is written without copying the footage — a phone holding a
  bout twice is a phone closing the tab — and is checked in the tests against
  a standard zip library and Python's zipfile. It works with nothing ticked:
  the raw files are the whole bout.

## 1.1.39

- **D** — The logo at the end of the saved video holds for 0.7s instead of a
  full second.

## 1.1.38

- **B** — A bout filmed with the phone upright saved as a landscape video,
  squashed, whenever it had been reviewed first — the usual way to the
  summary — or annotated from the summary. The saved video took its shape
  from whatever the review screen's player held at the time, and by then it
  held nothing, so it fell back to a landscape default. It now takes the
  shape of the first moment's own recording. A moment filmed the other way up
  from the first is fitted in with bars at its sides, not squashed. The tests
  now film from an upright camera too.

## 1.1.37

- **D** — The saved video loops back to its start. It opens on its first
  picture, with no fade up from black; and after the logo's second, over a
  split second, that first picture comes back as the logo shrinks into its
  corner — so the last frame is the first, and a Short or a Reel replays
  without a cut. The video is 0.4s longer for it.

## 1.1.36

- **D** — The title moves to the end: whatever is typed in the title field goes
  on the charcoal card after the last moment, big and white, on two lines if
  one would be too wide — in place of the hit count, which shows there only
  when there is no title. Nothing is written over the start of the video any
  more; that is the action's. The length on the summary counts the title's
  card as soon as one is typed.

## 1.1.35

- **D** — A new ending for the saved video. The last moment fades out onto a
  charcoal card with a soft spotlight — a neutral grey, so it neither flashes
  in a dark-mode feed nor sinks in a light one. On it, for 0.8s, each side's
  hit count, big, red and blue — on a card of its own rather than over the
  footage; then, after a quick cross, the full logo for a second. No hits, no
  numbers card. The corner logo no longer glides into the middle: it fades
  out with the footage.

## 1.1.34

- **D** — When the saved video has moments from more than one exchange, the
  first moment of each says which it is — "Exchange 2" — for a second and a
  half, below where a title would be, dipping to black at the join with
  everything else. Numbered as on the summary. From a single exchange there
  is nothing to tell apart, and no labels.

## 1.1.33

- **D** — The end card counts the hits: under the logo, a red number and a blue
  one — each side's hits in the moments saved, in its own colour, coming up as
  the logo arrives. A hit inside two overlapping moments counts once. With
  nothing annotated there are no numbers, just the logo.

## 1.1.32

- **D** — A title field on the summary. Whatever is typed there goes over the
  first two seconds of the saved video, big and white in the top third, then
  fades out; left empty, the video has no title at all. It belongs to the
  bout, so the next bout starts with the field empty.

## 1.1.31

- **D** — The logo in the saved video moves to the top-left corner. The bottom
  of a Short or a Reel is covered by its caption, the account name and the
  buttons, which is exactly where it was.

## 1.1.30

- **D** — The full logo moves from the start of the saved video to its end. It
  opens straight on the action, with the small logo in the corner, since
  viewers of a short video decide in its first second; over the last
  half-second of the last moment the logo grows into the middle and holds
  there alone on black for a second. Ending on black, it loops cleanly into a
  start that fades up from black.

## 1.1.29

- **R** — A test pins down that the saved video has no soundtrack at all, as it
  never has: the camera is opened without the microphone. Nothing changes;
  sound, when it comes, will be a decision rather than an accident.

## 1.1.28

- **D** — The turned-phone warning is pictures only: the huge red **!** over a
  phone with turning arrows, in place of the sentence, which was one more
  thing to read mid-exchange. Screen readers still get "Turn the phone back".

## 1.1.27

- **D** — The saved video opens on the full SBA logo, large and solid in the
  middle of a black frame, for a second; it then shrinks into its corner over
  half a second while the first moment comes up beneath it, and stays there.
  The video is a second longer, and the length on the summary counts it.

## 1.1.26

- **B** — The test build stamps saved videos with the SBA's real gold logo,
  not its blue one. Blue stays on the test build's home-screen icons, which is
  what it is for; a video leaves the phone and should look like the real thing.

## 1.1.25

- **D** — While filming, turning the phone the other way from how it was held
  at START (upright to sideways, or back) puts a huge red **!** over the
  picture with "Turn the phone back — this is being filmed sideways". The
  recording keeps the shape it started in, so that is what is happening. It
  goes as soon as the phone is turned back, never shows outside filming, and
  taps still mark through it. Upside down is not counted: same shape.

## 1.1.24

- **D** — The saved video carries the SBA logo in its bottom-left corner,
  slightly see-through, from the first frame to the last — through the dips
  to black as well. It is sized by the picture's shorter side, so portrait
  and landscape videos get the same logo. The logo is now part of the offline
  cache, so this works in a hall with no signal.

## 1.1.23

- **D** — The moment looping behind the summary shows its hits, as review and
  the saved video do, so what is being ticked is seen with its annotations.

## 1.1.22

- **D** — Discard sits beside SAVE on the summary, in place of End bout in the
  corner, and asks once. After a successful save the panel says **✓ Saved**
  and offers New bout, which needs no asking since the bout has just been
  saved, or Back to the bout. It says so only once the share sheet is done
  with the video, or the download has started — closing the sheet without
  choosing anything saves nothing and says nothing.

## 1.1.21

- **D** — Annotating from the summary. ✎ beside a mark opens it on the review
  screen, in its own exchange's footage, with the annotating bar open. BACK or
  Done comes back to the summary with the ticks as they were — and the mark
  just annotated ticked, since annotating it says it matters.

## 1.1.20

- **D** — Points are gone. On review a pencil (✎) takes POINT's place and
  opens the annotating bar straight away, on whichever colour was used last.
  A mark with hits shows a dot on its tab, and on the summary its hits as dots
  in their colours. The summary now opens with the annotated marks ticked, or
  every mark when nothing was annotated.

## 1.1.19

- **D** — Hits are in the saved video: a ring in the fighter's colour at the
  spot each was tapped, coming up just before its moment and fading over the
  half-second after, exactly as on the review screen — the same drawHits()
  draws both. A hit near a join dips to black with the rest of the frame.

## 1.1.18

- **D** — Hits. After a point is given on review, tapping the picture places
  a hit where it landed, at the moment on screen: any number per mark, each in
  the colour chosen on a bar that also has Undo and Done. Dragging still moves
  through the moment, so a hit goes in at the frame it landed on. Each shows
  over the picture as a ring in the fighter's colour, coming up 0.2 s before
  its moment and widening as it fades over the 0.5 s after. A tap on the black
  bars beside the picture is not a hit, and outside placing a tap on the
  picture still does nothing. Hits are separate from the point, so a double
  where nobody scores still has two to show. Not yet in the saved video.

## 1.1.17

- **D** — Points. On review, **POINT** gives the mark on screen to red or
  blue, or takes its point away; its tab fills with the fighter's colour. The
  summary shows whose each point is, and opens with only the pointed marks
  ticked — the moments the bout turned on — so saving straight away makes the
  video of those. A mark's point is the first of scoring in the data, and the
  least of it: which fighter, not what was hit or under which rules.

## 1.1.16

- **D** — A bout is now the whole fight, filmed in exchanges. BACK from review
  keeps the exchange and goes straight on to film the next one, instead of
  throwing it away. END ends the bout and opens the **summary**: one section
  per exchange, a checkbox per mark, the last one touched looping behind the
  list. SAVE there makes one video of the whole bout, exchange by exchange,
  switching between recordings as it goes. BACK on the summary carries on the
  bout; End bout throws it away, asking first. SAVE is gone from review — a
  point button takes its place next. The summary shows how much footage the
  bout is holding in memory.

## 1.1.15

- **R** — What the code called a bout — one recording and its marks — is now
  an **exchange**, the word the screen will use for it. A bout is about to mean
  the whole fight, made of several exchanges, and one word for two things would
  have been a standing source of confusion. Names and their comments only; the
  browser tests did not change and all pass.

## 1.1.14

- **B** — Saving a video left an iPhone on a black screen. A phone opens its
  share sheet only straight after a tap, and the app asked for it when the
  recording finished — seconds after SAVE was pressed. The phone refused, and
  the app fell back to a download link, which on an iPhone opens the video in
  place of the app with no way back. Now the finished video waits behind a
  **Share** button, so the share sheet is asked inside a tap of its own, and
  the page never clicks a download link for the referee. The panel it sits in
  also gets the same box as the discard question, which it had been missing.

## 1.1.13

- **D** — The saved video dips briefly to black at every join instead of
  cutting hard from one moment to the next. Each moment fades in and out over
  200 ms inside its own time, so the video is no longer for it; while the next
  moment is being found the frame is plain black rather than a flash of
  wherever the clip landed. Checked in the saved file itself, by reading the
  brightness of its frames: a recorder with the fades removed fails that test.

## 1.1.12

- **D** — A **Save** screen of its own. SAVE on review now opens it rather
  than saving straight away: one checkbox per mark, every one ticked, and
  behind the list the moment last ticked or unticked loops at double speed so
  the choice can be seen as it is made. SAVE there records only the ticked
  marks, in the order they happened whatever order they were ticked in. The
  screen is opened with a bout and the name of the screen that opened it, so
  it can be reached from elsewhere later and goes back to wherever that was.

## 1.1.11

- **D** — **SAVE**: the marked moments of a bout, saved as one short video and
  handed to the phone's share sheet. It is the same `Cut` the review screen
  gets, sent to a recorder instead of a picture — which is what made this one
  small module rather than a feature's worth of work. Recorded by drawing the
  clip into a canvas and recording that stream, so it needs no encoder, no
  muxer and no dependency; the price is that it runs in real time and
  re-encodes. Overlapping stretches are not merged yet, so a second covered by
  two marks appears twice. The diagnostics panel now says whether a device can
  do any of it.

## 1.1.10

- **B** — The test build's blue was in the wrong place. It was painted behind
  the whole icon; what was wanted was the kite *inside* the logo recoloured,
  with the hawk and the white ground left alone. `tools/recolour-logo.mjs`
  rotates the gold's hue rather than swapping one colour for another, so the
  antialiased edges of the kite come with it instead of leaving a gold fringe.
  The SBA's real logo is not touched — the recoloured copy exists only in the
  generated test build.

## 1.1.9

- **B** — The test build's service worker was deleting the real app's offline
  cache. Caches belong to an origin, not a scope, so a build served from
  `/VRL/next/` shares a store with the app at `/VRL/`, and the stock cleanup
  deletes every cache that is not its own — so merely opening the test build
  would have left a referee's installed app unable to open in a hall with no
  signal. `npm run preview` now narrows that cleanup to `vrl-next-*`.

## 1.1.8

- **D** — `npm run preview` builds a test copy of the app that cannot be
  mistaken for the real one: the SBA hawk on blue, "SBA NEXT" on the home
  screen, its own offline cache, and TEST beside the version inside the app.
  Generated rather than committed, deliberately — baking test branding into
  the sources would put a blue icon on every referee's phone the day the
  branch merged. The code is copied byte for byte; only the branding, the
  cache name and that one label differ.

## 1.1.7

- **R** — The rest of the separation, and the wiring. `src/capture/` (filming
  one bout, split into the pure clock and the lifecycle), `src/render/`
  (the playhead, gestures and readout) and `src/media/` (the codec boundary —
  the only file that knows mp4 from webm). `solo.js` is now the shell only:
  the camera, the elements, the gestures. `windows.js` is gone, its arithmetic
  living on in Bout and the playhead with equivalent tests. 58 unit tests and
  the 17 browser tests all green, the latter unchanged throughout, which is
  what says behaviour did not move. TypeScript now compiles to `app/`, which
  is committed so `git push` is still the deploy; CI rebuilds and fails on any
  drift. The service worker's shell list gained the compiled layers and its
  cache name was bumped, without which the app would work online and break in
  a sports hall.

## 1.1.6

- **R** — The Bout layer: `src/bout/bout.ts`, with 14 tests written against it
  test-first. Marks in the order they happened, a duplicate id refused, how far
  a bout reaches (the furthest angle, not the first to stop), and cutting it
  down to what is worth watching. One mark cut is instant replay; several is the
  highlight video; they are the same function. Eleven mutations, eleven kills,
  no survivors. Nothing is wired to it yet, so behaviour is unchanged. Two
  findings recorded rather than acted on: the clock-choosing code belongs in
  Capture, not here (`docs/architecture.md`), and serialising a bout kept as
  snippets does not model cleanly yet, so it waits for Store
  (`docs/BACKLOG.md`). Also fixes the `unit` test project, which only matched
  root-level `.js` and so silently ran none of the new tests.

## 1.1.5

- **R** — `src/contracts.ts`: the shapes the layers agree on, as TypeScript
  types and nothing else. No runtime, no imports, nothing wired — it exists so
  the data structures can be argued about before logic is written against them.
  TypeScript is type-checked only (`npm run typecheck`, now part of `npm test`
  and so of CI) and compiled never, because nothing in `src/` has reached the
  browser; vitest transpiles it for tests on its own. The checker was verified
  by making six mistakes on purpose — a take's id passed as a mark's, a read
  inside an opaque handle, a write to a read-only field, an unchecked array
  index, a record version of 2, an explicitly-undefined optional — and watching
  each one be refused.

## 1.1.4

- **R** — `docs/architecture.md`: the shape being moved towards, as six layers
  each sharing a data structure with one neighbour. Records the two findings the
  design turns on — that answering "what does this moment look like?" with an
  array makes several phones a different number rather than a different design,
  and that instant replay, the highlight video and trimming for storage are one
  operation with three sinks. Also where each undecided thing lives so it can
  stay undecided, where today's code goes, and why no framework. Nothing built.

## 1.1.3

- **R** — The workflow is pinned from the outside by 17 browser tests, driving
  the real app in real Chromium against a synthetic camera: filming, marking,
  reviewing, dragging, the asking before a bout is thrown away, and opening with
  the network cut. No behaviour changed. Each test was checked by breaking the
  app on purpose and watching it fail — ten mutations, ten kills, including the
  one that reproduces the bug where every mark of a bout landed on the same
  instant. They run in CI on every push, on every branch, so a change can be
  seen green before it becomes the thing referees are using. The https
  certificate they need is now generated on first use rather than assumed to
  exist, so the suite works from a clean clone.

## 1.1.2

- **D** — The working agreement now matches this repository. `CHANGELOG.md` and
  `docs/BACKLOG.md` exist, the paperwork clause names the two manifests this
  repo actually has, and the TDD file no longer describes the multi-camera
  version's `src/core/`, hub fixtures and test list. The end-to-end cap of ten
  is lifted here: in a single-file app the browser tests are the only ones that
  can see anything, so they carry the suite rather than supplementing it.

## 1.1.1 and earlier

Before this changelog existed. The two commits this repository was started with:

| Version | | |
|---|---|---|
| 1.1.1 | D | Named SBA Replay Lite, with the SBA hawk as its icon, a help screen, a QR code to pass it on, and a README that describes it |
| 1.1.0 | D | No limit on how many marks a bout can take |

Everything before that happened in `MartinFrancu/VideoReferee`, on the branch
`claude/videoreferee-solo`, which is where the solo version was prototyped
before it moved here to be hosted. That branch is frozen and its README points
back at this repository.
