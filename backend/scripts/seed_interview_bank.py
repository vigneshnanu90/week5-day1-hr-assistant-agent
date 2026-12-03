"""Draft the interview question bank for popular roles with the interview coach agent.

Each popular title is resolved to its O*NET occupation, and one JSON file per
occupation is written to backend/data/interview_bank/. Existing files are kept,
so the script can be re-run to fill gaps. Review the generated files by hand
before relying on them; they are drafts written by a language model.

Usage (from the backend folder):
    python scripts/seed_interview_bank.py            # all popular roles
    python scripts/seed_interview_bank.py --limit 3  # quick trial
"""

import argparse
import asyncio
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from app.agents.base import create_model_client  # noqa: E402
from app.agents.interview_coach import coach_interview  # noqa: E402
from app.config import get_settings  # noqa: E402
from app.rag.retriever import Retriever, RoleContext  # noqa: E402

POPULAR_TITLES = [
    "Software Engineer", "Web Developer", "Data Scientist", "Database Administrator",
    "Information Security Analyst", "Network Architect", "Systems Administrator",
    "IT Support Specialist", "QA Tester", "Computer Systems Analyst",
    "Business Intelligence Analyst", "Computer Programmer", "UX Designer",
    "Project Manager", "Product Manager", "Management Analyst", "Financial Analyst",
    "Accountant", "HR Generalist", "Recruiter", "Human Resources Manager",
    "Training and Development Specialist", "Marketing Manager", "Market Research Analyst",
    "Search Marketing Strategist", "Sales Representative", "Customer Service Representative",
    "Graphic Designer", "Registered Nurse", "High School Teacher", "Mechanical Engineer",
    "Civil Engineer", "Electrical Engineer", "Operations Manager", "Administrative Assistant",
    "Executive Assistant", "Logistician", "Pharmacist", "Lawyer", "Paralegal",
    "Writer", "Public Relations Specialist", "Electrician", "Chef", "Loan Officer",
]


async def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--limit", type=int, default=0, help="only seed this many roles")
    parser.add_argument("--concurrency", type=int, default=4)
    args = parser.parse_args()

    settings = get_settings()
    if not settings.openai_api_key:
        sys.exit("OPENAI_API_KEY is not set (add it to the .env file).")
    retriever = Retriever(settings)
    out_dir = settings.interview_bank_dir
    out_dir.mkdir(parents=True, exist_ok=True)

    targets: dict[str, dict] = {}
    for title in POPULAR_TITLES:
        role, _, _ = retriever.resolve(title)
        if role is None:
            print(f"  ! no O*NET match for {title}")
            continue
        targets.setdefault(role["code"], role)
    todo = [r for code, r in targets.items() if not (out_dir / f"{code}.json").exists()]
    if args.limit:
        todo = todo[: args.limit]
    print(f"{len(targets)} occupations, {len(todo)} to generate")

    client = create_model_client(settings)
    semaphore = asyncio.Semaphore(args.concurrency)

    async def generate(role: dict) -> None:
        async with semaphore:
            reference = RoleContext(query=role["title"], role=role).as_prompt()
            try:
                prep = await coach_interview(
                    client, role_title=role["title"], difficulty="mixed",
                    focus="Write 12 questions: 5 technical, 4 behavioural, 3 hr.",
                    reference=reference, history="",
                )
            except Exception as exc:  # noqa: BLE001 - keep going with the other roles
                print(f"  ! {role['title']}: {exc}")
                return
            payload = {
                "code": role["code"],
                "title": role["title"],
                "generated_by": f"{settings.model} (draft, review before relying on it)",
                "questions": [q.model_dump() for q in prep.questions],
                "prep_checklist": prep.prep_checklist,
            }
            (out_dir / f"{role['code']}.json").write_text(
                json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8"
            )
            print(f"  ✓ {role['title']} ({len(prep.questions)} questions)")

    try:
        await asyncio.gather(*(generate(r) for r in todo))
    finally:
        await client.close()


if __name__ == "__main__":
    asyncio.run(main())
