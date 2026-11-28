from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from app.api.routes.attendance import router as attendance_router
from app.api.routes.auth import router as auth_router
from app.api.routes.calls import router as calls_router
from app.api.routes.reports import router as reports_router

from app.core.config import settings
from app.api.routes.tickets import router as tickets_router
from app.db.session import Base, engine
import app.models.ticket

app = FastAPI(
    title=settings.app_name,
    version="1.0.0",
)

app.include_router(tickets_router)
app.include_router(reports_router)
app.include_router(auth_router)

app.include_router(attendance_router)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        origin.strip()
        for origin in settings.cors_origins.split(",")
        if origin.strip()
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(calls_router)

@app.on_event("startup")
def create_database_tables():
    Base.metadata.create_all(bind=engine)

@app.get("/health")
def health_check():
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))

        return {
            "status": "ok",
            "database": "connected",
        }

    except SQLAlchemyError as error:
        raise HTTPException(
            status_code=503,
            detail="Não foi possível conectar ao MySQL.",
        ) from error
