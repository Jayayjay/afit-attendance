import csv
import io
import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import StreamingResponse
from passlib.context import CryptContext
from sqlalchemy.orm import Session as DBSession

import fabric_service as fabric
from database import get_db
from deps import require_admin
from models import Course, Enrollment, Role, User
from schemas import (
    CourseCreate,
    CourseOut,
    CreateUserRequest,
    EligibilityRow,
    UserOut,
)

router = APIRouter(prefix="/api/admin", tags=["admin"])
pwd_ctx = CryptContext(schemes=["bcrypt"], deprecated="auto")


# ─── users ───────────────────────────────────────────────────────────────────

@router.get("/users", response_model=list[UserOut])
def list_users(
    db: DBSession = Depends(get_db),
    _: User = Depends(require_admin),
):
    return db.query(User).all()


@router.post("/users", response_model=UserOut, status_code=status.HTTP_201_CREATED)
def create_user(
    body: CreateUserRequest,
    db: DBSession = Depends(get_db),
    _: User = Depends(require_admin),
):
    if db.query(User).filter(User.email == body.email).first():
        raise HTTPException(status_code=400, detail="Email already registered")

    user = User(
        id=str(uuid.uuid4()),
        full_name=body.full_name,
        email=body.email,
        hashed_password=pwd_ctx.hash(body.password),
        role=body.role,
        matric_no=body.matric_no if body.role == Role.student else None,
        staff_id=body.staff_id if body.role in (Role.lecturer, Role.admin) else None,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


@router.patch("/users/{user_id}/deactivate", response_model=UserOut)
def deactivate_user(
    user_id: str,
    db: DBSession = Depends(get_db),
    _: User = Depends(require_admin),
):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    user.is_active = False
    db.commit()
    db.refresh(user)
    return user


# ─── courses ─────────────────────────────────────────────────────────────────

@router.get("/courses", response_model=list[CourseOut])
def list_courses(
    db: DBSession = Depends(get_db),
    _: User = Depends(require_admin),
):
    return db.query(Course).all()


@router.post("/courses", response_model=CourseOut, status_code=status.HTTP_201_CREATED)
def create_course(
    body: CourseCreate,
    db: DBSession = Depends(get_db),
    _: User = Depends(require_admin),
):
    if db.query(Course).filter(Course.course_code == body.course_code).first():
        raise HTTPException(status_code=400, detail="Course code already exists")

    lecturer = db.query(User).filter(
        User.id == body.lecturer_id, User.role == Role.lecturer,
    ).first()
    if not lecturer:
        raise HTTPException(status_code=404, detail="Lecturer not found")

    course = Course(
        id=str(uuid.uuid4()),
        title=body.title,
        course_code=body.course_code,
        lecturer_id=body.lecturer_id,
        total_sessions=body.total_sessions,
    )
    db.add(course)
    db.commit()
    db.refresh(course)
    return course


@router.post("/courses/{course_id}/enroll/{student_id}", status_code=status.HTTP_201_CREATED)
def enroll_student(
    course_id: str,
    student_id: str,
    db: DBSession = Depends(get_db),
    _: User = Depends(require_admin),
):
    course = db.query(Course).filter(Course.id == course_id).first()
    if not course:
        raise HTTPException(status_code=404, detail="Course not found")

    student = db.query(User).filter(User.id == student_id, User.role == Role.student).first()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")

    existing = db.query(Enrollment).filter(
        Enrollment.student_id == student_id,
        Enrollment.course_id == course_id,
    ).first()
    if existing:
        raise HTTPException(status_code=409, detail="Already enrolled")

    enrollment = Enrollment(
        id=str(uuid.uuid4()),
        student_id=student_id,
        course_id=course_id,
    )
    db.add(enrollment)
    db.commit()
    return {"status": "enrolled"}


# ─── eligibility ─────────────────────────────────────────────────────────────

@router.get("/eligibility/{course_id}", response_model=list[EligibilityRow])
def eligibility_report(
    course_id: str,
    export: bool = False,
    db: DBSession = Depends(get_db),
    _: User = Depends(require_admin),
):
    course = db.query(Course).filter(Course.id == course_id).first()
    if not course:
        raise HTTPException(status_code=404, detail="Course not found")

    enrollments = (
        db.query(Enrollment)
        .filter(Enrollment.course_id == course_id)
        .join(User, Enrollment.student_id == User.id)
        .all()
    )

    rows: list[EligibilityRow] = []
    for enr in enrollments:
        student: User = enr.student
        summary = fabric.get_course_summary(
            course_id=course_id,
            student_id=student.id,
            total_sessions=course.total_sessions,
        )
        rows.append(EligibilityRow(
            student_id=student.id,
            full_name=student.full_name,
            matric_no=student.matric_no,
            present=summary["present"],
            total=summary["total"],
            percentage=summary["percentage"],
            is_eligible=summary["isEligible"],
        ))

    if export:
        return _csv_response(rows, course.course_code)

    return rows


def _csv_response(rows: list[EligibilityRow], course_code: str) -> StreamingResponse:
    buf = io.StringIO()
    writer = csv.DictWriter(buf, fieldnames=[
        "student_id", "full_name", "matric_no",
        "present", "total", "percentage", "is_eligible",
    ])
    writer.writeheader()
    for r in rows:
        writer.writerow(r.model_dump())
    buf.seek(0)
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f"attachment; filename=eligibility_{course_code}.csv"},
    )
