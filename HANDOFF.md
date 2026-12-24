# Handoff: openEHR imaging report → HL7 EU Imaging Report FHIR facade

Context for continuing this work in a new Claude session (e.g. Cursor). Put this file, `Imaging_report_EU.oet` and `openEHR_EU_Imaging_crosswalk.xlsx` in the repo and ask Claude to read this file first.

## Goal
- Store and edit imaging (radiology) reports in **openEHR** (EHRbase is available and can receive templates).
- Expose them **read-only** through a **FHIR facade**.
- **Primary target:** HL7 Europe Imaging Report (`hl7.fhir.eu.imaging-r4`, 1.0.0-ballot, draft; published by HL7 Europe, supported by Xt-EHR / EHDS). Start in **R4**.
- **Secondary target:** IHE Imaging Diagnostic Report (IDR). Treat it as a compatibility view validated in CI.
- **Also served:** IHE Interactive Multimedia Report (IMR) 1.1.0 resources (DiagnosticReport, ServiceRequest, ImagingStudy, Imaging Study Endpoint, ImagingSelection, experimental Imaging Observation). Reports are written directly to openEHR, so the facade is read-only and does **not** take the IMR Report Repository (RAD-141 store) role.
- **Reporting session (later phase):** IHE Integrated Reporting Applications (IRA, FHIRcast 3, FHIR R5) between PACS viewer, worklist, AI tools and the reporting app. ImagingSelection and Observation content from the session is stored in openEHR at sign-off (FHIR → openEHR). The facade stays R4.

## Decisions made
1. **One template, one set of mappings, two views.** The EU report = DiagnosticReport + Composition (+ document Bundle). IDR = DiagnosticReport-centric REST view.
2. **Template designed backwards from the Xt-EHR imaging logical model** (the EU IG maps its profiles to it).
3. **Phases:** P1 minimal metadata (PDF in `presentedForm` + identifiers + study + status, DocumentReference wrapper) → P2 structured (Composition, sections, coded findings, signed document Bundle) → P3 complete (radiation dose, adverse events, communication).
4. **Signed document Bundle is frozen** per final/amended version: never regenerated on read. Live REST resources are derived on the fly.
5. **Images are referenced, not embedded:** Study Instance UID + DICOMweb / MADO URIs. `CLUSTER.media_file.v1` (DV_MULTIMEDIA) only for the report PDF and key images/screenshots.
6. **Mapping engine:** FHIRconnect v1.0.0 YAML mappings. `fhirconnect-ts` (TypeScript, Deno/browser, R4 only, very new, bot-authored repo `erik-sundvalls-bots/fhirconnect-ts`) for prototyping; compare with **openFHIR** (Java, more field use) for production. Check `SevKohler/FHIRconnect-mapping-lib` (has EEHRxF mappings) before writing new ones. EU-IG extensions need FHIRconnect *extension* mappings.
7. **Facade responsibilities:** stable resource IDs (composition UID + path), openEHR versions → `meta.versionId` / `_history`, search → AQL, narrative rendering, Patient via MPI/PDQm, ImagingStudy enrichment from PACS (QIDO-RS), `$document`, DocumentReference (MHD-style). Read-only CapabilityStatement. EHDS access layer = EU Health Data API (MHD, PDQm, IPA, SMART Backend Services).

## Template: `Imaging_report_EU2.oet` (template id "Imaging report EU 2")
Root `openEHR-EHR-COMPOSITION.report-result.v1` (Report ID at0002, Status at0005). Sections are `SECTION.adhoc.v1` renamed:

