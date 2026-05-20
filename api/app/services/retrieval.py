import lancedb
from sqlmodel import Session

from ..config import settings
from .embeddings import embed_query


def _lance_table():
    db = lancedb.connect(settings.chroma_path)
    return db.open_table("resource_chunks")


def retrieve_context(session: Session, resource_ids: list[str], query: str, limit: int = 6) -> list[dict]:
    if not resource_ids:
        return []

    try:
        table = _lance_table()
    except Exception:
        return []

    query_embedding = embed_query(query)

    id_filter = " OR ".join(f"resource_id = '{rid}'" for rid in resource_ids)
    results = (
        table.search(query_embedding, vector_column_name="vector")
        .where(id_filter)
        .limit(limit)
        .to_list()
    )

    return [
        {
            "resource_id": row["resource_id"],
            "resource_name": row["resource_name"],
            "content": row["content"],
            "content_preview": row["content"][:280],
        }
        for row in results
    ]
