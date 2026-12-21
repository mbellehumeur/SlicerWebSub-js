#!/usr/bin/env python3
"""Build Imaging_examination_result_report.anomaly.opt from the rich v2 OPT.

Nests CLUSTER.imaging_exam.v1 in Structured imaging findings and
CLUSTER.imaging_exam_anomaly.v0 in that exam's Additional details slot.
"""
from __future__ import annotations

import re
import uuid
import xml.etree.ElementTree as ET
from pathlib import Path

HERE = Path(__file__).resolve().parent
SRC = HERE / "Imaging_examination_result_report.v2.opt"
OUT = HERE / "Imaging_examination_result_report.anomaly.opt"
TEMPLATE_ID = "Imaging examination result report rich anomaly"


def occ(upper: int | str = 1) -> str:
    if upper == "*":
        return """            <occurrences>
              <lower_included>true</lower_included>
              <lower_unbounded>false</lower_unbounded>
              <upper_unbounded>true</upper_unbounded>
              <lower>0</lower>
            </occurrences>"""
    return f"""            <occurrences>
              <lower_included>true</lower_included>
              <upper_included>true</upper_included>
              <lower_unbounded>false</lower_unbounded>
              <upper_unbounded>false</upper_unbounded>
              <lower>0</lower>
              <upper>{upper}</upper>
            </occurrences>"""


def element_xml(node_id: str, required: bool = False, occ_upper: int | str = 1) -> str:
    lower = 1 if required else 0
    if occ_upper == "*":
        occurrences = f"""            <occurrences>
              <lower_included>true</lower_included>
              <lower_unbounded>false</lower_unbounded>
              <upper_unbounded>true</upper_unbounded>
              <lower>{lower}</lower>
            </occurrences>"""
    else:
        occurrences = f"""            <occurrences>
              <lower_included>true</lower_included>
              <upper_included>true</upper_included>
              <lower_unbounded>false</lower_unbounded>
              <upper_unbounded>false</upper_unbounded>
              <lower>{lower}</lower>
              <upper>{occ_upper}</upper>
            </occurrences>"""
    existence_lower = 1 if required else 0
    return f"""          <children xsi:type="C_COMPLEX_OBJECT">
            <rm_type_name>ELEMENT</rm_type_name>
{occurrences}
            <node_id>{node_id}</node_id>
            <attributes xsi:type="C_SINGLE_ATTRIBUTE">
              <rm_attribute_name>value</rm_attribute_name>
              <existence>
                <lower_included>true</lower_included>
                <upper_included>true</upper_included>
                <lower_unbounded>false</lower_unbounded>
                <upper_unbounded>false</upper_unbounded>
                <lower>{existence_lower}</lower>
                <upper>1</upper>
              </existence>
              <children xsi:type="C_COMPLEX_OBJECT">
                <rm_type_name>DV_TEXT</rm_type_name>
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


def term(code: str, text: str, description: str) -> str:
    return f"""    <term_definitions code="{code}">
      <items id="description">{description}</items>
      <items id="text">{text}</items>
    </term_definitions>
