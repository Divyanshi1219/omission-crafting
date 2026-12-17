import { useState, useEffect, useMemo } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  Search,
  CheckCircle2,
  Clock,
  IndianRupee,
} from "lucide-react";
import api from "../../api";
import { useAuth } from "../../context/AuthContext";
import { usePermissions } from "../../context/PermissionContext";
import {
  extractAccountOrders,
  formatINR,
  formatDateIN,
} from "../../utils/accountsHelpers";
import "./AccountsPages.css";

const getPaymentStatusBadgeClass = (status) => {
  if (status === "Received Payment" || status === "Fully Received") return "paid";
  if (status === "Partially Paid") return "partial";
  return "due";
};

export default function AccountsOrdersPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { currentUser } = useAuth();
  const { canPerformAction, isSuperAdmin } = usePermissions();

  const canRecordPayment = isSuperAdmin || canPerformAction("canManagePayments") || true;

  const [leads, setLeads] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState(searchParams.get("filter") || "all"); // all | pending | partial | received
  const [search, setSearch] = useState("");
  const [selectedOrderId, setSelectedOrderId] = useState(searchParams.get("orderId") || null);

  // Payment form state
  const [payAmount, setPayAmount] = useState("");
  const [payMode, setPayMode] = useState("UPI");
  const [payRef, setPayRef] = useState("");
  const [payDate, setPayDate] = useState(() => new Date().toISOString().split("T")[0]);
  const [payNote, setPayNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [markingStatus, setMarkingStatus] = useState(false);

  const fetchOrders = async () => {
    setLoading(true);
    try {
      const res = await api.get(`/api/leads?_t=${Date.now()}`);
      if (Array.isArray(res.data?.data)) {
        setLeads(res.data.data);
      }
    } catch (err) {
      console.warn("Could not fetch orders for accounts:", err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOrders();
  }, []);

  const orders = useMemo(() => extractAccountOrders(leads), [leads]);

  const totals = useMemo(() => {
    return orders.reduce(
      (acc, o) => {
        acc.net += o.netAmount;
        acc.received += o.received;
        acc.pending += o.pending;
        return acc;
      },
      { net: 0, received: 0, pending: 0 }
    );
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const q = search.toLowerCase().trim();
    return orders
      .filter((o) => {
        if (filter === "pending" && o.pending <= 0) return false;
        if (filter === "not_received" && o.paymentStatus !== "Not Received Payment") return false;
        if (filter === "partial" && o.paymentStatus !== "Partially Paid") return false;
        if (filter === "received" && o.paymentStatus !== "Received Payment") return false;
        if (!q) return true;
        return (
          o.orderId.toLowerCase().includes(q) ||
          o.stageId.toLowerCase().includes(q) ||
          o.companyName.toLowerCase().includes(q) ||
          o.clientName.toLowerCase().includes(q) ||
          o.employeeName.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
  }, [orders, filter, search]);

  const selectedOrder = useMemo(
    () => orders.find((o) => o._id === selectedOrderId) || null,
    [orders, selectedOrderId]
  );

  const openOrderDetail = (order) => {
    setSelectedOrderId(order._id);
    setPayAmount(order.pending > 0 ? String(order.pending) : "");
    setPayRef("");
    setPayNote("");
    setPayDate(new Date().toISOString().split("T")[0]);
  };

  const closeOrderDetail = () => {
    setSelectedOrderId(null);
    if (searchParams.has("orderId")) {
      searchParams.delete("orderId");
      setSearchParams(searchParams, { replace: true });
    }
  };

  const handleRecordPayment = async (e) => {
    e.preventDefault();
    if (!selectedOrder) return;
    const amt = Number(payAmount);
    if (!amt || isNaN(amt) || amt <= 0) {
      alert("Please enter a valid payment amount greater than 0.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.post(`/api/leads/${selectedOrder._id}/record-payment`, {
        amount: amt,
        mode: payMode,
        referenceId: payRef.trim(),
        date: payDate,
        note: payNote.trim(),
        recordedBy: currentUser?.name || "Accounts",
      });
      if (res.data?.success && res.data?.data) {
        const updatedLead = res.data.data;
        setLeads((prev) => prev.map((l) => (l._id === updatedLead._id ? updatedLead : l)));
        setPayAmount("");
        setPayRef("");
        setPayNote("");
        alert(res.data.message || "Payment recorded successfully!");
      }
    } catch (err) {
      alert("Failed to record payment: " + (err.response?.data?.message || err.message));
    } finally {
      setSubmitting(false);
    }
  };

  const handleMarkPaymentStatus = async (status) => {
    if (!selectedOrder) return;
    setMarkingStatus(true);
    try {
      const res = await api.post(`/api/leads/${selectedOrder._id}/payment-status`, {
        status,
        note: payNote.trim(),
        updatedBy: currentUser?.name || "Accounts",
      });
      if (res.data?.success && res.data?.data) {
        const updatedLead = res.data.data;
        setLeads((prev) => prev.map((l) => (l._id === updatedLead._id ? updatedLead : l)));
        alert(res.data.message || `Order marked as ${status}.`);
      }
    } catch (err) {
      alert("Failed to update payment status: " + (err.response?.data?.message || err.message));
    } finally {
      setMarkingStatus(false);
    }
  };

  // Full-page Order Payment Detail View (Matched to Stock Room Order Layout)
  if (selectedOrder) {
    return (
      <div className="accounts-page">
        {/* Top Navigation Bar */}
        <div className="acc-review-top-bar">
          <button type="button" onClick={closeOrderDetail} className="acc-back-link-btn">
            <ArrowLeft size={18} />
            <span>Back</span>
          </button>
          <span className={`acc-badge ${getPaymentStatusBadgeClass(selectedOrder.paymentStatus)}`}>
            {selectedOrder.paymentStatus}
          </span>
        </div>

        <div className="acc-review-form-wrapper">
          {/* Unified Order & Payment Form Card */}
          <div className="acc-form-card">
            <div className="acc-form-card-header">
              <div className="acc-form-card-header-left">
                <IndianRupee size={18} />
                <div>
                  <h3>
                    {selectedOrder.orderId} • {selectedOrder.companyName}
                  </h3>
                  <span className="acc-card-subtitle">
                    Stage ID: <strong>{selectedOrder.stageId}</strong> • {selectedOrder.orderStage} / {selectedOrder.subStage}
                    {selectedOrder.clientName !== "—" ? ` • Client: ${selectedOrder.clientName}` : ""}
                  </span>
                </div>
              </div>
            </div>

            {/* 1. ORDER & FINANCE DETAILS (4 COLUMNS) */}
            <div className="acc-form-grid-4">
              <div className="acc-form-field">
                <label>Order ID</label>
                <input
                  type="text"
                  readOnly
                  value={selectedOrder.orderId}
                  className="acc-read-only-input"
                  style={{ fontFamily: "monospace" }}
                />
              </div>
              <div className="acc-form-field">
                <label>Stage ID</label>
                <input
                  type="text"
                  readOnly
                  value={selectedOrder.stageId}
                  className="acc-read-only-input"
                  style={{ fontFamily: "monospace" }}
                />
              </div>
              <div className="acc-form-field">
                <label>Order Created Date</label>
                <input
                  type="text"
                  readOnly
                  value={formatDateIN(selectedOrder.createdAt)}
                  className="acc-read-only-input"
                />
              </div>
              <div className="acc-form-field">
                <label>Sales Owner</label>
                <input
                  type="text"
                  readOnly
                  value={selectedOrder.employeeName}
                  className="acc-read-only-input"
                />
              </div>
              <div className="acc-form-field">
                <label>Total Order Value</label>
                <input
                  type="text"
                  readOnly
                  value={formatINR(selectedOrder.netAmount)}
                  className="acc-read-only-input"
                />
              </div>
              <div className="acc-form-field">
                <label>Advance Given</label>
                <input
                  type="text"
                  readOnly
                  value={formatINR(selectedOrder.advanceGiven)}
                  className="acc-read-only-input accent"
                />
              </div>
              <div className="acc-form-field">
                <label>Total Received So Far</label>
                <input
                  type="text"
                  readOnly
                  value={formatINR(selectedOrder.received)}
                  className="acc-read-only-input green"
                />
              </div>
              <div className="acc-form-field">
                <label>Pending / Due</label>
                <input
                  type="text"
                  readOnly
                  value={formatINR(selectedOrder.pending)}
                  className={`acc-read-only-input ${selectedOrder.pending > 0 ? "danger" : "green"}`}
                />
              </div>
            </div>

            {/* 2. RECORD PAYMENT RECEIVED SECTION */}
            <div className="acc-section-divider">
              {canRecordPayment && selectedOrder.pending > 0 ? (
                <form onSubmit={handleRecordPayment}>
                  {selectedOrder.paymentStatus === "Not Received Payment" && (
                    <div
                      style={{
                        marginBottom: 14,
                        padding: "9px 14px",
                        borderRadius: 8,
                        background: "#fef2f2",
                        border: "1px solid #fecaca",
                        color: "#b91c1c",
                        fontSize: 13,
                        fontWeight: 600,
                      }}
                    >
                      This order is currently marked as Not Received Payment.
                    </div>
                  )}

                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      marginBottom: 16,
                      flexWrap: "wrap",
                      gap: 8,
                    }}
                  >
                    <strong style={{ fontSize: 15, color: "#1e293b", display: "flex", alignItems: "center", gap: 6 }}>
                      <IndianRupee size={16} color="#0f766e" /> Record Payment Received Now
                    </strong>
                    <button
                      type="button"
                      className="accounts-btn-secondary"
                      style={{ padding: "6px 12px", fontSize: 12 }}
                      onClick={() => setPayAmount(String(selectedOrder.pending))}
                    >
                      Fill Full Due ({formatINR(selectedOrder.pending)})
                    </button>
                  </div>

                  <div className="acc-form-grid-4">
                    <div className="acc-form-field">
                      <label>Amount Given Now (₹) *</label>
                      <input
                        type="number"
                        min="1"
                        step="0.01"
                        className="acc-editable-input"
                        value={payAmount}
                        onChange={(e) => setPayAmount(e.target.value)}
                        placeholder={`Max ${selectedOrder.pending}`}
                        required
                      />
                    </div>
                    <div className="acc-form-field">
                      <label>Payment Mode</label>
                      <select
                        className="acc-editable-input"
                        value={payMode}
                        onChange={(e) => setPayMode(e.target.value)}
                      >
                        <option value="UPI">UPI</option>
                        <option value="Bank Transfer">Bank Transfer (NEFT / IMPS / RTGS)</option>
                        <option value="Cash">Cash</option>
                        <option value="Cheque">Cheque</option>
                      </select>
                    </div>
                    <div className="acc-form-field">
                      <label>Reference / UTR No.</label>
                      <input
                        type="text"
                        className="acc-editable-input"
                        value={payRef}
                        onChange={(e) => setPayRef(e.target.value)}
                        placeholder="e.g. UTR-982341"
                      />
                    </div>
                    <div className="acc-form-field">
                      <label>Payment Date</label>
                      <input
                        type="date"
                        className="acc-editable-input"
                        value={payDate}
                        onChange={(e) => setPayDate(e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="acc-form-field" style={{ marginTop: 16 }}>
                    <label>Note</label>
                    <input
                      type="text"
                      className="acc-editable-input"
                      value={payNote}
                      onChange={(e) => setPayNote(e.target.value)}
                      placeholder="Optional remark..."
                    />
                  </div>

                  <div
                    style={{
                      marginTop: 18,
                      paddingTop: 14,
                      borderTop: "1px solid #f1f5f9",
                      display: "flex",
                      justifyContent: "flex-end",
                      gap: 10,
                      flexWrap: "wrap",
                    }}
                  >
                    <button
                      type="button"
                      className="accounts-btn-danger-outline"
                      disabled={submitting || markingStatus}
                      onClick={() => handleMarkPaymentStatus("Not Received Payment")}
                    >
                      {markingStatus ? "Updating..." : "Payment Not Received"}
                    </button>
                    <button type="submit" className="accounts-btn-primary" disabled={submitting || markingStatus}>
                      {submitting ? "Recording..." : "Payment Received"}
                    </button>
                  </div>
                </form>
              ) : selectedOrder.paymentStatus === "Not Received Payment" ? (
                <div
                  style={{
                    background: "#fef2f2",
                    border: "1px solid #fecaca",
                    borderRadius: 10,
                    padding: "14px 16px",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    flexWrap: "wrap",
                    gap: 12,
                  }}
                >
                  <div style={{ color: "#b91c1c", fontWeight: 700, fontSize: 14 }}>
                    This order is marked as Not Received Payment.
                  </div>
                  {canRecordPayment && (
                    <button
                      type="button"
                      className="accounts-btn-primary"
                      disabled={markingStatus}
                      onClick={() => handleMarkPaymentStatus("Received Payment")}
                    >
                      {markingStatus ? "Updating..." : "Payment Received"}
                    </button>
                  )}
                </div>
              ) : (
                <div
                  style={{
                    background: "#f0fdf4",
                    border: "1px solid #bbf7d0",
                    borderRadius: 10,
                    padding: "14px 16px",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    flexWrap: "wrap",
                    gap: 12,
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 8, color: "#166534", fontWeight: 700, fontSize: 14 }}>
                    <CheckCircle2 size={18} /> Full payment has been received for this order.
                  </div>
                  {canRecordPayment && (
                    <button
                      type="button"
                      className="accounts-btn-danger-outline"
                      disabled={markingStatus}
                      onClick={() => handleMarkPaymentStatus("Not Received Payment")}
                    >
                      {markingStatus ? "Updating..." : "Payment Not Received"}
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Payment History Card */}
          <div className="acc-form-card">
            <div className="acc-form-card-header">
              <div className="acc-form-card-header-left">
                <Clock size={18} />
                <h3>Payment History</h3>
              </div>
            </div>
            <div className="accounts-history-list">
              {selectedOrder.advanceGiven > 0 && (
                <div className="accounts-history-row">
                  <div>
                    <strong>Stage Advance</strong>
                    <div style={{ color: "#64748b", fontSize: 12 }}>Recorded during order / approval</div>
                  </div>
                  <strong style={{ color: "#059669" }}>{formatINR(selectedOrder.advanceGiven)}</strong>
                </div>
              )}
              {(selectedOrder.accountPayments || []).map((p, idx) => (
                <div key={idx} className="accounts-history-row">
                  <div>
                    <strong>
                      {p.mode || "Payment"} {p.referenceId ? `• ${p.referenceId}` : ""}
                    </strong>
                    <div style={{ color: "#64748b", fontSize: 12 }}>
                      {formatDateIN(p.date || p.createdAt)} • By {p.recordedBy || "Accounts"}
                      {p.note ? ` — ${p.note}` : ""}
                    </div>
                  </div>
                  <strong style={{ color: "#059669" }}>{formatINR(p.amount)}</strong>
                </div>
              ))}
              {selectedOrder.advanceGiven <= 0 && (selectedOrder.accountPayments || []).length === 0 && (
                <div style={{ color: "#64748b", fontSize: 13 }}>No payments recorded yet.</div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="accounts-page">
      <div className="accounts-header">
        <div className="accounts-header-left">
          <button type="button" className="accounts-btn-secondary" onClick={() => navigate("/")}>
            <ArrowLeft size={15} /> Back
          </button>
          <div>
            <h1 className="accounts-title">Orders — Receivables &amp; Payments</h1>
          </div>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="accounts-kpi-grid" style={{ gridTemplateColumns: "repeat(3, minmax(0, 1fr))" }}>
        <div className="accounts-kpi-card" onClick={() => setFilter("all")}>
          <div className="accounts-kpi-label">Total Order Value</div>
          <div className="accounts-kpi-value" style={{ marginTop: 6 }}>{formatINR(totals.net)}</div>
          <div className="accounts-kpi-meta">{orders.length} orders tracked</div>
        </div>
        <div className="accounts-kpi-card" onClick={() => setFilter("received")}>
          <div className="accounts-kpi-label">Total Received</div>
          <div className="accounts-kpi-value" style={{ marginTop: 6, color: "#059669" }}>
            {formatINR(totals.received)}
          </div>
          <div className="accounts-kpi-meta">Advance + settled payments</div>
        </div>
        <div className="accounts-kpi-card" onClick={() => setFilter("pending")}>
          <div className="accounts-kpi-label">Total Pending / Due</div>
          <div className="accounts-kpi-value" style={{ marginTop: 6, color: "#dc2626" }}>
            {formatINR(totals.pending)}
          </div>
          <div className="accounts-kpi-meta">
            {orders.filter((o) => o.pending > 0).length} orders with pending balance
          </div>
        </div>
      </div>

      {/* Main Table Card */}
      <div className="accounts-card">
        <div className="accounts-toolbar">
          <div className="accounts-filter-pills">
            {[
              { key: "all", label: `All (${orders.length})` },
              { key: "pending", label: `Pending / Due (${orders.filter((o) => o.pending > 0).length})` },
              { key: "not_received", label: `Not Received Payment (${orders.filter((o) => o.paymentStatus === "Not Received Payment").length})` },
              { key: "partial", label: `Partially Paid (${orders.filter((o) => o.paymentStatus === "Partially Paid").length})` },
              { key: "received", label: `Received Payment (${orders.filter((o) => o.paymentStatus === "Received Payment").length})` },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                className={`accounts-pill ${filter === tab.key ? "active" : ""}`}
                onClick={() => setFilter(tab.key)}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="accounts-search-box">
            <Search size={15} />
            <input
              type="text"
              placeholder="Search Order ID, Stage ID, company..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        {loading && orders.length === 0 ? (
          <div className="accounts-empty">
            <Clock size={24} style={{ marginBottom: 8 }} />
            <div>Loading orders...</div>
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="accounts-empty">
            <CheckCircle2 size={28} color="#10b981" style={{ marginBottom: 6 }} />
            <div>No orders match the current filter.</div>
          </div>
        ) : (
          <div className="accounts-table-wrap">
            <table className="accounts-table">
              <thead>
                <tr>
                  <th>Order ID</th>
                  <th>Stage ID</th>
                  <th>Company &amp; Client</th>
                  <th>Created On</th>
                  <th>Order Total</th>
                  <th>Advance / Received</th>
                  <th>Pending / Due</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {filteredOrders.map((ord) => (
                  <tr key={ord._id} onClick={() => openOrderDetail(ord)}>
                    <td>
                      <strong style={{ color: "#0f766e" }}>{ord.orderId}</strong>
                    </td>
                    <td style={{ fontSize: 12, color: "#64748b", fontWeight: 600 }}>{ord.stageId}</td>
                    <td>
                      <div style={{ fontWeight: 600, color: "#0f172a" }}>{ord.companyName}</div>
                      {ord.clientName !== "—" && ord.clientName !== ord.companyName && (
                        <div style={{ fontSize: 11.5, color: "#64748b" }}>{ord.clientName}</div>
                      )}
                    </td>
                    <td style={{ whiteSpace: "nowrap" }}>{formatDateIN(ord.createdAt)}</td>
                    <td style={{ fontWeight: 600 }}>{formatINR(ord.netAmount)}</td>
                    <td style={{ color: "#059669", fontWeight: 600 }}>{formatINR(ord.received)}</td>
                    <td style={{ color: ord.pending > 0 ? "#dc2626" : "#64748b", fontWeight: 700 }}>
                      {formatINR(ord.pending)}
                    </td>
                    <td>
                      <span className={`acc-badge ${getPaymentStatusBadgeClass(ord.paymentStatus)}`}>
                        {ord.paymentStatus}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
