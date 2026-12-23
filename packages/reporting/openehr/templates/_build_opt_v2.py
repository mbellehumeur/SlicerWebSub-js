#!/usr/bin/env python3
"""Build Imaging_examination_result_report.v2.opt from the known-good v1 OPT.

EHRbase on Fly rejects:
  - C_ARCHETYPE_ROOT / slot→CLUSTER replacements for nested CKM clusters
  - New at9xxx term codes not in OBSERVATION.imaging_exam_result
  - Inserting ELEMENTs immediately before the anatomical_location slot

So this builder constrains existing observation ELEMENTs only, and inserts
event extras after the Comment element (at0003). CKM cluster ADLs remain in
../archetypes/ as the clinical model; FLAT uses technique_summary /
procedure_summary / recommendation JSON for series, idc_ref, and media_file.
"""
from __future__ import annotations

import re
import uuid
import xml.etree.ElementTree as ET
from pathlib import Path

HERE = Path(__file__).resolve().parent
SRC = HERE / "Imaging_examination_result_report.opt"
OUT = HERE / "Imaging_examination_result_report.v2.opt"
TEMPLATE_ID = "Imaging examination result report rich"


def element_xml(node_id: str, rm_value: str = "DV_TEXT", occ_upper: int | str = 1) -> str:
    if occ_upper == "*":
        occ = """            <occurrences>
              <lower_included>true</lower_included>
              <lower_unbounded>false</lower_unbounded>
              <upper_unbounded>true</upper_unbounded>
              <lower>0</lower>
            </occurrences>"""
    else:
        occ = f"""            <occurrences>
              <lower_included>true</lower_included>
              <upper_included>true</upper_included>
              <lower_unbounded>false</lower_unbounded>
              <upper_unbounded>false</upper_unbounded>
              <lower>0</lower>
              <upper>{occ_upper}</upper>
            </occurrences>"""
    return f"""          <children xsi:type="C_COMPLEX_OBJECT">
            <rm_type_name>ELEMENT</rm_type_name>
{occ}
            <node_id>{node_id}</node_id>
            <attributes xsi:type="C_SINGLE_ATTRIBUTE">
              <rm_attribute_name>value</rm_attribute_name>
              <existence>
                <lower_included>true</lower_included>
                <upper_included>true</upper_included>
                <lower_unbounded>false</lower_unbounded>
                <upper_unbounded>false</upper_unbounded>
                <lower>0</lower>
                <upper>1</upper>
              </existence>
              <children xsi:type="C_COMPLEX_OBJECT">
                <rm_type_name>{rm_value}</rm_type_name>
                <occurrences>
                  <lower_included>true</lower_included>
                  <upper_included>true</upper_included>
                  <lower_unbounded>false</lower_unbounded>
                  <upper_unbounded>false</upper_unbounded>
                  <lower>1</lower>
                  <upper>1</upper>
                </occurrences>
                <node_id />
              </children>
            </attributes>
          </children>
"""


def main() -> None:
    xml = SRC.read_text(encoding="utf-8")

    xml = xml.replace(
        "<value>Imaging examination result report</value>",
        f"<value>{TEMPLATE_ID}</value>",
    )
    xml = xml.replace(
        "<concept>Imaging examination result report</concept>",
        f"<concept>{TEMPLATE_ID}</concept>",
    )
    xml = re.sub(
        r"<uid>\s*<value>[^<]+</value>\s*</uid>",
        f"<uid>\n    <value>{uuid.uuid4()}</value>\n  </uid>",
        xml,
        count=1,
    )
    xml = xml.replace(
        "Demo imaging examination result report for openEHR reporting / EHRbase.",
        "Rich imaging examination result report (EAY131 seed + Sync).",
    )
    xml = xml.replace(
        '<other_details id="sem_ver">1.1.0</other_details>',
        '<other_details id="sem_ver">2.0.0</other_details>',
    )

    # Protocol: Study UID/WADO/S3 + carriers for series / idc_ref JSON
    protocol_elems = "".join(
        [
            element_xml("at0092"),  # Study instance identifier
            element_xml("at0105"),  # Study description
            element_xml("at0098", "DV_URI"),  # Study end point (WADO root)
            element_xml("at0106", "DV_URI", "*"),  # Image details (IDC S3)
            element_xml("at0087", "DV_TEXT", "*"),  # Technique → series lines
            element_xml("at0049"),  # Technique summary → series JSON
            element_xml("at0088", "DV_TEXT", "*"),  # Procedure → series UIDs
            element_xml("at0062"),  # Procedure summary → idc_ref JSON
            element_xml("at0104"),  # Report identifier
        ]
    )
    idx = xml.find("<node_id>at0025</node_id>")
    slot_start = xml.find('<children xsi:type="ARCHETYPE_SLOT">', idx)
    if slot_start < 0:
        raise SystemExit("protocol slot not found")
    xml = xml[:slot_start] + protocol_elems + xml[slot_start:]

    # Event extras AFTER Comment — before-anat insert causes EHRbase 500
    event_extras = "".join(
        [
            element_xml("at0091", "DV_TEXT", "*"),  # Modality
            element_xml("at0055"),  # Target body site
            element_xml("at0061"),  # Clinical indication
            element_xml("at0070", "DV_DATE_TIME"),  # Study date
            element_xml("at0014"),  # Clinical summary (anatomy / structured)
            element_xml("at0059", "DV_TEXT", "*"),  # Recommendation → media JSON
            element_xml("at0020", "DV_TEXT", "*"),  # Imaging diagnosis
        ]
    )
    m = re.search(
        r"(?s)<node_id>at0003</node_id>.*?</children>\s*"
        r'(?=<children xsi:type="ARCHETYPE_SLOT">)',
        xml,
    )
    if not m:
        raise SystemExit("comment element insert point not found")
    xml = xml[: m.end()] + event_extras + xml[m.end() :]

    OUT.write_text(xml, encoding="utf-8")
    ET.parse(OUT)
    print(f"Wrote {OUT} ({OUT.stat().st_size} bytes) template_id={TEMPLATE_ID!r}")


if __name__ == "__main__":
    main()
