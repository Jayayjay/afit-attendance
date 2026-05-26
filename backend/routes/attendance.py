from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session as DBSession

import fabric_service as fabric
from database import get_db
from deps import require_admin, require_student
from models import Course, Enrollment, Session, SessionStatus, User
from schemas import (
    AttendanceRecordOut,
    AttendanceSummaryOut,
    AuditEntryOut,
    MarkAttendanceRequest,
)

router = APIRouter(prefix="/api/attendance", tags=["attendance"])


@router.post("/mark", response_model=dict)
def mark_attendance(
    body: MarkAttendanceRequest,
    db: DBSession = Depends(get_db),
    current_user: User = Depends(require_student),
):
    session = db.query(Session).filter(
        Session.id == body.session_id,
        Session.status == SessionStatus.active,
    ).first()
    if not session:
        raise HTTPException(status_code=404, detail="Active session not found")

    # verify student is enrolled in the course
    enrolled = db.query(Enrollment).filter(
        Enrollment.student_id == current_user.id,
        Enrollment.course_id == session.course_id,
    ).first()
    if not enrolled:
        raise HTTPException(status_code=403, detail="Not enrolled in this course")

    # delegate all anti-spoofing checks to the chaincode
    result = fabric.mark_attendance(
        session_id=body.session_id,
        student_id=current_user.id,
        nonce=body.nonce,
        lat=body.latitude,
        lng=body.longitude,
    )
    return result


@router.get("/my/{course_id}", response_model=AttendanceSummaryOut)
def my_attendance(
    course_id: str,
    db: DBSession = Depends(get_db),
    current_user: User = Depends(require_student),
):
    course = db.query(Course).filter(Course.id == course_id, Course.is_active == True).first()
    if not course:
        raise HTTPException(status_code=404, detail="Course not found")

    enrolled = db.query(Enrollment).filter(
        Enrollment.student_id == current_user.id,
        Enrollment.course_id == course_id,
    ).first()
    if not enrolled:
        raise HTTPException(status_code=403, detail="Not enrolled in this course")

    summary = fabric.get_course_summary(
        course_id=course_id,
        student_id=current_user.id,
        total_sessions=course.total_sessions,
    )
    return AttendanceSummaryOut(
        student_id=summary["studentId"],
        course_id=summary["courseId"],
        present=summary["present"],
        total=summary["total"],
        percentage=summary["percentage"],
        is_eligible=summary["isEligible"],
    )


@router.get("/audit/{record_id}", response_model=list[AuditEntryOut])
def audit_trail(
    record_id: str,
    _: User = Depends(require_admin),
):
    entries = fabric.get_audit_trail(record_id)
    result = []
    for e in entries:
        value = None
        if e.get("value"):
            v = e["value"]
            value = AttendanceRecordOut(
                record_id=v["recordId"],
                session_id=v["sessionId"],
                student_id=v["studentId"],
                marked_at=v["markedAt"],
                student_lat=v["studentLat"],
                student_lng=v["studentLng"],
            )
        result.append(AuditEntryOut(
            tx_id=e["txId"],
            timestamp=e["timestamp"],
            is_delete=e["isDelete"],
            value=value,
        ))
    return result
