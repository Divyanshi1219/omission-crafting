const express = require("express");
const router = express.Router();
const Leave = require("../models/Leave");

const getTodayYMD = () => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

const expandDateRange = (fromDate, toDate) => {
  const dates = [];
  const start = new Date(`${fromDate}T00:00:00`);
  const end = new Date(`${toDate}T00:00:00`);
  if (isNaN(start.getTime()) || isNaN(end.getTime()) || end < start) return [];

  const cur = new Date(start);
  let guard = 0;
  while (cur <= end && guard < 366) {
    const y = cur.getFullYear();
    const m = String(cur.getMonth() + 1).padStart(2, "0");
    const d = String(cur.getDate()).padStart(2, "0");
    dates.push(`${y}-${m}-${d}`);
    cur.setDate(cur.getDate() + 1);
    guard += 1;
  }
  return dates;
};

const buildEmployeeFilter = (employeeName, employeeEmail) => {
  const name = String(employeeName || "").trim();
  const email = String(employeeEmail || "").trim().toLowerCase();
  const orConds = [];
  if (email) orConds.push({ employeeEmail: new RegExp(`^${email.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i") });
  if (name) orConds.push({ employeeName: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i") });
  return orConds.length > 0 ? { $or: orConds } : {};
};

const calculateLeaveSplit = async ({ employeeName, employeeEmail, dates, leaveType }) => {
  const empFilter = buildEmployeeFilter(employeeName, employeeEmail);
  const existing = await Leave.find({
    ...empFilter,
    status: { $ne: "Rejected" },
  })
    .select("dates normalDays paidDays monthBreakdown")
    .lean();

  const usedNormalByMonth = {};
  existing.forEach((lv) => {
    if (Array.isArray(lv.monthBreakdown) && lv.monthBreakdown.length > 0) {
      lv.monthBreakdown.forEach((mb) => {
        usedNormalByMonth[mb.month] = (usedNormalByMonth[mb.month] || 0) + (Number(mb.normalDays) || 0);
      });
    } else if (lv.normalDays > 0 && Array.isArray(lv.dates) && lv.dates.length > 0) {
      const m = lv.dates[0].slice(0, 7);
      usedNormalByMonth[m] = (usedNormalByMonth[m] || 0) + Number(lv.normalDays);
    }
  });

  let normalDays = 0;
  let paidDays = 0;
  const breakdownMap = {};

  dates.forEach((dateStr) => {
    const month = dateStr.slice(0, 7);
    if (!breakdownMap[month]) {
      breakdownMap[month] = { month, totalDays: 0, normalDays: 0, paidDays: 0 };
    }
    breakdownMap[month].totalDays += 1;

    if (leaveType === "Paid Leave" || leaveType === "Unpaid Leave") {
      paidDays += 1;
      breakdownMap[month].paidDays += 1;
    } else {
      const used = usedNormalByMonth[month] || 0;
      if (used < 1) {
        normalDays += 1;
        usedNormalByMonth[month] = used + 1;
        breakdownMap[month].normalDays += 1;
      } else {
        paidDays += 1;
        breakdownMap[month].paidDays += 1;
      }
    }
  });

  return {
    totalDays: dates.length,
    normalDays,
    paidDays,
    monthBreakdown: Object.values(breakdownMap),
  };
};

// GET /api/leaves - Fetch leaves (optionally filtered by employee or status)
router.get("/", async (req, res) => {
  try {
    const { employeeName, employeeEmail, status } = req.query;
    const query = {};
    if (employeeName || employeeEmail) {
      Object.assign(query, buildEmployeeFilter(employeeName, employeeEmail));
    }
    if (status && status !== "all") {
      query.status = status;
    }
    const leaves = await Leave.find(query).sort({ createdAt: -1 }).lean();
    res.json({ success: true, count: leaves.length, data: leaves });
  } catch (err) {
    console.error("Error fetching leaves:", err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/leaves/summary - Get monthly leave usage for an employee
router.get("/summary", async (req, res) => {
  try {
    const { employeeName, employeeEmail, month } = req.query;
    const targetMonth = month || getTodayYMD().slice(0, 7);
    const empFilter = buildEmployeeFilter(employeeName, employeeEmail);
    const existing = await Leave.find({
      ...empFilter,
      status: { $ne: "Rejected" },
    })
      .select("dates normalDays paidDays monthBreakdown")
      .lean();

    let usedNormalDays = 0;
    let usedPaidDays = 0;
    existing.forEach((lv) => {
      if (Array.isArray(lv.monthBreakdown) && lv.monthBreakdown.length > 0) {
        lv.monthBreakdown.forEach((mb) => {
          if (mb.month === targetMonth) {
            usedNormalDays += Number(mb.normalDays) || 0;
            usedPaidDays += Number(mb.paidDays) || 0;
          }
        });
      }
    });

    res.json({
      success: true,
      data: {
        month: targetMonth,
        freeNormalLimit: 1,
        usedNormalDays,
        remainingNormalDays: Math.max(0, 1 - usedNormalDays),
        usedPaidDays,
      },
    });
  } catch (err) {
    console.error("Error fetching leave summary:", err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/leaves/preview - Preview normal vs paid split before submitting
router.post("/preview", async (req, res) => {
  try {
    const { employeeName, employeeEmail, fromDate, toDate, leaveType } = req.body;
    const dates = expandDateRange(fromDate, toDate || fromDate);
    if (dates.length === 0) {
      return res.status(400).json({ success: false, message: "Invalid leave date range." });
    }
    const split = await calculateLeaveSplit({
      employeeName,
      employeeEmail,
      dates,
      leaveType: leaveType === "Unpaid Leave" ? "Unpaid Leave" : leaveType === "Paid Leave" ? "Paid Leave" : "Normal Leave",
    });
    res.json({ success: true, data: split });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/leaves - Apply for leave
router.post("/", async (req, res) => {
  try {
    const {
      employeeId,
      employeeName,
      employeeEmail,
      department,
      jobTitle,
      leaveType,
      fromDate,
      toDate,
      reason,
    } = req.body;

    if (!employeeName || !String(employeeName).trim()) {
      return res.status(400).json({ success: false, message: "Employee name is required." });
    }
    if (!fromDate) {
      return res.status(400).json({ success: false, message: "Please select leave dates." });
    }

    const effectiveToDate = toDate || fromDate;
    const today = getTodayYMD();
    if (fromDate < today || effectiveToDate < today) {
      return res.status(400).json({
        success: false,
        message: "Previous dates cannot be selected for leave.",
      });
    }

    const dates = expandDateRange(fromDate, effectiveToDate);
    if (dates.length === 0) {
      return res.status(400).json({ success: false, message: "End date must be on or after start date." });
    }

    const normalizedType =
      leaveType === "Unpaid Leave" ? "Unpaid Leave" : leaveType === "Paid Leave" ? "Paid Leave" : "Normal Leave";
    const split = await calculateLeaveSplit({
      employeeName,
      employeeEmail,
      dates,
      leaveType: normalizedType,
    });

    const created = await Leave.create({
      employeeId: employeeId || "",
      employeeName: String(employeeName).trim(),
      employeeEmail: employeeEmail || "",
      department: department || "",
      jobTitle: jobTitle || "",
      leaveType: normalizedType,
      fromDate,
      toDate: effectiveToDate,
      dates,
      totalDays: split.totalDays,
      normalDays: split.normalDays,
      paidDays: split.paidDays,
      monthBreakdown: split.monthBreakdown,
      reason: String(reason || "").trim(),
      status: "Pending",
    });

    res.status(201).json({ success: true, data: created });
  } catch (err) {
    console.error("Error applying for leave:", err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// PATCH /api/leaves/:id/review - CEO Approve or Reject leave
router.patch("/:id/review", async (req, res) => {
  try {
    const { status, reviewedBy, reviewedByRole, reviewNote } = req.body;
    if (!["Approved", "Rejected"].includes(status)) {
      return res.status(400).json({ success: false, message: "Status must be Approved or Rejected." });
    }
    const roleLower = String(reviewedByRole || "").toLowerCase();
    if (!roleLower.includes("ceo") && !roleLower.includes("admin")) {
      return res.status(403).json({ success: false, message: "Only CEO can approve or reject leaves." });
    }

    const updated = await Leave.findByIdAndUpdate(
      req.params.id,
      {
        status,
        reviewedBy: String(reviewedBy || "CEO").trim(),
        reviewedByRole: String(reviewedByRole || "CEO").trim(),
        reviewedAt: new Date(),
        reviewNote: String(reviewNote || "").trim(),
      },
      { new: true }
    );

    if (!updated) {
      return res.status(404).json({ success: false, message: "Leave request not found." });
    }

    res.json({ success: true, data: updated });
  } catch (err) {
    console.error("Error reviewing leave:", err);
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
