package main

import (
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"math"
	"strconv"
	"time"

	"github.com/hyperledger/fabric-contract-api-go/contractapi"
)

// ─── data models ─────────────────────────────────────────────────────────────

type Session struct {
	SessionID      string  `json:"sessionId"`
	CourseID       string  `json:"courseId"`
	LecturerID     string  `json:"lecturerId"`
	Nonce          string  `json:"nonce"`
	NonceExpiresAt int64   `json:"nonceExpiresAt"` // unix nano
	GeofenceLat    float64 `json:"geofenceLat"`
	GeofenceLng    float64 `json:"geofenceLng"`
	GeofenceRadius float64 `json:"geofenceRadius"` // metres
	Active         bool    `json:"active"`
	OpenedAt       int64   `json:"openedAt"`
	ClosedAt       int64   `json:"closedAt,omitempty"`
}

type AttendanceRecord struct {
	RecordID   string `json:"recordId"`
	SessionID  string `json:"sessionId"`
	StudentID  string `json:"studentId"`
	MarkedAt   int64  `json:"markedAt"`
	StudentLat float64 `json:"studentLat"`
	StudentLng float64 `json:"studentLng"`
}

type AttendanceSummary struct {
	StudentID     string  `json:"studentId"`
	CourseID      string  `json:"courseId"`
	Present       int     `json:"present"`
	Total         int     `json:"total"`
	Percentage    float64 `json:"percentage"`
	IsEligible    bool    `json:"isEligible"` // ≥75%
}

type HistoryEntry struct {
	TxID      string           `json:"txId"`
	Timestamp int64            `json:"timestamp"`
	IsDelete  bool             `json:"isDelete"`
	Value     *AttendanceRecord `json:"value,omitempty"`
}

// ─── contract ────────────────────────────────────────────────────────────────

type AttendanceContract struct {
	contractapi.Contract
}

const nonceWindowSec = 30

// OpenSession creates a new attendance session on the ledger.
// Args: sessionId, courseId, lecturerId, geofenceLat, geofenceLng, geofenceRadius(m)
func (c *AttendanceContract) OpenSession(ctx contractapi.TransactionContextInterface,
	sessionID, courseID, lecturerID, latStr, lngStr, radiusStr string) error {

	existing, err := ctx.GetStub().GetState(sessionKey(sessionID))
	if err != nil {
		return fmt.Errorf("state read failed: %w", err)
	}
	if existing != nil {
		return fmt.Errorf("session %s already exists", sessionID)
	}

	lat, err := parseFloat(latStr)
	if err != nil {
		return fmt.Errorf("invalid geofenceLat: %w", err)
	}
	lng, err := parseFloat(lngStr)
	if err != nil {
		return fmt.Errorf("invalid geofenceLng: %w", err)
	}
	radius, err := parseFloat(radiusStr)
	if err != nil {
		return fmt.Errorf("invalid geofenceRadius: %w", err)
	}

	nonce, err := generateNonce()
	if err != nil {
		return fmt.Errorf("nonce generation failed: %w", err)
	}

	now := time.Now().UnixNano()
	s := Session{
		SessionID:      sessionID,
		CourseID:       courseID,
		LecturerID:     lecturerID,
		Nonce:          nonce,
		NonceExpiresAt: now + int64(nonceWindowSec)*int64(time.Second),
		GeofenceLat:    lat,
		GeofenceLng:    lng,
		GeofenceRadius: radius,
		Active:         true,
		OpenedAt:       now,
	}

	return putState(ctx, sessionKey(sessionID), s)
}

// CloseSession marks a session inactive.
// Args: sessionId
func (c *AttendanceContract) CloseSession(ctx contractapi.TransactionContextInterface, sessionID string) error {
	s, err := getSession(ctx, sessionID)
	if err != nil {
		return err
	}
	if !s.Active {
		return fmt.Errorf("session %s is already closed", sessionID)
	}
	s.Active = false
	s.ClosedAt = time.Now().UnixNano()
	return putState(ctx, sessionKey(sessionID), s)
}

