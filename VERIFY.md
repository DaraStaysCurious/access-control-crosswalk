# Verification checklist

The dataset is only as strong as its sources. This list turns "secondary copy" and "analyst-proposed" links into verified ones. Do it once, then change the `status` values in `data/crosswalk.json` and re-run `python3 tools/validate.py`.

When a link is verified against the original, change its status to `published-official` (add that status to `statuses` with a short meaning) and record the file name and download date in the source entry.

## 1. NIST CSF 2.0 to 800-53 links (M001 to M021)

- Get: the CSF 2.0 Informative References for SP 800-53 Rev 5, from the NIST CSF 2.0 resources page.
- Check: every PR.AA-01 to PR.AA-05 row against `csf2-nist80053` mappings in the data file.
- Resolve the three disagreements: M008 (IA-4 to PR.AA-02), M009 (IA-5 to PR.AA-02), M016 (IA-5 to PR.AA-04). Different copies list different versions of the reference, so also record which 800-53 revision the file uses (5.1.1 or 5.2.0).

## 2. 800-53 to ISO 27001 links (M101 to M120)

- Get: NIST's mapping of SP 800-53 Rev 5 to ISO/IEC 27001:2022, from the NIST SP 800-53 resources page.
- Check: every AC, IA and PS row against the data file.
- Resolve M111 (IA-2 to A.8.5): cross-check copies list it, the primary copy does not.
- Note which links carry the file's partial-coverage marker (an asterisk in the NIST file). The dataset does not capture partial versus full coverage yet. That is a good next field.

## 3. SOC 2 links (M201 to M213)

- Get: "Mapping: 2017 Trust Services Criteria to NIST 800-53" from the AICPA site (free account).
- Check: CC6.1, CC6.2 and CC6.3 rows against the data file. Keep or drop each analyst-proposed link and fix the rationale to match.
- Also open the AICPA CSF mapping to confirm no direct CSF link needs adding.

## 4. Gaps (G1 to G3)

Confirm each gap against the files above before saying it in an interview. G1 (no CSF 2.0 link for PS-4 and PS-5) and G2 (no ISO link for IA-3 and IA-13) come from absence in secondary copies.

## 5. Automatic check already available

`python3 tools/validate.py --check-800-53` compares every 800-53 ID and title with the NIST OSCAL catalog. It passed on 2026-11-05.
