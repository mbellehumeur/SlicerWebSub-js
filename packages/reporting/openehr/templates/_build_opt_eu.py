#!/usr/bin/env python3
"""Compile Imaging_report_EU.oet + CKM ADL 1.4 archetypes into OPT 1.4.

Archetype Designer is the preferred compiler, but the hosted tool requires an
interactive login. This builder flattens the same source artefacts: parse each
ADL, fill OET slot/content uses, and emit an OPT 1.4 XML operational template.
"""
from __future__ import annotations

import copy
import re
import uuid
import xml.etree.ElementTree as ET
from pathlib import Path

from pyehr.core.its.adl14 import decode_adl14

HERE = Path(__file__).resolve().parent
ARCH_DIR = HERE.parent / "archetypes"
OET = HERE / "Imaging_report_EU.oet"
OUT = HERE / "Imaging_report_EU.opt"
TEMPLATE_ID = "Imaging report EU"
OET_NS = {"t": "openEHR/v1/Template"}
XSI_TYPE = "xsi:type"
PATH_STEP = re.compile(r"/([A-Za-z_]+)(?:\[([^\]]+)\])?")

ARCHETYPE_FILES = {
    "openEHR-EHR-COMPOSITION.report.v1": "openEHR-EHR-COMPOSITION.report.v1.adl",
    "openEHR-EHR-COMPOSITION.report-result.v1": "openEHR-EHR-COMPOSITION.report-result.v1.adl",
    "openEHR-EHR-SECTION.adhoc.v1": "openEHR-EHR-SECTION.adhoc.v1.adl",
    "openEHR-EHR-OBSERVATION.body_weight.v2": "openEHR-EHR-OBSERVATION.body_weight.v2.adl",
    "openEHR-EHR-OBSERVATION.height.v2": "openEHR-EHR-OBSERVATION.height.v2.adl",
    "openEHR-EHR-OBSERVATION.pregnancy_assertion.v0": "openEHR-EHR-OBSERVATION.pregnancy_assertion.v0.adl",
    "openEHR-EHR-OBSERVATION.imaging_exam_result.v1": "openEHR-EHR-OBSERVATION.imaging_exam_result.v1.adl",
    "openEHR-EHR-EVALUATION.problem_diagnosis.v1": "openEHR-EHR-EVALUATION.problem_diagnosis.v1.adl",
    "openEHR-EHR-EVALUATION.gender.v1": "openEHR-EHR-EVALUATION.gender.v1.adl",
    "openEHR-EHR-EVALUATION.recommendation.v2": "openEHR-EHR-EVALUATION.recommendation.v2.adl",
    "openEHR-EHR-CLUSTER.anatomical_location.v1": "openEHR-EHR-CLUSTER.anatomical_location.v1.adl",
    "openEHR-EHR-CLUSTER.imaging_exam.v1": "openEHR-EHR-CLUSTER.imaging_exam.v1.adl",
    "openEHR-EHR-CLUSTER.media_file.v1": "openEHR-EHR-CLUSTER.media_file.v1.adl",
    "openEHR-EHR-CLUSTER.organisation.v1": "openEHR-EHR-CLUSTER.organisation.v1.adl",
    "openEHR-EHR-CLUSTER.imaging_series.v0": "openEHR-EHR-CLUSTER.imaging_series.v0.adl",
    "openEHR-EHR-CLUSTER.imaging_selection.v0": "openEHR-EHR-CLUSTER.imaging_selection.v0.adl",
    "openEHR-EHR-CLUSTER.imaging_exam_anomaly.v0": "openEHR-EHR-CLUSTER.imaging_exam_anomaly.v0.adl",
    "openEHR-EHR-CLUSTER.report_reference.v0": "openEHR-EHR-CLUSTER.report_reference.v0.adl",
    "openEHR-EHR-ACTION.medication.v1": "openEHR-EHR-ACTION.medication.v1.adl",
    "openEHR-EHR-INSTRUCTION.service_request.v1": "openEHR-EHR-INSTRUCTION.service_request.v1.adl",
}


def local(tag: str) -> str:
    return tag.split("}", 1)[-1]


def children(el: ET.Element, name: str) -> list[ET.Element]:
    return [c for c in list(el) if local(c.tag) == name]


