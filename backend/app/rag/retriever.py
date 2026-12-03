"""Find job roles and interview questions for the agents.

Two layers:
1. Lexical: titles and alternate titles from roles.json, held in memory. This
   powers autocomplete and catches exact matches ("Data Scientist") instantly.
2. Vector: ChromaDB collections built by rag/ingest.py, for fuzzy requests
   ("someone who builds ML pipelines"). If the index has not been built, the
   retriever falls back to lexical search only.
"""

from __future__ import annotations

import json
import logging
import re
from dataclasses import dataclass, field
from functools import lru_cache
from pathlib import Path

from app.config import Settings, get_settings

log = logging.getLogger(__name__)

ROLES_COLLECTION = "roles"
INTERVIEW_COLLECTION = "interview_questions"
# Cosine distances (0 = identical). Beyond these the match is not really the same role.
ROLE_MAX_DISTANCE = 0.75
QUESTION_MAX_DISTANCE = 0.7


def normalise(text: str) -> str:
    text = text.lower().replace("&", " and ")
    text = re.sub(r"[^a-z0-9+#]+", " ", text)
    return re.sub(r"\s+", " ", text).strip()


SENIORITY = {
    "junior", "jr", "senior", "sr", "lead", "principal", "staff", "associate", "entry",
    "level", "trainee", "intern", "graduate", "mid", "experienced", "i", "ii", "iii",
}


def strip_seniority(text: str) -> str:
    """'junior python developer' -> 'python developer' (keeps the text if nothing is left)."""
    kept = [w for w in text.split() if w not in SENIORITY]
    return " ".join(kept) if kept else text


@dataclass
class Source:
    id: str
    label: str
    kind: str  # "onet" | "interview_bank"
    score: float | None = None

    def to_dict(self) -> dict:
        return {"id": self.id, "label": self.label, "kind": self.kind, "score": self.score}


@dataclass
class RoleContext:
    query: str
    role: dict | None
    candidates: list[dict] = field(default_factory=list)
    interview_items: list[dict] = field(default_factory=list)
    sources: list[Source] = field(default_factory=list)

    def as_prompt(self) -> str:
        """Render the retrieved facts as reference text for the agents."""
        if not self.role and not self.interview_items:
            return "No reference data was found for this role. Use your general knowledge."
        parts: list[str] = []
        if self.role:
            r = self.role
            zone = r.get("job_zone") or {}
            parts.append(
                f"O*NET occupation: {r['title']} ({r['code']})\n"
                f"Description: {r['description']}\n"
                f"Also known as: {', '.join(r['alt_titles'][:10])}\n"
                "Key tasks:\n- " + "\n- ".join(r["tasks"]) + "\n"
                f"Top skills: {', '.join(r['skills'])}\n"
                f"Technologies: {', '.join(r['technologies'])}\n"
                f"Preparation level: {zone.get('name', '')}. {zone.get('education', '')} "
                f"{zone.get('experience', '')}\n"
                f"Related occupations: {', '.join(r['related_roles'])}"
            )
        if self.interview_items:
            lines = [
                f"- [{q['category']}/{q['difficulty']}] {q['question']} | Sample answer: {q['model_answer']}"
                for q in self.interview_items
            ]
            parts.append("Interview question bank:\n" + "\n".join(lines))
        return "\n\n".join(parts)


