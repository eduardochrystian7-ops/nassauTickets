from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models.ticket import Ticket, TicketAudit, TicketStatus
from app.schemas.ticket import TicketCreate, TicketResponse

router = APIRouter(
    prefix="/api/v1/tickets",
    tags=["Senhas"],
)


@router.post(
    "",
    response_model=TicketResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_ticket(
    payload: TicketCreate,
    db: Session = Depends(get_db),
):
    today_code = datetime.now().strftime("%y%m%d")
    prefix = f"{today_code}-{payload.type.value}"

    last_ticket = db.scalar(
        select(Ticket)
        .where(Ticket.code.like(f"{prefix}%"))
        .order_by(desc(Ticket.id))
        .limit(1)
    )

    last_sequence = int(last_ticket.code[-3:]) if last_ticket else 0
    code = f"{prefix}{last_sequence + 1:03d}"

    ticket = Ticket(
        code=code,
        type=payload.type,
        status=TicketStatus.AGUARDANDO,
    )

    db.add(ticket)
    db.flush()

    audit = TicketAudit(
        ticket_id=ticket.id,
        event_type="SENHA_EMITIDA",
        previous_status=None,
        new_status=TicketStatus.AGUARDANDO.value,
    )

    db.add(audit)
    db.commit()
    db.refresh(ticket)

    return ticket


@router.get(
    "",
    response_model=list[TicketResponse],
)
def list_tickets(
    db: Session = Depends(get_db),
):
    return db.scalars(
        select(Ticket).order_by(desc(Ticket.issued_at))
    ).all()

def get_ticket_or_404(
    ticket_id: int,
    db: Session,
) -> Ticket:
    ticket = db.get(Ticket, ticket_id)

    if not ticket:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Senha não encontrada.",
        )

    return ticket


def register_audit(
    ticket: Ticket,
    event_type: str,
    previous_status: TicketStatus,
    db: Session,
):
    audit = TicketAudit(
        ticket_id=ticket.id,
        event_type=event_type,
        previous_status=previous_status.value,
        new_status=ticket.status.value,
        desk=ticket.desk,
    )

    db.add(audit)


@router.patch(
    "/{ticket_id}/recall",
    response_model=TicketResponse,
)
def recall_ticket(
    ticket_id: int,
    db: Session = Depends(get_db),
):
    ticket = get_ticket_or_404(ticket_id, db)

    if ticket.status != TicketStatus.CHAMADA:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Somente uma senha chamada pode ser chamada novamente.",
        )

    previous_status = ticket.status

    ticket.status = TicketStatus.CHAMADA_NOVAMENTE
    ticket.second_called_at = datetime.now()

    register_audit(
        ticket=ticket,
        event_type="SEGUNDA_CHAMADA",
        previous_status=previous_status,
        db=db,
    )

    db.commit()
    db.refresh(ticket)

    return ticket


@router.patch(
    "/{ticket_id}/absent",
    response_model=TicketResponse,
)
def mark_ticket_absent(
    ticket_id: int,
    db: Session = Depends(get_db),
):
    ticket = get_ticket_or_404(ticket_id, db)

    if ticket.status not in [
        TicketStatus.CHAMADA,
        TicketStatus.CHAMADA_NOVAMENTE,
    ]:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Somente uma senha chamada pode ser marcada como ausente.",
        )

    previous_status = ticket.status
    ticket.status = TicketStatus.NAO_COMPARECEU

    register_audit(
        ticket=ticket,
        event_type="NAO_COMPARECEU",
        previous_status=previous_status,
        db=db,
    )

    db.commit()
    db.refresh(ticket)

    return ticket


@router.patch(
    "/{ticket_id}/start",
    response_model=TicketResponse,
)
def start_attendance(
    ticket_id: int,
    db: Session = Depends(get_db),
):
    ticket = get_ticket_or_404(ticket_id, db)

    allowed_statuses = [
        TicketStatus.CHAMADA,
        TicketStatus.CHAMADA_NOVAMENTE,
    ]

    if ticket.status not in allowed_statuses:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A senha precisa estar chamada para iniciar o atendimento.",
        )

    previous_status = ticket.status

    ticket.status = TicketStatus.EM_ATENDIMENTO
    ticket.started_at = datetime.now()

    register_audit(
        ticket=ticket,
        event_type="ATENDIMENTO_INICIADO",
        previous_status=previous_status,
        db=db,
    )

    db.commit()
    db.refresh(ticket)

    return ticket


@router.patch(
    "/{ticket_id}/finish",
    response_model=TicketResponse,
)
def finish_attendance(
    ticket_id: int,
    db: Session = Depends(get_db),
):
    ticket = get_ticket_or_404(ticket_id, db)

    if ticket.status != TicketStatus.EM_ATENDIMENTO:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A senha precisa estar em atendimento para ser finalizada.",
        )

    previous_status = ticket.status

    ticket.status = TicketStatus.ATENDIDA
    ticket.finished_at = datetime.now()

    register_audit(
        ticket=ticket,
        event_type="ATENDIMENTO_FINALIZADO",
        previous_status=previous_status,
        db=db,
    )

    db.commit()
    db.refresh(ticket)

    return ticket