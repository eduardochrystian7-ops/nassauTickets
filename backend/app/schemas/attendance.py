from pydantic import BaseModel

from app.models.ticket import TicketType


class QueueSummaryResponse(BaseModel):
    type: TicketType
    waiting: int


class AttendanceDashboardResponse(BaseModel):
    waiting: int
    attended_today: int
    average_wait_seconds: int | None
    average_service_seconds: int | None
    queues: list[QueueSummaryResponse]
