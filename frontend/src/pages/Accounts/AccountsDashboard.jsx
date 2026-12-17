import { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import {
  IndianRupee,
  Wallet,
  Building2,
  AlertTriangle,
  ArrowRight,
  Clock,
  CheckCircle2,
  TrendingUp,
} from "lucide-react";
import api from "../../api";
import {
  extractAccountOrders,
  formatINR,
  formatDateIN,
  isBillOverdue,
} from "../../utils/accountsHelpers";
import "./AccountsPages.css";

export default function AccountsDashboard() {
  const navigate = useNavigate();
  const [leads, setLeads] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [vendorBills, setVendorBills] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const loadAll = async () => {
      setLoading(true);
      try {
        const [leadsRes, invRes, billsRes] = await Promise.allSettled([
          api.get(`/api/leads?_t=${Date.now()}`),
          api.get("/api/invoices"),
          api.get("/api/vendor-bills"),
        ]);
        if (!active) return;
        if (leadsRes.status === "fulfilled" && Array.isArray(leadsRes.value.data?.data)) {
          setLeads(leadsRes.value.data.data);
        }
        if (invRes.status === "fulfilled" && Array.isArray(invRes.value.data?.data)) {
          setInvoices(invRes.value.data.data);
        }
        if (billsRes.status === "fulfilled" && Array.isArray(billsRes.value.data?.data)) {
          setVendorBills(billsRes.value.data.data);
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    loadAll();
    const onFocus = () => loadAll();
    window.addEventListener("focus", onFocus);
    return () => {
      active = false;
      window.removeEventListener("focus", onFocus);
    };
  }, []);

  const orders = useMemo(() => extractAccountOrders(leads), [leads]);

  const metrics = useMemo(() => {
    const pendingOrders = orders.filter((o) => o.pending > 0);
    const totalReceivable = pendingOrders.reduce((s, o) => s + o.pending, 0);
    const totalCollected = orders.reduce((s, o) => s + o.received, 0);

    const unpaidBills = vendorBills.filter((b) => (Number(b.balanceDue) || 0) > 0);
    const totalVendorDue = unpaidBills.reduce((s, b) => s + (Number(b.balanceDue) || 0), 0);
    const totalVendorPaid = vendorBills.reduce((s, b) => s + (Number(b.paidAmount) || 0), 0);
    const overdueBills = unpaidBills.filter(isBillOverdue);

    const pendingInvoices = invoices.filter((inv) => inv.status !== "Paid" && inv.status !== "Draft");

    return {
      totalReceivable,
      pendingOrdersCount: pendingOrders.length,
      totalCollected,
      totalOrdersCount: orders.length,
      totalVendorDue,
      unpaidBillsCount: unpaidBills.length,
      totalVendorPaid,
      overdueBillsCount: overdueBills.length,
      invoicesCount: invoices.length,
      pendingInvoicesCount: pendingInvoices.length,
      topPendingOrders: [...pendingOrders].sort((a, b) => b.pending - a.pending).slice(0, 6),
      topDueVendors: [...unpaidBills]
        .sort((a, b) => {
          const ovA = isBillOverdue(a) ? 1 : 0;
          const ovB = isBillOverdue(b) ? 1 : 0;
          if (ovB !== ovA) return ovB - ovA;
          return (Number(b.balanceDue) || 0) - (Number(a.balanceDue) || 0);
        })
        .slice(0, 6),
    };
  }, [orders, vendorBills, invoices]);

  return (
    <div className="accounts-page">
      <div className="accounts-header">
        <div>
          <h1 className="accounts-title">Accounts Overview</h1>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="accounts-kpi-grid">
        <div className="accounts-kpi-card" onClick={() => navigate("/accounts/orders?filter=pending")}>
          <div className="accounts-kpi-top">
            <span className="accounts-kpi-label">Order Payments Due</span>
            <div className="accounts-kpi-icon" style={{ background: "#fef2f2", color: "#dc2626" }}>
              <IndianRupee size={18} />
            </div>
          </div>
          <div className="accounts-kpi-value">{formatINR(metrics.totalReceivable)}</div>
          <div className="accounts-kpi-meta">
            {metrics.pendingOrdersCount} orders with pending balance
          </div>
        </div>

        <div className="accounts-kpi-card" onClick={() => navigate("/accounts/orders?filter=received")}>
          <div className="accounts-kpi-top">
            <span className="accounts-kpi-label">Order Payments Received</span>
            <div className="accounts-kpi-icon" style={{ background: "#ecfdf5", color: "#059669" }}>
              <TrendingUp size={18} />
            </div>
          </div>
          <div className="accounts-kpi-value">{formatINR(metrics.totalCollected)}</div>
          <div className="accounts-kpi-meta">
            Across {metrics.totalOrdersCount} active &amp; completed orders
          </div>
        </div>

        <div className="accounts-kpi-card" onClick={() => navigate("/accounts/vendors?filter=due")}>
          <div className="accounts-kpi-top">
            <span className="accounts-kpi-label">Vendor Payables Due</span>
            <div className="accounts-kpi-icon" style={{ background: "#fffbeb", color: "#d97706" }}>
              <Wallet size={18} />
            </div>
          </div>
          <div className="accounts-kpi-value">{formatINR(metrics.totalVendorDue)}</div>
          <div className="accounts-kpi-meta">
            {metrics.unpaidBillsCount} bills due • Paid: {formatINR(metrics.totalVendorPaid)}
          </div>
        </div>

        <div className="accounts-kpi-card" onClick={() => navigate("/accounts/vendors?filter=overdue")}>
          <div className="accounts-kpi-top">
            <span className="accounts-kpi-label">Overdue Vendor Bills &amp; Invoices</span>
            <div className="accounts-kpi-icon" style={{ background: "#f0fdfa", color: "#0f766e" }}>
              <AlertTriangle size={18} />
            </div>
          </div>
          <div className="accounts-kpi-value">{metrics.overdueBillsCount}</div>
          <div className="accounts-kpi-meta">
            Overdue vendor bills • {metrics.pendingInvoicesCount} open invoices
          </div>
        </div>
      </div>

      {loading && orders.length === 0 && vendorBills.length === 0 ? (
        <div className="accounts-card">
          <div className="accounts-empty">
            <Clock size={24} style={{ marginBottom: 8 }} />
            <div>Loading accounts summary...</div>
          </div>
        </div>
      ) : (
        <div className="accounts-two-col">
          {/* Top Customer Pending Orders */}
          <div className="accounts-card">
            <div className="accounts-card-header">
              <h3 className="accounts-card-title">
                <IndianRupee size={16} color="#dc2626" /> Pending Customer Orders
              </h3>
              <button
                type="button"
                className="accounts-btn-secondary"
                onClick={() => navigate("/accounts/orders")}
              >
                View All <ArrowRight size={14} />
              </button>
            </div>
            {metrics.topPendingOrders.length === 0 ? (
              <div className="accounts-empty">
                <CheckCircle2 size={28} color="#10b981" style={{ marginBottom: 6 }} />
                <div>All customer orders are fully settled!</div>
              </div>
            ) : (
              <div className="accounts-table-wrap">
                <table className="accounts-table">
                  <thead>
                    <tr>
                      <th>Order ID</th>
                      <th>Company</th>
                      <th>Received</th>
                      <th>Pending / Due</th>
                    </tr>
                  </thead>
                  <tbody>
                    {metrics.topPendingOrders.map((o) => (
                      <tr key={o._id} onClick={() => navigate(`/accounts/orders?orderId=${o._id}`)}>
                        <td>
                          <strong>{o.orderId}</strong>
                          <div style={{ fontSize: 11, color: "#64748b" }}>{o.stageId}</div>
                        </td>
                        <td>{o.companyName}</td>
                        <td style={{ color: "#059669", fontWeight: 600 }}>{formatINR(o.received)}</td>
                        <td style={{ color: "#dc2626", fontWeight: 700 }}>{formatINR(o.pending)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Top Vendor Due Bills */}
          <div className="accounts-card">
            <div className="accounts-card-header">
              <h3 className="accounts-card-title">
                <Building2 size={16} color="#d97706" /> Vendor Raw Material Dues
              </h3>
              <button
                type="button"
                className="accounts-btn-secondary"
                onClick={() => navigate("/accounts/vendors")}
              >
                View All <ArrowRight size={14} />
              </button>
            </div>
            {metrics.topDueVendors.length === 0 ? (
              <div className="accounts-empty">
                <CheckCircle2 size={28} color="#10b981" style={{ marginBottom: 6 }} />
                <div>No pending vendor bills right now.</div>
              </div>
            ) : (
              <div className="accounts-table-wrap">
                <table className="accounts-table">
                  <thead>
                    <tr>
                      <th>Bill # / Vendor</th>
                      <th>Due Date</th>
                      <th>Paid</th>
                      <th>Remaining Due</th>
                    </tr>
                  </thead>
                  <tbody>
                    {metrics.topDueVendors.map((b) => {
                      const overdue = isBillOverdue(b);
                      return (
                        <tr key={b._id} onClick={() => navigate(`/accounts/vendors?billId=${b._id}`)}>
                          <td>
                            <strong>{b.vendorName}</strong>
                            <div style={{ fontSize: 11, color: "#64748b" }}>{b.billNumber}</div>
                          </td>
                          <td>
                            {formatDateIN(b.dueDate)}
                            {overdue && (
                              <span className="acc-badge overdue" style={{ marginLeft: 6 }}>
                                Overdue
                              </span>
                            )}
                          </td>
                          <td style={{ color: "#059669", fontWeight: 600 }}>{formatINR(b.paidAmount)}</td>
                          <td style={{ color: "#dc2626", fontWeight: 700 }}>{formatINR(b.balanceDue)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