// MarkAttendance records a student's presence after three-way validation.
// Args: sessionId, studentId, nonce, studentLat, studentLng
func (c *AttendanceContract) MarkAttendance(ctx contractapi.TransactionContextInterface,
	sessionID, studentID, nonce, latStr, lngStr string) error {

	s, err := getSession(ctx, sessionID)
	if err != nil {
		return err
	}

	// 1. Session must be active
	if !s.Active {
		return fmt.Errorf("session %s is not active", sessionID)
	}

	// 2. Nonce freshness (30-second window)
	if nonce != s.Nonce {
		return fmt.Errorf("invalid nonce")
	}
	if time.Now().UnixNano() > s.NonceExpiresAt {
		return fmt.Errorf("nonce expired — rescan the QR code")
	}

	// 3. Geofence check
	studentLat, err := parseFloat(latStr)
	if err != nil {
		return fmt.Errorf("invalid studentLat: %w", err)
	}
	studentLng, err := parseFloat(lngStr)
	if err != nil {
		return fmt.Errorf("invalid studentLng: %w", err)
	}
	dist := haversineMetres(s.GeofenceLat, s.GeofenceLng, studentLat, studentLng)
	if dist > s.GeofenceRadius {
		return fmt.Errorf("student is outside geofence (%.1fm away, limit %.1fm)", dist, s.GeofenceRadius)
	}

	// 4. Duplicate check
	attKey := attendanceKey(sessionID, studentID)
	existing, err := ctx.GetStub().GetState(attKey)
	if err != nil {
		return fmt.Errorf("state read failed: %w", err)
	}
	if existing != nil {
		return fmt.Errorf("attendance already marked for student %s in session %s", studentID, sessionID)
	}

	record := AttendanceRecord{
		RecordID:   attKey,
		SessionID:  sessionID,
		StudentID:  studentID,
		MarkedAt:   time.Now().UnixNano(),
		StudentLat: studentLat,
		StudentLng: studentLng,
	}

	return putState(ctx, attKey, record)
}

// GetSessionAttendance returns all attendance records for a session.
// Args: sessionId
func (c *AttendanceContract) GetSessionAttendance(ctx contractapi.TransactionContextInterface, sessionID string) ([]AttendanceRecord, error) {
	// verify session exists
	if _, err := getSession(ctx, sessionID); err != nil {
		return nil, err
	}

	queryStr := fmt.Sprintf(`{"selector":{"sessionId":"%s"}}`, sessionID)
	it, err := ctx.GetStub().GetQueryResult(queryStr)
	if err != nil {
		return nil, fmt.Errorf("query failed: %w", err)
	}
	defer it.Close()

	var records []AttendanceRecord
	for it.HasNext() {
		res, err := it.Next()
		if err != nil {
			return nil, err
		}
		var r AttendanceRecord
		if err := json.Unmarshal(res.Value, &r); err != nil {
			return nil, err
		}
		// skip session objects caught by CouchDB scan
		if r.StudentID != "" {
			records = append(records, r)
		}
	}
	if records == nil {
		records = []AttendanceRecord{}
	}
	return records, nil
}

// GetCourseAttendanceSummary computes attendance percentage for a student in a course.
// Args: courseId, studentId, totalSessions
func (c *AttendanceContract) GetCourseAttendanceSummary(ctx contractapi.TransactionContextInterface,
	courseID, studentID, totalSessionsStr string) (*AttendanceSummary, error) {

	total, err := strconv.Atoi(totalSessionsStr)
	if err != nil || total <= 0 {
		return nil, fmt.Errorf("invalid totalSessions: %s", totalSessionsStr)
	}

	queryStr := fmt.Sprintf(`{"selector":{"courseId":"%s","studentId":"%s"}}`, courseID, studentID)
	it, err := ctx.GetStub().GetQueryResult(queryStr)
	if err != nil {
		return nil, fmt.Errorf("query failed: %w", err)
	}
	defer it.Close()

	present := 0
	for it.HasNext() {
		_, err := it.Next()
		if err != nil {
			return nil, err
		}
		present++
	}

	pct := float64(present) / float64(total) * 100.0
	return &AttendanceSummary{
		StudentID:  studentID,
		CourseID:   courseID,
		Present:    present,
		Total:      total,
		Percentage: math.Round(pct*100) / 100,
		IsEligible: pct >= 75.0,
	}, nil
}