| Section | Content |
|---|---|
| History | OBSERVATION.body_weight.v2, OBSERVATION.height.v2, OBSERVATION.pregnancy_assertion.v0, EVALUATION.problem_diagnosis.v1 "Relevant condition", EVALUATION.gender.v1 |
| Examination | OBSERVATION.imaging_exam_result.v1 (slots: anatomical_location.v1 @at0006, imaging_exam.v1 @at0044, media_file.v1 "Rendered report" @at0045 (HTML required by IMR, PDF optional; one per format), organisation.v1 "Imaging service" @at0026, imaging_series.v0 @at0065, organisation.v1 "Requester" @at0027/at0030, organisation.v1 "Distribution list" @at0083, media_file.v1 "Key image" (embedded screenshots only) @Extension at0046, **CLUSTER.imaging_selection.v0 (local)** @Extension at0046) + ACTION.medication.v1 "Contrast administration" |
| Impression | EVALUATION.problem_diagnosis.v1 "Imaging diagnosis" |
| Recommendation | EVALUATION.recommendation.v2, INSTRUCTION.service_request.v1 "Follow-up request" |

The single imaging OBSERVATION feeds several EU Composition sections (study, order, procedure, comparison, findings, impression text); the FHIRconnect mappings split it.

Key `imaging_exam_result.v1` paths (verified against the openEHR CKM mirror on 2026-12-21):
- Data (`/data[at0001]/events[at0002]/data[at0003]/items[...]`): Study name at0004, Modality at0091, Target body site at0055, Study date at0070, Overall result status at0072, Status timestamp at0071, Clinical indication at0061, Imaging findings at0008, Comparison findings at0056, Overall impression at0021, Imaging diagnosis at0020, Recommendation at0059, Report representation (PDF, = presentedForm) at0045.
- Protocol (`/protocol[at0025]/items[...]`): Study instance identifier at0092, Report identifier at0104, Study end point at0098, Image details at0106, Technique at0087, Procedure at0088, Technique summary at0049, Procedure summary at0062, Structured technique/procedure slot at0041, Comparison study details at0093 (Study name at0094, Study identifier at0095, Study date at0096), Examination request details at0027 (**Receiver order identifier = accession number at0031**, Requester order identifier at0028, Requester at0030), Distribution list at0083, Extension at0046.

The `.oet` was written by hand and has **not** been imported into Archetype Designer yet.

## Local archetype: `openEHR-EHR-CLUSTER.imaging_selection.v0.adl` (FHIR ImagingSelection, R6 structure)
Draft (in_development), ADL 1.4, aligned with FHIR ImagingSelection as in the R6 ballot / CI build, and able to hold the R5 content used by IHE IRA (FHIRcast) and IHE IMR. Import it into Archetype Designer together with the CKM archetypes before importing the template. Only structurally checked (braces, all 60 at-codes defined, no duplicate nodes); not yet parsed by Archie / Archetype Designer.

One selection = at most one study + one series (as in FHIR). Status, subject and issued come from the composition.

| Node | FHIR ImagingSelection |
|---|---|
| at0001 Anchor identifier (local; target of narrative links), at0002 Label | id (composition uid + anchor) |
| at0065 Selection identifier (from PACS / viewer / AI; match IRA updates), at0066 Selection time | identifier, issued |
| at0003 Selection purpose (Key image / Finding evidence / Measurement / Comparison, or HL7 image reference type) | code |
| at0044 Category (DICOM CID 7010) | category |
| at0045 Modality (DICOM CID 33) | modality |
| at0008 Study instance UID, at0009 Series instance UID, at0046 Series number | studyUid, seriesUid, seriesNumber |
| at0027 Frame of reference UID | frameOfReferenceUid |
| at0056 Body site, at0057 Structured body site (slot: anatomical_location.v1) | bodySite |
| at0058 Focus (anchor of another selection) | focus |
| at0059 Source document (non-DICOM) | derivedFrom → DocumentReference (ImagingStudy derived from studyUid) |
| at0060 Performer › at0061 Function, at0062 Performer details (slot: organisation.v1 / device.v1) | performer.function / actor |
| at0010 Instance › at0011 SOP instance UID, at0047 Instance number, at0012 SOP class UID | instance.uid / number / sopClass |
| › at0013 Frame number, at0048 Referenced content item identifier (SR, R6), at0064 Content item observation UID (SR, R5/IRA `subset`), at0049 Segment number (SEG), at0050 Region of interest (RT structure set), at0051 Waveform channel — one kind per instance | instance.frameNumber / referencedContentItemIdentifier / segmentNumber / regionOfInterest / waveFormChannel |
| › at0052 Image region 2D › at0053 type (point, polyline, multipoint, interpolated (R5/IRA only → polyline in R6), circle, ellipse, unknown), at0055 coordinates (column row pairs) | instance.imageRegion2D |
| at0014 Image region 3D › at0015 type (point, multipoint, polyline, polygon, ellipse, ellipsoid, unknown), at0026 coordinates (x y z mm triplets) | imageRegion3D (requires frameOfReferenceUid; never with 2D) |
| at0038 Measurement › at0039 name, at0040 value, at0041 method | not in ImagingSelection → Observation value[x], derivedFrom ImagingSelection |
| at0042 Retrieve URI (WADO-RS) | endpoint |
| at0067 Source scene › at0068 Scene file (slot: media_file.v1, e.g. MRSON `application/json`), at0069 Scene URI, at0070 Scene node identifier (0..*), at0071 Scene format (e.g. 'mrson 0'), at0072 Scene content hash | not in ImagingSelection → extension or Provenance + DocumentReference for the scene file |

