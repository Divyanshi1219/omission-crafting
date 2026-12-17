const express = require("express");
const router = express.Router();
const Invoice = require("../models/Invoice");
const Lead = require("../models/Lead");
const { computeOrderPaymentSummary, syncLeadFromInvoice } = require("../utils/paymentSync");

// GET /api/invoices - Fetch all invoices
router.get("/", async (req, res) => {
  try {
    const invoices = await Invoice.find().sort({ createdAt: -1 });
    res.json({ success: true, count: invoices.length, data: invoices });
  } catch (error) {
    console.error("Error fetching invoices:", error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// GET /api/invoices/next-number - Get next sequential invoice number
router.get("/next-number", async (req, res) => {
  try {
    const invoices = await Invoice.find({}, "invoiceNumber").lean();
    let maxNum = 0;
    const year = new Date().getFullYear();
    const regex = new RegExp(`^INV-${year}-(\\d+)$`, "i");

    invoices.forEach((inv) => {
      if (inv.invoiceNumber) {
        const match = inv.invoiceNumber.match(regex);
        if (match) {
          const n = parseInt(match[1], 10);
          if (!isNaN(n) && n > maxNum) maxNum = n;
        }
      }
    });

    const nextInvoiceNumber = `INV-${year}-${String(maxNum + 1).padStart(3, "0")}`;
    res.json({ success: true, nextInvoiceNumber });
  } catch (error) {
    console.error("Error generating invoice number:", error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// GET /api/invoices/:id - Get invoice by ID
router.get("/:id", async (req, res) => {
  try {
    const invoice = await Invoice.findById(req.params.id);
    if (!invoice) {
      return res.status(404).json({ success: false, message: "Invoice not found" });
    }
    res.json({ success: true, data: invoice });
  } catch (error) {
    console.error("Error fetching invoice:", error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// POST /api/invoices - Create new invoice
router.post("/", async (req, res) => {
  try {
    let invoiceData = { ...req.body };

    // Guarantee unique sequential invoiceNumber
    const year = new Date().getFullYear();
    const existing = invoiceData.invoiceNumber
      ? await Invoice.findOne({ invoiceNumber: invoiceData.invoiceNumber })
      : null;

    if (!invoiceData.invoiceNumber || existing) {
      const invoices = await Invoice.find({}, "invoiceNumber").lean();
      let maxNum = 0;
      const regex = new RegExp(`^INV-${year}-(\\d+)$`, "i");

      invoices.forEach((inv) => {
        if (inv.invoiceNumber) {
          const match = String(inv.invoiceNumber).match(regex);
          if (match) {
            const n = parseInt(match[1], 10);
            if (!isNaN(n) && n > maxNum) maxNum = n;
          }
        }
      });

      invoiceData.invoiceNumber = `INV-${year}-${String(maxNum + 1).padStart(3, "0")}`;
    }

    const grandTotal = Math.max(0, Number(invoiceData.grandTotal) || 0);
    if (invoiceData.leadId || invoiceData.orderId) {
      const orConds = [];
      if (invoiceData.leadId) orConds.push({ _id: invoiceData.leadId });
      if (invoiceData.orderId) orConds.push({ orderId: invoiceData.orderId });
      const linkedLead = await Lead.findOne({ $or: orConds }).lean().catch(() => null);
      if (linkedLead) {
        if (!invoiceData.orderId && linkedLead.orderId) invoiceData.orderId = linkedLead.orderId;
        if (!invoiceData.leadId) invoiceData.leadId = String(linkedLead._id);
        const { paid } = computeOrderPaymentSummary(linkedLead);
        if (invoiceData.paidAmount === undefined) {
          invoiceData.paidAmount = grandTotal > 0 ? Math.min(grandTotal, paid) : paid;
        }
      }
    }
    const paidAmount = Math.max(0, Number(invoiceData.paidAmount) || 0);
    invoiceData.paidAmount = paidAmount;
    invoiceData.balanceDue = Math.max(0, Number((grandTotal - paidAmount).toFixed(2)));
    if (invoiceData.status !== "Draft") {
      if (grandTotal > 0 && invoiceData.balanceDue <= 0) {
        invoiceData.status = "Paid";
      } else if (paidAmount > 0) {
        invoiceData.status = "Partially Paid";
      }
    }

    const newInvoice = new Invoice(invoiceData);
    const saved = await newInvoice.save();
    res.status(201).json({ success: true, message: "Invoice created successfully", data: saved });
  } catch (error) {
    console.error("Error creating invoice:", error);
    if (error.code === 11000) {
      return res.status(400).json({
        success: false,
        message: "An invoice with this invoice number already exists.",
      });
    }
    res.status(500).json({ success: false, message: error.message });
  }
});

// PUT /api/invoices/:id - Update invoice
router.put("/:id", async (req, res) => {
  try {
    const updated = await Invoice.findByIdAndUpdate(
      req.params.id,
      { $set: req.body },
      { new: true, runValidators: true }
    );
    if (!updated) {
      return res.status(404).json({ success: false, message: "Invoice not found" });
    }
    res.json({ success: true, message: "Invoice updated successfully", data: updated });
  } catch (error) {
    console.error("Error updating invoice:", error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// POST /api/invoices/:id/record-payment - Record payment on an invoice & sync linked Order
router.post("/:id/record-payment", async (req, res) => {
  try {
    const invoice = await Invoice.findById(req.params.id);
    if (!invoice) {
      return res.status(404).json({ success: false, message: "Invoice not found" });
    }

    const amount = Number(req.body.amount);
    if (!amount || isNaN(amount) || amount <= 0) {
      return res.status(400).json({ success: false, message: "Payment amount must be greater than 0." });
    }

    const total = Math.max(0, Number(invoice.grandTotal) || 0);
    const currentPaid = Math.max(0, Number(invoice.paidAmount) || 0);
    const remaining = Math.max(0, total - currentPaid);
    const applied = remaining > 0 ? Math.min(amount, remaining) : amount;

    const newPaid = Number((currentPaid + applied).toFixed(2));
    const newBalance = Math.max(0, Number((total - newPaid).toFixed(2)));

    const paymentEntry = {
      amount: Number(applied.toFixed(2)),
      mode: req.body.mode || "UPI",
      referenceId: req.body.referenceId || "",
      date: req.body.date || new Date().toISOString().split("T")[0],
      note: req.body.note || "",
      recordedBy: req.body.recordedBy || "Accounts",
      createdAt: new Date(),
    };

    invoice.paidAmount = newPaid;
    invoice.balanceDue = newBalance;
    invoice.status = total > 0 && newBalance <= 0 ? "Paid" : newPaid > 0 ? "Partially Paid" : invoice.status;
    if (!Array.isArray(invoice.paymentHistory)) invoice.paymentHistory = [];
    invoice.paymentHistory.push(paymentEntry);
    const saved = await invoice.save();

    const leadRoutes = require("./leadRoutes");
    await syncLeadFromInvoice(saved, paymentEntry, leadRoutes.clearLeadsCache).catch((err) =>
      console.warn("Lead sync from invoice warning:", err.message)
    );

    res.json({ success: true, message: "Invoice payment recorded and synced", data: saved });
  } catch (error) {
    console.error("Error recording invoice payment:", error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// DELETE /api/invoices/:id - Delete invoice
router.delete("/:id", async (req, res) => {
  try {
    const deleted = await Invoice.findByIdAndDelete(req.params.id);
    if (!deleted) {
      return res.status(404).json({ success: false, message: "Invoice not found" });
    }
    res.json({ success: true, message: "Invoice deleted successfully" });
  } catch (error) {
    console.error("Error deleting invoice:", error);
    res.status(500).json({ success: false, message: error.message });
  }
});

module.exports = router;
