from datetime import datetime, time, timedelta

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models.ticket import Ticket, TicketAudit, TicketStatus, TicketType
from app.schemas.attendance import AttendanceDashboardResponse, QueueSummaryResponse
from app.schemas.ticket import NextCallRequest, TicketResponse

router = APIRouter(
    prefix="/api/v1/attendance",
    tags=["Atendimento"],
)


@router.get("/dashboard", response_model=AttendanceDashboardResponse)
def get_attendance_dashboard(db: Session = Depends(get_db)):
    today_start = datetime.combine(datetime.today().date(), time.min)
    tomorrow_start = today_start + timedelta(days=1)
    tickets = db.scalars(
        select(Ticket).where(
            Ticket.issued_at >= today_start,
            Ticket.issued_at < tomorrow_start,
        )
    ).all()

    waiting_tickets = [ticket for ticket in tickets if ticket.status == TicketStatus.AGUARDANDO]
    attended_tickets = [ticket for ticket in tickets if ticket.status == TicketStatus.ATENDIDA]
    wait_durations = [
        (ticket.first_called_at - ticket.issued_at).total_seconds()
        for ticket in tickets
        if ticket.first_called_at and ticket.issued_at
    ]
    service_durations = [
        (ticket.finished_at - ticket.started_at).total_seconds()
        for ticket in attended_tickets
        if ticket.started_at and ticket.finished_at
    ]

    return AttendanceDashboardResponse(
        waiting=len(waiting_tickets),
        attended_today=len(attended_tickets),
        average_wait_seconds=round(sum(wait_durations) / len(wait_durations)) if wait_durations else None,
        average_service_seconds=round(sum(service_durations) / len(service_durations)) if service_durations else None,
        queues=[
            QueueSummaryResponse(
                type=ticket_type,
                waiting=sum(ticket.type == ticket_type for ticket in waiting_tickets),
            )
            for ticket_type in TicketType
        ],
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
