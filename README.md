# Access Control Crosswalk Explorer

A small, honest crosswalk for one domain: identity and access management. Pick an objective such as "Periodic access review" and see how NIST CSF 2.0, NIST SP 800-53 Rev 5, ISO/IEC 27001:2022 Annex A and SOC 2 line up, and **how far to trust each link**.

Live demo: `Live demo: https://darastayscurious.github.io/access-control-crosswalk/` (see "Publish" below).

> Prototype with hand-scoped data. Not audit advice. Every mapping carries a verification status, and the SOC 2 links are explicitly unverified.

## Why it exists

Most crosswalks give you a table and ask you to trust it. This one treats the *confidence in a mapping* as data:

| Status | Meaning |
|---|---|
| Published mapping (secondary copy) | Matches a NIST-published mapping as reproduced on a third-party site. Not yet checked against the NIST original file. |
| Sources disagree | Two copies of the NIST mapping differ. Resolve against the NIST original before relying on it. |
| Analyst-proposed | Proposed from the public description of each requirement. No published crosswalk was accessible. |

Cable style in the UI encodes the same status (solid, dashed with a warning mark, dotted), so color is never the only signal.

## Two-minute demo script

1. Open the page. Say: "I scoped this to access control so every mapping could be defended."
2. Stay on **Periodic access review**. Point at the four cables: two solid (published), two dotted (SOC 2, mine).
3. Click **AC-2**. Show the direct links and the sources behind each one.
4. Read the first bullet under "Where the frameworks differ": CSF 2.0 has no standalone access-review outcome. Review is one word inside PR.AA-05.
5. Switch to **Strong authentication**. Click the amber cable with the warning mark. Say: "Two copies of the NIST mapping disagree on IA-2 to A.8.5, so the tool flags it instead of picking a side."
6. Click **Download report (Markdown)** and show the report carries the sources, status labels and gaps with it.

## Design decisions

- **800-53 is the hub.** NIST publishes CSF to 800-53 and 800-53 to ISO mappings. Linking everything through the hub avoids inventing direct CSF to ISO links. Cross-framework relatedness shown in the detail panel is derived and labeled as such.
- **Licensed standards stay licensed.** ISO and AICPA material appears as IDs and short titles only. Summaries are my own words. `tools/validate.py` fails the build if verbatim outcome text appears for a licensed framework.
- **Small and checkable beats big.** 32 controls and 54 links in one domain. Out-of-scope mappings are listed in the data file instead of quietly dropped.
- **Evidence types are illustrations.** The evidence list shows how one record can serve several frameworks. It is not drawn from any standard, and the UI says so.

## Known limitations

- The NIST sites were not reachable from the build environment, so CSF and ISO mappings were read from secondary copies. Four links where copies disagree are flagged. See `VERIFY.md` for the exact checks to run.
- All 13 SOC 2 links are analyst-proposed until checked against the AICPA crosswalk (free account required).
- A mapping shows overlap. It does not show that meeting one requirement meets another, and published mappings are usually one-directional.
- 800-53 enhancements (for example IA-2(1) multi-factor) are not modeled separately.
- Gaps shown (for example no CSF 2.0 link for PS-4 and PS-5) reflect the sources consulted. Confirm before stating them as fact.

## Run it

```bash
python3 tools/validate.py                # integrity checks, regenerates docs/crosswalk-data.js
python3 tools/validate.py --check-800-53 # also compares 800-53 IDs and titles to the NIST OSCAL catalog (network)
open docs/index.html                     # works from the file system, no server needed
```

Browser smoke test (optional): `pip install playwright`, then `python3 tools/smoke_test.py`.

## Structure

```
data/crosswalk.json     source of truth: nodes, mappings, statuses, sources, objectives, evidence, gaps
tools/validate.py       integrity checks and build of docs/crosswalk-data.js
tools/smoke_test.py     browser test: cables drawn per objective, selection, search, exports
docs/                   the static site (GitHub Pages serves this folder)
VERIFY.md               how to move links from "secondary copy" to verified
```

## Publish

1. Create a GitHub repo and push this folder.
2. Settings, Pages, deploy from branch `main`, folder `/docs`.
3. Replace the demo URL at the top of this file.

## Add a mapping

Add an entry to `mappings` in `data/crosswalk.json` with a status and at least one source, then run `python3 tools/validate.py`. The validator rejects unknown nodes, duplicate links, analyst-proposed links without a rationale, and disagreements without a note.
