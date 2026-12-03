"""Structured outputs returned by the agents.

Every field is required and has no default, so the models work with
OpenAI's strict structured-output mode.
"""

from typing import Literal

from pydantic import BaseModel, Field

Intent = Literal["role_info", "interview_prep", "both", "follow_up", "off_topic", "greeting"]
Category = Literal["technical", "behavioural", "hr"]
Difficulty = Literal["easy", "medium", "hard"]


class RouterDecision(BaseModel):
    """How the HR assistant should handle the user's latest message."""

    intent: Intent = Field(description="What the user wants.")
    role_title: str = Field(
        description="The job role the message is about, resolved from the conversation if the "
        "user says 'it' or 'this role'. Empty string when there is no role."
    )
    wants_role_profile: bool = Field(description="True if a role description should be shown.")
    wants_interview_prep: bool = Field(description="True if interview questions should be shown.")
    difficulty: Literal["mixed", "easy", "medium", "hard"] = Field(
        description="Requested question difficulty; 'mixed' unless the user asks otherwise."
    )
    focus: str = Field(
        description="Extra instruction for the agents, for example 'only behavioural questions' "
        "or 'explain question 3 in more depth'. Empty string when none."
    )
    reply: str = Field(
        description="A short, friendly spoken reply (1-2 sentences). For off_topic, politely "
        "steer back to jobs and interviews. For other intents, introduce what is coming."
    )


class OccupationMatch(BaseModel):
    code: str = Field(
        description="The O*NET code of the candidate that best fits the requested role, "
        "or 'none' if no candidate is a reasonable fit."
    )


class RoleProfile(BaseModel):
    title: str
    summary: str = Field(description="2-3 sentence plain-English overview of the role.")
    responsibilities: list[str] = Field(description="5-8 key day-to-day responsibilities.")
    must_have_skills: list[str] = Field(
        description="5-8 core skills as short names of 1-4 words, e.g. 'Linux', 'CI/CD pipelines', "
        "'Stakeholder communication'. No sentences, no parentheses."
    )
    nice_to_have_skills: list[str] = Field(description="3-6 bonus skills, short names of 1-4 words.")
    tools: list[str] = Field(description="Up to 8 tool or technology names, e.g. 'Docker', 'Excel'.")
    experience_level: str = Field(description="Typical entry requirements and experience.")
    career_path: list[str] = Field(description="3-5 step progression, junior to senior.")
    related_roles: list[str] = Field(description="3-5 related job titles.")
    spoken_intro: str = Field(
        description="One or two sentences that Ava, the coach, says aloud to the user about the role, "
        "in second person (e.g. 'A DevOps Engineer keeps software shipping smoothly...'). "
        "Never written as the candidate."
    )


class InterviewQA(BaseModel):
    category: Category
    difficulty: Difficulty
    question: str
    model_answer: str = Field(description="A strong sample answer, 3-6 sentences.")
    what_they_look_for: str = Field(description="What the interviewer is assessing.")


class InterviewPrep(BaseModel):
    role_title: str
    questions: list[InterviewQA] = Field(description="9-10 questions: 5 technical, 2-3 behavioural, 2 hr.")
    prep_checklist: list[str] = Field(description="5-7 concrete preparation steps.")
    spoken_intro: str = Field(
        description="One encouraging sentence that Ava, the coach, says aloud to the user, e.g. "
        "'Try answering each question out loud, then flip the card to compare.' Never written as the candidate."
    )
