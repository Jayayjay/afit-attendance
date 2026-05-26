from datetime import datetime
from typing import Optional
from pydantic import BaseModel, EmailStr, field_validator
from models import Role, SessionStatus


# ─── auth ────────────────────────────────────────────────────────────────────

class RegisterRequest(BaseModel):
    full_name: str
    email: EmailStr
    password: str
    role: Role
    matric_no: Optional[str] = None
    staff_id: Optional[str] = None

    @field_validator("matric_no")
    @classmethod
    def matric_required_for_student(cls, v, info):
        if info.data.get("role") == Role.student and not v:
            raise ValueError("matric_no is required for students")
        return v


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"


class UserOut(BaseModel):
    id: str
    full_name: str
    email: str
    role: Role
    matric_no: Optional[str]
    staff_id: Optional[str]
    is_active: bool
    created_at: datetime

    model_config = {"from_attributes": True}


# ─── courses ─────────────────────────────────────────────────────────────────

class CourseCreate(BaseModel):
    title: str
    course_code: str
    lecturer_id: str
    total_sessions: int = 0


class CourseOut(BaseModel):
    id: str
    title: str
    course_code: str
    lecturer_id: str
    total_sessions: int
    is_active: bool
    created_at: datetime

    model_config = {"from_attributes": True}


# ─── sessions ────────────────────────────────────────────────────────────────

class OpenSessionRequest(BaseModel):
    course_id: str
    geofence_lat: float
    geofence_lng: float
    geofence_radius: float   # metres


class SessionOut(BaseModel):
    id: str
    course_id: str
    lecturer_id: str
    nonce: str
    nonce_expires_at: datetime
    status: SessionStatus
    geofence_lat: float
    geofence_lng: float
    geofence_radius: float
    opened_at: datetime
    closed_at: Optional[datetime]

    model_config = {"from_attributes": True}


class QRPayload(BaseModel):
    session_id: str
    nonce: str
    expires_at: datetime
    qr_svg: str   # inline SVG string


# ─── attendance ───────────────────────────────────────────────────────────────

class MarkAttendanceRequest(BaseModel):
    session_id: str
    nonce: str
    latitude: float
    longitude: float


class AttendanceRecordOut(BaseModel):
    record_id: str
    session_id: str
    student_id: str
    marked_at: int    # unix nano from chain
    student_lat: float
    student_lng: float


class AttendanceSummaryOut(BaseModel):
    student_id: str
    course_id: str
    present: int
    total: int
    percentage: float
    is_eligible: bool


class AuditEntryOut(BaseModel):
    tx_id: str
    timestamp: int
    is_delete: bool
    value: Optional[AttendanceRecordOut]


# ─── admin ───────────────────────────────────────────────────────────────────

class CreateUserRequest(BaseModel):
    full_name: str
    email: EmailStr
    password: str
    role: Role
    matric_no: Optional[str] = None
    staff_id: Optional[str] = None


class EligibilityRow(BaseModel):
    student_id: str
    full_name: str
    matric_no: Optional[str]
    present: int
    total: int
    percentage: float
    is_eligible: bool
