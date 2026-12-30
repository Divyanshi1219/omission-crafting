export const isCEORoleString = (val = "") => {
  const s = String(val || "").toLowerCase().trim();
  if (!s) return false;
  if (s === "ceo" || s === "chief executive" || s === "chief executive officer") return true;
  if (s.includes("ceo") && !s.includes("operation")) return true;
  if (s.includes("chief executive") && !s.includes("operation")) return true;
  return false;
};

export const isCEOUser = (user) =>
  Boolean(
    isCEORoleString(user?.role) ||
      isCEORoleString(user?.jobTitle) ||
      isCEORoleString(user?.department) ||
      user?.id === "admin"
  );

export const matchesOverviewEmployeeName = (lead, empName) => {
  if (!empName || empName === "all") return true;
  const target = empName.toLowerCase().trim();
  const itemEmp = (lead.employeeName || "").toLowerCase().trim();
  const itemAssigned = (lead.assignedTo || "").toLowerCase().trim();
  const itemCreatedBy = (lead.createdBy || "").toLowerCase().trim();
  const itemSales = (lead.salesPerson || lead.salesRep || "").toLowerCase().trim();
  return (
    (itemEmp && (itemEmp === target || itemEmp.includes(target) || target.includes(itemEmp))) ||
    (itemAssigned && (itemAssigned === target || itemAssigned.includes(target) || target.includes(itemAssigned))) ||
    (itemCreatedBy && (itemCreatedBy === target || itemCreatedBy.includes(target) || target.includes(itemCreatedBy))) ||
    (itemSales && (itemSales === target || itemSales.includes(target) || target.includes(itemSales)))
  );
};

const isOrderEmbroidery = (order) => {
  if (!order) return false;
  if (String(order.printingType || "").toLowerCase().trim() === "embroidery") return true;
  if (
    Array.isArray(order.items) &&
    order.items.some((it) => String(it?.printingType || "").toLowerCase().trim() === "embroidery")
  ) {
    return true;
  }
  return false;
};

const getOrderQty = (order) =>
  Number(order?.totalQuantity) ||
  (Array.isArray(order?.items) ? order.items.reduce((s, it) => s + (Number(it.quantity) || 0), 0) : 0) ||
  0;

const makeBucket = () => ({
  total: { count: 0, qty: 0, orders: [] },
  sample: { count: 0, qty: 0, orders: [] },
  partial: { count: 0, qty: 0, orders: [] },
  complete: { count: 0, qty: 0, orders: [] },
});

/**
 * Compute pending/in-progress orders for DTF Pending, Stock Pending, Printing Pending,
 * and Urgent Orders (Urgency === "Yes") across Sample, Partial, and Complete stages.
 */
