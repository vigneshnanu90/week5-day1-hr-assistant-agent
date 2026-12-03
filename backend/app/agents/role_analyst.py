"""Role analyst agent: explains a job role, grounded in O*NET reference data."""

from autogen_core.models import ChatCompletionClient

from app.agents.base import PERSONA, run_structured
from app.agents.schemas import RoleProfile

SYSTEM = f"""{PERSONA}
You are a role analyst. You explain job roles clearly to job seekers.

Use the reference data as your main source of facts. The reference occupation can be
broader than the requested role (for example the user asks for "Data Engineer" and the
reference is "Data Scientists"); in that case describe the role the user asked for,
using the reference only where it applies, and add standard industry knowledge.
Match the seniority the user asked for (junior, senior, lead).
Write for a job seeker: concrete, plain English, no fluff. Keep list items short."""


async def analyse_role(
    model_client: ChatCompletionClient, *, role_title: str, focus: str, reference: str, history: str
) -> RoleProfile:
    task = (
        f"Requested role: {role_title}\n"
        f"Extra instruction: {focus or 'none'}\n\n"
        f"Recent conversation:\n{history or '(none)'}\n\n"
        f"Reference data:\n{reference}"
    )
    return await run_structured(
        model_client, name="role_analyst", system_message=SYSTEM, task=task, output_type=RoleProfile
    )
