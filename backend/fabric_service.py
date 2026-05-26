"""
Fabric Gateway service layer.

FABRIC_STUB_MODE=true  → return mock data (no Fabric needed — dev/test default)
FABRIC_STUB_MODE=false → connect to a live Fabric 2.5 network via fabric-sdk-py

Real-mode prerequisites:
  1. ./fabric-network/network.sh up          (network running, chaincode committed)
  2. ./fabric-network/register-app-user.sh   (appUser wallet identity created)
  3. Set env vars in .env (FABRIC_CONNECTION_PROFILE, FABRIC_WALLET_PATH, etc.)
"""

import asyncio
import json
import os
import time
from functools import lru_cache
from pathlib import Path
from typing import Any

STUB_MODE = os.getenv("FABRIC_STUB_MODE", "true").lower() == "true"

# ─── real Fabric SDK (fabric-sdk-py / hfc) ───────────────────────────────────

@lru_cache(maxsize=1)
def _build_client():
    """Build and cache an hfc Client loaded with the connection profile and
    the appUser identity from the wallet directory."""
    from hfc.fabric import Client  # type: ignore

    profile_path  = os.environ["FABRIC_CONNECTION_PROFILE"]
    wallet_path   = Path(os.environ["FABRIC_WALLET_PATH"])
    identity_name = os.getenv("FABRIC_IDENTITY", "appUser")
    msp_id        = os.getenv("FABRIC_MSP_ID", "StudentsOrgMSP")

    cli = Client(net_profile=profile_path)

    # Load wallet identity (JSON written by register-app-user.sh)
    id_file = wallet_path / f"{identity_name}.json"
    wallet  = json.loads(id_file.read_text())
    creds   = wallet["credentials"]

    # Register the identity with the client so it can sign proposals
    from hfc.fabric_ca.caservice import Enrollment  # type: ignore
    from cryptography.hazmat.primitives.serialization import load_pem_private_key  # type: ignore
    from cryptography.x509 import load_pem_x509_certificate  # type: ignore
    from cryptography.hazmat.backends import default_backend  # type: ignore

    private_key = load_pem_private_key(
        creds["privateKey"].encode(), password=None, backend=default_backend()
    )
    cert = load_pem_x509_certificate(creds["certificate"].encode(), default_backend())
    enrollment = Enrollment(private_key, creds["certificate"])

    user = cli.new_user(identity_name)
    user.enrollment = enrollment
    user.msp_id = msp_id
    cli._state_store.set_value(identity_name, {"msp_id": msp_id})

    return cli, user


def _run(coro):
    """Run an async hfc call synchronously (FastAPI runs in a sync context here)."""
    try:
        loop = asyncio.get_event_loop()
        if loop.is_closed():
            raise RuntimeError
    except RuntimeError:
        loop = asyncio.new_event_loop()
        asyncio.set_event_loop(loop)
    return loop.run_until_complete(coro)


def _invoke(function: str, *args: str) -> Any:
    cli, user = _build_client()
    channel   = os.getenv("FABRIC_CHANNEL", "attendance-channel")
    chaincode = os.getenv("FABRIC_CHAINCODE", "attendance")
    peers     = ["peer0.studentsorg.afit.edu"]

    response = _run(cli.chaincode_invoke(
        requestor=user,
        channel_name=channel,
        peers=peers,
        fcn=function,
        args=list(args),
        cc_name=chaincode,
        wait_for_event=True,
    ))
    return json.loads(response) if response else {}


def _query(function: str, *args: str) -> Any:
    cli, user = _build_client()
    channel   = os.getenv("FABRIC_CHANNEL", "attendance-channel")
    chaincode = os.getenv("FABRIC_CHAINCODE", "attendance")
    peers     = ["peer0.studentsorg.afit.edu"]

    response = _run(cli.chaincode_query(
        requestor=user,
        channel_name=channel,
        peers=peers,
        fcn=function,
        args=list(args),
        cc_name=chaincode,
    ))
    return json.loads(response) if response else {}


# ─── stub implementations ─────────────────────────────────────────────────────

def _stub_open_session(session_id: str, **_) -> dict:
    return {"sessionId": session_id, "status": "ok"}


def _stub_close_session(session_id: str) -> dict:
    return {"sessionId": session_id, "status": "closed"}


def _stub_mark_attendance(session_id: str, student_id: str, **_) -> dict:
    return {"recordId": f"ATT_{session_id}_{student_id}", "status": "ok"}


def _stub_get_session_attendance(session_id: str) -> list:
    return [
        {"recordId": f"ATT_{session_id}_STUB001", "sessionId": session_id,
         "studentId": "STUB001", "markedAt": time.time_ns(),
         "studentLat": 9.0579, "studentLng": 7.4951},
    ]


def _stub_get_summary(course_id: str, student_id: str, total: int) -> dict:
    present = max(1, int(total * 0.8))
    pct = round(present / total * 100, 2)
    return {
        "studentId": student_id, "courseId": course_id,
        "present": present, "total": total,
        "percentage": pct, "isEligible": pct >= 75.0,
    }


def _stub_audit(record_id: str) -> list:
    return [
        {"txId": "stub_tx_abc123", "timestamp": time.time_ns(),
         "isDelete": False,
         "value": {"recordId": record_id, "sessionId": "STUB_SESSION",
                   "studentId": "STUB001", "markedAt": time.time_ns(),
                   "studentLat": 9.0579, "studentLng": 7.4951}},
    ]


# ─── public API ──────────────────────────────────────────────────────────────

def open_session(session_id: str, course_id: str, lecturer_id: str,
                 lat: float, lng: float, radius: float) -> dict:
    if STUB_MODE:
        return _stub_open_session(session_id)
    return _invoke("OpenSession", session_id, course_id, lecturer_id,
                   str(lat), str(lng), str(radius))


def close_session(session_id: str) -> dict:
    if STUB_MODE:
        return _stub_close_session(session_id)
    return _invoke("CloseSession", session_id)


def mark_attendance(session_id: str, student_id: str,
                    nonce: str, lat: float, lng: float) -> dict:
    if STUB_MODE:
        return _stub_mark_attendance(session_id, student_id)
    return _invoke("MarkAttendance", session_id, student_id,
                   nonce, str(lat), str(lng))


def get_session_attendance(session_id: str) -> list:
    if STUB_MODE:
        return _stub_get_session_attendance(session_id)
    return _query("GetSessionAttendance", session_id)


def get_course_summary(course_id: str, student_id: str, total_sessions: int) -> dict:
    if STUB_MODE:
        return _stub_get_summary(course_id, student_id, total_sessions)
    return _query("GetCourseAttendanceSummary", course_id, student_id, str(total_sessions))


def get_audit_trail(record_id: str) -> list:
    if STUB_MODE:
        return _stub_audit(record_id)
    return _query("GetAuditTrail", record_id)