export const computePendingStageStats = (leadsList = []) => {
  const dtf = makeBucket();
  const stock = makeBucket();
  const printing = makeBucket();
  const urgent = makeBucket();

  const addToBucket = (bucket, stageKey, item, meta) => {
    const qty = getOrderQty(item);
    const entry = {
      _id: item._id,
      orderId: item.orderId || (item._id ? `ORD-${String(item._id).slice(-5).toUpperCase()}` : "—"),
      stageId: item.currentStageId || item.stageId || "",
      companyName: item.companyName || "—",
      clientName: item.clientName || "—",
      employeeName: item.employeeName || "Sales Executive",
      phoneNumber: item.phoneNumber || "—",
      orderStage: stageKey,
      subStage: item.subStage || "order",
      deliveryDate: item.deliveryDate || "",
      urgency: item.urgency || "",
      qty,
      stageStatus: meta.stageStatus,
      taskDetail: meta.taskDetail,
      createdAt: item.createdAt || item.updatedAt || "",
    };
    bucket.total.count += 1;
    bucket.total.qty += qty;
    bucket.total.orders.push(entry);
    bucket[stageKey].count += 1;
    bucket[stageKey].qty += qty;
    bucket[stageKey].orders.push(entry);
  };

  (Array.isArray(leadsList) ? leadsList : []).forEach((l) => {
    const q = (l.query || "").toLowerCase().trim();
    if (q === "lead") return;
    const appStatus = (l.approvalStatus || "").toLowerCase().trim();
    const leadAppr = (l.leadApproval?.status || "").toLowerCase().trim();
    if (l.isDraft === true || appStatus === "draft" || leadAppr === "draft") return;

    let normSub = (l.subStage || "order").toLowerCase().trim().replace(/_/g, "-").replace(/\s+/g, "-");
    if (!normSub || normSub === "new" || normSub === "leads") normSub = "order";
    else if (normSub === "dtf" || normSub === "dtf-pending-workspace") normSub = "dtf-pending";
    else if (normSub === "ready-to-pickup") normSub = "ready-to-pick";

    if (l.isCompleted === true || appStatus === "completed" || normSub === "completed-orders") return;

    const rawStage = (l.orderStage || "sample").toLowerCase().trim();
    const stageKey = ["sample", "partial", "complete"].includes(rawStage) ? rawStage : "sample";

    // Urgent Orders (Urgency === "Yes") across all active orders regardless of sub-stage
    const urgStr = (l.urgency || "").toLowerCase().trim();
    if (urgStr === "yes" || Boolean(l.isUrgent)) {
      const urgStatus =
        appStatus === "referred back" || leadAppr === "referred back"
          ? "Referred Back"
          : normSub === "order" && leadAppr !== "approved"
          ? "Pending"
          : "In Progress";
      addToBucket(urgent, stageKey, l, {
        stageStatus: urgStatus,
        taskDetail: l.deliveryDate ? `Delivery: ${l.deliveryDate}` : "Urgency: Yes",
      });
    }

    if (isOrderEmbroidery(l)) return;
    if (appStatus === "referred back" || leadAppr === "referred back") return;

    // Exclude orders still pending Lead Manager approval (e.g. Sample orders in "order" subStage before Lead Manager approves)
    // Partial & Complete orders and orders past "order" / approved by Lead Manager are visible in Stock & Production Tasks
    const hasLeadApproval =
      stageKey === "partial" ||
      stageKey === "complete" ||
      leadAppr === "approved" ||
      (!l.leadApproval && appStatus === "approved") ||
      normSub !== "order" ||
      (Array.isArray(l.approvalComments) &&
        l.approvalComments.some(
          (c) =>
            (c?.role || "").toLowerCase().trim() === "lead manager" &&
            (c?.status || "").toLowerCase().trim() === "approved"
        ));

    if (!hasLeadApproval) return;

    // 1. DTF Pending (Sample, Partial, Complete — irrespective of sub-stage)
    // Included whenever Production Lead Manager hasn't approved & completed all task sub-stages (Logo Printing & Logo Cutting)
    const prodStatus = (l.productionApproval?.status || "").toLowerCase().trim();
    const prodTask = (l.productionTaskStage || "").toLowerCase().trim();
    const isProdAllApproved = prodStatus === "approved" && prodTask === "completed";
    const isDtfPending =
      !isProdAllApproved &&
      prodStatus !== "not applicable" &&
      prodStatus !== "referred back";

    if (isDtfPending) {
      const prodLabel =
        prodTask === "staging_room"
          ? "Staging Room (Pending)"
          : prodTask === "logo_cutting"
          ? "Logo Cutting (Pending)"
          : prodTask === "completed"
          ? "Production Approval (Pending)"
          : "Logo Printing (Pending)";
      addToBucket(dtf, stageKey, l, {
        stageStatus: "Pending",
        taskDetail: prodLabel,
      });
    }

    // 2. Stock Pending (Sample, Partial, Complete — irrespective of sub-stage)
    // Included whenever Stock Room Manager hasn't approved & completed all 3 task sub-stages (Verification, From Stock, Staging Room)
    const stockStatus = (l.stockApproval?.status || "").toLowerCase().trim();
    const stockTask = (l.stockTaskStage || "").toLowerCase().trim();
    const isStockAllApproved = stockStatus === "approved" && stockTask === "completed";
    const isStockPending =
      !isStockAllApproved &&
      stockStatus !== "not applicable" &&
      stockStatus !== "referred back";

    if (isStockPending) {
      const stockLabel =
        stockTask === "staging_room"
          ? "Staging Room (Pending)"
          : stockTask === "ready_to_pick"
          ? "From Stock (Pending)"
          : stockTask === "completed"
          ? "Stock Approval (Pending)"
          : "Verification (Pending)";
      addToBucket(stock, stageKey, l, {
        stageStatus: "Pending",
        taskDetail: stockLabel,
      });
    }

    // 3. Printing Pending (across Sample, Partial, Complete where subStage is printing and status is not Complete)
    if (normSub === "printing") {
      const stagePrintStatus =
        stageKey === "partial"
          ? l.partialPrintingData?.printingStatus || ""
          : stageKey === "complete"
          ? l.completePrintingData?.printingStatus || ""
          : l.printingStageData?.printingStatus || l.printingStageData?.stageStatus || "";
      const normPrint = stagePrintStatus.toLowerCase().trim();
      if (normPrint !== "complete" && normPrint !== "completed" && normPrint !== "approved") {
        addToBucket(printing, stageKey, l, {
          stageStatus: normPrint === "on hold" ? "On Hold" : "In Progress",
          taskDetail: stagePrintStatus || "Work in Progress",
        });
      }
    }
  });

  return { dtf, stock, printing, urgent };
};
