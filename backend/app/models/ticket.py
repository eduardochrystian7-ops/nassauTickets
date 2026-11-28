from datetime import datetime
from enum import Enum

from sqlalchemy import DateTime, ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.session import Base


class TicketType(str, Enum):
    SP = "SP"
    SE = "SE"
    SG = "SG"


class TicketStatus(str, Enum):
    AGUARDANDO = "AGUARDANDO"
    CHAMADA = "CHAMADA"
    CHAMADA_NOVAMENTE = "CHAMADA_NOVAMENTE"
    EM_ATENDIMENTO = "EM_ATENDIMENTO"
    ATENDIDA = "ATENDIDA"
    NAO_COMPARECEU = "NAO_COMPARECEU"


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    full_name: Mapped[str] = mapped_column(String(120))
    email: Mapped[str] = mapped_column(String(160), unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    created_at: Mapped[datetime] = mapped_column(
        DateTime,
        default=datetime.now,
    )


class Attendant(Base):
    __tablename__ = "attendants"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(120))
    email: Mapped[str] = mapped_column(String(160), unique=True)
    role: Mapped[str] = mapped_column(String(30), default="ATENDENTE")
    created_at: Mapped[datetime] = mapped_column(
        DateTime,
        default=datetime.now,
    )

    tickets: Mapped[list["Ticket"]] = relationship(
        back_populates="attendant",
    )


class Ticket(Base):
    __tablename__ = "tickets"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    code: Mapped[str] = mapped_column(
        String(16),
        unique=True,
        index=True,
    )
    type: Mapped[TicketType] = mapped_column()
    status: Mapped[TicketStatus] = mapped_column(
        default=TicketStatus.AGUARDANDO,
        index=True,
    )
    desk: Mapped[str | None] = mapped_column(String(30), nullable=True)

    issued_at: Mapped[datetime] = mapped_column(
        DateTime,
        default=datetime.now,
    )
    first_called_at: Mapped[datetime | None] = mapped_column(
        DateTime,
        nullable=True,
    )
    second_called_at: Mapped[datetime | None] = mapped_column(
        DateTime,
        nullable=True,
    )
    started_at: Mapped[datetime | None] = mapped_column(
        DateTime,
        nullable=True,
    )
    finished_at: Mapped[datetime | None] = mapped_column(
        DateTime,
        nullable=True,
    )

    attendant_id: Mapped[int | None] = mapped_column(
        ForeignKey("attendants.id"),
        nullable=True,
    )

    attendant: Mapped["Attendant | None"] = relationship(
        back_populates="tickets",
    )
    audit_entries: Mapped[list["TicketAudit"]] = relationship(
        back_populates="ticket",
    )


class TicketAudit(Base):
    __tablename__ = "ticket_audit"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    ticket_id: Mapped[int] = mapped_column(
        ForeignKey("tickets.id"),
        index=True,
    )
    event_type: Mapped[str] = mapped_column(String(40))
    previous_status: Mapped[str | None] = mapped_column(
        String(30),
        nullable=True,
    )
    new_status: Mapped[str] = mapped_column(String(30))
    desk: Mapped[str | None] = mapped_column(
        String(30),
        nullable=True,
    )
    occurred_at: Mapped[datetime] = mapped_column(
        DateTime,
        default=datetime.now,
    )

    ticket: Mapped["Ticket"] = relationship(
        back_populates="audit_entries",
    )
