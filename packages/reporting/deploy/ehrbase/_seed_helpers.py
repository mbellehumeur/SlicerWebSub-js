"""Helpers for seed-composition.sh (stdlib only)."""
from __future__ import annotations

import json
import re
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

# EAY131-8931826 Pre-dose, LIVER - 1
FAKE_DICOMWEB_ROOT = "https://imaging-openehr.fly.dev/fake-dicomweb"
STUDY_UID = "1.3.6.1.4.1.14519.5.2.1.1620.1226.146404345227578480773206515333"
CT_SERIES_UID = "1.3.6.1.4.1.14519.5.2.1.1620.1226.202053791041220681475174200091"
SEG_SERIES_UID = "1.2.826.0.1.3680043.8.498.52542327624918514048237542526299160969"
CT_S3 = "https://idc-open-data.s3.amazonaws.com/7f0b1744-0c21-40fc-86f1-3bdf76e804fd/"
SEG_S3 = "https://idc-open-data.s3.amazonaws.com/2f87c9bf-9a69-475a-8125-24a0855ca73b/"
PATIENT_ID = "EAY131-8931826"
TEMPLATE_ID = "Imaging examination result report rich anomaly"


def build_fake_dicomweb_uris(
    study_uid: str = STUDY_UID,
    series_uid: str | None = None,
    root: str = FAKE_DICOMWEB_ROOT,
) -> dict[str, str]:
    base = root.rstrip("/")
    study = f"{base}/studies/{study_uid}"
    out = {"root": base, "study": study}
    if series_uid:
        series = f"{study}/series/{series_uid}"
        out["series"] = series
        out["instances"] = f"{series}/instances"
    return out


def idc_s3_prefix(crdc: str, bucket: str = "idc-open-data") -> str:
    return f"https://{bucket}.s3.amazonaws.com/{crdc}/"


def _ehr_id_from_obj(d: Any) -> str:
    if isinstance(d, list) and d:
        d = d[0]
    if not isinstance(d, dict):
        return ""
    ehr = d.get("ehr_id") or d.get("ehrId") or {}
    if isinstance(ehr, dict):
        return str(ehr.get("value") or "")
    if isinstance(ehr, str):
        return ehr
    return ""


def extract_ehr_id(path: str) -> None:
    raw = Path(path).read_text(encoding="utf-8").strip()
    if not raw:
        print("")
        return
    print(_ehr_id_from_obj(json.loads(raw)))


def list_ehr_ids(path: str) -> None:
    """Print one EHR id per line from an AQL result (SELECT e/ehr_id/value FROM EHR e)."""
    raw = Path(path).read_text(encoding="utf-8").strip()
    if not raw:
        return
    data = json.loads(raw)
    rows: list[Any]
    if isinstance(data, dict):
        rows = data.get("rows") or data.get("resultSet") or []
    elif isinstance(data, list):
        rows = data
    else:
        rows = []
    seen: set[str] = set()
    for row in rows:
        eid = ""
        if isinstance(row, list) and row:
            cell = row[0]
            if isinstance(cell, dict):
                eid = str(cell.get("value") or cell.get("ehr_id") or "")
            elif isinstance(cell, str):
                eid = cell
        elif isinstance(row, dict):
            eid = _ehr_id_from_obj(row) or str(row.get("value") or "")
            if not eid:
                for v in row.values():
                    if isinstance(v, str) and v:
                        eid = v
                        break
                    if isinstance(v, dict):
                        eid = str(v.get("value") or "")
                        if eid:
                            break
        eid = eid.strip().strip("\r")
        if eid and eid not in seen:
            seen.add(eid)
            print(eid)


def extract_composition_uid(body_path: str, headers_path: str) -> None:
    uid = ""
    body = Path(body_path).read_text(encoding="utf-8").strip()
    if body:
        try:
            d = json.loads(body)
            if isinstance(d, dict):
                for k, v in d.items():
                    if "uid" in k.lower() and isinstance(v, str) and v:
                        uid = v
                        break
                if not uid:
                    u = d.get("uid") or d.get("compositionUid")
                    if isinstance(u, dict):
                        uid = str(u.get("value") or "")
                    elif isinstance(u, str):
                        uid = u
        except json.JSONDecodeError:
            pass
    if not uid:
        headers = Path(headers_path).read_text(encoding="utf-8")
        m = re.search(r"(?i)location:\s*.*/composition/([^\s]+)", headers)
        if m:
            uid = m.group(1).strip()
    print(uid)


def _flat_prefix(data: dict[str, Any]) -> str:
    for k in data:
        if "/" in k:
            return k.split("/")[0]
    return "imaging_examination_result_report"


def _set(data: dict[str, Any], path: str, value: Any) -> None:
    data[path] = value


def _drop_noise(data: dict[str, Any]) -> dict[str, Any]:
    drop_substrings = (
        "/_guideline_id",
        "/_work_flow_id",
        "/math_function",
        "/width",
        "/context/_end_time",
        "/context/_health_care_facility",
        "any_event:1/",
        "any_event:2/",
        "any_event:3/",
        "any_event:4/",
        "study_date2",
        "imaging_examination_of_a_body_structure",
    )
    return {
        k: v
        for k, v in data.items()
        if not any(s in k for s in drop_substrings)
    }


