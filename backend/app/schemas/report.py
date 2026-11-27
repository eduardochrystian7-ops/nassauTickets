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