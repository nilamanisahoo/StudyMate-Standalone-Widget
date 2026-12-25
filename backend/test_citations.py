from types import SimpleNamespace

from langchain_core.documents import Document

from backend.app.services import answer_service


def _run_with_mocks(monkeypatch, documents, answer_text):
    monkeypatch.setattr(
        answer_service,
        "hybrid_search",
        lambda query, user_id, k=8: documents,
    )

    class FakeModel:
        def invoke(self, messages):
            return SimpleNamespace(content=answer_text)

    monkeypatch.setattr(
        answer_service,
        "create_chat_model",
        lambda: FakeModel(),
    )

    return answer_service.answer_question(
        question="Explain Fiber Bragg Grating.",
        user_id="test-user",
    )


def test_only_cited_page_is_returned(monkeypatch):
    docs = [
        Document(
            page_content="Cover page.",
            metadata={"source": "Seminar_Report_FBG_Designation_Removed.pdf", "page": 1},
        ),
        Document(
            page_content="Background.",
            metadata={"source": "Seminar_Report_FBG_Designation_Removed.pdf", "page": 7},
        ),
        Document(
            page_content="FBG reflects a specific wavelength.",
            metadata={"source": "Seminar_Report_FBG_Designation_Removed.pdf", "page": 13},
        ),
    ]

    result = _run_with_mocks(
        monkeypatch,
        docs,
        "An FBG reflects a specific Bragg wavelength [Source: Seminar_Report_FBG_Designation_Removed.pdf, page 13].",
    )

    assert result["sources"] == [
        {"source": "Seminar_Report_FBG_Designation_Removed.pdf", "page": 13}
    ]


def test_duplicate_citations_and_mixed_page_types_deduplicated(monkeypatch):
    docs = [
        Document(
            page_content="Chunk A.",
            metadata={"source": " report.pdf ", "page": "13"},
        ),
        Document(
            page_content="Chunk B.",
            metadata={"source": "report.pdf", "page": 13},
        ),
    ]

    result = _run_with_mocks(
        monkeypatch,
        docs,
        (
            "Fact one [Source: report.pdf, page 13]. "
            "Fact two [Source: report.pdf, Page 13]. "
            "Fact three [Source: REPORT.PDF, p. 13]."
        ),
    )

    assert result["sources"] == [{"source": "report.pdf", "page": 13}]


def test_multiple_distinct_pages_from_same_pdf_preserved_in_order(monkeypatch):
    docs = [
        Document(page_content="Intro.", metadata={"source": "fbg.pdf", "page": 1}),
        Document(page_content="Middle.", metadata={"source": "fbg.pdf", "page": 7}),
        Document(page_content="Core.", metadata={"source": "fbg.pdf", "page": 13}),
    ]

    result = _run_with_mocks(
        monkeypatch,
        docs,
        "Main idea [Source: fbg.pdf, page 13] builds on earlier theory [Source: fbg.pdf, page 7].",
    )

    assert result["sources"] == [
        {"source": "fbg.pdf", "page": 13},
        {"source": "fbg.pdf", "page": 7},
    ]


def test_unrelated_pdf_excluded_when_not_cited(monkeypatch):
    docs = [
        Document(page_content="FBG info.", metadata={"source": "fbg.pdf", "page": 5}),
        Document(page_content="Unrelated.", metadata={"source": "other_topic.pdf", "page": 2}),
    ]

    result = _run_with_mocks(
        monkeypatch,
        docs,
        "FBG details [Source: fbg.pdf, page 5].",
    )

    assert result["sources"] == [{"source": "fbg.pdf", "page": 5}]


def test_hallucinated_citation_rejected(monkeypatch):
    docs = [
        Document(page_content="Real chunk.", metadata={"source": "fbg.pdf", "page": 5}),
    ]

    result = _run_with_mocks(
        monkeypatch,
        docs,
        "Claim [Source: invented.pdf, page 99] and [Source: fbg.pdf, page 42].",
    )

    assert result["sources"] == []


def test_multiple_citations_in_single_bracket_and_ranges(monkeypatch):
    docs = [
        Document(page_content="P3.", metadata={"source": "a.pdf", "page": 3}),
        Document(page_content="P4.", metadata={"source": "a.pdf", "page": 4}),
        Document(page_content="P9.", metadata={"source": "b.pdf", "page": 9}),
    ]

    result = _run_with_mocks(
        monkeypatch,
        docs,
        "Combined [Source: a.pdf, pages 3-4; Source: b.pdf, page 9].",
    )

    assert result["sources"] == [
        {"source": "a.pdf", "page": 3},
        {"source": "a.pdf", "page": 4},
        {"source": "b.pdf", "page": 9},
    ]


def test_insufficient_info_clears_sources(monkeypatch):
    docs = [
        Document(page_content="Some text.", metadata={"source": "fbg.pdf", "page": 1}),
    ]

    result = _run_with_mocks(
        monkeypatch,
        docs,
        "I couldn't find enough information to answer this question in the retrieved PDF content.",
    )

    assert result["sources"] == []


def test_answer_without_citations_returns_empty_sources(monkeypatch):
    docs = [
        Document(page_content="Chunk.", metadata={"source": "fbg.pdf", "page": 1}),
        Document(page_content="Chunk.", metadata={"source": "fbg.pdf", "page": 7}),
    ]

    result = _run_with_mocks(
        monkeypatch,
        docs,
        "General summary without any inline source tags.",
    )

    assert result["sources"] == []


def test_no_retrieved_documents_returns_empty_sources(monkeypatch):
    result = _run_with_mocks(monkeypatch, [], "Unused")

    assert result["sources"] == []
    assert "couldn't find relevant information" in result["answer"].lower()
