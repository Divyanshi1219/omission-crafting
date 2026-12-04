import { useState, useEffect, useMemo } from "react";
import { useNavigate, useParams, useSearchParams, useLocation } from "react-router-dom";
import {
  ArrowLeft,
  Search,
  CheckCircle2,
  Loader2,
  Layers,
  Warehouse,
  Printer,
  Flame,
  ArrowUpRight,
} from "lucide-react";
import api from "../api";
import {
  computePendingStageStats,
  matchesOverviewEmployeeName,
} from "../utils/pendingStageStats";
import "./PendingPaymentsPage.css";
import "./OverviewDashboard.css";

const TYPE_CONFIG = {
  dtf: {
    title: "DTF Pending Orders",
    shortTitle: "DTF Pending",
    icon: Layers,
  },
  stock: {
    title: "Stock Pending Orders",
    shortTitle: "Stock Pending",
    icon: Warehouse,
  },
  printing: {
    title: "Printing Pending Orders",
    shortTitle: "Printing Pending",
    icon: Printer,
  },
  urgent: {
    title: "Urgent Orders",
    shortTitle: "Urgent Orders",
    icon: Flame,
  },
};

const VALID_TYPES = ["dtf", "stock", "printing", "urgent"];
const VALID_STAGES = ["all", "sample", "partial", "complete"];
const STAGE_LABELS = {
  all: "",
  sample: "Sample",
  partial: "Partial",
  complete: "Complete",
};

