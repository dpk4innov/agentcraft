from fastapi import APIRouter, Depends, HTTPException
from sqlmodel import Session, select

from ..db import get_session
from ..models import Ticket

router = APIRouter(prefix="/tickets", tags=["tickets"])


@router.get("")
def list_tickets(session: Session = Depends(get_session)):
    return session.exec(select(Ticket).order_by(Ticket.created_at.desc())).all()


@router.get("/{ticket_id}")
def get_ticket(ticket_id: str, session: Session = Depends(get_session)):
    ticket = session.get(Ticket, ticket_id)
    if not ticket:
        raise HTTPException(status_code=404, detail="Ticket not found")
    return ticket
