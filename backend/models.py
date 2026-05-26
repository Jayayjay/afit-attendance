from datetime import datetime, timezone
from sqlalchemy import (
    Column, String, Integer, Float, Boolean, DateTime,
    ForeignKey, UniqueConstraint, Enum as SAEnum
)
from sqlalchemy.orm import relationship
import enum

from database import Base


class Role(str, enum.Enum):
    student = "student"
    lecturer = "lecturer"
    admin = "admin"


class User(Base):
    __tablename__ = "users"

    id = Column(String, primary_key=True)          # UUID generated in route
    full_name = Column(String, nullable=False)
    email = Column(String, unique=True, nullable=False, index=True)
    hashed_password = Column(String, nullable=False)
    role = Column(SAEnum(Role), nullable=False)
    matric_no = Column(String, unique=True, nullable=True)   # students only
    staff_id = Column(String, unique=True, nullable=True)    # lecturers / admins
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))

    enrollments = relationship("Enrollment", back_populates="student", foreign_keys="Enrollment.student_id")
    courses_taught = relationship("Course", back_populates="lecturer")


class Course(Base):
    __tablename__ = "courses"

    id = Column(String, primary_key=True)
    title = Column(String, nullable=False)
    course_code = Column(String, unique=True, nullable=False)
    lecturer_id = Column(String, ForeignKey("users.id"), nullable=False)
    total_sessions = Column(Integer, default=0, nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))

    lecturer = relationship("User", back_populates="courses_taught")
    enrollments = relationship("Enrollment", back_populates="course")
    sessions = relationship("Session", back_populates="course")


class Enrollment(Base):
    __tablename__ = "enrollments"
    __table_args__ = (UniqueConstraint("student_id", "course_id"),)

    id = Column(String, primary_key=True)
    student_id = Column(String, ForeignKey("users.id"), nullable=False)
    course_id = Column(String, ForeignKey("courses.id"), nullable=False)
    enrolled_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))

    student = relationship("User", back_populates="enrollments", foreign_keys=[student_id])
    course = relationship("Course", back_populates="enrollments")


class SessionStatus(str, enum.Enum):
    active = "active"
    closed = "closed"


class Session(Base):
    """Off-chain mirror of the on-chain session — used for QR generation and fast queries."""
    __tablename__ = "sessions"

    id = Column(String, primary_key=True)          # matches on-chain sessionId
    course_id = Column(String, ForeignKey("courses.id"), nullable=False)
    lecturer_id = Column(String, ForeignKey("users.id"), nullable=False)
    nonce = Column(String, nullable=False)
    nonce_expires_at = Column(DateTime(timezone=True), nullable=False)
    status = Column(SAEnum(SessionStatus), default=SessionStatus.active, nullable=False)
    geofence_lat = Column(Float, nullable=False)
    geofence_lng = Column(Float, nullable=False)
    geofence_radius = Column(Float, nullable=False)   # metres
    opened_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    closed_at = Column(DateTime(timezone=True), nullable=True)

    course = relationship("Course", back_populates="sessions")
