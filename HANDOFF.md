# Handoff: openEHR imaging report → HL7 EU Imaging Report FHIR facade

Context for continuing this work in a new Claude session (e.g. Cursor). Put this file, `Imaging_report_EU.oet` and `openEHR_EU_Imaging_crosswalk.xlsx` in the repo and ask Claude to read this file first.

## Goal
- Store and edit imaging (radiology) reports in **openEHR** (EHRbase is available and can receive templates).
- Expose them **read-only** through a **FHIR facade**.
- **Primary target:** HL7 Europe Imaging Report (`hl7.fhir.eu.imaging-r4`, 1.0.0-ballot, draft; published by HL7 Europe, supported by Xt-EHR / EHDS). Start in **R4**.
- **Secondary target:** IHE Imaging Diagnostic Report (IDR). Treat it as a compatibility view validated in CI.

## Decisions made
1. **One template, one set of mappings, two views.** The EU report = DiagnosticReport + Composition (+ document Bundle). IDR = DiagnosticReport-centric REST view.
2. **Template designed backwards from the Xt-EHR imaging logical model** (the EU IG maps its profiles to it).
3. **Phases:** P1 minimal metadata (PDF in `presentedForm` + identifiers + study + status, DocumentReference wrapper) → P2 structured (Composition, sections, coded findings, signed document Bundle) → P3 complete (radiation dose, adverse events, communication).
4. **Signed document Bundle is frozen** per final/amended version: never regenerated on read. Live REST resources are derived on the fly.
5. **Images are referenced, not embedded:** Study Instance UID + DICOMweb / MADO URIs. `CLUSTER.media_file.v1` (DV_MULTIMEDIA) only for the report PDF and key images/screenshots.
6. **Mapping engine:** FHIRconnect v1.0.0 YAML mappings. `fhirconnect-ts` (TypeScript, Deno/browser, R4 only, very new, bot-authored repo `erik-sundvalls-bots/fhirconnect-ts`) for prototyping; compare with **openFHIR** (Java, more field use) for production. Check `SevKohler/FHIRconnect-mapping-lib` (has EEHRxF mappings) before writing new ones. EU-IG extensions need FHIRconnect *extension* mappings.
7. **Facade responsibilities:** stable resource IDs (composition UID + path), openEHR versions → `meta.versionId` / `_history`, search → AQL, narrative rendering, Patient via MPI/PDQm, ImagingStudy enrichment from PACS (QIDO-RS), `$document`, DocumentReference (MHD-style). Read-only CapabilityStatement. EHDS access layer = EU Health Data API (MHD, PDQm, IPA, SMART Backend Services).

## Template: `Imaging_report_EU.oet` (template id "Imaging report EU")
Root `openEHR-EHR-COMPOSITION.report-result.v1` (Report ID at0002, Status at0005). Sections are `SECTION.adhoc.v1` renamed:

| Section | Content |
|---|---|
| History | OBSERVATION.body_weight.v2, OBSERVATION.height.v2, OBSERVATION.pregnancy_assertion.v0, EVALUATION.problem_diagnosis.v1 "Relevant condition", EVALUATION.gender.v1 |
| Examination | OBSERVATION.imaging_exam_result.v1 (slots: anatomical_location.v1 @at0006, imaging_exam.v1 @at0044, media_file.v1 "Report PDF" @at0045, organisation.v1 "Imaging service" @at0026, imaging_series.v0 @at0065, organisation.v1 "Requester" @at0027/at0030, organisation.v1 "Distribution list" @at0083, media_file.v1 "Key image" @Extension at0046) + ACTION.medication.v1 "Contrast administration" |
| Impression | EVALUATION.problem_diagnosis.v1 "Imaging diagnosis" |
| Recommendation | EVALUATION.recommendation.v2, INSTRUCTION.service_request.v1 "Follow-up request" |

The single imaging OBSERVATION feeds several EU Composition sections (study, order, procedure, comparison, findings, impression text); the FHIRconnect mappings split it.