def patch_flat_example(path: str) -> None:
    """Patch EHRbase example FLAT with EAY131-8931826 rich values."""
    p = Path(path)
    data: dict[str, Any] = _drop_noise(json.loads(p.read_text(encoding="utf-8")))
    prefix = _flat_prefix(data)
    now = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    obs = f"{prefix}/imaging_examination_result"
    ev = f"{obs}/any_event:0"

    ct_wado = build_fake_dicomweb_uris(STUDY_UID, CT_SERIES_UID)
    seg_wado = build_fake_dicomweb_uris(STUDY_UID, SEG_SERIES_UID)

    series = [
        {
            "seriesInstanceUid": CT_SERIES_UID,
            "seriesNumber": "2",
            "seriesDescription": "Body_5_0",
            "modality": "CT",
            "numberOfInstances": 33,
            "seriesEndPoint": ct_wado["series"],
        },
        {
            "seriesInstanceUid": SEG_SERIES_UID,
            "seriesNumber": "1",
            "seriesDescription": "Pre-dose, LIVER - 1",
            "modality": "SEG",
            "numberOfInstances": 1,
            "seriesEndPoint": seg_wado["series"],
        },
    ]
    idc_refs = [
        {
            "kind": "measurement",
            "idcId": "meas-liver-1",
            "label": "Volume",
            "value": "42.0",
            "units": "cm3",
            "segmentLabel": "LIVER - 1",
            "seriesInstanceUid": SEG_SERIES_UID,
            "idcS3Uri": SEG_S3,
        },
        {
            "kind": "key_image",
            "idcId": "snap-liver-1",
            "label": "Key image — Pre-dose LIVER - 1",
            "seriesInstanceUid": CT_SERIES_UID,
            "idcS3Uri": CT_S3,
            "contentType": "image/png",
        },
    ]
    media = [
        {
            "contentName": "Key image — Pre-dose LIVER - 1",
            "content": "idc://snapshot/key-liver-1",
            "description": "Demo key image reference for LIVER - 1",
            "contentType": "image/png",
        }
    ]

    _set(data, f"{prefix}/composer|name", "pw46 seed")
    _set(data, f"{prefix}/context/start_time", now)

    _set(data, f"{ev}/study_name", "ABDOMEN CT — Pre-dose, LIVER - 1")
    _set(data, f"{ev}/modality:0", "CT")
    _set(data, f"{ev}/target_body_site", "Liver")
    _set(data, f"{ev}/study_date", now)
    _set(data, f"{ev}/clinical_indication", "EAY131 pre-dose liver lesion assessment")
    _set(
        data,
        f"{ev}/clinical_summary",
        "Structured site: Liver / ABDOMEN. Findings: Pre-dose, LIVER - 1.",
    )
    _set(
        data,
        f"{ev}/imaging_findings",
        "Pre-dose LIVER - 1: seeded narrative findings for IDC EAY131-8931826.",
    )
    _set(
        data,
        f"{ev}/overall_impression",
        "Demo impression for Pre-dose, LIVER - 1 (EAY131-8931826).",
    )
    _set(
        data,
        f"{ev}/comment:0",
        "Seeded from IDC worklist eay131 / EAY131-8931826 — non-PHI demo.",
    )
    _set(data, f"{ev}/time", now)
    _set(data, f"{ev}/imaging_diagnosis:0", "Unremarkable seeded impression for LIVER - 1.")
    _set(data, f"{ev}/recommendation:0", json.dumps(media, separators=(",", ":")))

    # Protocol: Study UID + WADO + IDC S3
    _set(data, f"{obs}/study_instance_identifier", STUDY_UID)
    _set(data, f"{obs}/study_description", "ABDOMEN_WITHOUT_a_WITH_CONTRAS")
    _set(data, f"{obs}/study_end_point", ct_wado["root"])
    _set(data, f"{obs}/image_details:0", CT_S3)
    _set(data, f"{obs}/image_details:1", SEG_S3)

    # Series: parallel technique/procedure + JSON summary (flattened imaging_series)
    for i, s in enumerate(series):
        _set(
            data,
            f"{obs}/technique:{i}",
            f"{s['modality']}|{s['seriesDescription']}|{s['numberOfInstances']}|{s['seriesEndPoint']}",
        )
        _set(data, f"{obs}/procedure:{i}", s["seriesInstanceUid"])
    _set(data, f"{obs}/technique_summary", json.dumps(series, separators=(",", ":")))
    _set(data, f"{obs}/procedure_summary", json.dumps(idc_refs, separators=(",", ":")))
    _set(data, f"{obs}/report_identifier", f"idc:{PATIENT_ID}:liver-1")

    p.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")
    print(f"patched {len(data)} flat keys (prefix={prefix})", file=sys.stderr)


def write_demo(
    out_path: str,
    example_path: str,
    ehrbase_url: str,
    ehr_id: str,
    composition_uid: str,
    template_id: str,
) -> None:
    demo = {
        "ehrbaseUrl": ehrbase_url,
        "ehrId": ehr_id,
        "compositionUid": composition_uid,
        "templateId": template_id,
        "dicomwebRoot": FAKE_DICOMWEB_ROOT,
        "ctS3Prefix": CT_S3,
        "segS3Prefix": SEG_S3,
        "patientId": PATIENT_ID,
        "studyUid": STUDY_UID,
        "ctSeriesUid": CT_SERIES_UID,
        "segSeriesUid": SEG_SERIES_UID,
    }
    text = json.dumps(demo, indent=2) + "\n"
    Path(out_path).write_text(text, encoding="utf-8")
    Path(example_path).write_text(text, encoding="utf-8")
    print(f"Wrote {out_path}")
    print(f"Wrote {example_path}")


if __name__ == "__main__":
    cmd = sys.argv[1]
    if cmd == "ehr-id":
        extract_ehr_id(sys.argv[2])
    elif cmd == "list-ehr-ids":
        list_ehr_ids(sys.argv[2])
    elif cmd == "composition-uid":
        extract_composition_uid(sys.argv[2], sys.argv[3])
    elif cmd == "patch-flat":
        patch_flat_example(sys.argv[2])
    elif cmd == "write-demo":
        write_demo(*sys.argv[2:8])
    else:
        raise SystemExit(f"unknown command {cmd}")
