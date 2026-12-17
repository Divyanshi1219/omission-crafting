const mongoose = require("mongoose");

const vendorPaymentSchema = new mongoose.Schema({
  amount: { type: Number, required: true, min: 0 },
  mode: { type: String, default: "UPI", trim: true },
  referenceId: { type: String, default: "", trim: true },
  date: { type: String, default: "" },
  note: { type: String, default: "", trim: true },
  recordedBy: { type: String, default: "Accounts", trim: true },
  createdAt: { type: Date, default: Date.now },
});

const vendorBillSchema = new mongoose.Schema(
  {
    vendorId: {
      type: String,
      default: "",
      trim: true,
    },
    billNumber: {
      type: String,
      required: true,
      trim: true,
    },
    vendorName: {
      type: String,
      required: true,
      trim: true,
    },
    vendorPhone: {
      type: String,
      default: "",
      trim: true,
    },
    vendorGstin: {
      type: String,
      default: "",
      trim: true,
    },
    category: {
      type: String,
      default: "",
      trim: true,
    },
    categories: {
      type: [String],
      default: [],
    },
    materialDescription: {
      type: String,
      default: "",
      trim: true,
    },
    orderId: {
      type: String,
      default: "",
      trim: true,
    },
    billDate: {
      type: String,
      default: () => new Date().toISOString().split("T")[0],
    },
    dueDate: {
      type: String,
      default: "",
    },
    subtotal: {
      type: Number,
      default: 0,
      min: 0,
    },
    gstRate: {
      type: Number,
      default: 18,
      min: 0,
    },
    gstAmount: {
      type: Number,
      default: 0,
      min: 0,
    },
    totalAmount: {
      type: Number,
      required: true,
      min: 0,
    },
    paidAmount: {
      type: Number,
      default: 0,
      min: 0,
    },
    balanceDue: {
      type: Number,
      default: 0,
      min: 0,
    },
    status: {
      type: String,
      enum: ["Unpaid", "Partially Paid", "Paid"],
      default: "Unpaid",
    },
    gstInvoiceFile: {
      name: { type: String, default: "" },
      type: { type: String, default: "" },
      size: { type: String, default: "" },
      dataUrl: { type: String, default: "" },
    },
    payments: [vendorPaymentSchema],
    notes: {
      type: String,
      default: "",
      trim: true,
    },
    createdBy: {
      type: String,
      default: "Accounts",
      trim: true,
    },
  },
  {
    collection: "vendor_bills",
    timestamps: true,
  }
);

module.exports = mongoose.model("VendorBill", vendorBillSchema);
