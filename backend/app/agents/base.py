"""Shared helpers for the AutoGen agents."""

import logging
import warnings
from typing import TypeVar

from autogen_agentchat.agents import AssistantAgent
from autogen_agentchat.messages import StructuredMessage
from autogen_core.models import ChatCompletionClient
from autogen_ext.models.openai import OpenAIChatCompletionClient
from openai import LengthFinishReasonError
from pydantic import BaseModel, ValidationError

from app.config import Settings

log = logging.getLogger(__name__)
T = TypeVar("T", bound=BaseModel)

# The OpenAI SDK warns while serialising parsed structured outputs; the output is fine.
warnings.filterwarnings("ignore", message="Pydantic serializer warnings")

# The original assignment's system message, kept as the shared persona.
PERSONA = "You are an HR assistant."


class AgentError(RuntimeError):
    pass


def create_model_client(settings: Settings) -> OpenAIChatCompletionClient:
    return OpenAIChatCompletionClient(
        model=settings.model,
        temperature=settings.temperature,
        # A full prep sheet is ~3k tokens. The cap stops the rare runaway JSON
        # generation early instead of burning 16k tokens before failing.
        max_tokens=settings.max_tokens,
        api_key=settings.openai_api_key or None,
    )


def tidy(text: str) -> str:
    """Trim the trailing spaces models sometimes leave on each line."""
    return "\n".join(line.rstrip() for line in text.strip().splitlines())


async def run_structured(
    model_client: ChatCompletionClient,
    *,
    name: str,
    system_message: str,
    task: str,
    output_type: type[T],
    attempts: int = 2,
) -> T:
    """Run a one-shot AssistantAgent that must answer with `output_type`.

    A fresh agent is created per attempt so a failed attempt does not
    pollute the next one's context.
    """
    last_error: Exception | None = None
    for attempt in range(1, attempts + 1):
        agent = AssistantAgent(
            name=name,
            model_client=model_client,
            system_message=system_message,
            output_content_type=output_type,
        )
        try:
            result = await agent.run(task=task)
            message = result.messages[-1]
            if isinstance(message, StructuredMessage) and isinstance(message.content, output_type):
                return message.content
            last_error = AgentError(f"{name} returned {type(message).__name__}")
        except (ValidationError, ValueError, LengthFinishReasonError) as exc:
            last_error = exc
        log.warning("%s attempt %d failed: %s", name, attempt, last_error)
    raise AgentError(f"{name} could not produce a valid answer") from last_error
