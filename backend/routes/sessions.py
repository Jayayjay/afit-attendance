import io
import secrets
import uuid
from datetime import datetime, timedelta, timezone

import qrcode
import qrcode.image.svg
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import Response
from sqlalchemy.orm import Session as DBSession

import fabric_service as fabric
from database import get_db
from deps import require_lecturer, require_lecturer_or_admin
from models import Course, Enrollment, Session, SessionStatus, User
from schemas import (
    AttendanceRecordOut,
    OpenSessionRequest,
    QRPayload,
    SessionOut,
)

router = APIRouter(prefix="/api/sessions", tags=["sessions"])

NONCE_TTL_SECONDS = 30


def _generate_nonce() -> str:
    return secrets.token_hex(16)


def _make_qr_svg(payload: str) -> str:
    factory = qrcode.image.svg.SvgPathImage
    img = qrcode.make(payload, image_factory=factory)
    buf = io.BytesIO()
    img.save(buf)
    return buf.getvalue().decode("utf-8")


@router.post("/open", response_model=SessionOut)
def open_session(
    body: OpenSessionRequest,
    db: DBSession = Depends(get_db),
    current_user: User = Depends(require_lecturer),
):
    course = db.query(Course).filter(
        Course.id == body.course_id,
        Course.lecturer_id == current_user.id,
        Course.is_active == True,
    ).first()
    if not course:
        raise HTTPException(status_code=404, detail="Course not found or not yours")

    # check no active session already open for this course
    active = db.query(Session).filter(
        Session.course_id == body.course_id,
        Session.status == SessionStatus.active,
    ).first()
    if active:
        raise HTTPException(status_code=409, detail=f"Session {active.id} is already open for this course")

    session_id = str(uuid.uuid4())
    nonce = _generate_nonce()
    now = datetime.now(timezone.utc)
    expires_at = now + timedelta(seconds=NONCE_TTL_SECONDS)

    # write to Fabric first
    fabric.open_session(
        session_id=session_id,
        course_id=body.course_id,
        lecturer_id=current_user.id,
        lat=body.geofence_lat,
        lng=body.geofence_lng,
        radius=body.geofence_radius,
    )

    session = Session(
        id=session_id,
        course_id=body.course_id,
        lecturer_id=current_user.id,
        nonce=nonce,
        nonce_expires_at=expires_at,
        status=SessionStatus.active,
        geofence_lat=body.geofence_lat,
        geofence_lng=body.geofence_lng,
        geofence_radius=body.geofence_radius,
    )
    db.add(session)

    # increment total_sessions counter on course
    course.total_sessions += 1

    db.commit()
    db.refresh(session)
    return session


@router.get("/{session_id}/qr", response_model=QRPayload)
def get_qr(
    session_id: str,
    db: DBSession = Depends(get_db),
    current_user: User = Depends(require_lecturer),
):
    session = _get_active_session(session_id, db)
    if session.lecturer_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not your session")

    now = datetime.now(timezone.utc)
    # rotate nonce if expired
    if session.nonce_expires_at <= now:
        session.nonce = _generate_nonce()
        session.nonce_expires_at = now + timedelta(seconds=NONCE_TTL_SECONDS)
        db.commit()
        db.refresh(session)

    payload_str = f"{session.id}:{session.nonce}"
    return QRPayload(
        session_id=session.id,
        nonce=session.nonce,
        expires_at=session.nonce_expires_at,
        qr_svg=_make_qr_svg(payload_str),
    )


@router.post("/{session_id}/close", response_model=SessionOut)
def close_session(
    session_id: str,
    db: DBSession = Depends(get_db),
    current_user: User = Depends(require_lecturer),
):
    session = _get_active_session(session_id, db)
    if session.lecturer_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not your session")

    fabric.close_session(session_id)

    session.status = SessionStatus.closed
    session.closed_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(session)
    return session


@router.get("/{session_id}/roster", response_model=list[AttendanceRecordOut])
def get_roster(
    session_id: str,
    db: DBSession = Depends(get_db),
    _: User = Depends(require_lecturer_or_admin),
):
    # session must exist in our DB (active or closed)
    session = db.query(Session).filter(Session.id == session_id).first()
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")

    records = fabric.get_session_attendance(session_id)
    return [
        AttendanceRecordOut(
            record_id=r["recordId"],
            session_id=r["sessionId"],
            student_id=r["studentId"],
            marked_at=r["markedAt"],
            student_lat=r["studentLat"],
            student_lng=r["studentLng"],
        )
        for r in records
    ]


# ─── helper ───────────────────────────────────────────────────────────────────

def _get_active_session(session_id: str, db: DBSession) -> Session:
    session = db.query(Session).filter(
        Session.id == session_id,
        Session.status == SessionStatus.active,
    ).first()
    if not session:
        raise HTTPException(status_code=404, detail="Active session not found")
    return session
