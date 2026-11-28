from datetime import date, datetime, time, timedelta

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import case, func, select
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models.ticket import Ticket, TicketStatus, TicketType
from app.schemas.report import (
    DailyReportResponse,
    DeskReportResponse,
    HourlyReportResponse,
    PriorityReportResponse,
    ReportSummaryResponse,
)

router = APIRouter(
    prefix="/api/v1/reports",
    tags=["Relatórios"],
)


@router.get("/summary", response_model=ReportSummaryResponse)
def get_report_summary(
    start_date: date = Query(default_factory=date.today),
    end_date: date = Query(default_factory=date.today),
    db: Session = Depends(get_db),
):
    if end_date < start_date:
        raise HTTPException(status_code=422, detail="A data final não pode ser anterior à inicial.")
    if (end_date - start_date).days > 366:
        raise HTTPException(status_code=422, detail="O período máximo é de 366 dias.")

    start = datetime.combine(start_date, time.min)
    end = datetime.combine(end_date + timedelta(days=1), time.min)
    duration = end - start
    previous_start = start - duration

    tickets = db.scalars(
        select(Ticket).where(Ticket.issued_at >= start, Ticket.issued_at < end)
    ).all()
    previous_issued = db.scalar(
        select(func.count(Ticket.id)).where(
            Ticket.issued_at >= previous_start,
            Ticket.issued_at < start,
        )
    ) or 0

    attended = [ticket for ticket in tickets if ticket.status == TicketStatus.ATENDIDA]
    waiting = [ticket for ticket in tickets if ticket.status == TicketStatus.AGUARDANDO]
    absent = [ticket for ticket in tickets if ticket.status == TicketStatus.NAO_COMPARECEU]
    wait_durations = [
        (ticket.first_called_at - ticket.issued_at).total_seconds()
        for ticket in tickets if ticket.first_called_at
    ]
    service_durations = [
        (ticket.finished_at - ticket.started_at).total_seconds()
        for ticket in attended if ticket.started_at and ticket.finished_at
    ]
    active_statuses = {TicketStatus.CHAMADA, TicketStatus.CHAMADA_NOVAMENTE, TicketStatus.EM_ATENDIMENTO}

    by_type = []
    for ticket_type in TicketType:
        typed = [ticket for ticket in tickets if ticket.type == ticket_type]
        by_type.append(PriorityReportResponse(
            type=ticket_type,
            issued=len(typed),
            attended=sum(ticket.status == TicketStatus.ATENDIDA for ticket in typed),
        ))

    hourly = [HourlyReportResponse(
        hour=hour,
        issued=sum(ticket.issued_at.hour == hour for ticket in tickets),
    ) for hour in range(24)]

    desk_names = sorted({ticket.desk for ticket in tickets if ticket.desk})
    desks = []
    for desk_name in desk_names:
        desk_tickets = [ticket for ticket in tickets if ticket.desk == desk_name]
        desk_service = [
            (ticket.finished_at - ticket.started_at).total_seconds()
            for ticket in desk_tickets if ticket.started_at and ticket.finished_at
        ]
        desks.append(DeskReportResponse(
            desk=desk_name,
            issued=len(desk_tickets),
            attended=sum(ticket.status == TicketStatus.ATENDIDA for ticket in desk_tickets),
            active=sum(ticket.status in active_statuses for ticket in desk_tickets),
            average_service_seconds=round(sum(desk_service) / len(desk_service)) if desk_service else None,
        ))

    return ReportSummaryResponse(
        start_date=start_date,
        end_date=end_date,
        issued=len(tickets),
        attended=len(attended),
        waiting=len(waiting),
        absent=len(absent),
        completion_rate=round(len(attended) / len(tickets) * 100) if tickets else 0,
        average_wait_seconds=round(sum(wait_durations) / len(wait_durations)) if wait_durations else None,
        average_service_seconds=round(sum(service_durations) / len(service_durations)) if service_durations else None,
        previous_issued=previous_issued,
        by_type=by_type,
        hourly=hourly,
        desks=desks,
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
