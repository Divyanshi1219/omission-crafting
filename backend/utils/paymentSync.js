const Lead = require("../models/Lead");
const Invoice = require("../models/Invoice");

/**
 * Compute consistent order payment breakdown (net, paid, pending) matching frontend PendingPaymentsPage.
 */
function computeOrderPaymentSummary(lead) {
  const netVal = Number(lead?.netAmount) || 0;
  const subTotal = Number(lead?.totalAmount) || 0;
  const net = netVal > 0 ? netVal : subTotal;

  const baseAdv =
    Number(lead?.customerApprovalData?.amountReceived) ||
    Number(lead?.customerApprovalData?.amountPaid) ||
    Number(lead?.advanceAmount) ||
    0;

  let pending;
  if (
    lead?.customerApprovalData?.paymentStatus === "fully_received" ||
    lead?.partialPaymentConfirmationData?.paymentStatus === "fully_received" ||
    lead?.isCompleted
  ) {
    pending = 0;
  } else if (
    lead?.customerApprovalData?.balanceRemaining !== undefined &&
    lead?.customerApprovalData?.balanceRemaining !== "" &&
    !isNaN(Number(lead.customerApprovalData.balanceRemaining))
  ) {
    pending = Number(lead.customerApprovalData.balanceRemaining);
  } else if (
    lead?.pendingAmount !== undefined &&
    lead?.pendingAmount !== "" &&
    !isNaN(Number(lead.pendingAmount))
  ) {
    pending = Number(lead.pendingAmount);
  } else {
    pending = Math.max(0, net - baseAdv);
  }

  if (isNaN(pending) || pending < 0 || (net > 0 && pending > net * 2) || pending > 50000000) {
    pending = net > baseAdv ? net - baseAdv : 0;
  }

  const paid = net > 0 ? Math.max(0, Number((net - pending).toFixed(2))) : baseAdv;
  return { net, paid, pending: Number(pending.toFixed(2)) };
}

/**
 * Apply a customer payment onto a Lead/Order document (mutates lead in memory, caller saves).
 */
function applyPaymentToLeadDoc(lead, { amount, mode = "UPI", referenceId = "", date = "", note = "", recordedBy = "Accounts" }) {
  const { net, paid, pending } = computeOrderPaymentSummary(lead);
  const numAmount = Number(amount);
  const applied = pending > 0 ? Math.min(numAmount, pending) : numAmount;
  const newPending = Math.max(0, Number((pending - applied).toFixed(2)));
  const newPaid = net > 0 ? Math.max(0, Number((net - newPending).toFixed(2))) : Number((paid + applied).toFixed(2));
  const payDate = date || new Date().toISOString().split("T")[0];

  lead.advanceAmount = newPaid;
  lead.pendingAmount = newPending;

  if (!Array.isArray(lead.accountPayments)) lead.accountPayments = [];
  lead.accountPayments.push({
    amount: Number(applied.toFixed(2)),
    mode,
    referenceId,
    date: payDate,
    note,
    recordedBy,
    createdAt: new Date(),
  });

  if (lead.customerApprovalData && typeof lead.customerApprovalData === "object") {
    if (lead.customerApprovalData.balanceRemaining !== undefined) {
      lead.customerApprovalData.balanceRemaining = newPending;
    }
    if (newPending <= 0) {
      lead.customerApprovalData.paymentStatus = "fully_received";
      lead.customerApprovalData.amountReceived = newPaid;
    }
    if (typeof lead.markModified === "function") {
      lead.markModified("customerApprovalData");
    }
  }

  if (newPending <= 0) {
    lead.accountsPaymentStatus = "Received Payment";
    lead.accountsPaymentUpdatedAt = new Date();
    lead.accountsPaymentUpdatedBy = recordedBy;
    lead.partialPaymentConfirmationData = {
      ...(lead.partialPaymentConfirmationData || {}),
      paymentStatus: "fully_received",
      paymentVerified: true,
      remainingAmountReceived: applied,
      paymentMode: mode,
      invoiceNumber: referenceId || lead.partialPaymentConfirmationData?.invoiceNumber || "",
      paidAt: new Date(),
    };
    if (typeof lead.markModified === "function") {
      lead.markModified("partialPaymentConfirmationData");
    }
  } else if (lead.accountsPaymentStatus === "Not Received Payment") {
    lead.accountsPaymentStatus = "";
    lead.accountsPaymentUpdatedAt = new Date();
    lead.accountsPaymentUpdatedBy = recordedBy;
  }

  if (!Array.isArray(lead.activityLogs)) lead.activityLogs = [];
  lead.activityLogs.push({
    action: newPending <= 0 ? "Accounts Marked Full Payment Received" : "Accounts Recorded Payment",
    stage: `${lead.orderStage || "sample"} → ${lead.subStage || "order"}`,
    performedBy: recordedBy,
    role: "Accounts",
    loginId: "accounts",
    details: `Recorded ₹${applied.toLocaleString("en-IN")} via ${mode}${referenceId ? ` (Ref: ${referenceId})` : ""}. Remaining Pending: ₹${newPending.toLocaleString("en-IN")}.`,
    changes: [
      `Amount Received Now: ₹${applied}`,
      `Total Received: ₹${newPaid}`,
      `Remaining Pending: ₹${newPending}`,
      ...(note ? [`Note: "${note}"`] : []),
    ],
    timestamp: new Date(),
  });

  return { applied, newPaid, newPending };
}

/**
 * Sync linked Invoices when a Lead/Order receives a payment.
 */
async function syncInvoicesFromLead(lead, paymentEntry) {
  const orConds = [{ leadId: String(lead._id) }];
  if (lead.orderId) orConds.push({ orderId: lead.orderId });

  const linkedInvoices = await Invoice.find({ $or: orConds });
  if (!linkedInvoices || linkedInvoices.length === 0) return;

  const { paid } = computeOrderPaymentSummary(lead);
  for (const inv of linkedInvoices) {
    const invTotal = Math.max(0, Number(inv.grandTotal) || 0);
    const invPaid = invTotal > 0 ? Math.min(invTotal, paid) : paid;
    const invBal = Math.max(0, Number((invTotal - invPaid).toFixed(2)));
    inv.paidAmount = Number(invPaid.toFixed(2));
    inv.balanceDue = invBal;
    if (invTotal > 0 && invBal <= 0) {
      inv.status = "Paid";
    } else if (invPaid > 0) {
      inv.status = "Partially Paid";
    }
    if (paymentEntry) {
      if (!Array.isArray(inv.paymentHistory)) inv.paymentHistory = [];
      inv.paymentHistory.push(paymentEntry);
    }
    await inv.save();
  }
}

/**
 * Sync linked Lead/Order when an Invoice receives a payment.
 */
async function syncLeadFromInvoice(invoice, paymentEntry, clearLeadsCache) {
  const queryConds = [];
  if (invoice.leadId) queryConds.push({ _id: invoice.leadId });
  if (invoice.orderId) queryConds.push({ orderId: invoice.orderId });
  if (queryConds.length === 0) return null;

  const lead = await Lead.findOne({ $or: queryConds }).catch(() => null);
  if (!lead) return null;

  applyPaymentToLeadDoc(lead, paymentEntry);
  await lead.save();
  if (typeof clearLeadsCache === "function") clearLeadsCache();
  return lead;
}

module.exports = {
  computeOrderPaymentSummary,
  applyPaymentToLeadDoc,
  syncInvoicesFromLead,
  syncLeadFromInvoice,
};