class Retriever:
    def __init__(self, settings: Settings):
        self.settings = settings
        self.roles: list[dict] = []
        self.by_code: dict[str, dict] = {}
        self.source_note = ""
        self._title_index: list[tuple[str, str, int]] = []  # (normalised title, code, rank: 0 = primary)
        self._interview_bank: dict[str, list[dict]] = {}
        self._chroma = None
        self._load_roles(settings.roles_file)
        self._load_interview_bank(settings.interview_bank_dir)

    # ---------- loading ----------
    def _load_roles(self, path: Path) -> None:
        if not path.exists():
            log.warning("roles.json not found at %s; run scripts/import_onet.py", path)
            return
        payload = json.loads(path.read_text(encoding="utf-8"))
        self.roles = payload["roles"]
        self.source_note = payload.get("source", "")
        self.by_code = {r["code"]: r for r in self.roles}
        for r in self.roles:
            self._title_index.append((normalise(r["title"]), r["code"], 0))
            for position, alt in enumerate(r["alt_titles"], start=1):
                self._title_index.append((normalise(alt), r["code"], position))

    def _load_interview_bank(self, directory: Path) -> None:
        if not directory.exists():
            return
        for file in sorted(directory.glob("*.json")):
            data = json.loads(file.read_text(encoding="utf-8"))
            self._interview_bank[data["code"]] = data["questions"]

    def _collections(self):
        """Open Chroma lazily; return (roles, interview) collections or None."""
        if self._chroma is False:
            return None
        if self._chroma is None:
            try:
                import chromadb
                from chromadb.utils.embedding_functions import OpenAIEmbeddingFunction

                if not (self.settings.chroma_dir / "chroma.sqlite3").exists():
                    raise FileNotFoundError("vector index not built")
                client = chromadb.PersistentClient(path=str(self.settings.chroma_dir))
                embed = OpenAIEmbeddingFunction(
                    api_key=self.settings.openai_api_key, model_name=self.settings.embed_model
                )
                self._chroma = (
                    client.get_collection(ROLES_COLLECTION, embedding_function=embed),
                    client.get_collection(INTERVIEW_COLLECTION, embedding_function=embed),
                )
            except Exception as exc:  # noqa: BLE001 - any failure means lexical-only mode
                log.warning("Vector search disabled: %s", exc)
                self._chroma = False
                return None
        return self._chroma

    @property
    def vector_enabled(self) -> bool:
        return self._collections() is not None

    # ---------- lexical ----------
    def search_titles(self, query: str, limit: int = 8) -> list[dict]:
        """Autocomplete: rank roles by how well their titles match the query."""
        q = strip_seniority(normalise(query))
        if not q:
            return []
        q_words = q.split()
        best: dict[str, tuple[float, str]] = {}

        def consider(code: str, score: float, title: str, rank: int) -> None:
            score += 5 if rank == 0 else -min(rank, 60) * 0.05  # earlier alt titles are more common
            score -= len(title) / 100  # prefer shorter, more specific titles
            if code not in best or score > best[code][0]:
                best[code] = (score, title)

        for title, code, rank in self._title_index:
            if title == q:
                score = 100.0
            elif title.startswith(q):
                score = 80.0
            elif f" {q}" in f" {title}":
                score = 60.0
            elif all(any(w.startswith(qw) for w in title.split()) for qw in q_words):
                score = 40.0
            else:
                continue
            consider(code, score, title, rank)

        if not best and len(q_words) > 1:
            # Partial match: share most of the query words ("python developer" -> "developer").
            for title, code, rank in self._title_index:
                words = title.split()
                overlap = sum(1 for qw in q_words if any(w.startswith(qw) for w in words))
                if overlap / len(q_words) >= 0.5:
                    consider(code, 20.0 + 10 * overlap / len(q_words), title, rank)
        ranked = sorted(best.items(), key=lambda kv: -kv[1][0])[:limit]
        results = []
        for code, (score, _) in ranked:
            role = self.by_code[code]
            matched = next(
                (a for a in role["alt_titles"] if normalise(a) == best[code][1]), None
            )
            results.append(
                {
                    "code": code,
                    "title": role["title"],
                    "matched_title": matched,
                    "score": round(score, 2),
                    "has_interview_bank": code in self._interview_bank,
                }
            )
        return results

    def get_role(self, code: str) -> dict | None:
        return self.by_code.get(code)

    # ---------- combined ----------
    def resolve(self, role_title: str) -> tuple[dict | None, list[dict], float | None]:
        """Return (best role, other candidates, vector distance or None)."""
        lexical = self.search_titles(role_title, limit=5)
        if lexical and lexical[0]["score"] >= 80:
            best = self.by_code[lexical[0]["code"]]
            return best, [self.by_code[c["code"]] for c in lexical[1:4]], None

        cols = self._collections()
        if cols:
            roles_col, _ = cols
            res = roles_col.query(query_texts=[role_title], n_results=4)
            codes = res["ids"][0]
            distances = res["distances"][0]
            if codes:
                best = self.by_code.get(codes[0])
                others = [self.by_code[c] for c in codes[1:] if c in self.by_code]
                return best, others, distances[0]

        if lexical and lexical[0]["score"] >= 40:
            return self.by_code[lexical[0]["code"]], [self.by_code[c["code"]] for c in lexical[1:4]], None
        return None, [], None

    def candidates(self, role_title: str, k: int = 8) -> list[dict]:
        """Occupations that might match, for the matcher agent to choose from.

        Lexical hits come first, then semantic neighbours. Short job titles embed
        poorly on their own ("prompt engineer" lands near "Industrial Engineers"),
        so the final choice is left to the LLM rather than a distance threshold.
        """
        codes: list[str] = [h["code"] for h in self.search_titles(role_title, 5) if h["score"] >= 40]
        cols = self._collections()
        if cols:
            res = cols[0].query(query_texts=[role_title], n_results=k)
            codes += [c for c, d in zip(res["ids"][0], res["distances"][0]) if d < ROLE_MAX_DISTANCE]
        unique = list(dict.fromkeys(c for c in codes if c in self.by_code))
        return [self.by_code[c] for c in unique[:k]]

    def context_for(self, role_title: str, k_questions: int = 8) -> RoleContext:
        """Resolve the role without an LLM (closest match) and build its context."""
        if not role_title.strip():
            return RoleContext(query=role_title, role=None)
        role, candidates, distance = self.resolve(role_title)
        # A large distance means the closest occupation is not really this role.
        if role and distance is not None and distance >= ROLE_MAX_DISTANCE:
            role = None
        return self.context_for_role(role_title, role, candidates, k_questions)

    def context_for_role(
        self, query: str, role: dict | None, candidates: list[dict] | None = None, k_questions: int = 8
    ) -> RoleContext:
        ctx = RoleContext(query=query, role=role, candidates=candidates or [])
        if role:
            ctx.sources.append(Source(id=role["code"], label=f"O*NET: {role['title']}", kind="onet"))
        role_title = query

        if ctx.role and ctx.role["code"] in self._interview_bank:
            ctx.interview_items = self._interview_bank[ctx.role["code"]][:k_questions]
            ctx.sources.append(
                Source(id=f"bank:{ctx.role['code']}", label=f"Question bank: {ctx.role['title']}",
                       kind="interview_bank")
            )
        elif ctx.role:
            cols = self._collections()
            if cols:
                _, questions_col = cols
                res = questions_col.query(query_texts=[f"{role_title} interview"], n_results=k_questions)
                for _, meta, dist in zip(res["ids"][0], res["metadatas"][0], res["distances"][0]):
                    if dist < QUESTION_MAX_DISTANCE:
                        ctx.interview_items.append(json.loads(meta["item"]))
                if ctx.interview_items:
                    ctx.sources.append(
                        Source(id="bank:similar", label="Question bank: similar roles", kind="interview_bank")
                    )
        return ctx


@lru_cache
def get_retriever() -> Retriever:
    return Retriever(get_settings())
