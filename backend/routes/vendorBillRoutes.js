const express = require("express");
const router = express.Router();
const VendorBill = require("../models/VendorBill");

const toCategoryList = (val) => {
  const parts = Array.isArray(val) ? val : typeof val === "string" ? val.split(",") : [];
  return [...new Set(parts.map((c) => String(c || "").trim()).filter(Boolean))];
};

const normalizeCategories = (categoriesInput, categoryInput) => {
  const raw = categoriesInput !== undefined ? categoriesInput : categoryInput;
  if (raw === undefined) {
    return { categories: [], category: "" };
  }
  const categories = toCategoryList(raw);
  return { categories, category: categories.join(", ") };
};

const recomputeBillTotals = (bill) => {
  const total = Math.max(0, Number(bill.totalAmount) || 0);
  const paid = (bill.payments || []).reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
  const balance = Math.max(0, Number((total - paid).toFixed(2)));
  let status = "Unpaid";
  if (total > 0 && balance <= 0) {
    status = "Paid";
  } else if (paid > 0) {
    status = "Partially Paid";
  }
  bill.paidAmount = Number(paid.toFixed(2));
  bill.balanceDue = balance;
  bill.status = status;
};

const getNextSequenceCode = async (field, regex, formatCode) => {
  const docs = await VendorBill.find({}, field).lean();
  let maxNum = 0;
  docs.forEach((doc) => {
    const match = String(doc[field] || "").match(regex);
    if (match) {
      const n = parseInt(match[1], 10);
      if (!isNaN(n) && n > maxNum) maxNum = n;
    }
  });
  return formatCode(maxNum + 1);
};

const getNextVendorBillNumber = () => {
  const year = new Date().getFullYear();
  return getNextSequenceCode(
    "billNumber",
    new RegExp(`^VBL-${year}-(\\d+)$`, "i"),
    (next) => `VBL-${year}-${String(next).padStart(3, "0")}`
  );
};

const getNextVendorId = () =>
  getNextSequenceCode(
    "vendorId",
    /^VND-(\d+)$/i,
    (next) => `VND-${String(next).padStart(3, "0")}`
  );