Key `imaging_exam_result.v1` paths (verified against the openEHR CKM mirror on 2026-12-21):
- Data (`/data[at0001]/events[at0002]/data[at0003]/items[...]`): Study name at0004, Modality at0091, Target body site at0055, Study date at0070, Overall result status at0072, Status timestamp at0071, Clinical indication at0061, Imaging findings at0008, Comparison findings at0056, Overall impression at0021, Imaging diagnosis at0020, Recommendation at0059, Report representation (PDF, = presentedForm) at0045.
- Protocol (`/protocol[at0025]/items[...]`): Study instance identifier at0092, Report identifier at0104, Study end point at0098, Image details at0106, Technique at0087, Procedure at0088, Technique summary at0049, Procedure summary at0062, Structured technique/procedure slot at0041, Comparison study details at0093 (Study name at0094, Study identifier at0095, Study date at0096), Examination request details at0027 (**Receiver order identifier = accession number at0031**, Requester order identifier at0028, Requester at0030), Distribution list at0083, Extension at0046.

The `.oet` was written by hand and has **not** been imported into Archetype Designer yet.

## Remaining gaps (all P3)
- Radiation dose: no published archetype → local CLUSTER in slot at0041 (CTDIvol, DLP, effective dose, DAP).
- Communication of critical results: local ACTION archetype + new "Communication" section.
- Adverse events during the exam.
- Check that `pregnancy_assertion.v0` matches the EU pregnancy status semantics.
Search other CKMs (e.g. HiGHmed/NUM) before writing local archetypes.

## Crosswalk
`openEHR_EU_Imaging_crosswalk.xlsx` (also live as a Claude Sheet): 54 rows mapping Xt-EHR element → EU FHIR R4 target → openEHR source → status (Covered/Partial/Gap/Facade/Constant/n/a) → phase → notes → IHE IDR equivalent. Current count: 22 covered, 19 partial, 3 gaps, 6 facade, 2 constant, 2 n/a.

## Next steps
1. Convert `.oet` → **OPT 1.4** in Archetype Designer (import CKM archetypes; import the .oet or rebuild it from the table above), export OPT.  
   Done: `packages/reporting/openehr/templates/Imaging_report_EU.opt` (source `Imaging_report_EU.oet`; regenerate with `python packages/reporting/openehr/templates/_build_opt_eu.py`).
2. Upload to EHRbase: `POST {EHRBASE}/ehrbase/rest/openehr/v1/definition/template/adl1.4` (Content-Type `application/xml`). Use a test instance or allow template overwrite while iterating.  
   Done: demo Fly enables Admin wipe + overwrite; `packages/reporting/deploy/ehrbase/reset-db.sh -y` deletes all EHRs/templates then runs `seed-templates.sh` (includes Imaging report EU). Compositions are not seeded by reset (`seed-composition.sh` remains optional for smoke tests).
3. **openEHR reporting app:** default template `Imaging report EU`; local drafts from the open study; sectioned editor (History / Examination / Impression / Recommendation); Sync creates/updates FLAT compositions in EHRbase. FLAT path fixture: `packages/reporting/openehr/eu-flat-example.json`. Implements “store and edit” for the EU template.  
   Done (with compact form + **Download FHIR Bundle** after Sync).
4. Fetch web template / AQL checks as needed while locking FLAT paths.  
   Done: `packages/reporting/deploy/ehrbase/verify-eu-flat.sh` (WT + FLAT example refresh + create + AQL + path asserts).
5. Write the FHIRconnect context mapping + P1 model mappings, generate DiagnosticReport (presentedForm, basedOn/accession, imagingStudy, conclusion) + DocumentReference, validate against `hl7.fhir.eu.imaging-r4`.  
   Done (P1): Fly facade `imaging-fhir` at `packages/reporting/deploy/fhir-facade/` — YAML contracts in `mappings/p1/`, TS mapper `mapEuFlatToP1.ts`, `Composition/{id}/$document` Bundle download. Structural `npm run validate`; optional `FHIR_VALIDATOR_JAR` for full EU IG. Next: P2 frozen signed Bundles, richer section mapping, IDR view.