def attr_named(obj: ET.Element, name: str) -> ET.Element | None:
    for attr in children(obj, "attributes"):
        if attr.findtext("rm_attribute_name") == name:
            return attr
    return None


def child_named(attr: ET.Element, node_id: str) -> ET.Element | None:
    for child in children(attr, "children"):
        if (child.findtext("node_id") or "") == node_id:
            return child
    return None


def interval_xml(lower: int, upper: int | None, *, unbounded: bool = False) -> ET.Element:
    node = ET.Element("dummy")
    # caller replaces tag
    ET.SubElement(node, "lower_included").text = "true"
    if not unbounded:
        ET.SubElement(node, "upper_included").text = "true"
    ET.SubElement(node, "lower_unbounded").text = "false"
    ET.SubElement(node, "upper_unbounded").text = "true" if unbounded else "false"
    ET.SubElement(node, "lower").text = str(lower)
    if not unbounded and upper is not None:
        ET.SubElement(node, "upper").text = str(upper)
    return node


def occurrences_unbounded(lower: int = 0) -> ET.Element:
    el = interval_xml(lower, None, unbounded=True)
    el.tag = "occurrences"
    return el


def existence_optional() -> ET.Element:
    el = interval_xml(0, 1)
    el.tag = "existence"
    return el


def cardinality_unbounded() -> ET.Element:
    card = ET.Element("cardinality")
    ET.SubElement(card, "is_ordered").text = "false"
    ET.SubElement(card, "is_unique").text = "false"
    interval = interval_xml(0, None, unbounded=True)
    interval.tag = "interval"
    card.append(interval)
    return card


def ensure_multiple_attr(obj: ET.Element, name: str) -> ET.Element:
    existing = attr_named(obj, name)
    if existing is not None:
        return existing
    attr = ET.Element("attributes")
    attr.set(XSI_TYPE, "C_MULTIPLE_ATTRIBUTE")
    ET.SubElement(attr, "rm_attribute_name").text = name
    attr.append(existence_optional())
    attr.append(cardinality_unbounded())
    # Insert after node_id / occurrences block, before later attributes if any.
    insert_at = 0
    for i, child in enumerate(list(obj)):
        if local(child.tag) in {"rm_type_name", "occurrences", "node_id"}:
            insert_at = i + 1
    obj.insert(insert_at, attr)
    return attr


def constrain_name(obj: ET.Element, name: str) -> None:
    existing = attr_named(obj, "name")
    if existing is not None:
        obj.remove(existing)
    attr = ET.Element("attributes")
    attr.set(XSI_TYPE, "C_SINGLE_ATTRIBUTE")
    ET.SubElement(attr, "rm_attribute_name").text = "name"
    existence = interval_xml(1, 1)
    existence.tag = "existence"
    attr.append(existence)
    dv = ET.SubElement(attr, "children")
    dv.set(XSI_TYPE, "C_COMPLEX_OBJECT")
    ET.SubElement(dv, "rm_type_name").text = "DV_TEXT"
    occ = interval_xml(1, 1)
    occ.tag = "occurrences"
    dv.append(occ)
    ET.SubElement(dv, "node_id")
    value_attr = ET.SubElement(dv, "attributes")
    value_attr.set(XSI_TYPE, "C_SINGLE_ATTRIBUTE")
    ET.SubElement(value_attr, "rm_attribute_name").text = "value"
    value_attr.append(copy.deepcopy(existence))
    prim = ET.SubElement(value_attr, "children")
    prim.set(XSI_TYPE, "C_PRIMITIVE_OBJECT")
    ET.SubElement(prim, "rm_type_name").text = "STRING"
    prim.append(copy.deepcopy(occ))
    ET.SubElement(prim, "node_id")
    item = ET.SubElement(prim, "item")
    item.set(XSI_TYPE, "C_STRING")
    ET.SubElement(item, "list").text = name
    # Place name constraint after structural attributes when possible.
    insert_at = len(list(obj))
    for i, child in enumerate(list(obj)):
        if local(child.tag) in {"archetype_id", "template_id", "term_definitions"}:
            insert_at = i
            break
    obj.insert(insert_at, attr)


def strip_ns_decls(el: ET.Element) -> None:
    for node in el.iter():
        node.attrib.pop("xmlns:xsi", None)


