import lancedb
import pyarrow as pa
from sqlmodel import Session

from ..config import settings
from ..models import Resource
from .embeddings import embed_text


def _lance_table():
    db = lancedb.connect(settings.chroma_path)
    schema = pa.schema([
        pa.field("id", pa.string()),
        pa.field("resource_id", pa.string()),
        pa.field("resource_name", pa.string()),
        pa.field("chunk_index", pa.int32()),
        pa.field("content", pa.string()),
        pa.field("vector", pa.list_(pa.float32(), settings.embedding_dim)),
    ])
    try:
        return db.create_table("resource_chunks", schema=schema, exist_ok=True)
    except Exception:
        db.drop_table("resource_chunks")
        return db.create_table("resource_chunks", schema=schema)


def chunk_text(text: str, chunk_size: int = 3000, overlap: int = 400) -> list[str]:
    clean = " ".join(text.split())
    if not clean:
        return []
    chunks: list[str] = []
    start = 0
    while start < len(clean):
        end = min(start + chunk_size, len(clean))
        chunks.append(clean[start:end])
        if end == len(clean):
            break
        start = max(end - overlap, start + 1)
    return chunks


def index_resource(session: Session, resource: Resource) -> None:
    chunks = chunk_text(resource.raw_text)
    table = _lance_table()

    rows = []
    for index, content in enumerate(chunks):
        embedding = embed_text(content)
        rows.append({
            "id": f"{resource.id}_{index}",
            "resource_id": resource.id,
            "resource_name": resource.name,
            "chunk_index": index,
            "content": content,
            "vector": [float(v) for v in embedding],
        })

    if rows:
        table.add(rows)

    resource.status = "indexed" if chunks else "failed"
    session.add(resource)
    session.commit()
