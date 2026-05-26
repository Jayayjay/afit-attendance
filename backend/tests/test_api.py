"""
Integration tests — run against a real PostgreSQL instance with FABRIC_STUB_MODE=true.
Set DATABASE_URL env var or use the default from .env.
"""

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
import os

os.environ.setdefault("FABRIC_STUB_MODE", "true")
os.environ.setdefault("DATABASE_URL", "postgresql://afit:afitpass@localhost:5432/afit_attendance_test")
os.environ.setdefault("JWT_SECRET", "test-secret")

from database import Base, get_db
from main import app

TEST_DB_URL = os.environ["DATABASE_URL"]
engine = create_engine(TEST_DB_URL)
TestingSession = sessionmaker(autocommit=False, autoflush=False, bind=engine)


@pytest.fixture(scope="session", autouse=True)
def setup_db():
    Base.metadata.create_all(bind=engine)
    yield
    Base.metadata.drop_all(bind=engine)


@pytest.fixture()
def db():
    session = TestingSession()
    try:
        yield session
    finally:
        session.rollback()
        session.close()


@pytest.fixture()
def client(db):
    def override_db():
        yield db
    app.dependency_overrides[get_db] = override_db
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()


# ─── auth tests ───────────────────────────────────────────────────────────────

def test_register_student(client):
    r = client.post("/api/auth/register", json={
        "full_name": "Ada Lovelace",
        "email": "ada@afit.edu",
        "password": "secret123",
        "role": "student",
        "matric_no": "CSC/2021/001",
    })
    assert r.status_code == 201
    assert r.json()["role"] == "student"


def test_register_duplicate_email(client):
    payload = {
        "full_name": "Bob", "email": "bob@afit.edu",
        "password": "pw", "role": "student", "matric_no": "CSC/2021/999",
    }
    client.post("/api/auth/register", json=payload)
    r = client.post("/api/auth/register", json=payload)
    assert r.status_code == 400


def test_login_returns_token(client):
    client.post("/api/auth/register", json={
        "full_name": "Charlie", "email": "charlie@afit.edu",
        "password": "pw123", "role": "lecturer", "staff_id": "STAFF001",
    })
    r = client.post("/api/auth/login", json={"email": "charlie@afit.edu", "password": "pw123"})
    assert r.status_code == 200
    assert "access_token" in r.json()


def test_login_wrong_password(client):
    r = client.post("/api/auth/login", json={"email": "nobody@afit.edu", "password": "wrong"})
    assert r.status_code == 401


def test_me_endpoint(client):
    client.post("/api/auth/register", json={
        "full_name": "Diana", "email": "diana@afit.edu",
        "password": "pw456", "role": "admin", "staff_id": "ADMIN001",
    })
    token = client.post("/api/auth/login", json={"email": "diana@afit.edu", "password": "pw456"}).json()["access_token"]
    r = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert r.status_code == 200
    assert r.json()["email"] == "diana@afit.edu"


# ─── admin / course tests ─────────────────────────────────────────────────────

def _admin_token(client) -> str:
    client.post("/api/auth/register", json={
        "full_name": "Admin", "email": "admin2@afit.edu",
        "password": "adminpw", "role": "admin", "staff_id": "ADMIN002",
    })
    return client.post("/api/auth/login", json={
        "email": "admin2@afit.edu", "password": "adminpw",
    }).json()["access_token"]


def _lecturer_token(client) -> tuple[str, str]:
    """Returns (token, user_id)."""
    r = client.post("/api/auth/register", json={
        "full_name": "Prof Emeka", "email": "emeka@afit.edu",
        "password": "pw", "role": "lecturer", "staff_id": "STAFF002",
    })
    uid = r.json()["id"]
    token = client.post("/api/auth/login", json={"email": "emeka@afit.edu", "password": "pw"}).json()["access_token"]
    return token, uid


def test_create_and_list_courses(client):
    admin_tok = _admin_token(client)
    _, lec_id = _lecturer_token(client)
    auth = {"Authorization": f"Bearer {admin_tok}"}

    r = client.post("/api/admin/courses", json={
        "title": "Intro to CS", "course_code": "CSC101",
        "lecturer_id": lec_id, "total_sessions": 0,
    }, headers=auth)
    assert r.status_code == 201
    assert r.json()["course_code"] == "CSC101"

    r2 = client.get("/api/admin/courses", headers=auth)
    assert r2.status_code == 200
    codes = [c["course_code"] for c in r2.json()]
    assert "CSC101" in codes