def load_archetypes() -> dict[str, object]:
    loaded = {}
    for arch_id, filename in ARCHETYPE_FILES.items():
        path = ARCH_DIR / filename
        loaded[arch_id] = decode_adl14(path.read_text(encoding="utf-8-sig"))
    return loaded


def ontology_terms(arch, extra=None) -> list[tuple[str, dict[str, str]]]:
    terms: dict[str, dict[str, str]] = {}
    if extra is not None:
        for code in extra.ontology.term_codes:
            try:
                terms[code] = dict(extra.ontology.term_definition(code, "en").items)
            except ValueError:
                continue
    for code in arch.ontology.term_codes:
        try:
            terms[code] = dict(arch.ontology.term_definition(code, "en").items)
        except ValueError:
            continue
    return sorted(terms.items(), key=lambda item: item[0])


def append_terms(root: ET.Element, terms: list[tuple[str, dict[str, str]]]) -> None:
    for code, items in terms:
        td = ET.SubElement(root, "term_definitions")
        td.set("code", code)
        for key in ("comment", "description", "text"):
            if key in items and items[key]:
                item = ET.SubElement(td, "items")
                item.set("id", key)
                item.text = items[key]


def archetype_root_xml(arch, *, template_id: str | None, name: str | None, extra_ontology=None) -> ET.Element:
    definition = arch.definition.as_xml("children")
    strip_ns_decls(definition)
    definition.set(XSI_TYPE, "C_ARCHETYPE_ROOT")
    if name:
        constrain_name(definition, name)
    arch_id = ET.SubElement(definition, "archetype_id")
    ET.SubElement(arch_id, "value").text = arch.archetype_id.value
    if template_id:
        tid = ET.SubElement(definition, "template_id")
        ET.SubElement(tid, "value").text = template_id
    append_terms(definition, ontology_terms(arch, extra_ontology))
    return definition


def parse_path(path: str) -> list[tuple[str, str | None]]:
    steps = PATH_STEP.findall(path)
    if not steps:
        raise ValueError(f"Unparseable OET path: {path}")
    return [(attr, node or None) for attr, node in steps]


def walk_to_parent(root: ET.Element, path: str) -> tuple[ET.Element, str, str | None]:
    steps = parse_path(path)
    current = root
    for attr_name, node_id in steps[:-1]:
        attr = attr_named(current, attr_name)
        if attr is None:
            raise KeyError(f"Missing attribute {attr_name} while walking {path}")
        if node_id is None:
            kids = children(attr, "children")
            if len(kids) != 1:
                raise KeyError(f" Ambiguous unconstrained step {attr_name} in {path}")
            current = kids[0]
        else:
            child = child_named(attr, node_id)
            if child is None:
                raise KeyError(f"Missing node {attr_name}[{node_id}] while walking {path}")
            current = child
    last_attr, last_node = steps[-1]
    return current, last_attr, last_node


def apply_slot_occurrences(nested: ET.Element, slot_occ: ET.Element | None) -> None:
    if slot_occ is None:
        return
    nested_occ = nested.find("occurrences")
    if nested_occ is not None:
        nested.remove(nested_occ)
    nested.insert(1, copy.deepcopy(slot_occ))


def filled_slot_occurrences(attr: ET.Element) -> ET.Element | None:
    """Occurrences copied onto the first C_ARCHETYPE_ROOT that replaced a slot."""
    for child in children(attr, "children"):
        if child.attrib.get(XSI_TYPE) == "C_ARCHETYPE_ROOT":
            occ = child.find("occurrences")
            if occ is not None:
                return occ
    return None


