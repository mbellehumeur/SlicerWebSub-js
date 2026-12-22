---
layout: pw46-project

permalink: /:path/

project_title: openEHR data source for the Slicer WebSub worklist and template-driven report editor
category: Infrastructure

key_investigators:

- name: Jarkko TODO
  affiliation: TODO

- name: TODO
  affiliation: TODO

---

# Project Description

<!-- Add a short paragraph describing the project. -->

In Europe, imaging reports are sometimes hosted in an **openEHR** clinical data repository. This project connects openEHR as a worklist data source in that WebSub worklist example. Each openEHR entry opens in a template-driven report editor that reads and writes an openEHR composition. 


## Objective

<!-- Describe here WHAT you would like to achieve (what you will have as end result). -->

1. **Worklist source.** Extend the Slicer WebSub worklist example so it can query an openEHR server (AQL over imaging-report compositions). 
2. **Report editor.** Open each entry in a template-driven editor that reads and writes compositions based on the *Imaging examination result* archetype (web-template JSON forms).
3. **Images from reports.** From the editor or worklist, open the referenced study in OHIF using the study reference stored in the *Imaging examination result*  composition.

## Approach and Plan

<!-- Describe here HOW you would like to achieve the objectives stated above. -->

1. **Reference stack, ready before the week:**
   - Slicer WebSub worklist example (`packages/worklist`) and reporting UI (`packages/reporting`).
   - OHIF as the image viewer launched from the worklist / report.
   - static-DICOMweb, holding the images.
   - EHRbase as the openEHR server — hosted on Fly.io: https://imaging-openehr.fly.dev/ehrbase
   - Seed data: a few test patients with DICOMweb studies and openEHR compositions describing the same exams.
2. **Worklist ↔ openEHR integration.** Prefer browser calls to openEHR REST and AQL.
3. **WebSub worklist / reporting work:**
   - Add an openEHR data source to the WebSub worklist that calls to openEHR REST and AQL..
   - Extend the reporting panel so openEHR entries render forms from the template's web-template JSON and save compositions back to EHRbase.
4. **During the week:**

   - Demonstrate the round trip: find the patient in the WebSub worklist, open the composition, open the images in OHIF, write a new report, and see it in the list again.

## Progress and Next Steps

<!-- Update this section as you make progress, describing of what you have ACTUALLY DONE.
     If there are specific steps that you could not complete then you can describe them here, too. -->

1. EHRbase reference deployment on Fly.io: https://imaging-openehr.fly.dev/ehrbase (see `packages/reporting/deploy/ehrbase/`).
2. Reporting client prototypes for openEHR composition load/sync (`packages/reporting/openehr.ts`).
3. Next steps:
   - Agree on the openEHR imaging template and seed compositions for demo patients.
   - Wire WebSub worklist AQL query + composition editor panel.


# Illustrations

<!-- Add pictures and links to videos that demonstrate what has been accomplished. -->

```mermaid
flowchart LR
  WL[Slicer WebSub worklist] -->|REST + AQL| EHR[(EHRbase openEHR)]
  WL --> OE[Template-driven editor\ncomposition]
  OE -->|study ref in composition| V[OHIF viewer]
  V -->|WADO-RS| PACS[(static-DICOMweb)]
```

_Screenshots of the WebSub worklist and openEHR editor will be added during the week._

# Background and References

<!-- If you developed any software, include link to the source code repository.
     If possible, also add links to sample data, and to any relevant publications. -->

- Slicer WebSub worklist: `packages/worklist`
- Slicer WebSub reporting: `packages/reporting`
- OHIF Viewer: https://github.com/OHIF/Viewers
- openEHR: https://www.openehr.org
- EHRbase: https://ehrbase.org
- Fly.io EHRbase demo: https://imaging-openehr.fly.dev/ehrbase
- Deploy notes: `packages/reporting/deploy/ehrbase/README.md`
- static-DICOMweb: https://github.com/ImagingDataCommons/static-dicomweb
- Sister project (XDS-I.b): [XDS-Ib-OHIF-project.md](./XDS-Ib-OHIF-project.md)