# ─── session tests ────────────────────────────────────────────────────────────

def test_open_and_close_session(client):
    admin_tok = _admin_token(client)
    lec_tok, lec_id = _lecturer_token(client)

    # create course
    course_r = client.post("/api/admin/courses", json={
        "title": "Networking", "course_code": "NET201",
        "lecturer_id": lec_id, "total_sessions": 0,
    }, headers={"Authorization": f"Bearer {admin_tok}"})
    course_id = course_r.json()["id"]

    # open session
    r = client.post("/api/sessions/open", json={
        "course_id": course_id,
        "geofence_lat": 9.0579, "geofence_lng": 7.4951, "geofence_radius": 100,
    }, headers={"Authorization": f"Bearer {lec_tok}"})
    assert r.status_code == 200
    session_id = r.json()["id"]

    # get QR
    qr = client.get(f"/api/sessions/{session_id}/qr",
                    headers={"Authorization": f"Bearer {lec_tok}"})
    assert qr.status_code == 200
    assert "<svg" in qr.json()["qr_svg"]

    # close
    close_r = client.post(f"/api/sessions/{session_id}/close",
                          headers={"Authorization": f"Bearer {lec_tok}"})
    assert close_r.status_code == 200
    assert close_r.json()["status"] == "closed"


# ─── attendance tests ─────────────────────────────────────────────────────────

def test_mark_attendance_stub(client):
    admin_tok = _admin_token(client)
    lec_tok, lec_id = _lecturer_token(client)

    # create student
    stu_r = client.post("/api/auth/register", json={
        "full_name": "Student A", "email": "stua@afit.edu",
        "password": "pw", "role": "student", "matric_no": "CSC/2021/100",
    })
    stu_id = stu_r.json()["id"]
    stu_tok = client.post("/api/auth/login", json={"email": "stua@afit.edu", "password": "pw"}).json()["access_token"]

    # create course + enroll
    cr = client.post("/api/admin/courses", json={
        "title": "OS", "course_code": "CSC301", "lecturer_id": lec_id, "total_sessions": 0,
    }, headers={"Authorization": f"Bearer {admin_tok}"})
    course_id = cr.json()["id"]
    client.post(f"/api/admin/courses/{course_id}/enroll/{stu_id}",
                headers={"Authorization": f"Bearer {admin_tok}"})

    # open session
    sr = client.post("/api/sessions/open", json={
        "course_id": course_id, "geofence_lat": 9.0, "geofence_lng": 7.5, "geofence_radius": 200,
    }, headers={"Authorization": f"Bearer {lec_tok}"})
    session_id = sr.json()["id"]
    nonce = sr.json()["nonce"]

    # mark attendance
    r = client.post("/api/attendance/mark", json={
        "session_id": session_id, "nonce": nonce, "latitude": 9.0, "longitude": 7.5,
    }, headers={"Authorization": f"Bearer {stu_tok}"})
    assert r.status_code == 200


def test_attendance_summary(client):
    # uses stub — just verifies route and schema
    admin_tok = _admin_token(client)
    lec_tok, lec_id = _lecturer_token(client)

    stu_r = client.post("/api/auth/register", json={
        "full_name": "Student B", "email": "stub@afit.edu",
        "password": "pw", "role": "student", "matric_no": "CSC/2021/200",
    })
    stu_id = stu_r.json()["id"]
    stu_tok = client.post("/api/auth/login", json={"email": "stub@afit.edu", "password": "pw"}).json()["access_token"]

    cr = client.post("/api/admin/courses", json={
        "title": "DB", "course_code": "CSC401", "lecturer_id": lec_id, "total_sessions": 10,
    }, headers={"Authorization": f"Bearer {admin_tok}"})
    course_id = cr.json()["id"]
    client.post(f"/api/admin/courses/{course_id}/enroll/{stu_id}",
                headers={"Authorization": f"Bearer {admin_tok}"})

    r = client.get(f"/api/attendance/my/{course_id}",
                   headers={"Authorization": f"Bearer {stu_tok}"})
    assert r.status_code == 200
    data = r.json()
    assert "percentage" in data
    assert "is_eligible" in data
