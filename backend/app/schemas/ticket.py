from datetime import datetime

from pydantic import BaseModel, ConfigDict

from app.models.ticket import TicketStatus, TicketType


class TicketCreate(BaseModel):
    type: TicketType


class TicketResponse(BaseModel):
    id: int
    code: str
    type: TicketType
    status: TicketStatus
    desk: str | None
    issued_at: datetime
    first_called_at: datetime | None
    second_called_at: datetime | None
    started_at: datetime | None
    finished_at: datetime | None

    model_config = ConfigDict(from_attributes=True)
class NextCallRequest(BaseModel):
    desk: str = "Guichê 02"