"""Download the O*NET database and build backend/data/onet/roles.json.

O*NET (https://www.onetcenter.org) is published by the U.S. Department of Labor,
Employment and Training Administration, under the CC BY 4.0 license.

Usage:
    python backend/scripts/import_onet.py            # default version
    python backend/scripts/import_onet.py --version 31_0
"""

import argparse
import csv
import io
import json
import sys
import zipfile
from collections import defaultdict
from pathlib import Path

import requests

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from app.config import DATA_DIR  # noqa: E402

ONET_DIR = DATA_DIR / "onet"
RAW_DIR = ONET_DIR / "raw"
URL = "https://www.onetcenter.org/dl_files/database/db_{version}_text.zip"

MAX_TASKS = 12
MAX_SKILLS = 10
MAX_TECH = 15
MAX_ALT = 60
MAX_RELATED = 6


def download(version: str) -> Path:
    RAW_DIR.mkdir(parents=True, exist_ok=True)
    target = RAW_DIR / f"db_{version}_text.zip"
    if target.exists():
        print(f"Using cached {target.name}")
        return target
    url = URL.format(version=version)
    print(f"Downloading {url} ...")
    response = requests.get(url, timeout=120, headers={"User-Agent": "hr-assistant-importer"})
    response.raise_for_status()
    target.write_bytes(response.content)
    return target


def read_table(archive: zipfile.ZipFile, name: str) -> list[dict[str, str]]:
    member = next((m for m in archive.namelist() if m.endswith("/" + name)), None)
    if member is None:
        print(f"  (missing {name}, skipped)")
        return []
    with archive.open(member) as raw:
        text = io.TextIOWrapper(raw, encoding="utf-8", errors="replace")
        return list(csv.DictReader(text, delimiter="\t"))


def build(zip_path: Path) -> list[dict]:
    # O*NET 31 renamed several files; read both layouts and use whichever exists.
    with zipfile.ZipFile(zip_path) as archive:
        occupations = read_table(archive, "Occupation Data.txt")
        reported_titles = read_table(archive, "Sample of Reported Titles.txt")
        alt_titles = read_table(archive, "Job Titles.txt") or read_table(archive, "Alternate Titles.txt")
        tasks = read_table(archive, "Task Statements.txt")
        skills = (
            read_table(archive, "Essential Skills.txt") + read_table(archive, "Transferable Skills.txt")
        ) or read_table(archive, "Skills.txt")
        technology = read_table(archive, "Software Skills.txt") or read_table(archive, "Technology Skills.txt")
        job_zones = read_table(archive, "Job Zones.txt")
        zone_reference = read_table(archive, "Job Zone Reference.txt")
        related = read_table(archive, "Related Occupations.txt")

    code_key = "O*NET-SOC Code"
    occupation_titles = {row[code_key]: row["Title"].strip() for row in occupations}

    # Reported titles come first: they are the names people actually use.
    alts: dict[str, list[str]] = defaultdict(list)
    for row in reported_titles + alt_titles:
        for key in ("Reported Job Title", "Job Title", "Alternate Title", "Short Title"):
            title = (row.get(key) or "").strip()
            if title and title.lower() != "n/a" and title not in alts[row[code_key]]:
                alts[row[code_key]].append(title)

    task_map: dict[str, list[tuple[int, str]]] = defaultdict(list)
    for row in tasks:
        rank = 0 if row.get("Task Type", "") == "Core" else 1
        task_map[row[code_key]].append((rank, row["Task"].strip()))

    skill_map: dict[str, list[tuple[float, str]]] = defaultdict(list)
    for row in skills:
        if row.get("Scale ID") == "IM":
            try:
                skill_map[row[code_key]].append((float(row["Data Value"]), row["Element Name"]))
            except ValueError:
                pass

    tech_map: dict[str, list[tuple[int, str]]] = defaultdict(list)
    for row in technology:
        hot = row.get("Hot Technology", "N") == "Y"
        demand = row.get("In Demand", "N") == "Y"
        example = (row.get("Workplace Example") or row.get("Example") or "").strip()
        if example:
            tech_map[row[code_key]].append((0 if demand else 1 if hot else 2, example))

    zones = {row["Job Zone"]: row for row in zone_reference}
    if "2" in zones and "1" not in zones:
        zones["1"] = zones["2"]  # O*NET 31 merges zones 1 and 2 into one reference row
    zone_map = {row[code_key]: row["Job Zone"] for row in job_zones}

    related_map: dict[str, list[tuple[int, str]]] = defaultdict(list)
    for row in related:
        try:
            index = int(row.get("Index", "99"))
        except ValueError:
            index = 99
        title = row.get("Related Title") or occupation_titles.get(row.get("Related O*NET-SOC Code", ""), "")
        if title:
            related_map[row[code_key]].append((index, title))

    roles = []
    for occ in occupations:
        code = occ[code_key]
        task_list = [t for _, t in sorted(task_map.get(code, []))][:MAX_TASKS]
        if not task_list:
            continue  # O*NET has some placeholder occupations without data
        zone_id = zone_map.get(code)
        zone = zones.get(zone_id or "", {})
        roles.append(
            {
                "code": code,
                "title": occ["Title"].strip(),
                "description": occ["Description"].strip(),
                "alt_titles": alts.get(code, [])[:MAX_ALT],
                "tasks": task_list,
                "skills": list(dict.fromkeys(s for _, s in sorted(skill_map.get(code, []), reverse=True)))[:MAX_SKILLS],
                "technologies": list(dict.fromkeys(t for _, t in sorted(tech_map.get(code, []))))[:MAX_TECH],
                "job_zone": {
                    "level": int(zone_id) if zone_id else None,
                    "name": zone.get("Name", ""),
                    "education": zone.get("Education", ""),
                    "experience": zone.get("Experience", ""),
                },
                "related_roles": [t for _, t in sorted(related_map.get(code, []))][:MAX_RELATED],
            }
        )
    return roles


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--version", default="31_0", help="O*NET database version, e.g. 31_0")
    args = parser.parse_args()

    roles = build(download(args.version))
    ONET_DIR.mkdir(parents=True, exist_ok=True)
    out = ONET_DIR / "roles.json"
    payload = {
        "source": f"O*NET {args.version.replace('_', '.')} Database, U.S. Department of Labor (CC BY 4.0)",
        "roles": roles,
    }
    out.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"Wrote {len(roles)} roles to {out}")


if __name__ == "__main__":
    main()
