"""Build the ChromaDB vector index from roles.json and the interview bank.

Usage (from the backend folder):
    python -m app.rag.ingest
"""

import json
import sys

import chromadb
from chromadb.utils.embedding_functions import OpenAIEmbeddingFunction

from app.config import get_settings
from app.rag.retriever import INTERVIEW_COLLECTION, ROLES_COLLECTION, Retriever

BATCH = 100


def role_document(role: dict) -> str:
    return (
        f"{role['title']}. Also called: {', '.join(role['alt_titles'][:30])}.\n"
        f"{role['description']}\n"
        f"Tasks: {' '.join(role['tasks'][:6])}\n"
        f"Technologies: {', '.join(role['technologies'][:10])}"
    )


def main() -> None:
    settings = get_settings()
    if not settings.openai_api_key:
        sys.exit("OPENAI_API_KEY is not set (add it to the .env file).")
    retriever = Retriever(settings)
    if not retriever.roles:
        sys.exit("roles.json is missing; run: python scripts/import_onet.py")

    settings.chroma_dir.mkdir(parents=True, exist_ok=True)
    client = chromadb.PersistentClient(path=str(settings.chroma_dir))
    embed = OpenAIEmbeddingFunction(api_key=settings.openai_api_key, model_name=settings.embed_model)

    for name in (ROLES_COLLECTION, INTERVIEW_COLLECTION):
        try:
            client.delete_collection(name)
        except Exception:  # noqa: BLE001 - collection did not exist yet
            pass

    roles_col = client.create_collection(ROLES_COLLECTION, embedding_function=embed, metadata={"hnsw:space": "cosine"})
    roles = retriever.roles
    for start in range(0, len(roles), BATCH):
        chunk = roles[start : start + BATCH]
        roles_col.add(
            ids=[r["code"] for r in chunk],
            documents=[role_document(r) for r in chunk],
            metadatas=[{"title": r["title"]} for r in chunk],
        )
        print(f"roles: {min(start + BATCH, len(roles))}/{len(roles)}")

    questions_col = client.create_collection(
        INTERVIEW_COLLECTION, embedding_function=embed, metadata={"hnsw:space": "cosine"}
    )
    ids, docs, metas = [], [], []
    for code, items in retriever._interview_bank.items():  # noqa: SLF001 - same package
        title = retriever.by_code.get(code, {}).get("title", code)
        for i, item in enumerate(items):
            ids.append(f"{code}:{i}")
            docs.append(f"{title} interview ({item['category']}): {item['question']}")
            metas.append({"code": code, "category": item["category"], "item": json.dumps(item)})
    for start in range(0, len(ids), BATCH):
        questions_col.add(
            ids=ids[start : start + BATCH], documents=docs[start : start + BATCH], metadatas=metas[start : start + BATCH]
        )
    print(f"interview questions: {len(ids)}")
    print(f"Index written to {settings.chroma_dir}")


if __name__ == "__main__":
    main()