// GetAuditTrail returns the full blockchain history for an attendance record.
// Args: recordId  (format: ATT_{sessionId}_{studentId})
func (c *AttendanceContract) GetAuditTrail(ctx contractapi.TransactionContextInterface, recordID string) ([]HistoryEntry, error) {
	it, err := ctx.GetStub().GetHistoryForKey(recordID)
	if err != nil {
		return nil, fmt.Errorf("history query failed: %w", err)
	}
	defer it.Close()

	var entries []HistoryEntry
	for it.HasNext() {
		mod, err := it.Next()
		if err != nil {
			return nil, err
		}
		entry := HistoryEntry{
			TxID:      mod.TxId,
			Timestamp: mod.Timestamp.AsTime().UnixNano(),
			IsDelete:  mod.IsDelete,
		}
		if !mod.IsDelete && len(mod.Value) > 0 {
			var r AttendanceRecord
			if err := json.Unmarshal(mod.Value, &r); err == nil {
				entry.Value = &r
			}
		}
		entries = append(entries, entry)
	}
	if entries == nil {
		entries = []HistoryEntry{}
	}
	return entries, nil
}

// ─── helpers ─────────────────────────────────────────────────────────────────

func sessionKey(id string) string    { return "SESSION_" + id }
func attendanceKey(sid, uid string) string { return "ATT_" + sid + "_" + uid }

func getSession(ctx contractapi.TransactionContextInterface, sessionID string) (*Session, error) {
	b, err := ctx.GetStub().GetState(sessionKey(sessionID))
	if err != nil {
		return nil, fmt.Errorf("state read failed: %w", err)
	}
	if b == nil {
		return nil, fmt.Errorf("session %s not found", sessionID)
	}
	var s Session
	if err := json.Unmarshal(b, &s); err != nil {
		return nil, err
	}
	return &s, nil
}

func putState(ctx contractapi.TransactionContextInterface, key string, v interface{}) error {
	b, err := json.Marshal(v)
	if err != nil {
		return err
	}
	return ctx.GetStub().PutState(key, b)
}

func parseFloat(s string) (float64, error) {
	return strconv.ParseFloat(s, 64)
}

func generateNonce() (string, error) {
	b := make([]byte, 16)
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	return hex.EncodeToString(b), nil
}

// haversineMetres returns the great-circle distance between two lat/lng points in metres.
func haversineMetres(lat1, lng1, lat2, lng2 float64) float64 {
	const R = 6371000.0 // earth radius in metres
	φ1 := lat1 * math.Pi / 180
	φ2 := lat2 * math.Pi / 180
	Δφ := (lat2 - lat1) * math.Pi / 180
	Δλ := (lng2 - lng1) * math.Pi / 180
	a := math.Sin(Δφ/2)*math.Sin(Δφ/2) +
		math.Cos(φ1)*math.Cos(φ2)*math.Sin(Δλ/2)*math.Sin(Δλ/2)
	return R * 2 * math.Atan2(math.Sqrt(a), math.Sqrt(1-a))
}

// ─── main ────────────────────────────────────────────────────────────────────

func main() {
	cc, err := contractapi.NewChaincode(&AttendanceContract{})
	if err != nil {
		panic(fmt.Sprintf("error creating chaincode: %s", err))
	}
	if err := cc.Start(); err != nil {
		panic(fmt.Sprintf("error starting chaincode: %s", err))
	}
}
