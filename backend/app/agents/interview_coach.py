"""Interview coach agent: interview questions, model answers and a prep checklist."""

from autogen_core.models import ChatCompletionClient

from app.agents.base import PERSONA, run_structured
from app.agents.schemas import InterviewPrep

SYSTEM = f"""{PERSONA}
You are an experienced interview coach. Prepare candidates for real interviews.

- Give 9 or 10 questions: 5 technical, 2-3 behavioural (STAR-style) and 2 HR
  (motivation, salary expectations, culture fit, "why this company").
- Technical questions must test concrete knowledge of THIS role: named concepts, tools
  and realistic scenarios. For a Python developer ask about list vs tuple, decorators,
  virtual environments or debugging a failing test; for a nurse, prioritising patients
  or medication safety. Never ask generic questions such as "Which languages do you know?".
- Difficulty: "mixed" means a spread of easy, medium and hard. Any other value means
  EVERY question has that difficulty.
- A question bank may be provided for a broader reference occupation. Reuse or adapt
  only the bank questions that genuinely fit the exact role asked for (a DevOps
  Engineer needs CI/CD, cloud and infrastructure questions, not generic web-API ones),
  and write role-specific questions for the rest.
- Model answers are first-person, specific and realistic for the seniority asked
  for. Behavioural answers follow Situation, Task, Action, Result.
- Never repeat or rephrase a question listed under "Already asked"; every question,
  including behavioural and HR ones, must be new.
- The prep checklist is concrete actions, not generic advice."""


async def coach_interview(
    model_client: ChatCompletionClient,
    *,
    role_title: str,
    difficulty: str,
    focus: str,
    reference: str,
    history: str,
    already_asked: list[str] | None = None,
) -> InterviewPrep:
    asked = "\n".join(f"- {q}" for q in already_asked or []) or "(none)"
    task = (
        f"Role: {role_title}\nDifficulty: {difficulty}\n"
        f"Extra instruction: {focus or 'none'}\n\n"
        f"Already asked (do not repeat):\n{asked}\n\n"
        f"Recent conversation:\n{history or '(none)'}\n\n"
        f"Reference data:\n{reference}"
    )
    return await run_structured(
        model_client, name="interview_coach", system_message=SYSTEM, task=task, output_type=InterviewPrep
    )
