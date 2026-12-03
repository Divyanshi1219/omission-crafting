const mongoose = require("mongoose");

const monthBreakdownSchema = new mongoose.Schema(
  {
    month: { type: String, required: true },
    totalDays: { type: Number, default: 0 },
    normalDays: { type: Number, default: 0 },
    paidDays: { type: Number, default: 0 },
  },
  { _id: false }
);

const leaveSchema = new mongoose.Schema(
  {
    employeeId: { type: String, default: "", trim: true },
    employeeName: { type: String, required: true, trim: true },
    employeeEmail: { type: String, default: "", trim: true },
    department: { type: String, default: "", trim: true },
    jobTitle: { type: String, default: "", trim: true },
    leaveType: {
      type: String,
      enum: ["Normal Leave", "Paid Leave", "Unpaid Leave"],
      default: "Normal Leave",
    },
    fromDate: { type: String, required: true, trim: true },
    toDate: { type: String, required: true, trim: true },
    dates: { type: [String], default: [] },
    totalDays: { type: Number, required: true, min: 1 },
    normalDays: { type: Number, default: 0 },
    paidDays: { type: Number, default: 0 },
    monthBreakdown: { type: [monthBreakdownSchema], default: [] },
    reason: { type: String, default: "", trim: true },
    status: {
      type: String,
      enum: ["Pending", "Approved", "Rejected"],
      default: "Pending",
    },
    reviewedBy: { type: String, default: "", trim: true },
    reviewedByRole: { type: String, default: "", trim: true },
    reviewedAt: { type: Date, default: null },
    reviewNote: { type: String, default: "", trim: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Leave", leaveSchema);
