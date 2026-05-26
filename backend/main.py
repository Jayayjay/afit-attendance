from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from dotenv import load_dotenv
import os

load_dotenv()

from database import engine, Base
from routes import auth, sessions, attendance, admin

# create tables on startup
Base.metadata.create_all(bind=engine)

app = FastAPI(
    title="AFIT Blockchain Attendance API",
    version="1.0.0",
    description="Tamper-proof attendance backed by Hyperledger Fabric",
)

cors_origins = os.getenv("CORS_ORIGINS", "http://localhost:3000").split(",")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in cors_origins],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(sessions.router)
app.include_router(attendance.router)
app.include_router(admin.router)


@app.get("/health")
def health():
    return {"status": "ok"}
