from datetime import date, datetime, time, timedelta

from fastapi import APIRouter, Depends
from sqlalchemy import case, func, select
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models.ticket import Ticket, TicketStatus, TicketType
from app.schemas.report import DailyReportResponse, PriorityReportResponse

router = APIRouter(
    prefix="/api/v1/reports",
    tags=["Relatórios"],
)


@router.get(
    "/daily",
    response_model=DailyReportResponse,
)
def get_daily_report(
    db: Session = Depends(get_db),
):
    report_date = date.today()

    start_of_day = datetime.combine(
        report_date,
        time.min,
    )

    start_of_next_day = start_of_day + timedelta(days=1)

    issued_count = func.count(Ticket.id)

    attended_count = func.coalesce(
        func.sum(
            case(
                (Ticket.status == TicketStatus.ATENDIDA, 1),
                else_=0,
            )
        ),
        0,
    )

    waiting_count = func.coalesce(
        func.sum(
            case(
                (Ticket.status == TicketStatus.AGUARDANDO, 1),
                else_=0,
            )
        ),
        0,
    )

    summary = db.execute(
        select(
            issued_count,
            attended_count,
            waiting_count,
        ).where(
            Ticket.issued_at >= start_of_day,
            Ticket.issued_at < start_of_next_day,
        )
    ).one()

    priority_rows = db.execute(
        select(
            Ticket.type,
            func.count(Ticket.id),
            attended_count,
        )
        .where(
            Ticket.issued_at >= start_of_day,
            Ticket.issued_at < start_of_next_day,
        )
        .group_by(Ticket.type)
    ).all()

    reports_by_type = {
        ticket_type: {
            "type": ticket_type,
            "issued": 0,
            "attended": 0,
        }
        for ticket_type in TicketType
    }

    for ticket_type, issued, attended in priority_rows:
        reports_by_type[ticket_type] = {
            "type": ticket_type,
            "issued": issued,
            "attended": attended,
        }

    return DailyReportResponse(
        date=report_date,
        issued=summary[0],
        attended=summary[1],
        waiting=summary[2],
        by_type=[
            PriorityReportResponse(**report)
            for report in reports_by_type.values()
        ],
    )