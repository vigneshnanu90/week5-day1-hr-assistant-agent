from app.rag.retriever import get_retriever, strip_seniority


def titles(results):
    return [r["matched_title"] or r["title"] for r in results]


def test_roles_loaded():
    assert len(get_retriever().roles) > 800


def test_prefix_autocomplete_finds_data_engineer():
    assert "Data Engineer" in titles(get_retriever().search_titles("data eng"))


def test_alternate_title_resolves_to_occupation():
    hit = get_retriever().search_titles("HR Generalist", 1)[0]
    assert hit["title"] == "Human Resources Specialists"
    assert hit["matched_title"] == "HR Generalist"


def test_seniority_words_are_ignored():
    assert strip_seniority("junior python developer") == "python developer"
    results = get_retriever().search_titles("Senior Java Developer", 3)
    assert results and results[0]["matched_title"] == "Java Developer"


def test_unknown_role_gives_no_strong_match():
    role, _, _ = get_retriever().resolve("qwertyuiop specialist")
    assert role is None


def test_context_includes_reference_data():
    ctx = get_retriever().context_for("DevOps Engineer")
    assert ctx.role is not None and ctx.role["title"] == "Software Developers"
    assert ctx.sources[0].kind == "onet"
    prompt = ctx.as_prompt()
    assert "Key tasks" in prompt and "Software Developers" in prompt
