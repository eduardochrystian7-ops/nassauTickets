from fastapi import APIRouter, Depends, Query
from sqlalchemy import desc, func, select
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models.ticket import Ticket
from app.schemas.ticket import TicketResponse

router = APIRouter(
    prefix="/api/v1/calls",
    tags=["Painel de Chamadas"],
)


@router.get(
    "",
    response_model=list[TicketResponse],
)
def list_recent_calls(
    limit: int = Query(default=5, ge=1, le=5),
    db: Session = Depends(get_db),
):
    last_call_time = func.coalesce(
        Ticket.second_called_at,
        Ticket.first_called_at,
    )

    return db.scalars(
        select(Ticket)
        .where(Ticket.first_called_at.is_not(None))
        .order_by(desc(last_call_time))
        .limit(limit)
    ).all()