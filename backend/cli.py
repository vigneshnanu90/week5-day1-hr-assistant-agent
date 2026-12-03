"""Terminal version of the HR assistant (the original Week 5 Day 1 assignment).

Run from the repository root or the backend folder:
    python backend/cli.py

The web app (app/) builds on the same AutoGen AssistantAgent setup.
"""

import asyncio

from autogen_agentchat.agents import AssistantAgent
from autogen_agentchat.messages import TextMessage
from autogen_agentchat.ui import Console
from autogen_ext.models.openai import OpenAIChatCompletionClient
from dotenv import load_dotenv

# Load variables from the .env file into the environment.
load_dotenv()

# "5 lines" means five numbered points under a title line.
TASK = """Write a 5-line job description for a Junior Python Developer.

Format rules:
- The first line is the title only: Junior Python Developer
- Below the title, write exactly five lines numbered 1. to 5.
- Each numbered line is one short sentence.
- Line 1 must be: 1. Write and maintain Python services alongside a senior engineer.
- Plain text only: no markdown, no blank lines, no introduction and no closing remarks."""


async def reply_only(stream):
    """Pass the agent's stream through, showing only its tidied reply."""
    async for message in stream:
        if isinstance(message, TextMessage):
            if message.source == "user":
                continue  # leave out the echo of our own task
            # The model ends lines with invisible spaces; trim them.
            lines = message.content.strip().splitlines()
            message.content = "\n".join(line.rstrip() for line in lines)
        yield message


async def main():
    # The client reads the API key from the OPENAI_API_KEY environment variable.
    model_client = OpenAIChatCompletionClient(model="gpt-4o-mini", temperature=0)

    agent = AssistantAgent(
        name="hr_assistant",
        model_client=model_client,
        system_message="You are an HR assistant.",
    )

    try:
        await Console(reply_only(agent.run_stream(task=TASK)))
    finally:
        await model_client.close()


asyncio.run(main())
