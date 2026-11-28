from datetime import date

from pydantic import BaseModel

from app.models.ticket import TicketType


class PriorityReportResponse(BaseModel):
    type: TicketType
    issued: int
    attended: int


class DailyReportResponse(BaseModel):
    date: date
    issued: int
    attended: int
    waiting: int
    by_type: list[PriorityReportResponse]


class HourlyReportResponse(BaseModel):
    hour: int
    issued: int


class DeskReportResponse(BaseModel):
    desk: str
    issued: int
    attended: int
    active: int
    average_service_seconds: int | None


class ReportSummaryResponse(BaseModel):
    start_date: date
    end_date: date
    issued: int
    attended: int
    waiting: int
    absent: int
    completion_rate: int
    average_wait_seconds: int | None
    average_service_seconds: int | None
    previous_issued: int
    by_type: list[PriorityReportResponse]
    hourly: list[HourlyReportResponse]
    desks: list[DeskReportResponse]
