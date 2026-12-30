import { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import api from "../api";
import { useLiveSync } from "../utils/liveSync";
import {
  Layers,
  Warehouse,
  Scissors,
  Printer,
} from "lucide-react";
import "./CoordinatorDashboard.css";

export default function CoordinatorDashboard() {
  const navigate = useNavigate();

  const [leads, setLeads] = useState(() => {
    try {
      const cached = sessionStorage.getItem("omission_cached_leads");
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (_) { }
    return [];
  });
  const [loading, setLoading] = useState(false);
  const [sampleVerifTab, setSampleVerifTab] = useState("dtf");
  const [sampleStagingTab, setSampleStagingTab] = useState("dtf");

  const fetchLeads = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await api.get("/api/leads");
      if (res.data?.data) {
        setLeads(res.data.data);
        try {
          sessionStorage.setItem("omission_cached_leads", JSON.stringify(res.data.data));
        } catch (_) { }
      }
    } catch (err) {
      console.warn("Coordinator fetch leads warning:", err.message);
    } finally {
      if (!silent) setTimeout(() => setLoading(false), 200);
    }
  };

  useEffect(() => {
    fetchLeads();
  }, []);

  useLiveSync(() => fetchLeads(true), { resources: ["leads", "tasks", "stock-room"] });

  const isEmbroideryOrder = (o) => {
    if (!o) return false;
    if (String(o.printingType || "").toLowerCase().trim() === "embroidery") return true;
    if (Array.isArray(o.items) && o.items.some((it) => String(it?.printingType || "").toLowerCase().trim() === "embroidery")) return true;
    return false;
  };

  // Stage Metrics calculation
  const stageMetrics = useMemo(() => {
    const calc = (stageKey) => {
      let verificationToStaging = 0;
      let verificationToStagingDtf = 0;
      let verificationToStagingEmb = 0;
      let stagingToPrinting = 0;
      let stagingToPrintingDtf = 0;
      let stagingToPrintingEmb = 0;
      let logoCuttingToPrinting = 0;
      let printingToStaging = 0;

      (Array.isArray(leads) ? leads : []).forEach((o) => {
        if (!o) return;
        const isPureLead = (o.query || "").toLowerCase().trim() === "lead";
        if (isPureLead) return;
        const isOrder = o.query === "order" || o.orderStage || o.orderId;
        if (!isOrder) return;

        const orderStage = (o.orderStage || "sample").toLowerCase().trim();
        if (orderStage !== stageKey) return;

        const subStage = (o.subStage || "").toLowerCase().trim().replace(/\s+/g, "-");
        const stockTaskStage = (o.stockTaskStage || "").toLowerCase().trim();
        const prodTaskStage = (o.productionTaskStage || "").toLowerCase().trim();
        const isEmb = isEmbroideryOrder(o);

        if (stageKey === "sample" || stageKey === "partial" || stageKey === "complete") {
          if (isEmb && stageKey !== "sample") return;
          const isAlreadyPastPrePrinting = [
            "printing",
            "quality-check",
            "packaging",
            "ready-to-pick-up",
            "staging-room",
            "staging-ground",
            "customer-approval-awaiting",
            "payment-confirmation",
            "pending-dispatch",
            "stock-dispatch",
            "vendor-received",
            "received-at-staging-room",
            "vendor-dispatch-at-staging-room",
            "vendor-dispatch",
            "delivery-pending",
            "delivered",
            "customer-support",
          ].includes(subStage);

          // 1. Stock: From Verification to Staging Room (DTF + Embroidery in Sample)
          if (stockTaskStage === "ready_to_pick") {
            verificationToStaging++;
            if (isEmb) verificationToStagingEmb++;
            else verificationToStagingDtf++;
          }

          // 2. Stock: From Staging Room to Printing / Pending Dispatch (DTF + Embroidery in Sample)
          if (
            !isAlreadyPastPrePrinting &&
            stockTaskStage === "completed" &&
            o.stockApproval?.status === "Approved" &&
            !o.stockHandoverComplete
          ) {
            stagingToPrinting++;
            if (isEmb) stagingToPrintingEmb++;
            else stagingToPrintingDtf++;
          }

          // 3. Production: From Production Staging Room to Printing (DTF Sample & Partial only)
          if (
            !isEmb &&
            stageKey !== "complete" &&
            !isAlreadyPastPrePrinting &&
            (prodTaskStage === "completed" || o.productionApproval?.status === "Approved") &&
            !o.productionHandoverComplete
          ) {
            logoCuttingToPrinting++;
          }

          // 4. Printing / Packaging: From Printing to Staging Room (DTF only)
          if (!isEmb && subStage === "ready-to-pick-up" && !o.printingHandoverComplete) {
            printingToStaging++;
          }
          return;
        }

        const isProdReady =
          (prodTaskStage === "completed" || prodTaskStage === "logo_cutting" || o.productionApproval?.status === "Approved") &&
          !o.productionHandoverComplete;

        // 1. Stock: From Verification to Staging Room
        if (
          stockTaskStage === "ready_to_pick" ||
          subStage === "ready-to-pick" ||
          subStage === "ready-to-pickup" ||
          o.stockTaskData?.verificationSubmitted === true
        ) {
          verificationToStaging++;
        }

        // 2. Stock: From Staging Room to Printing
        if (
          stockTaskStage === "staging_room" ||
          subStage === "staging-room" ||
          subStage === "staging-ground" ||
          Boolean(o.sampleStagingGroundData?.stagedRackNumber) ||
          Boolean(o.partialStagingRoomData?.stagedRackNumber)
        ) {
          stagingToPrinting++;
        }

        // 3. From Logo Cutting to Printing
        if (
          isProdReady ||
          prodTaskStage === "logo_cutting" ||
          prodTaskStage === "completed" ||
          o.productionTaskData?.submittedToLogoCutting === true
        ) {
          logoCuttingToPrinting++;
        }

        // 4. From Printing to Staging Room
        if (
          subStage === "ready-to-pick-up" ||
          subStage === "ready-to-pick-printing" ||
          o.printingStageData?.printingStatus === "Complete" ||
          o.samplePrintingStatus === "Complete" ||
          o.partialPrintingStatus === "Complete" ||
          o.completePrintingStatus === "Complete"
        ) {
          printingToStaging++;
        }
      });

      const fromStockTotal = verificationToStaging + stagingToPrinting;
      const total = fromStockTotal + logoCuttingToPrinting + printingToStaging;

      return {
        total,
        fromStockTotal,
        verificationToStaging,
        verificationToStagingDtf,
        verificationToStagingEmb,
        stagingToPrinting,
        stagingToPrintingDtf,
        stagingToPrintingEmb,
        logoCuttingToPrinting,
        printingToStaging,
      };
    };

    return {
      sample: calc("sample"),
      partial: calc("partial"),
      complete: calc("complete"),
    };
  }, [leads]);

  // Section Configurations
  const stageSections = [
    {
      key: "sample",
      heading: "Sample Stage",
      metrics: stageMetrics.sample,
      totalTargetUrl: "/order/sample/coord-total",
      stockVerificationTargetUrl: "/tasks/ready-to-pick?stage=sample&route=verification-to-staging",
      stockStagingTargetUrl: "/tasks/ready-to-pick?stage=sample&route=staging-to-printing",
      logoCuttingTargetUrl: "/order/sample/ready-to-pick-production",
      printingToStagingTargetUrl: "/order/sample/ready-to-pick-up",
      printingToStagingTitle: "From Printing to Staging Room",
    },
    {
      key: "partial",
      heading: "Partial Stage",
      metrics: stageMetrics.partial,
      totalTargetUrl: "/order/partial/coord-total",
      stockVerificationTargetUrl: "/tasks/ready-to-pick?stage=partial&route=verification-to-staging",
      stockStagingTargetUrl: "/tasks/ready-to-pick?stage=partial&route=staging-to-printing",
      logoCuttingTargetUrl: "/order/partial/ready-to-pick-production",
      printingToStagingTargetUrl: "/order/partial/ready-to-pick-up",
      printingToStagingTitle: "From Packaging to Staging Room",
    },
    {
      key: "complete",
      heading: "Complete Stage",
      metrics: stageMetrics.complete,
      totalTargetUrl: "/order/complete/coord-total",
      stockVerificationTargetUrl: "/tasks/ready-to-pick?stage=complete&route=verification-to-staging",
      stockStagingTargetUrl: "/tasks/ready-to-pick?stage=complete&route=staging-to-printing",
      logoCuttingTargetUrl: "/order/complete/ready-to-pick-production",
      printingToStagingTargetUrl: "/order/complete/ready-to-pick-up",
      printingToStagingTitle: "From Packaging to Ready to Deliver",
    },
  ];

  return (
    <div className="coordinator-dashboard-root">
      {/* Page Header */}
      <div className="coordinator-page-header">
        <h1 className="coordinator-main-title">Coordinator Dashboard</h1>
      </div>

      {/* Stage Sections: Sample, Partial, Complete */}
      {stageSections.map((section) => (
        <section key={section.key} className="coordinator-stage-section">
          {/* Section Heading */}
          <div className="coordinator-stage-header">
            <h2 className="coordinator-stage-title">{section.heading}</h2>
            <span className="coordinator-stage-count">({section.metrics.total} ready)</span>
          </div>

          {/* Section Tiles Grid */}
          <div className={`coordinator-tiles-grid${section.key === "complete" ? " no-logo-cutting" : ""}`}>
            {/* Tile 1: Total Pick Ups */}
            <div
              className="coordinator-tile tile-total"
              onClick={() => navigate(section.totalTargetUrl)}
              role="button"
              tabIndex={0}
              title={`${section.heading} - Total Pickups`}
            >
              <div className="coordinator-tile-header">
                <span className="coordinator-tile-label">Total Pick Ups</span>
                <div className="coordinator-tile-icon-box">
                  <Layers size={16} />
                </div>
              </div>
              <div className="coordinator-tile-count">{section.metrics.total}</div>
            </div>

            {/* Tile 2: From Stock (Divided into two sub-tiles) */}
            <div className="coordinator-tile tile-stock tile-compound">
              <div className="coordinator-tile-header" style={{ marginBottom: "12px" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                  <div className="coordinator-tile-icon-box">
                    <Warehouse size={16} />
                  </div>
                  <span className="coordinator-tile-label" style={{ fontSize: "14px", fontWeight: 700 }}>
                    From Stock
                  </span>
                </div>
                <span className="coord-subtotal-badge">
                  {section.metrics.fromStockTotal} Total Ready
                </span>
              </div>

              {/* Two sub-tiles */}
              <div className="coord-subtiles-container">
                {/* Sub-tile 1: From Verification to Staging Room */}
                <div
                  className="coord-subtile"
                  onClick={(e) => {
                    e.stopPropagation();
                    const url = section.key === "sample"
                      ? `${section.stockVerificationTargetUrl}&workflow=${sampleVerifTab}`
                      : section.stockVerificationTargetUrl;
                    navigate(url);
                  }}
                  role="button"
                  tabIndex={0}
                  title="From Verification to Staging Room"
                >
                  <div className="coord-subtile-header">
                    <span className="coord-subtile-label">From Verification to Staging Room</span>
                  </div>
                  {section.key === "sample" && (
                    <div className="coord-subtile-tabs" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        className={`coord-subtile-tab ${sampleVerifTab === "dtf" ? "active" : ""}`}
                        onClick={() => setSampleVerifTab("dtf")}
                      >
                        DTF ({section.metrics.verificationToStagingDtf})
                      </button>
                      <button
                        type="button"
                        className={`coord-subtile-tab ${sampleVerifTab === "embroidery" ? "active" : ""}`}
                        onClick={() => setSampleVerifTab("embroidery")}
                      >
                        Embroidery ({section.metrics.verificationToStagingEmb})
                      </button>
                    </div>
                  )}
                  <div className="coord-subtile-count">
                    {section.key === "sample"
                      ? (sampleVerifTab === "embroidery"
                          ? section.metrics.verificationToStagingEmb
                          : section.metrics.verificationToStagingDtf)
                      : section.metrics.verificationToStaging}
                  </div>
                </div>

                {/* Sub-tile 2: From Staging Room to Printing (Sample: Printing Room / Pending Dispatch) */}
                <div
                  className="coord-subtile"
                  onClick={(e) => {
                    e.stopPropagation();
                    const url = section.key === "sample"
                      ? `${section.stockStagingTargetUrl}&workflow=${sampleStagingTab}`
                      : section.stockStagingTargetUrl;
                    navigate(url);
                  }}
                  role="button"
                  tabIndex={0}
                  title={section.key === "sample" ? "From Staging Room to Printing Room / Pending Dispatch" : "From Staging Room to Printing"}
                >
                  <div className="coord-subtile-header">
                    <span className="coord-subtile-label">
                      {section.key === "sample"
                        ? "From Staging Room to Printing Room / Pending Dispatch"
                        : "From Staging Room to Printing"}
                    </span>
                  </div>
                  {section.key === "sample" && (
                    <div className="coord-subtile-tabs" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        className={`coord-subtile-tab ${sampleStagingTab === "dtf" ? "active" : ""}`}
                        onClick={() => setSampleStagingTab("dtf")}
                      >
                        DTF ({section.metrics.stagingToPrintingDtf})
                      </button>
                      <button
                        type="button"
                        className={`coord-subtile-tab ${sampleStagingTab === "embroidery" ? "active" : ""}`}
                        onClick={() => setSampleStagingTab("embroidery")}
                      >
                        Embroidery ({section.metrics.stagingToPrintingEmb})
                      </button>
                    </div>
                  )}
                  <div className="coord-subtile-count">
                    {section.key === "sample"
                      ? (sampleStagingTab === "embroidery"
                          ? section.metrics.stagingToPrintingEmb
                          : section.metrics.stagingToPrintingDtf)
                      : section.metrics.stagingToPrinting}
                  </div>
                </div>
              </div>
            </div>

            {/* Tile 3: From Production Staging Room to Printing (Sample & Partial only) */}
            {section.key !== "complete" && (
              <div
                className="coordinator-tile tile-production"
                onClick={() => navigate(section.logoCuttingTargetUrl)}
                role="button"
                tabIndex={0}
                title="From Production Staging Room to Printing"
              >
                <div className="coordinator-tile-header">
                  <span className="coordinator-tile-label">From Production Staging Room to Printing</span>
                  <div className="coordinator-tile-icon-box">
                    <Scissors size={16} />
                  </div>
                </div>
                <div className="coordinator-tile-count">{section.metrics.logoCuttingToPrinting}</div>
              </div>
            )}

            {/* Tile 4: From Printing to Staging Room / From Packaging to Staging Room */}
            <div
              className="coordinator-tile tile-printing"
              onClick={() => navigate(section.printingToStagingTargetUrl)}
              role="button"
              tabIndex={0}
              title={section.printingToStagingTitle || "From Printing to Staging Room"}
            >
              <div className="coordinator-tile-header">
                <span className="coordinator-tile-label">
                  {section.printingToStagingTitle || "From Printing to Staging Room"}
                </span>
                <div className="coordinator-tile-icon-box">
                  <Printer size={16} />
                </div>
              </div>
              <div className="coordinator-tile-count">{section.metrics.printingToStaging}</div>
            </div>
          </div>
        </section>
      ))}
    </div>
  );
}
