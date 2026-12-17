import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import {
  Plus,
  Search,
  Download,
  Printer,
  Trash2,
  Calendar,
  ArrowRight,
  ArrowLeft,
  Receipt,
  Eye,
  AlertCircle,
  IndianRupee
} from "lucide-react";
import api from "../../api";
import { usePermissions } from "../../context/PermissionContext";
import "./InvoicesList.css";

const STORAGE_KEY = "omission_local_invoices";

function InvoicesList() {
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  const { isSuperAdmin, isAccountsUser, canPerformAction } = usePermissions();
  const isSales = currentUser?.role === "Sales Executive" || currentUser?.id?.startsWith("sales");
  const canRecordInvPayment = isSuperAdmin || isAccountsUser || canPerformAction("canManagePayments");
  const [invoices, setInvoices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all"); // 'all' | 'Paid' | 'Sent' | 'Draft'
  const [deleteConfirmId, setDeleteConfirmId] = useState(null);

  // Fetch invoices from backend with localStorage fallback
  const fetchInvoices = async () => {
    setLoading(true);
    try {
      const res = await api.get("/api/invoices");
      if (res.data && res.data.success && Array.isArray(res.data.data)) {
        setInvoices(res.data.data);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(res.data.data));
      } else {
        throw new Error("Invalid response");
      }
    } catch (err) {
      console.warn("Could not fetch invoices from backend, loading local cache:", err.message);
      try {
        const cached = localStorage.getItem(STORAGE_KEY);
        if (cached) {
          setInvoices(JSON.parse(cached));
        } else {
          setInvoices([]);
        }
      } catch (_) {
        setInvoices([]);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchInvoices();
  }, []);

  const handleDelete = async (id, e) => {
    if (e) e.stopPropagation();
    try {
      await api.delete(`/api/invoices/${id}`);
    } catch (err) {
      console.warn("Could not delete from backend, deleting from local cache:", err.message);
    }
    const updated = invoices.filter((inv) => (inv._id || inv.id) !== id);
    setInvoices(updated);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    setDeleteConfirmId(null);
  };

  const handleRecordInvoicePayment = async (inv, e) => {
    if (e) e.stopPropagation();
    const id = inv._id || inv.id;
    const total = Number(inv.grandTotal) || 0;
    const paid = Number(inv.paidAmount) || 0;
    const due = inv.balanceDue !== undefined && inv.balanceDue !== null ? Number(inv.balanceDue) : Math.max(0, total - paid);
    const defaultAmt = due > 0 ? due : total;
    const input = window.prompt(`Record payment received for ${inv.invoiceNumber} (Due: ₹${defaultAmt}):`, String(defaultAmt));
    if (!input) return;
    const amt = Number(input);
    if (!amt || isNaN(amt) || amt <= 0) {
      alert("Please enter a valid payment amount greater than 0.");
      return;
    }
    try {
      const res = await api.post(`/api/invoices/${id}/record-payment`, {
        amount: amt,
        mode: "UPI",
        recordedBy: currentUser?.name || "Accounts",
      });
      if (res.data?.success && res.data?.data) {
        setInvoices((prev) => prev.map((item) => ((item._id || item.id) === id ? res.data.data : item)));
      }
    } catch (err) {
      alert("Failed to record invoice payment: " + (err.response?.data?.message || err.message));
    }
  };

  // Filtered invoices
  const filteredInvoices = invoices.filter((inv) => {
    const q = searchTerm.toLowerCase();
    const matchesSearch =
      (inv.invoiceNumber || "").toLowerCase().includes(q) ||
      (inv.customerName || "").toLowerCase().includes(q) ||
      (inv.orderId || "").toLowerCase().includes(q) ||
      (inv.invoiceDate || "").toLowerCase().includes(q);
    const matchesStatus =
      statusFilter === "all" || inv.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  return (
    <div className="invoices-page-container">
      {/* Top Header */}
      <div className="invoices-header" style={{ display: "flex", alignItems: "center", gap: "14px" }}>
        <button
          type="button"
          className="back-to-order-btn"
          onClick={() => {
            if (window.history.state && window.history.state.idx > 0) {
              navigate(-1);
            } else {
              navigate("/");
            }
          }}
          title="Go to previous page"
        >
          <ArrowLeft size={16} />
          <span>Back</span>
        </button>
        <h1 className="invoices-title" style={{ margin: 0 }}>Invoice</h1>
      </div>

      {/* Controls & Table Container */}
      <div className="invoices-card-table-wrap">
        <div className="invoices-table-controls">
          <div className="invoices-search-bar">
            <Search size={16} />
            <input
              type="text"
              placeholder="Search by invoice number, customer name..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>

          <div className="invoices-filter-pills">
            {["all", "Sent", "Partially Paid", "Paid", "Draft"].map((st) => (
              <button
                key={st}
                className={`inv-filter-pill ${statusFilter === st ? "active" : ""}`}
                onClick={() => setStatusFilter(st)}
              >
                {st === "all" ? "All Invoices" : st}
              </button>
            ))}
          </div>
        </div>

        {/* Content Table or Empty State */}
        {loading ? (
          <div className="invoices-loading-box">
            <div className="inv-spinner"></div>
            <span>Loading invoices...</span>
          </div>
        ) : filteredInvoices.length === 0 ? (
          <div className="invoices-empty-state">
            <div className="empty-state-icon">
              <Receipt size={42} />
            </div>
            <h3>No Invoices Found</h3>
            <p>
              {searchTerm || statusFilter !== "all"
                ? "No invoices match your search filters."
                : isSales
                  ? "You haven't generated any invoices yet."
                  : "You haven't generated any invoices yet. Click below to create your first client invoice."}
            </p>
            {!isSales && (
              <button
                className="create-invoice-btn primary"
                onClick={() => navigate("/invoices/create")}
              >
                <Plus size={16} />
                <span>Create First Invoice</span>
              </button>
            )}
          </div>
        ) : (
          <div className="invoices-table-scroll">
            <table className="invoices-table">
              <thead>
                <tr>
                  <th>Invoice #</th>
                  <th>Date</th>
                  <th>Due Date</th>
                  <th>Client / Customer</th>
                  <th>Items</th>
                  <th>Total Amount</th>
                  <th>Status</th>
                  <th style={{ textAlign: "right" }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredInvoices.map((inv) => {
                  const id = inv._id || inv.id;
                  const count = inv.items?.length || 0;
                  const currSymbol = inv.currency === "USD" ? "$" : inv.currency === "EUR" ? "€" : "₹";
                  return (
                    <tr
                      key={id}
                      className="inv-row"
                      onClick={() => navigate(`/invoices/create?id=${id}`)}
                    >
                      <td>
                        <span className="inv-num-pill">{inv.invoiceNumber}</span>
                        {inv.orderId && (
                          <div style={{ fontSize: 11, color: "#64748b", marginTop: 2 }}>
                            Order: {inv.orderId}
                          </div>
                        )}
                      </td>
                      <td>{inv.invoiceDate || "-"}</td>
                      <td>{inv.dueDate || "-"}</td>
                      <td>
                        <div className="client-cell">
                          <div
                            className="client-cell-dot"
                            style={{ backgroundColor: inv.themeColor || "#be185d" }}
                          ></div>
                          <span className="client-name">{inv.customerName}</span>
                        </div>
                      </td>
                      <td>
                        <span className="items-count-badge">
                          {count} {count === 1 ? "item" : "items"}
                        </span>
                      </td>
                      <td>
                        <span className="amount-strong">
                          {currSymbol}
                          {Number(inv.grandTotal || 0).toLocaleString("en-IN", {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}
                        </span>
                        {inv.status === "Partially Paid" && (
                          <div style={{ fontSize: 11, color: "#b45309", marginTop: 2 }}>
                            Due: {currSymbol}{Number(inv.balanceDue || 0).toLocaleString("en-IN")}
                          </div>
                        )}
                      </td>
                      <td>
                        <span className={`inv-status-tag ${(inv.status || "sent").toLowerCase().replace(/\s+/g, "-")}`}>
                          {inv.status || "Sent"}
                        </span>
                      </td>
                      <td style={{ textAlign: "right" }} onClick={(e) => e.stopPropagation()}>
                        <div className="inv-actions-cell">
                          {canRecordInvPayment && inv.status !== "Paid" && (
                            <button
                              className="action-icon-btn"
                              title="Record Payment Received"
                              onClick={(e) => handleRecordInvoicePayment(inv, e)}
                            >
                              <IndianRupee size={15} />
                            </button>
                          )}
                          <button
                            className="action-icon-btn"
                            title="View / Edit Invoice"
                            onClick={() => navigate(`/invoices/create?id=${id}`)}
                          >
                            <Eye size={15} />
                          </button>
                          <button
                            className="action-icon-btn delete"
                            title="Delete Invoice"
                            onClick={() => setDeleteConfirmId(id)}
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>

                        {/* Inline Delete Confirmation */}
                        {deleteConfirmId === id && (
                          <div className="inline-confirm-popup">
                            <span>Delete this invoice?</span>
                            <button
                              className="confirm-yes"
                              onClick={(e) => handleDelete(id, e)}
                            >
                              Yes
                            </button>
                            <button
                              className="confirm-no"
                              onClick={() => setDeleteConfirmId(null)}
                            >
                              Cancel
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export default InvoicesList;