"""


def anomaly_cluster_xml() -> str:
    terms = "".join(
        [
            term("at0000", "Imaging examination of an anomaly", "An incidental or ambiguous finding of an anomaly on radiological examination."),
            term("at0002", "Body site", "Identification of the area of the body under examination."),
            term("at0004", "Imaging findings", "Narrative description of the imaging findings observed during this examination."),
            term("at0035", "Label", "A label for the anomaly."),
            term("at0036", "Type", "The type of anomaly."),
            term("at0007", "Comment", "Additional narrative about the imaging findings of the anomaly."),
        ]
    )
    items = "".join(
        [
            element_xml("at0035"),  # Label
            element_xml("at0036"),  # Type
            element_xml("at0002"),  # Body site
            element_xml("at0004"),  # Imaging findings
            element_xml("at0007"),  # Comment
        ]
    )
    return f"""          <children xsi:type="C_ARCHETYPE_ROOT">
            <rm_type_name>CLUSTER</rm_type_name>
{occ("*")}
            <node_id>at0000</node_id>
            <attributes xsi:type="C_MULTIPLE_ATTRIBUTE">
              <rm_attribute_name>items</rm_attribute_name>
              <existence>
                <lower_included>true</lower_included>
                <upper_included>true</upper_included>
                <lower_unbounded>false</lower_unbounded>
                <upper_unbounded>false</upper_unbounded>
                <lower>1</lower>
                <upper>1</upper>
              </existence>
              <cardinality>
                <is_ordered>false</is_ordered>
                <is_unique>false</is_unique>
                <interval>
                  <lower_included>true</lower_included>
                  <lower_unbounded>false</lower_unbounded>
                  <upper_unbounded>true</upper_unbounded>
                  <lower>1</lower>
                </interval>
              </cardinality>
{items}            </attributes>
            <archetype_id>
              <value>openEHR-EHR-CLUSTER.imaging_exam_anomaly.v0</value>
            </archetype_id>
{terms}          </children>
"""


def imaging_exam_cluster_xml() -> str:
    terms = "".join(
        [
            term("at0000", "Imaging examination of a body structure", "Findings on radiological examination of a specified body structure or region."),
            term("at0001", "Body structure", "Identification of the body structure or region examined."),
            term("at0004", "Imaging findings", "Narrative description of the imaging findings observed during this examination."),
            term("at0005", "Additional details", "Additional structured details about imaging findings."),
        ]
    )
    items = "".join(
        [
            element_xml("at0001", required=True),  # Body structure
            element_xml("at0004"),  # Imaging findings
            anomaly_cluster_xml(),
        ]
    )
    return f"""                  <children xsi:type="C_ARCHETYPE_ROOT">
                    <rm_type_name>CLUSTER</rm_type_name>
{occ("*")}
                    <node_id>at0000</node_id>
                    <attributes xsi:type="C_MULTIPLE_ATTRIBUTE">
                      <rm_attribute_name>items</rm_attribute_name>
                      <existence>
                        <lower_included>true</lower_included>
                        <upper_included>true</upper_included>
                        <lower_unbounded>false</lower_unbounded>
                        <upper_unbounded>false</upper_unbounded>
                        <lower>1</lower>
                        <upper>1</upper>
                      </existence>
                      <cardinality>
                        <is_ordered>false</is_ordered>
                        <is_unique>false</is_unique>
                        <interval>
                          <lower_included>true</lower_included>
                          <lower_unbounded>false</lower_unbounded>
                          <upper_unbounded>true</upper_unbounded>
                          <lower>1</lower>
                        </interval>
                      </cardinality>
{items}                    </attributes>
                    <archetype_id>
                      <value>openEHR-EHR-CLUSTER.imaging_exam.v1</value>
                    </archetype_id>
{terms}                  </children>
"""


SLOT_TEXT = """                  <children xsi:type="ARCHETYPE_SLOT">
                    <rm_type_name>CLUSTER</rm_type_name>
                    <occurrences>
                      <lower_included>true</lower_included>
                      <lower_unbounded>false</lower_unbounded>
                      <upper_unbounded>true</upper_unbounded>
                      <lower>0</lower>
                    </occurrences>
                    <node_id>at0044</node_id>
                    <includes>
                      <expression xsi:type="EXPR_BINARY_OPERATOR">
                        <type>Boolean</type>
                        <operator>2007</operator>
                        <precedence_overridden>false</precedence_overridden>
                        <left_operand xsi:type="EXPR_LEAF">
                          <type>String</type>
                          <item xsi:type="xsd:string">archetype_id/value</item>
                          <reference_type>attribute</reference_type>
                        </left_operand>
                        <right_operand xsi:type="EXPR_LEAF">
                          <type>C_STRING</type>
                          <item xsi:type="C_STRING">
                            <pattern>openEHR-EHR-CLUSTER\\.imaging_exam(-[a-zA-Z0-9_]+)*\\.v1</pattern>
                          </item>
                          <reference_type>constraint</reference_type>
                        </right_operand>
                      </expression>
                    </includes>
                  </children>"""


def main() -> None:
    xml = SRC.read_text(encoding="utf-8")
    xml = xml.replace(
        "<value>Imaging examination result report rich</value>",
        f"<value>{TEMPLATE_ID}</value>",
    )
    xml = xml.replace(
        "<concept>Imaging examination result report rich</concept>",
        f"<concept>{TEMPLATE_ID}</concept>",
    )
    xml = re.sub(
        r"<uid>\s*<value>[^<]+</value>\s*</uid>",
        f"<uid>\n    <value>{uuid.uuid4()}</value>\n  </uid>",
        xml,
        count=1,
    )
    xml = xml.replace(
        "Rich imaging examination result report (EAY131 seed + Sync).",
        "Rich imaging examination result report with nested imaging_exam anomalies.",
    )
    xml = xml.replace(
        '<other_details id="sem_ver">2.0.0</other_details>',
        '<other_details id="sem_ver">2.1.0</other_details>',
    )
    if xml.count(SLOT_TEXT) != 1:
        raise SystemExit("structured imaging findings slot at0044 not found exactly once")
    xml = xml.replace(SLOT_TEXT, imaging_exam_cluster_xml().rstrip() + "\n", 1)
    OUT.write_text(xml, encoding="utf-8")
    ET.parse(OUT)
    print(f"Wrote {OUT} ({OUT.stat().st_size} bytes) template_id={TEMPLATE_ID!r}")


if __name__ == "__main__":
    main()
