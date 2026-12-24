# Jin Ping Mei.rs — A Ming-Dynasty Novel as a Rust State Machine

[中文说明 README.md](README.md)

[![CI](https://github.com/WibCoder/rust-jinpingmei/actions/workflows/check.yml/badge.svg)](https://github.com/WibCoder/rust-jinpingmei/actions/workflows/check.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

A classical Chinese social novel (*Jin Ping Mei*, late-Ming dynasty, public domain) rewritten as a strongly typed Rust DSL and deterministic state machine — inspired by [rust-potter](https://rust-potter.monouma.com/) ("Harry Potter rewritten in Rust").

**Live demos (GitHub Pages, no installation needed):**

- [State & Source Explorer (IDE-style)](https://wibcoder.github.io/rust-jinpingmei/)
- [Paper Reader & Rehearsal Lab](https://wibcoder.github.io/rust-jinpingmei/jinpingmei.html)

![State snapshot and rehearsal](screenshots/viewer-state.png)

## The idea

Instead of wrapping prose in a webpage, the story itself is expressed as **1,485 Chinese-named Rust instructions** across 100 chapters (grouped into 10 volumes of 10 chapters, 400 scenes). Each chapter is real Rust source code using typed enums and macros:

```rust
回!(5, "捉奸情郓哥定计 饮鸩药武大遭殃", "郓哥定计捉奸，武大饮鸩归天",
    幕!("武大家病榻前", [
        使银("抓药延医", 12),
        起因("武大命案雪冤"),
        害命(西门庆, 武大, 毒死),
    ],
        "武大在家躺了四五日……",
        "西门庆从自家生药铺里取出砒霜……"),
)
```

`cargo run --release` compiles this and literally replays every instruction through `State::act`. Any illegal transition — resurrecting a dead character, marrying into an occupied household slot, spending silver the treasury does not have, closing an unopened plot thread, or summoning a ghost against someone not on its death-debt ledger — stops replay with an exact chapter, scene, step and reason.

## Counterfactual rehearsal ("试演")

Just like rust-potter, you can take any instruction and ask: **what if I delete this step, or change one parameter here?** `Journey::rehearse` clones the state right before that step, applies the edit, and replays all remaining instructions of the book plus the end-of-book `finish()` audit:

- `Rejected` — rejected on the spot (state untouched, transactional apply)
- `Conflict` — passes locally, breaks a specific later instruction (click to jump straight to that conflicting line of Rust source!)
- `Unfinished` — all instructions run, but fails the final `finish()` destiny checks (e.g. Ximen Qing never died, plot threads left open, or Xiaoge never ordained)
- `Consistent` — replay and `finish()` both succeed

Example: delete `害命(西门庆, 武大, 毒死)` in chapter 5. Nothing fails at chapter 5 — but when replay reaches `托梦(武大, ...)` (Wu's ghost appearing in a dream) in chapter 12, it fails because Wu is still alive.

## What makes it fun to explore

- **14-field `State` struct view**: renders like `src/state.rs` source with `Δ` highlights on fields changed since the previous chapter, and clickable field detail panels (72-character statuses, six-wife household slots 1–6, treasury silver & shops, official rank & patrons, karma ledger, ghost death-debt book, the "金·瓶·梅" three-fate slips — Jin/Ping/Mei named after the three women — dream ledger, and heir ordination flag).
- **Code explorer**: real Rust source files with syntax highlighting, per-line `▶` rehearsal buttons, prose folding (`折叠正文`), line jump, and global search.
- **Rules tab**: shows the actual Rust source of `Status::permits`, silver/slot/patron checks, `finish()` and `rehearse`, with book-wide occurrence lists.
- **Reader with Rust side-by-side**: paper / dusk / night themes, serif/kai/sans fonts, live "命数簿" (destiny & thread ledger computed up to your current reading position), full-text search, and a rehearsal lab with **both preset counterfactuals and a custom instruction builder** (form builder or raw Chinese DSL expression).

## Pure `std` Rust + verified JS mirror

The Rust crate has **zero external crate dependencies** (pure standard library). Exported HTML files are single-file, offline-capable (`file://` double-click works), and require no server or network.

Inside the reader's browser lab, live custom edits run on a small JavaScript mirror of the state machine (`web/js-engine.js`) so offline `file://` pages can rehearse *arbitrary* user-written instructions instantly. That JS mirror is verified byte-for-byte against Rust (`tests/verify-js-engine.mjs`):

- all 100 chapter-end full `State` snapshots (all 14 fields), and
- all **2,970** precomputed rehearsal outcomes (`result`, `followed` steps, `stop` coordinate, `why` reason, before/after state headlines)

match the Rust binary 100%.

## Build & verify locally

Requirements: Rust (edition 2021, MSVC or GNU), plus Python 3.10+ / Node 18+ (stdlib only) for test scripts.

```bash
# Full replay + finish() + precompute 2,970 rehearsals + export HTML to site/ and docs/
cargo run --release --bin jpm-export

# Targeted engine tests and compile-fail type-safety doc tests
cargo test --release --test engine
cargo test --doc

# Cross-language parity check (JS engine vs Rust ground truth)
node tests/verify-js-engine.mjs

# Optional chapter format lint
python scripts/check_book.py
```

Then open `site/index.html` or `site/jinpingmei.html` in any modern browser.

## Content notes

- Chapter titles follow the public-domain 100-chapter Chongzhen edition; the prose is our own condensed, non-explicit vernacular retelling written for the state-machine model (about 60–120 Chinese characters per paragraph). Explicit sexual content from the original is deliberately summarized, never depicted.
- The model abstracts complex social relationships into checkable rules (e.g. chapter 79's death from aphrodisiac excess is encoded as `索命(武大, 西门庆, 暴亡)` to bind the murder debt opened in chapter 5 to the final reckoning).
- Volumes were drafted with AI assistance in parallel under a strict milestone contract, then validated end-to-end by the Rust state machine.

## Acknowledgements & license

- Inspired by [rust-potter](https://rust-potter.monouma.com/) for the concept and UI ergonomics. Independently implemented; no rust-potter code is used.
- Original novel and Chongzhen chapter titles are public domain (author died centuries ago).
- Code and rewritten text in this repository are released under the [MIT License](LICENSE).
