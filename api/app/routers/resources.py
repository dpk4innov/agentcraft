import io

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlmodel import Session, select

from ..db import get_session
from ..models import AgentResource, Resource
from ..schemas import ResourceTextCreate
from ..services.ingestion import _lance_table, index_resource

router = APIRouter(prefix="/resources", tags=["resources"])


@router.get("")
def list_resources(session: Session = Depends(get_session)):
    return session.exec(select(Resource).where(Resource.status == "indexed")).all()


@router.post("/text")
def create_text_resource(payload: ResourceTextCreate, session: Session = Depends(get_session)):
    resource = Resource(name=payload.name, raw_text=payload.raw_text, status="indexing")
    session.add(resource)
    session.commit()
    session.refresh(resource)
    try:
        index_resource(session, resource)
        session.refresh(resource)
    except Exception:
        resource.status = "failed"
        session.add(resource)
        session.commit()
        raise
    return resource


@router.get("/{resource_id}")
def get_resource(resource_id: str, session: Session = Depends(get_session)):
    resource = session.get(Resource, resource_id)
    if not resource:
        raise HTTPException(status_code=404, detail="Resource not found")
    return resource


@router.post("/upload")
async def upload_resource(
    name: str = Form(...),
    file: UploadFile = File(...),
    session: Session = Depends(get_session),
):
    content = await file.read()
    filename = file.filename or ""

    if filename.lower().endswith(".pdf"):
        from pypdf import PdfReader
        reader = PdfReader(io.BytesIO(content))
        raw_text = "\n".join(page.extract_text() or "" for page in reader.pages)
    else:
        raw_text = content.decode("utf-8", errors="replace")

    if not raw_text.strip():
        raise HTTPException(status_code=422, detail="Could not extract text from file")

    resource = Resource(name=name, raw_text=raw_text, type=filename.rsplit(".", 1)[-1] if "." in filename else "text", status="indexing")
    session.add(resource)
    session.commit()
    session.refresh(resource)
    try:
        index_resource(session, resource)
        session.refresh(resource)
    except Exception:
        resource.status = "failed"
        session.add(resource)
        session.commit()
        raise
    return resource


@router.delete("/{resource_id}")
def delete_resource(resource_id: str, session: Session = Depends(get_session)):
    resource = session.get(Resource, resource_id)
    if not resource:
        raise HTTPException(status_code=404, detail="Resource not found")

    try:
        table = _lance_table()
        table.delete(f"resource_id = '{resource_id}'")
    except Exception:
        pass

    for link in session.exec(select(AgentResource).where(AgentResource.resource_id == resource_id)).all():
        session.delete(link)
    session.delete(resource)
    session.commit()
    return {"deleted": resource_id}
