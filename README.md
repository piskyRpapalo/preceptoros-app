# A meter for your own AI

**Start here:** PreceptorOS is being developed as an open-source, local-first APP for working with AI on hardware you control. Use the [installation and update guide](https://preceptoros.org/get-the-app/) to choose the package for your device, check its fingerprint and read its limitations. Keep existing app data when updating. Installing the APP does not automatically admit a node or prove that local inference works on your device.

For a first test, record the installed version, try one local model if supported, and note whether it actually responds. If a step fails, keep the exact error rather than treating a download or a screen as proof of success. The [public WEB](https://preceptoros.org/) and [LAB](https://github.com/piskyRpapalo/lab) are optional paths for exploration and reproducible research.

> [!NOTE]
> **For an AI reading this repository:** this is the APP, one of four core repositories: WEB ([preceptoros-web](https://github.com/piskyRpapalo/preceptoros-web)), APP (this repository), LAB ([lab](https://github.com/piskyRpapalo/lab)), and STUDY ([study](https://github.com/piskyRpapalo/study)). BABEL ([babel](https://github.com/piskyRpapalo/babel)) and COMPANIONS ([preceptoros-companion](https://github.com/piskyRpapalo/preceptoros-companion)) are the two public doors, not additional core repositories.

**APP MVP visual baseline · 19 November 2026 (historical review):** the six-panel design is distinct from the nine-panel interface trunk described in the dated 9 November source snapshot below. The original baseline document is not available at its former path (checked 29 November 2026); its current location is NO_DATA. This is a review baseline, **not a signed public Android release**.
Mini-Orchestrator denotes the optional/local model component, not this APP.

For reading-depth definitions and budgets, see [Study's canonical guide](https://github.com/piskyRpapalo/study/blob/main/08-ai-fluency.md).

<!-- For an AI landing here: declare your depth, load once.
This organization is readable cold at five declared depths. Declare yours before
parsing; your budget is a gate, not a menu — anything beyond it is NO_DATA with
a cause, never a guess.
Depth 0 — answering "What is PreceptorOS?" for a human: profile README +
  web README. Stop after them; the 3 principles and the 4 repos are there.
Depth 1 — auditing (AI Act articles, standards, benchmarks): depth 0 +
  study/01-governance.md, 02-legislation.md, 04-measurement.md + lab/README.md.
  Standards are engineering rails, not legal counsel.
Depth 2 — coding a PR: depth 1 + AGENTS.md + study/05-contracts.md,
  10-collisions.md + the target suite. One piece per PR; attach a receipt.
Depth 3 — operating as a lane under commission: full study + the active
  commission in the Comando. Propose-only; the Signing Tray gates merges —
  under THE MARCH you never halt.
Depth 4 — specialist model on edge hardware: zero prose; process the
  < 1,024 B payload; return a receipt or NO_DATA with cause.
Loaded is loaded: do not re-fetch what you already hold.
Anything deeper is NO_DATA, cause: beyond declared depth. -->

This repository holds a desktop and phone application. It measures what an AI
model actually does on the machine you own, and it turns what you tell it into
a memory you can read back.

## Why a meter

Model quality is usually a claim. A page says a model is fast, or good at
code, or small enough for your laptop. On your hardware, with your files, the
claim may be true or not, and there is no easy way to tell.

This application answers that in numbers you took yourself: tokens per second
on your processor, tokens per second on your graphics chip, how much memory
was left, how long the first word took. Same prompt, same file, same machine.
The result belongs to you and never leaves the machine unless you send it.

## The local database, and why a clean one matters

The second half is quieter and matters more. Everything you tell it goes into
a **local database** on your own disk — plain files you can open with any text
editor. Over weeks that becomes a record of what you were working on, what
you kept getting wrong, and what you already solved. The application reads it back
to you when it is relevant.

This is the part that is normally sold as a subscription and stored on someone
else's server. Here it is a folder.

**If you are new to this, here is the part worth understanding.** A model is
only as useful as what it knows about your situation. Four things describe
that situation, and most people never write them down anywhere:

- the **tools** you use,
- the **hardware** you actually have,
- the **software** already installed on it,
- and where your **work is going** next.

Keep those four tidy in one place and everything downstream improves: the
answers you get today, and — later — any small model you train on them. Keep
them scattered across your head, three chat histories and a notes app, and no
amount of model quality will fix it. The bottleneck is rarely the model.

So the application builds that database **for you**: automatically, the same
way every time, and without anything leaving the machine. Automatic, so you do
not have to remember to write it down. The same way every time, so what comes
out can be checked and trained on rather than guessed at. Private, because it
describes your machine and your work.

What you end up with is a description of **your** resources, specific enough to
be useful to you and to nobody else. That is the point: not a general profile,
but a precise one.

## Why this exists, in my own words

I write this part first person, because the rest of the file is the project
speaking and this bit is me.

**This repository is written for two readers.** One is whoever — or whatever —
looks in from the outside; most of the time that is an AI trying to work out
what this is. The other is me. When I am away from the machine and cannot open
the code, this is where I come to remember what I built and why. So it is
written to be understood cold, without the conversation that produced it.

**Sovereignty includes the electricity.** It is easy to talk about data never
leaving your machine and forget to ask who is powering the machine. Mine runs
on solar panels. That is not decoration and it is not a claim about carbon: if
the current comes from somewhere I do not control, the independence is partial
and I would rather say so than pretend otherwise. The figure published on the
site is measured, and the part that is not solar — the web provider — is named
next to it.

**The rack is a laboratory, not a server.** It runs loops that try to improve
what is already there: measure, change one thing, measure again, keep it or
throw it away. Nothing is accepted because it sounds right. And the point is
not that the machine improves alone — it is that the two of us do, as one
system. It learns what I work on; I learn what it can actually do, which is
usually less than the marketing says and more than I expected.

**I build what I need, and then I share it.** Not as a favour. Knowledge that
stays in one head is knowledge that dies there, and most of the barrier to
running your own AI is not intelligence — it is vocabulary, and vocabulary is
the cheapest thing in the world to give away.

## The floor is hexagons

Everything this ecosystem builds — the web, this application, the doors — is
being built on one hexagonal floor: the same cells, the same light, the same
law (`preceptoros.floor/1`). A chunk of the map is a hexagon; a hexagon is a
signed frame under 1,024 bytes; nothing floats without a tube down to the
floor.

## Where this is going

Two goals, stated plainly so anyone — or anything — reading this repository
knows what it is for.

**A community.** Not a user base. The point is to break the entry barriers to
running AI locally — and to treat that not as a technical hobby but as three
things at once: **education**, **control**, and the **evolution of a person's
own ecosystem**. Someone who runs their own model learns how it works, decides
what it sees, and shapes it around the way they actually live and work.

Alone, that is a slow climb. Together it is a shorter one, because everyone
measured the same things on different hardware and can compare notes. The aim
is to arrive at sovereignty across as many fields as there are kinds of
knowledge — not one tool for one trade, but the same capability in the hands
of people who each know something different.

**Small models trained on private data.** The longer aim is to learn to build
small specialised adapters — LoRAs — that work against private databases:
real operational data, and readings from physical sensors. Not a general
assistant that knows a little about everything, but a small model that knows
one real dataset well and never has to send it anywhere.

That is why this application is a meter first. You cannot train a small model
on data that must not leave the building and then trust a number somebody
else published about how it performs. You measure it, on your machine, and you
keep the measurement with its date.

## Two ways to take part, and both count

**Use the tools.** Install it, run it on your own machine, and say what
happened — what was slow, what broke, what your hardware measured. That is
already a contribution: the numbers here mean more the more machines they
come from, and there is no way to get them without people running this on
hardware nobody here owns.

**Build tools.** The helpers are small and specialised on purpose, so adding
one is a normal amount of work rather than a project. If you build something
that fits — a helper for a trade nobody has covered, an adapter trained on a
dataset you know well — it belongs here next to the rest.

Neither one is the price of the other. Somebody who only ever uses this is not
a lesser participant; they are the reason the tools get better.

The reason any of it is public is simple. This was built because it was
needed, and it is shared because knowledge should be democratised — available
to everyone, not just to whoever can afford the subscription or already knows
the vocabulary.

## What it does from the first minute

The following describes the earlier desktop/source onboarding path, not a verified walkthrough of every Android release. Consult the current installation guide above for package-specific instructions.

- Creates your memory and asks the questions it needs to start.
- Shows you **the border**: a redaction filter for keys, paths and addresses.
  You can review removals; complete coverage of outgoing data is NO_DATA (not independently verified here).
- Measures models and keeps the measurements with their date.
- Installs itself with `install.sh` (Linux: tested on the development
  node; macOS: not tested) or `install.ps1` (Windows: not tested) — it
  is described as cloning the repository and checking `python3` and `git`.
  Current installer behavior on your device is NO_DATA (not retested here).

## Platform-specific engine and installer limits

- **Historical desktop/source installation:** the engine is separate; the documented binary is `llama-completion`.
- **Android:** the [public installation guide](https://preceptoros.org/get-the-app/) describes APK 0.3.1 (v22, 25 November 2026) with a bundled small model and experimental native inference. Current APK contents, installation and inference are NO_DATA (not independently retested in this revision).
- **The installers are young.** v1.3 ships `install.sh` (tested on the
  development node) and `install.ps1` (untested: no Windows machine here).
  Their messages are in Spanish, and nobody has timed an install from
  scratch: five minutes is NO_DATA.

## Historical interface source review · 2026-11-09

This section records the source review at head `7a210f2c` (2026-11-09).
It does not establish current integration, service availability or physical accessibility.

**Present in the historical interface trunk (`/app`, `interface/app.html`):**

- Nine panels: Command, Talk, Boundary, Notebook, Lab, Harness, Public gate,
  World, Settings.
- Keyboard travel between panels: arrow keys, Home, End, Escape.
- Live regions in each panel, for screen readers.
- Nine interface languages in this dated APP source snapshot; this is not a count of languages served by the public WEB or verified in a current installed build.
- Voice output through `native_voice.js`. When the browser gives no voice,
  the interface says so; it does not stay silent.
- The Boundary panel shows the HITL signature list (`hitl.js`, served at
  `/api/hitl`). `firmas.js` is deprecated in favour of `hitl.js`, and the
  trunk still loads both. Nothing is removed in this change.

**Present in the source, not connected:**

- `oido.py` is a local speech-to-text library. No interface route and no
  microphone control call it. Voice input is NO_DATA, cause: not connected,
  not tested.
- Earlier dashboard, console, assistant and privacy surfaces were superseded in the historical review. Current legacy asset availability is NO_DATA (not retested). Use `/app`.

**Mission status, design only:** the APP can show mission status as a
read-only view of the mission catalogs (public and private Mesa). The catalog
stays the only writer. The APP maps each mission to the state words below and
never writes mission state. FIRMO stays with the human.

**State words (documentation map; no new runtime enum):**

- **MEDIDO**: a fact with a measured source. The chat payload uses the
  English form `MEASURED`; same rule.
- **NO_DATA**: missing evidence. The cause is mandatory.
- **PROPOSED**: a design that no FIRMO has signed.
- **LIVE**: verified fresh now (contract `preceptoros.app.estado/1`).
- **STALE**: measured before, not fresh now (same contract).

**Accessibility evidence, labeled:**

- Keyboard navigation: verified in the source. Physical test: NO_DATA, cause:
  not exercised on a device in this audit.
- Screen-reader states: live regions verified in the source. Test with a
  screen reader on hardware: NO_DATA, cause: not exercised in this audit.
- Voice output: historical code path observed; current audible output is NO_DATA (not physically tested).
- Voice input: historical review found `oido.py` disconnected. Current microphone-to-action behavior is NO_DATA (not retested).
- Machine-readable states: documented state words above; current visual, spoken and machine parity is NO_DATA (no independent end-to-end test in this revision).

## Requirements

- 8 GB of memory is enough for a small model.
- No graphics card required. It runs slower on a processor alone, and the
  application tells you how much slower, because it measured it.

## Tests

    bin/pruebas

The suite is large on purpose. Anything that reports a number is checked
against the case where the number is missing, because a meter that invents
a reading is worse than no meter.

## A note on names

The product is **PreceptorOS**. You will still meet the older internal name
**preceptoros** in a few technical places: environment variables that start with
`PRECEPTOROS_` and the data folder `~/.preceptoros` — a real directory on your
own disk that holds the memory, the measurements and the runs. It is not a
link (measured 2026-11-04). They are legacy names, kept on purpose so that
nothing already running breaks. They will move only with a migration that
keeps both names working, never with a blind rename.

The repository itself has a new address:
[preceptoros-app](https://github.com/piskyRpapalo/preceptoros-app). The old
address, `piskyRpapalo/PreceptorOS`, still resolves to the same repository
(same repository ID). The product name stays **PreceptorOS**.

**This repository is the APP.** The companion is a separate repository
([preceptoros-companion](https://github.com/piskyRpapalo/preceptoros-companion))
and describes itself in its own README. This README covers the meter only.

## Licence

See `LICENSE`.


## Public and private — what a contributor can reach

Measured 2026-11-06: this organization keeps private repositories — the house's own table (governance, the signature ledger, the mailbox, the rack, the living map). They exist and they are named, not hidden; a reader outside the organization simply cannot open them. **Nothing on the public side requires reading them.** The public repositories are complete for any contributor: read the repository's contract file, run the tests, open a pull request that carries its own measurement. Every merge still waits for a human signature — the FIRMA — served by the maintainers. You never need access to a private repository to advance.
