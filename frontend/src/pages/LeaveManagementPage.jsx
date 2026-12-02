import { useState, useEffect, useMemo, useCallback } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, CheckCircle2, Clock, XCircle, Send } from "lucide-react";
import api from "../api";
import { useAuth } from "../context/AuthContext";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const formatYMD = (d) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
};

const formatDisplayDate = (ymd) => {
  if (!ymd) return "—";
  const dt = new Date(`${ymd}T00:00:00`);
  if (isNaN(dt.getTime())) return ymd;
  return dt.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
};

const formatTimestamp = (ts) => {
  if (!ts) return "";
  const dt = new Date(ts);
  if (isNaN(dt.getTime())) return "";
  return dt.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

export default function LeaveManagementPage() {
  const { currentUser } = useAuth();
  const todayStr = useMemo(() => formatYMD(new Date()), []);

  const [calMonth, setCalMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [leaveType, setLeaveType] = useState("Normal Leave");
  const [reason, setReason] = useState("");
  const [preview, setPreview] = useState(null);
  const [summary, setSummary] = useState({
    month: todayStr.slice(0, 7),
    freeNormalLimit: 1,
    usedNormalDays: 0,
    remainingNormalDays: 1,
    usedPaidDays: 0,
  });
  const [myLeaves, setMyLeaves] = useState([]);
  const [loadingLeaves, setLoadingLeaves] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  const fetchMyData = useCallback(async () => {
    if (!currentUser?.name) return;
    setLoadingLeaves(true);
    try {
      const [leavesRes, sumRes] = await Promise.all([
        api.get("/api/leaves", {
          params: { employeeName: currentUser.name, employeeEmail: currentUser.email || "" },
        }),
        api.get("/api/leaves/summary", {
          params: {
            employeeName: currentUser.name,
            employeeEmail: currentUser.email || "",
            month: todayStr.slice(0, 7),
          },
        }),
      ]);
      if (leavesRes.data?.success) setMyLeaves(leavesRes.data.data || []);
      if (sumRes.data?.success && sumRes.data.data) setSummary(sumRes.data.data);
    } catch (err) {
      console.error("Failed to fetch leave data:", err);
    } finally {
      setLoadingLeaves(false);
    }
  }, [currentUser?.name, currentUser?.email, todayStr]);

  useEffect(() => {
    fetchMyData();
  }, [fetchMyData]);

  useEffect(() => {
    if (!fromDate) {
      setPreview(null);
      return;
    }
    api
      .post("/api/leaves/preview", {
        employeeName: currentUser?.name,
        employeeEmail: currentUser?.email || "",
        fromDate,
        toDate: toDate || fromDate,
        leaveType,
      })
      .then((res) => {
        if (res.data?.success) setPreview(res.data.data);
      })
      .catch(() => setPreview(null));
  }, [fromDate, toDate, leaveType, currentUser?.name, currentUser?.email]);

  const calendarDays = useMemo(() => {
    const year = calMonth.getFullYear();
    const month = calMonth.getMonth();
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells = [];
    for (let i = 0; i < firstDay; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      const ymd = `${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      cells.push({ day: d, ymd, isPast: ymd < todayStr });
    }
    return cells;
  }, [calMonth, todayStr]);

  const handleDateClick = (cell) => {
    if (!cell || cell.isPast) return;
    setErrorMsg("");
    setSuccessMsg("");
    if (!fromDate || (fromDate && toDate)) {
      setFromDate(cell.ymd);
      setToDate("");
    } else if (cell.ymd < fromDate) {
      setFromDate(cell.ymd);
      setToDate("");
    } else {
      setToDate(cell.ymd);
    }
  };

  const handleSubmitLeave = async (e) => {
    e.preventDefault();
    setErrorMsg("");
    setSuccessMsg("");
    if (!fromDate) {
      setErrorMsg("Please select leave date(s) from the calendar.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.post("/api/leaves", {
        employeeId: currentUser?.id || "",
        employeeName: currentUser?.name || "",
        employeeEmail: currentUser?.email || "",
        department: currentUser?.department || "",
        jobTitle: currentUser?.jobTitle || currentUser?.role || "",
        leaveType,
        fromDate,
        toDate: toDate || fromDate,
        reason,
      });
      if (res.data?.success) {
        setSuccessMsg("Leave request submitted successfully for CEO approval.");
        setFromDate("");
        setToDate("");
        setReason("");
        setPreview(null);
        fetchMyData();
      }
    } catch (err) {
      setErrorMsg(err.response?.data?.message || "Failed to submit leave request.");
    } finally {
      setSubmitting(false);
    }
  };

  const prevMonthDisabled =
    calMonth.getFullYear() === new Date().getFullYear() &&
    calMonth.getMonth() <= new Date().getMonth();

  return (
    <div className="dashboard-page">
      <div className="page-header">
        <div>
          <h1 style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <CalendarDays size={24} color="#2563eb" />
            <span>Leave Management System (LMS)</span>
          </h1>
          <p>Apply for leave and track your monthly Normal &amp; Paid leave balance.</p>
        </div>
      </div>

      {/* Monthly Balance Banner */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
          gap: "14px",
          marginBottom: "22px",
        }}
      >
        <div style={{ background: "#fff", border: "1px solid #e2e8f0", borderRadius: "12px", padding: "16px" }}>
          <div style={{ fontSize: "12px", color: "#64748b", fontWeight: 600 }}>Employee</div>
          <div style={{ fontSize: "18px", fontWeight: 700, color: "#0f172a", marginTop: "4px" }}>
            {currentUser?.name || "Employee"}
          </div>
          <div style={{ fontSize: "12px", color: "#475569", marginTop: "2px" }}>
            {currentUser?.jobTitle || currentUser?.role || "Team Member"}
          </div>
        </div>

        <div style={{ background: "#ecfdf5", border: "1px solid #a7f3d0", borderRadius: "12px", padding: "16px" }}>
          <div style={{ fontSize: "12px", color: "#065f46", fontWeight: 600 }}>
            Normal Leave ({summary.month})
          </div>
          <div style={{ fontSize: "20px", fontWeight: 800, color: "#059669", marginTop: "4px" }}>
            {summary.remainingNormalDays} / 1 Free Left
          </div>
          <div style={{ fontSize: "12px", color: "#047857", marginTop: "2px" }}>
            1 free normal leave per month; extra days count as Paid Leave
          </div>
        </div>

        <div style={{ background: "#eff6ff", border: "1px solid #bfdbfe", borderRadius: "12px", padding: "16px" }}>
          <div style={{ fontSize: "12px", color: "#1e40af", fontWeight: 600 }}>
            Paid Leave ({summary.month})
          </div>
          <div style={{ fontSize: "20px", fontWeight: 800, color: "#2563eb", marginTop: "4px" }}>
            {summary.usedPaidDays} Used (Unlimited)
          </div>
          <div style={{ fontSize: "12px", color: "#1d4ed8", marginTop: "2px" }}>
            Infinite paid leaves available per month
          </div>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))", gap: "20px" }}>
        {/* Apply Leave Form + Interactive Calendar */}
        <form
          onSubmit={handleSubmitLeave}
          style={{ background: "#fff", border: "1px solid #e2e8f0", borderRadius: "14px", padding: "20px" }}
        >
          <h2 style={{ margin: "0 0 16px 0", fontSize: "16px", fontWeight: 700, color: "#0f172a" }}>
            Apply for Leave
          </h2>

          {errorMsg && (
            <div style={{ padding: "10px 14px", borderRadius: "8px", background: "#fef2f2", border: "1px solid #fecaca", color: "#b91c1c", fontSize: "13px", marginBottom: "14px" }}>
              {errorMsg}
            </div>
          )}
          {successMsg && (
            <div style={{ padding: "10px 14px", borderRadius: "8px", background: "#ecfdf5", border: "1px solid #a7f3d0", color: "#065f46", fontSize: "13px", marginBottom: "14px" }}>
              {successMsg}
            </div>
          )}

          <div style={{ marginBottom: "14px" }}>
            <label style={{ display: "block", fontSize: "12.5px", fontWeight: 600, color: "#475569", marginBottom: "6px" }}>
              Employee Name
            </label>
            <input
              type="text"
              value={currentUser?.name || ""}
              readOnly
              style={{
                width: "100%",
                padding: "9px 12px",
                borderRadius: "8px",
                border: "1px solid #cbd5e1",
                background: "#f8fafc",
                color: "#0f172a",
                fontWeight: 600,
                boxSizing: "border-box",
              }}
            />
          </div>

          <div style={{ marginBottom: "14px" }}>
            <label style={{ display: "block", fontSize: "12.5px", fontWeight: 600, color: "#475569", marginBottom: "6px" }}>
              Leave Type
            </label>
            <select
              value={leaveType}
              onChange={(e) => setLeaveType(e.target.value)}
              style={{
                width: "100%",
                padding: "9px 12px",
                borderRadius: "8px",
                border: "1px solid #cbd5e1",
                background: "#fff",
                color: "#0f172a",
                fontSize: "13.5px",
                boxSizing: "border-box",
              }}
            >
              <option value="Normal Leave">Normal Leave (1 Free / Month, extra auto-converted to Paid)</option>
              <option value="Paid Leave">Paid Leave (Unlimited)</option>
            </select>
          </div>

          {/* Calendar Picker (Past dates disabled) */}
          <div style={{ marginBottom: "14px" }}>
            <label style={{ display: "block", fontSize: "12.5px", fontWeight: 600, color: "#475569", marginBottom: "6px" }}>
              Select Leave Dates (Previous dates disabled)
            </label>
            <div style={{ border: "1px solid #e2e8f0", borderRadius: "10px", padding: "12px", background: "#f8fafc" }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "10px" }}>
                <button
                  type="button"
                  disabled={prevMonthDisabled}
                  onClick={() => setCalMonth(new Date(calMonth.getFullYear(), calMonth.getMonth() - 1, 1))}
                  style={{
                    border: "1px solid #cbd5e1",
                    background: prevMonthDisabled ? "#f1f5f9" : "#fff",
                    borderRadius: "6px",
                    padding: "4px 8px",
                    cursor: prevMonthDisabled ? "not-allowed" : "pointer",
                    opacity: prevMonthDisabled ? 0.4 : 1,
                  }}
                >
                  <ChevronLeft size={16} />
                </button>
                <span style={{ fontWeight: 700, fontSize: "14px", color: "#0f172a" }}>
                  {calMonth.toLocaleDateString("en-IN", { month: "long", year: "numeric" })}
                </span>
                <button
                  type="button"
                  onClick={() => setCalMonth(new Date(calMonth.getFullYear(), calMonth.getMonth() + 1, 1))}
                  style={{
                    border: "1px solid #cbd5e1",
                    background: "#fff",
                    borderRadius: "6px",
                    padding: "4px 8px",
                    cursor: "pointer",
                  }}
                >
                  <ChevronRight size={16} />
                </button>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: "4px", textAlign: "center" }}>
                {WEEKDAYS.map((w) => (
                  <div key={w} style={{ fontSize: "11px", fontWeight: 700, color: "#64748b", paddingBottom: "4px" }}>
                    {w}
                  </div>
                ))}
                {calendarDays.map((cell, idx) => {
                  if (!cell) return <div key={`empty-${idx}`} />;
                  const effectiveTo = toDate || fromDate;
                  const isSelected = Boolean(fromDate && cell.ymd >= fromDate && cell.ymd <= effectiveTo);
                  return (
                    <button
                      key={cell.ymd}
                      type="button"
                      disabled={cell.isPast}
                      onClick={() => handleDateClick(cell)}
                      style={{
                        padding: "7px 0",
                        borderRadius: "6px",
                        border: cell.ymd === todayStr ? "1px solid #2563eb" : "1px solid transparent",
                        background: cell.isPast ? "#e2e8f0" : isSelected ? "#2563eb" : "#fff",
                        color: cell.isPast ? "#94a3b8" : isSelected ? "#fff" : "#0f172a",
                        fontWeight: isSelected ? 700 : 500,
                        fontSize: "12.5px",
                        cursor: cell.isPast ? "not-allowed" : "pointer",
                      }}
                    >
                      {cell.day}
                    </button>
                  );
                })}
              </div>

              {fromDate && (
                <div style={{ marginTop: "10px", fontSize: "12.5px", color: "#334155", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span>
                    Selected: <strong>{formatDisplayDate(fromDate)}</strong>
                    {toDate && toDate !== fromDate ? <> to <strong>{formatDisplayDate(toDate)}</strong></> : null}
                  </span>
                  <button
                    type="button"
                    onClick={() => { setFromDate(""); setToDate(""); setPreview(null); }}
                    style={{ background: "none", border: "none", color: "#dc2626", fontSize: "12px", fontWeight: 600, cursor: "pointer" }}
                  >
                    Clear
                  </button>
                </div>
              )}
            </div>
          </div>

          {preview && (
            <div style={{ padding: "10px 14px", borderRadius: "8px", background: "#eff6ff", border: "1px solid #bfdbfe", marginBottom: "14px", fontSize: "13px", color: "#1e3a8a" }}>
              <strong>{preview.totalDays} day(s)</strong> selected:{" "}
              <strong>{preview.normalDays} Normal Leave (Free)</strong> +{" "}
              <strong>{preview.paidDays} Paid Leave</strong>
            </div>
          )}

          <div style={{ marginBottom: "16px" }}>
            <label style={{ display: "block", fontSize: "12.5px", fontWeight: 600, color: "#475569", marginBottom: "6px" }}>
              Reason (Optional)
            </label>
            <textarea
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Enter leave reason..."
              style={{
                width: "100%",
                padding: "9px 12px",
                borderRadius: "8px",
                border: "1px solid #cbd5e1",
                fontSize: "13px",
                boxSizing: "border-box",
              }}
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="btn-primary"
            style={{ width: "100%", display: "inline-flex", justifyContent: "center", alignItems: "center", gap: "8px", padding: "10px 16px" }}
          >
            <Send size={15} />
            <span>{submitting ? "Submitting..." : "Submit Leave Request"}</span>
          </button>
        </form>

        {/* My Leaves History */}
        <div style={{ background: "#fff", border: "1px solid #e2e8f0", borderRadius: "14px", padding: "20px" }}>
          <h2 style={{ margin: "0 0 16px 0", fontSize: "16px", fontWeight: 700, color: "#0f172a" }}>
            My Leave Requests ({myLeaves.length})
          </h2>

          {loadingLeaves ? (
            <p style={{ color: "#64748b", fontSize: "13px" }}>Loading leave history...</p>
          ) : myLeaves.length === 0 ? (
            <p style={{ color: "#64748b", fontSize: "13px" }}>No leave requests applied yet.</p>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "12px", maxHeight: "520px", overflowY: "auto" }}>
              {myLeaves.map((lv) => (
                <div
                  key={lv._id}
                  style={{
                    border: "1px solid #e2e8f0",
                    borderRadius: "10px",
                    padding: "12px 14px",
                    background: "#f8fafc",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px" }}>
                    <div style={{ fontWeight: 700, fontSize: "13.5px", color: "#0f172a" }}>
                      {formatDisplayDate(lv.fromDate)}
                      {lv.toDate && lv.toDate !== lv.fromDate ? ` – ${formatDisplayDate(lv.toDate)}` : ""}
                      {" "}({lv.totalDays}d)
                    </div>
                    <span
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "4px",
                        fontSize: "11.5px",
                        fontWeight: 700,
                        padding: "3px 9px",
                        borderRadius: "20px",
                        background: lv.status === "Approved" ? "#d1fae5" : lv.status === "Rejected" ? "#fee2e2" : "#fef3c7",
                        color: lv.status === "Approved" ? "#065f46" : lv.status === "Rejected" ? "#b91c1c" : "#b45309",
                      }}
                    >
                      {lv.status === "Approved" ? <CheckCircle2 size={12} /> : lv.status === "Rejected" ? <XCircle size={12} /> : <Clock size={12} />}
                      {lv.status}
                    </span>
                  </div>

                  <div style={{ fontSize: "12px", color: "#475569", marginTop: "6px" }}>
                    Type: <strong>{lv.leaveType}</strong> • Normal: <strong>{lv.normalDays}d</strong> • Paid: <strong>{lv.paidDays}d</strong>
                  </div>

                  {lv.reason ? (
                    <div style={{ fontSize: "12px", color: "#64748b", marginTop: "4px" }}>
                      Reason: {lv.reason}
                    </div>
                  ) : null}

                  {lv.reviewedBy && lv.reviewedAt ? (
                    <div style={{ fontSize: "11.5px", color: lv.status === "Approved" ? "#047857" : "#b91c1c", marginTop: "6px", fontWeight: 600 }}>
                      Leave {lv.status.toLowerCase()} by {lv.reviewedBy} • {formatTimestamp(lv.reviewedAt)}
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