// GET /api/vendor-bills
router.get("/", async (req, res) => {
  try {
    const bills = await VendorBill.find().sort({ createdAt: -1 }).lean();
    res.json({ success: true, count: bills.length, data: bills });
  } catch (error) {
    console.error("Error fetching vendor bills:", error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// GET /api/vendor-bills/next-number
router.get("/next-number", async (req, res) => {
  try {
    const [nextBillNumber, nextVendorId] = await Promise.all([
      getNextVendorBillNumber(),
      getNextVendorId(),
    ]);
    res.json({ success: true, nextBillNumber, nextVendorId });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// POST /api/vendor-bills
router.post("/", async (req, res) => {
  try {
    const body = { ...req.body };
    if (!body.vendorName || !String(body.vendorName).trim()) {
      return res.status(400).json({ success: false, message: "Vendor name is required." });
    }

    const subtotal = Number(body.subtotal) || 0;
    const gstRate = body.gstRate !== undefined && body.gstRate !== "" ? Number(body.gstRate) : 18;
    const gstAmount =
      body.gstAmount !== undefined && body.gstAmount !== ""
        ? Number(body.gstAmount)
        : Number(((subtotal * gstRate) / 100).toFixed(2));
    const totalAmount =
      body.totalAmount !== undefined && body.totalAmount !== "" && Number(body.totalAmount) > 0
        ? Number(body.totalAmount)
        : Number((subtotal + gstAmount).toFixed(2));

    if (totalAmount <= 0) {
      return res.status(400).json({ success: false, message: "Total bill amount must be greater than 0." });
    }

    const billNumber = String(body.billNumber || "").trim() || (await getNextVendorBillNumber());
    let vendorId = String(body.vendorId || "").trim();
    if (!vendorId || (await VendorBill.exists({ vendorId }))) {
      vendorId = await getNextVendorId();
    }
    const initialPaid = Math.max(0, Number(body.initialPaidAmount) || 0);
    const payments = [];
    if (initialPaid > 0) {
      payments.push({
        amount: Math.min(initialPaid, totalAmount),
        mode: body.initialPaymentMode || "Bank Transfer",
        referenceId: body.initialReferenceId || "",
        date: body.billDate || new Date().toISOString().split("T")[0],
        note: body.initialPaymentNote || "Initial advance paid on bill entry",
        recordedBy: body.createdBy || "Accounts",
      });
    }

    const { categories, category } = normalizeCategories(body.categories, body.category);

    const bill = new VendorBill({
      vendorId,
      billNumber,
      vendorName: String(body.vendorName).trim(),
      vendorPhone: body.vendorPhone || "",
      vendorGstin: body.vendorGstin || "",
      category,
      categories,
      materialDescription: body.materialDescription || "",
      orderId: body.orderId || "",
      billDate: body.billDate || new Date().toISOString().split("T")[0],
      dueDate: body.dueDate || "",
      subtotal: subtotal > 0 ? subtotal : totalAmount,
      gstRate,
      gstAmount,
      totalAmount,
      gstInvoiceFile: body.gstInvoiceFile || {},
      payments,
      notes: body.notes || "",
      createdBy: body.createdBy || "Accounts",
    });

    recomputeBillTotals(bill);
    const saved = await bill.save();
    res.status(201).json({ success: true, message: "Vendor bill created successfully", data: saved });
  } catch (error) {
    console.error("Error creating vendor bill:", error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// POST /api/vendor-bills/:id/payments
router.post("/:id/payments", async (req, res) => {
  try {
    const bill = await VendorBill.findById(req.params.id);
    if (!bill) {
      return res.status(404).json({ success: false, message: "Vendor bill not found" });
    }

    const amount = Number(req.body.amount);
    if (!amount || isNaN(amount) || amount <= 0) {
      return res.status(400).json({ success: false, message: "Payment amount must be greater than 0." });
    }

    const remaining = Math.max(0, Number(bill.totalAmount || 0) - Number(bill.paidAmount || 0));
    const appliedAmount = remaining > 0 ? Math.min(amount, remaining) : amount;

    bill.payments.push({
      amount: Number(appliedAmount.toFixed(2)),
      mode: req.body.mode || "UPI",
      referenceId: req.body.referenceId || "",
      date: req.body.date || new Date().toISOString().split("T")[0],
      note: req.body.note || "",
      recordedBy: req.body.recordedBy || "Accounts",
    });

    recomputeBillTotals(bill);
    const saved = await bill.save();
    res.json({ success: true, message: "Vendor payment recorded", data: saved });
  } catch (error) {
    console.error("Error recording vendor payment:", error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// PUT /api/vendor-bills/:id
router.put("/:id", async (req, res) => {
  try {
    const bill = await VendorBill.findById(req.params.id);
    if (!bill) {
      return res.status(404).json({ success: false, message: "Vendor bill not found" });
    }

    const editableFields = [
      "billNumber",
      "vendorName",
      "vendorPhone",
      "vendorGstin",
      "materialDescription",
      "orderId",
      "billDate",
      "dueDate",
      "subtotal",
      "gstRate",
      "gstAmount",
      "totalAmount",
      "gstInvoiceFile",
      "notes",
    ];
    editableFields.forEach((f) => {
      if (req.body[f] !== undefined) bill[f] = req.body[f];
    });
    if (req.body.categories !== undefined || req.body.category !== undefined) {
      const normalized = normalizeCategories(req.body.categories, req.body.category);
      bill.categories = normalized.categories;
      bill.category = normalized.category;
    }

    recomputeBillTotals(bill);
    const saved = await bill.save();
    res.json({ success: true, message: "Vendor bill updated", data: saved });
  } catch (error) {
    console.error("Error updating vendor bill:", error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// DELETE /api/vendor-bills/:id
router.delete("/:id", async (req, res) => {
  try {
    const deleted = await VendorBill.findByIdAndDelete(req.params.id);
    if (!deleted) {
      return res.status(404).json({ success: false, message: "Vendor bill not found" });
    }
    res.json({ success: true, message: "Vendor bill deleted" });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

module.exports = router;