Facade rules to enforce (FHIR invariants): series UID needs study UID; modality, series number and instances need series UID; one subset kind per instance; coordinate counts multiple of 2 (2D) / 3 (3D).


**MRSON (3D scenes):** finished results go into the selection itself (markups → 3D regions + measurements, segmentations → DICOM SEG + segment numbers); the scene is provenance only. Convert MRSON's default RAS coordinates to DICOM LPS (negate x and y). Keep a rendered screenshot as a key image, since scene blobs live in an external content-addressed store.

**R5 / IRA ingestion rules (reporting app, FHIR → openEHR at sign-off):** R5 `instance.subset` strings go to frame number (image SOP classes), content item observation UID (SR), segment number (SEG) or region of interest (RT structure set) depending on the SOP class. IRA fixes `status = unknown`: not stored. Keep the IRA `identifier` in at0065.

## Local archetype: `openEHR-EHR-CLUSTER.report_reference.v0.adl` (associatedStudy → DiagnosticReport)
Draft, ADL 1.4, in the Extension slot (at0046) of imaging_exam_result.v1. Elements: at0001 Report identifier (0..*: report ID, composition UID, XDS uniqueId), at0002 Accession number, at0003 Study instance UID (0..*), at0004 Report name, at0005 Report date, at0006 Relationship (Comparison / Related), at0009 Report location (ehr:// URI or URL), at0010 Issuing organisation (slot: organisation.v1), at0011 Comment.

**associatedStudy (IRA / IMR) mapping:** → ImagingStudy from Comparison study details (at0093; accession not stored there → enrich from PACS by study UID); → DiagnosticReport from report_reference (same-CDR reports resolved via the ehr:// URI to the facade's DiagnosticReport id).

**Linking convention:** findings and impression text (Imaging findings at0008, Overall impression at0021, or imaging_exam findings) contain markdown links `[finding text](#anchor)`. The facade renders each as `<span class="imr-ref-ImagingSelection" id="ImagingSelection/{id}">finding text</span>` in `DiagnosticReport.text` and in the HTML `presentedForm`, and emits one ImagingSelection per anchor and one Observation per measurement. The editor must reject links without a matching anchor before commit.

## Lesion / anomaly findings (CKM naming inconsistency)
CKM refers to the radiological lesion concept under three names: published `imaging_exam.v1` slot at0005 expects `imaging_exam-lesion.v0` (no longer exists; only `imaging_exam-lesion-adnexal_mass.v0` remains), drafts liver/bladder and `exam_lesion.v0` refer to `imaging_exam-abnormality.v0`, and the existing archetype is `imaging_exam_anomaly.v0` (draft; its own slot expects `imaging_exam-anomaly`). Its ID matches neither `imaging_exam.v1` at0005 nor `imaging_exam_result.v1` at0044, so the template places it in the Extension slot (at0046), named "Lesion / anomaly". Its misuse text limits it to incidental or ambiguous findings: ask CKM editors whether it is meant as the general lesion archetype. Raised in the Discourse draft.

## Remaining gaps (all P3)
- Radiation dose: no published archetype → local CLUSTER in slot at0041 (CTDIvol, DLP, effective dose, DAP).
- Communication of critical results: local ACTION archetype + new "Communication" section.
- Adverse events during the exam.
- Check that `pregnancy_assertion.v0` matches the EU pregnancy status semantics.
Search other CKMs (e.g. HiGHmed/NUM) before writing local archetypes.

## Crosswalk
`openEHR_EU_Imaging_crosswalk.xlsx` (also live as a Claude Sheet): 54 EU rows plus 13 IHE IMR / IRA / MRSON rows (X01–X13) mapping Xt-EHR element → EU FHIR R4 target → openEHR source → status (Covered/Partial/Gap/Facade/Constant/n/a) → phase → notes → IHE IDR equivalent. Current count: 32 covered, 20 partial, 3 gaps, 8 facade, 2 constant, 2 n/a (67 rows).

## Next steps
1. Convert `.oet` → **OPT 1.4** in Archetype Designer (import CKM archetypes **and the local imaging_selection and report_reference archetypes**; import the .oet or rebuild it from the table above), export OPT.  
   Done: `packages/reporting/openehr/templates/Imaging_report_EU2.opt` (source `Imaging_report_EU2.oet`; regenerate with `python packages/reporting/openehr/templates/_build_opt_eu.py`). Previous OPT `Imaging_report_EU.opt` stays for existing compositions. Local ADLs live in `packages/reporting/openehr/archetypes/`.
2. Upload to EHRbase: `POST {EHRBASE}/ehrbase/rest/openehr/v1/definition/template/adl1.4` (Content-Type `application/xml`). A new `template_id` can be posted beside existing templates. Same-id OPT iteration still needs a wipe.  
   Demo Fly enables Admin wipe + overwrite; `packages/reporting/deploy/ehrbase/reset-db.sh -y` deletes all EHRs/templates then runs `seed-templates.sh` (includes Imaging report EU and Imaging report EU 2). Compositions are not seeded by reset.
3. **openEHR reporting app:** default template `Imaging report EU 2`; local drafts from the open study; sectioned editor; Sync creates/updates FLAT compositions. FLAT path fixture: `packages/reporting/openehr/eu-flat-example.json`. Sync writes `key_image` screenshots, `lesion_anomaly` clusters, and one `imaging_selection` per study+series (measurements, SEG SOP/segment, optional scene provenance). Diagnosis and recommendation write only to the Impression and Recommendation sections. Report references stay unfilled until prior-report data exists.  
   Done (with compact form + **Download FHIR Bundle** after Sync). Scene provenance writes `scene_uri` / scene-file URI; EHRbase FLAT rejects inline scene JSON in `DV_MULTIMEDIA` content. Gender (and other EVALUATION) writes include `last_updated`.
4. Fetch web template / AQL checks as needed while locking FLAT paths.  
   Done: `packages/reporting/deploy/ehrbase/verify-eu-flat.sh` (WT + FLAT example refresh + create including key image / lesion / selection + AQL + path asserts).
5. Write the FHIRconnect context mapping + P1 model mappings, generate DiagnosticReport (presentedForm, basedOn/accession, imagingStudy, conclusion) + DocumentReference, validate against `hl7.fhir.eu.imaging-r4`.  
   Done (P1): Fly facade `imaging-fhir` at `packages/reporting/deploy/fhir-facade/` — YAML contracts in `mappings/p1/`, TS mapper `mapEuFlatToP1.ts`, `Composition/{id}/$document` Bundle download. Structural `npm run validate`; optional `FHIR_VALIDATOR_JAR` for full EU IG. Next: P2 frozen signed Bundles, IMR ImagingSelection/Observation facade views, markdown `#anchor` rendering, IDR view.
