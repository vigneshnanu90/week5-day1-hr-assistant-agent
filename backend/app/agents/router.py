"""Router agent: works out what the user wants and which role it is about."""

from autogen_core.models import ChatCompletionClient

from app.agents.base import PERSONA, run_structured
from app.agents.schemas import RouterDecision

SYSTEM = f"""{PERSONA}
You are the front desk of a job-role and interview-preparation assistant.
Read the conversation and the user's latest message and decide how to handle it.

Intents:
- role_info: the user wants to understand a job (what it is, duties, skills).
- interview_prep: the user wants interview questions or preparation help.
- both: the user names a role without saying what they want, or asks for both.
  Default to "both" when the user just names a job title.
- follow_up: the user refers to the role already being discussed (for example "harder
  questions", "only behavioural ones", "explain question 3", "what tools does it use").
- greeting: hello or thanks or "what can you do".
- off_topic: anything not about jobs, careers, hiring or interviews.

Rules:
- role_title: the job title in the user's own words, cleaned up (e.g. "Junior Python
  Developer"). For follow_up, use the role from the conversation. Empty if none.
- wants_role_profile / wants_interview_prep: what to generate now. For a follow_up
  about questions, only interview prep; about duties or skills, only the role profile.
- reply: warm, brief, speakable (no markdown, no lists). Never answer off-topic
  questions; steer back to jobs and interview preparation."""


async def route(model_client: ChatCompletionClient, message: str, history: str) -> RouterDecision:
    task = f"Conversation so far:\n{history or '(none)'}\n\nUser's latest message:\n{message}"
    return await run_structured(
        model_client, name="router", system_message=SYSTEM, task=task, output_type=RouterDecision
    )
