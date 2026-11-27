from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models.ticket import Ticket, TicketAudit, TicketStatus, TicketType
from app.schemas.ticket import NextCallRequest, TicketResponse

router = APIRouter(
    prefix="/api/v1/attendance",
    tags=["Atendimento"],
)


@router.post(
    "/next",
    response_model=TicketResponse,
)
def call_next_ticket(
    payload: NextCallRequest,
    db: Session = Depends(get_db),
):
    last_called = db.scalar(
        select(Ticket)
        .where(Ticket.first_called_at.is_not(None))
        .order_by(desc(Ticket.first_called_at))
        .limit(1)
    )

    priorities = [TicketType.SP, TicketType.SE, TicketType.SG]

    if last_called and last_called.type == TicketType.SP:
        priorities = [TicketType.SE, TicketType.SG, TicketType.SP]

    ticket = None

    for ticket_type in priorities:
        ticket = db.scalar(
            select(Ticket)
            .where(
                Ticket.status == TicketStatus.AGUARDANDO,
                Ticket.type == ticket_type,
            )
            .order_by(Ticket.issued_at)
            .with_for_update(skip_locked=True)
            .limit(1)
        )

        if ticket:
            break

    if not ticket:
        raise HTTPException(
            status_code=404,
            detail="Não há senhas aguardando atendimento.",
        )

    previous_status = ticket.status.value

    ticket.status = TicketStatus.CHAMADA
    ticket.desk = payload.desk
    ticket.first_called_at = datetime.now()

    audit = TicketAudit(
        ticket_id=ticket.id,
        event_type="PRIMEIRA_CHAMADA",
        previous_status=previous_status,
        new_status=TicketStatus.CHAMADA.value,
        desk=payload.desk,
    )

    db.add(audit)
    db.commit()
    db.refresh(ticket)

    return ticket