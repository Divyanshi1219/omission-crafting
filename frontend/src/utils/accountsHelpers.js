/**
 * Shared financial calculation helpers for the Accounts profile
 * (Dashboard, Orders Receivables, and Vendor Payables).
 */

export const formatINR = (val) => {
  const num = Number(val) || 0;
  return `₹${Math.round(num).toLocaleString("en-IN")}`;
};

export const formatDateIN = (val) => {
  if (!val) return "—";
  const dt = new Date(val);
  if (isNaN(dt.getTime())) return String(val);
  return dt.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

export const isBillOverdue = (bill) => {
  if (!bill || (Number(bill.balanceDue) || 0) <= 0 || !bill.dueDate) return false;
  const due = new Date(bill.dueDate);
  if (isNaN(due.getTime())) return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  due.setHours(0, 0, 0, 0);
  return due < today;
};

/**
 * Compute consistent order payment breakdown (net, advanceGiven, received, pending/due, status)
 * matching backend utils/paymentSync.js and CEO PendingPaymentsPage.
 */
export const computeOrderFinance = (lead) => {
  const netVal = Number(lead?.netAmount) || 0;
  const subTotal = Number(lead?.totalAmount) || 0;
  const net = netVal > 0 ? netVal : subTotal;

  const custData = lead?.customerApprovalData || {};
  const partialPayData = lead?.partialPaymentConfirmationData || {};

  const rawBaseAdvance =
    Number(custData.amountReceived) ||
    Number(custData.amountPaid) ||
    Number(lead?.advanceAmount) ||
    0;

  let pending;
  if (
    custData.paymentStatus === "fully_received" ||
    partialPayData.paymentStatus === "fully_received" ||
    lead?.isCompleted
  ) {
    pending = 0;
  } else if (
    custData.balanceRemaining !== undefined &&
    custData.balanceRemaining !== "" &&
    !isNaN(Number(custData.balanceRemaining))
  ) {
    pending = Number(custData.balanceRemaining);
  } else if (
    lead?.pendingAmount !== undefined &&
    lead?.pendingAmount !== "" &&
    !isNaN(Number(lead?.pendingAmount))
  ) {
    pending = Number(lead.pendingAmount);
  } else {
    pending = Math.max(0, net - rawBaseAdvance);
  }

  if (isNaN(pending) || pending < 0 || (net > 0 && pending > net * 2) || pending > 50000000) {
    pending = net > rawBaseAdvance ? net - rawBaseAdvance : 0;
  }

  const received = net > 0 ? Math.max(0, net - pending) : rawBaseAdvance;

  // Determine initial/advance given prior to later Accounts receipts
  const accountPayments = Array.isArray(lead?.accountPayments) ? lead.accountPayments : [];
  const accountSum = accountPayments.reduce((s, p) => s + (Number(p?.amount) || 0), 0);
  const advanceGiven = Math.max(0, received - accountSum);

  let paymentStatus = "Pending / Due";
  if (lead?.accountsPaymentStatus === "Not Received Payment") {
    paymentStatus = "Not Received Payment";
  } else if (lead?.accountsPaymentStatus === "Received Payment" || (net > 0 && pending <= 0)) {
    paymentStatus = "Received Payment";
  } else if (received > 0 && pending > 0) {
    paymentStatus = "Partially Paid";
  }

  const orderId =
    lead?.orderId ||
    lead?.orderNo ||
    (lead?._id ? `ORD-${String(lead._id).slice(-5).toUpperCase()}` : "—");

  const rawNum = String(orderId).replace(/^ORD-?/i, "");
  const stage = (lead?.orderStage || "sample").toLowerCase().trim();
  const stageId =
    lead?.currentStageId ||
    (stage === "complete"
      ? lead?.completeId || `CMP-${rawNum}`
      : stage === "partial"
      ? lead?.partialId || `PRT-${rawNum}`
      : lead?.sampleId || `SMP-${rawNum}`);

  const dateRef = lead?.updatedAt || lead?.createdAt || lead?.date;
  const daysAge = dateRef
    ? Math.max(0, Math.floor((Date.now() - new Date(dateRef).getTime()) / (1000 * 60 * 60 * 24)))
    : 0;

  return {
    _id: lead?._id,
    orderId,
    stageId,
    companyName: lead?.companyName || lead?.clientName || "—",
    clientName: lead?.clientName || "—",
    employeeName: lead?.employeeName || "Sales Executive",
    phoneNumber: lead?.phoneNumber || "—",
    orderStage: stage,
    subStage: lead?.subStage || "order",
    createdAt: lead?.createdAt || lead?.createdOn || lead?.date || "",
    netAmount: net,
    totalAmount: subTotal,
    gst: Number(lead?.gst) || 0,
    advanceGiven,
    received,
    pending,
    due: pending,
    paymentStatus,
    accountsPaymentStatus: lead?.accountsPaymentStatus || "",
    daysAge,
    accountPayments,
    raw: lead,
  };
};

/**
 * Filter active non-draft orders eligible for Accounts tracking.
 */
export const extractAccountOrders = (leads = []) => {
  return (Array.isArray(leads) ? leads : [])
    .filter((l) => {
      const q = (l?.query || "").toLowerCase().trim();
      const appr = (l?.approvalStatus || "").toLowerCase().trim();
      const leadAppr = (l?.leadApproval?.status || "").toLowerCase().trim();
      if (q === "lead" || l?.isDraft === true || appr === "draft" || leadAppr === "draft") {
        return false;
      }
      return (
        q === "order" ||
        Boolean(l?.orderId) ||
        ["sample", "partial", "complete"].includes((l?.orderStage || "").toLowerCase().trim())
      );
    })
    .map(computeOrderFinance)
    .filter((o) => o.netAmount > 0 || o.received > 0 || o.pending > 0);
};