def fill_use(parent_root: ET.Element, path: str, nested: ET.Element) -> None:
    owner, attr_name, node_id = walk_to_parent(parent_root, path)
    if node_id is None:
        attr = ensure_multiple_attr(owner, attr_name)
        nested_occ = nested.find("occurrences")
        if nested_occ is not None:
            nested.remove(nested_occ)
        nested.insert(1, occurrences_unbounded(0))
        attr.append(nested)
        return

    attr = attr_named(owner, attr_name)
    if attr is None:
        raise KeyError(f"Missing attribute {attr_name} for slot fill {path}")
    slot = child_named(attr, node_id)
    # Nested C_ARCHETYPE_ROOT uses node_id at0000 (EHRbase), so a second fill of
    # the same 0..* slot cannot find the original ARCHETYPE_SLOT by node_id.
    if slot is None:
        if filled_slot_occurrences(attr) is None and not any(
            c.attrib.get(XSI_TYPE) == "C_ARCHETYPE_ROOT" for c in children(attr, "children")
        ):
            raise KeyError(f"Missing slot {attr_name}[{node_id}] for {path}")
        slot_occ = filled_slot_occurrences(attr)
        apply_slot_occurrences(
            nested, slot_occ if slot_occ is not None else occurrences_unbounded(0)
        )
        attr.append(nested)
        return
    if slot.attrib.get(XSI_TYPE) != "ARCHETYPE_SLOT":
        raise TypeError(f"{path} is not an ARCHETYPE_SLOT (got {slot.attrib.get(XSI_TYPE)})")
    apply_slot_occurrences(nested, slot.find("occurrences"))
    idx = list(attr).index(slot)
    attr.remove(slot)
    attr.insert(idx, nested)


def compile_oet_node(elem: ET.Element, archetypes: dict, *, is_root: bool = False) -> ET.Element:
    arch_id = elem.attrib["archetype_id"]
    arch = archetypes[arch_id]
    extra = None
    if arch_id == "openEHR-EHR-COMPOSITION.report-result.v1":
        extra = archetypes["openEHR-EHR-COMPOSITION.report.v1"]
    name = elem.attrib.get("name")
    root = archetype_root_xml(
        arch,
        template_id=TEMPLATE_ID if is_root else None,
        name=name,
        extra_ontology=extra,
    )
    for child in list(elem):
        if local(child.tag) not in {"Content", "Items"}:
            continue
        nested = compile_oet_node(child, archetypes, is_root=False)
        fill_use(root, child.attrib["path"], nested)
    return root


def build_template() -> ET.Element:
    archetypes = load_archetypes()
    oet = ET.parse(OET).getroot()
    definition_src = oet.find("t:definition", OET_NS)
    if definition_src is None:
        raise SystemExit("OET missing definition")
    definition = compile_oet_node(definition_src, archetypes, is_root=True)
    definition.tag = "definition"
    definition.set(XSI_TYPE, "C_ARCHETYPE_ROOT")

    template = ET.Element("template")
    template.set("xmlns", "http://schemas.openehr.org/v1")
    template.set("xmlns:xsi", "http://www.w3.org/2001/XMLSchema-instance")

    language = ET.SubElement(template, "language")
    ET.SubElement(ET.SubElement(language, "terminology_id"), "value").text = "ISO_639-1"
    ET.SubElement(language, "code_string").text = "en"

    description = ET.SubElement(template, "description")
    ET.SubElement(description, "original_author", id="date").text = "2026-12-21"
    ET.SubElement(description, "lifecycle_state").text = "Initial"
    purpose = oet.findtext("t:description/t:details/t:purpose", default="", namespaces=OET_NS)
    details = ET.SubElement(description, "details")
    lang = ET.SubElement(details, "language")
    ET.SubElement(ET.SubElement(lang, "terminology_id"), "value").text = "ISO_639-1"
    ET.SubElement(lang, "code_string").text = "en"
    ET.SubElement(details, "purpose").text = purpose

    uid = ET.SubElement(template, "uid")
    ET.SubElement(uid, "value").text = oet.findtext("t:id", default=str(uuid.uuid4()), namespaces=OET_NS)
    tid = ET.SubElement(template, "template_id")
    ET.SubElement(tid, "value").text = TEMPLATE_ID
    ET.SubElement(template, "concept").text = TEMPLATE_ID
    template.append(definition)
    ET.SubElement(template, "view")
    return template


def main() -> None:
    template = build_template()
    ET.indent(template, space="  ")
    xml = ET.tostring(template, encoding="unicode")
    OUT.write_text('<?xml version="1.0" encoding="utf-8"?>\n' + xml + "\n", encoding="utf-8")
    ET.parse(OUT)
    print(f"Wrote {OUT} ({OUT.stat().st_size} bytes) template_id={TEMPLATE_ID!r}")


if __name__ == "__main__":
    main()