export default function PendingStageOrdersPage() {
  const navigate = useNavigate();
  const { type: rawType } = useParams();
  const [searchParams] = useSearchParams();
  const location = useLocation();

  const activeType = VALID_TYPES.includes((rawType || "").toLowerCase())
    ? rawType.toLowerCase()
    : "dtf";
  const initialStageParam = (searchParams.get("stage") || "all").toLowerCase();
  const activeStage = VALID_STAGES.includes(initialStageParam)
    ? initialStageParam
    : "all";

  const [searchQuery, setSearchQuery] = useState("");

  const activeEmployee =
    searchParams.get("employee") ||
    location.state?.employee ||
    (() => {
      try {
        const s = sessionStorage.getItem("selected_overview_employee");
        if (s && s !== "all") return s;
      } catch (_) {}
      return null;
    })();

  const [leads, setLeads] = useState(() => {
    if (Array.isArray(location.state?.leads) && location.state.leads.length > 0) {
      return location.state.leads;
    }
    try {
      const cached = sessionStorage.getItem("omission_cached_leads");
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return activeEmployee
            ? parsed.filter((l) => matchesOverviewEmployeeName(l, activeEmployee))
            : parsed;
        }
      }
    } catch (_) {}
    return [];
  });

  const [loading, setLoading] = useState(() => {
    if (Array.isArray(location.state?.leads) && location.state.leads.length > 0) {
      return false;
    }
    try {
      const cached = sessionStorage.getItem("omission_cached_leads");
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) return false;
      }
    } catch (_) {}
    return true;
  });

  useEffect(() => {
    let isMounted = true;
    api
      .get("/api/leads")
      .then((res) => {
        if (!isMounted) return;
        const fetched = res.data?.data || (Array.isArray(res.data) ? res.data : []);
        if (Array.isArray(fetched)) {
          try {
            sessionStorage.setItem("omission_cached_leads", JSON.stringify(fetched));
          } catch (_) {}
          const filtered = activeEmployee
            ? fetched.filter((l) => matchesOverviewEmployeeName(l, activeEmployee))
            : fetched;
          setLeads(filtered);
        }
      })
      .catch((err) => {
        console.warn("Could not fetch leads for pending stage orders:", err.message);
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });
    return () => {
      isMounted = false;
    };
  }, [activeEmployee]);

  const pipelineStats = useMemo(() => computePendingStageStats(leads), [leads]);
  const activeBucket = pipelineStats[activeType] || pipelineStats.dtf;
  const stageBucket =
    activeStage === "all"
      ? activeBucket.total
      : activeBucket[activeStage] || activeBucket.total;

  const filteredOrders = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    const list = stageBucket.orders || [];
    if (!q) return list;
    return list.filter(
      (ord) =>
        ord.orderId.toLowerCase().includes(q) ||
        (ord.stageId || "").toLowerCase().includes(q) ||
        ord.clientName.toLowerCase().includes(q) ||
        ord.companyName.toLowerCase().includes(q) ||
        ord.employeeName.toLowerCase().includes(q) ||
        ord.taskDetail.toLowerCase().includes(q)
    );
  }, [stageBucket, searchQuery]);

  const currentConfig = TYPE_CONFIG[activeType] || TYPE_CONFIG.dtf;
  const TitleIcon = currentConfig.icon;
  const stageLabel = STAGE_LABELS[activeStage];

  return (
    <div className="pending-payments-page">
      {/* Header */}
      <div className="pending-page-header">
        <div className="pending-page-header-left">
          <button
            type="button"
            className="pending-back-btn"
            onClick={() => navigate("/")}
          >
            <ArrowLeft size={16} />
            <span>Overview</span>
          </button>
          <h1
            className="pending-page-title"
            style={{ display: "flex", alignItems: "center", gap: "10px" }}
          >
            <TitleIcon size={22} />
            <span>
              {currentConfig.title}
              {stageLabel ? ` — ${stageLabel}` : ""}
            </span>
            {activeEmployee && (
              <span style={{ fontSize: "15px", fontWeight: "500", color: "#64748b" }}>
                • {activeEmployee}
              </span>
            )}
          </h1>
        </div>
      </div>

      {/* Main Full-Width Table Card */}
      <div className="pending-main-card">
        <div className="pending-toolbar" style={{ justifyContent: "flex-end" }}>
          <div className="pending-search-box">
            <Search size={15} className="pending-search-icon" />
            <input
              type="text"
              placeholder="Search order #, client, company, employee..."
              className="pending-search-input"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
        </div>

        <div className="pending-table-wrap">
          {loading && leads.length === 0 ? (
            <div className="pending-loading-state">
              <Loader2 size={32} className="pending-spinner-icon" />
              <p>Loading pending orders...</p>
            </div>
          ) : filteredOrders.length === 0 ? (
            <div className="pending-empty-state">
              <CheckCircle2 size={40} color="#10b981" style={{ margin: "0 auto 10px" }} />
              <p>
                No pending orders found
                {stageLabel ? ` in ${stageLabel} stage` : ""} for {currentConfig.shortTitle}.
              </p>
            </div>
          ) : (
            <table className="pending-table">
              <thead>
                <tr>
                  <th>Order #</th>
                  <th>Client &amp; Company</th>
                  <th>Stage</th>
                  <th>Sub-Stage &amp; Task</th>
                  <th>Stage Status</th>
                  <th>Quantity</th>
                  <th>Owner</th>
                  <th>Delivery Date</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {filteredOrders.map((ord) => {
                  const targetFrom = `${location.pathname}${location.search}`;
                  return (
                    <tr
                      key={`${ord._id}-${ord.orderStage}`}
                      className="pending-table-row clickable-row"
                      onClick={() =>
                        navigate(
                          `/order/create-lead?id=${ord._id}&edit=true&from=${encodeURIComponent(targetFrom)}&stage=${encodeURIComponent(ord.orderStage || "sample")}`
                        )
                      }
                      style={{ cursor: "pointer" }}
                      title="Click to open order details"
                    >
                      <td>
                        <span className="pending-order-link">{ord.orderId}</span>
                        {ord.stageId && (
                          <div className="ceo-modal-stageid">{ord.stageId}</div>
                        )}
                      </td>
                      <td>
                        <div className="pending-client-name">
                          {ord.companyName !== "—" ? ord.companyName : ord.clientName}
                        </div>
                        {ord.companyName !== "—" && ord.clientName !== "—" && (
                          <div className="pending-company-name">{ord.clientName}</div>
                        )}
                      </td>
                      <td>
                        <span className={`ceo-modal-stage-pill ${ord.orderStage}`}>
                          {ord.orderStage}
                        </span>
                      </td>
                      <td>
                        <div
                          style={{
                            fontWeight: 600,
                            fontSize: "13px",
                            textTransform: "capitalize",
                          }}
                        >
                          {(() => {
                            const norm = (ord.subStage || "order").toLowerCase().trim().replace(/_/g, "-").replace(/\s+/g, "-");
                            if (activeType === "stock" && ["dtf-pending", "dtf", "dtf-pending-workspace", "stock"].includes(norm)) {
                              return "Stock Pending";
                            }
                            if (["dtf-pending", "dtf", "dtf-pending-workspace"].includes(norm)) {
                              return "DTF Pending";
                            }
                            if (norm === "ready-to-pick" || norm === "ready-to-pickup") {
                              return "From Stock";
                            }
                            if (norm === "order") {
                              return "Review";
                            }
                            return norm.replace(/-/g, " ");
                          })()}
                        </div>
                        <div className="ceo-modal-stageid">{ord.taskDetail}</div>
                      </td>
                      <td>
                        <span className="ceo-modal-status-pill">{ord.stageStatus}</span>
                      </td>
                      <td className="pending-amount-text">{ord.qty} pcs</td>
                      <td style={{ fontSize: "13px", color: "#475569" }}>
                        {ord.employeeName}
                      </td>
                      <td style={{ fontSize: "13px", color: "#64748b" }}>
                        {ord.deliveryDate || "—"}
                      </td>
                      <td>
                        <ArrowUpRight size={15} color="#64748b" />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
