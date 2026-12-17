import { useState, useEffect, useMemo, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  Plus,
  Search,
  Building2,
  FileText,
  Upload,
  CheckCircle2,
  Clock,
  IndianRupee,
  Download,
  ChevronDown,
  X,
  Check,
} from "lucide-react";
import api from "../../api";
import { useAuth } from "../../context/AuthContext";
import { formatINR, formatDateIN, isBillOverdue } from "../../utils/accountsHelpers";
import "./AccountsPages.css";

const CATEGORIES = [
  "Raw Material",
  "Blank Apparel",
  "Fabric",
  "DTF Film & Ink",
  "Packaging",
  "Other",
];

const getBillCategories = (bill) => {
  if (Array.isArray(bill?.categories) && bill.categories.length > 0) {
    return bill.categories;
  }
  if (typeof bill?.category === "string" && bill.category.trim()) {
    return bill.category.split(",").map((c) => c.trim()).filter(Boolean);
  }
  return [];
};

const createInitialBillForm = () => ({
  vendorId: "",
  billNumber: "",
  vendorName: "",
  vendorPhone: "",
  vendorGstin: "",
  categories: [],
  materialDescription: "",
  orderId: "",
  billDate: new Date().toISOString().split("T")[0],
  dueDate: "",
  subtotal: "",
  gstRate: "18",
  initialPaidAmount: "",
  initialPaymentMode: "Bank Transfer",
  initialReferenceId: "",
  notes: "",
});

const computeFallbackVendorId = (billsList) => {
  let maxNum = 0;
  (billsList || []).forEach((b) => {
    const match = String(b.vendorId || "").match(/^VND-(\d+)$/i);
    if (match) {
      const n = parseInt(match[1], 10);
      if (!isNaN(n) && n > maxNum) maxNum = n;
    }
  });
  return `VND-${String(maxNum + 1).padStart(3, "0")}`;
};

export default function AccountsVendorsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { currentUser } = useAuth();

  const [bills, setBills] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState(searchParams.get("filter") || "all"); // all | due | partial | paid | overdue
  const [search, setSearch] = useState("");
  const [selectedBillId, setSelectedBillId] = useState(searchParams.get("billId") || null);
  const [showAddPage, setShowAddPage] = useState(false);

  // Add Bill Form
  const [billForm, setBillForm] = useState(createInitialBillForm);
  const [categoryDropdownOpen, setCategoryDropdownOpen] = useState(false);
  const [customCategoryInput, setCustomCategoryInput] = useState("");
  const categoryDropdownRef = useRef(null);
  const [gstFile, setGstFile] = useState(null);
  const [savingBill, setSavingBill] = useState(false);

  // Payment Form on selected bill
  const [payAmount, setPayAmount] = useState("");
  const [payMode, setPayMode] = useState("UPI");
  const [payRef, setPayRef] = useState("");
  const [payDate, setPayDate] = useState(() => new Date().toISOString().split("T")[0]);
  const [payNote, setPayNote] = useState("");
  const [recordingPay, setRecordingPay] = useState(false);

  const fetchBills = async () => {
    setLoading(true);
    try {
      const res = await api.get("/api/vendor-bills");
      if (Array.isArray(res.data?.data)) {
        setBills(res.data.data);
      }
    } catch (err) {
      console.warn("Could not fetch vendor bills:", err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBills();
  }, []);

  useEffect(() => {
    if (!categoryDropdownOpen) return;
    const handleOutsideClick = (event) => {
      if (categoryDropdownRef.current && !categoryDropdownRef.current.contains(event.target)) {
        setCategoryDropdownOpen(false);
      }
    };
    const handleEscape = (event) => {
      if (event.key === "Escape") setCategoryDropdownOpen(false);
    };
    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [categoryDropdownOpen]);

  const totals = useMemo(() => {
    return bills.reduce(
      (acc, b) => {
        acc.total += Number(b.totalAmount) || 0;
        acc.paid += Number(b.paidAmount) || 0;
        acc.due += Number(b.balanceDue) || 0;
        if (isBillOverdue(b)) acc.overdue += 1;
        return acc;
      },
      { total: 0, paid: 0, due: 0, overdue: 0 }
    );
  }, [bills]);

  const filteredBills = useMemo(() => {
    const q = search.toLowerCase().trim();
    return bills.filter((b) => {
      const due = Number(b.balanceDue) || 0;
      const overdue = isBillOverdue(b);
      if (filter === "due" && due <= 0) return false;
      if (filter === "partial" && b.status !== "Partially Paid") return false;
      if (filter === "paid" && b.status !== "Paid") return false;
      if (filter === "overdue" && !overdue) return false;
      if (!q) return true;
      return (
        (b.vendorId || "").toLowerCase().includes(q) ||
        (b.billNumber || "").toLowerCase().includes(q) ||
        (b.vendorName || "").toLowerCase().includes(q) ||
        (b.materialDescription || "").toLowerCase().includes(q) ||
        (b.orderId || "").toLowerCase().includes(q) ||
        getBillCategories(b).join(", ").toLowerCase().includes(q)
      );
    });
  }, [bills, filter, search]);

  const selectedBill = useMemo(
    () => bills.find((b) => b._id === selectedBillId) || null,
    [bills, selectedBillId]
  );

  const computedAddTotal = useMemo(() => {
    const sub = Number(billForm.subtotal) || 0;
    const rate = Number(billForm.gstRate) || 0;
    const gstAmt = (sub * rate) / 100;
    return { gstAmt, total: sub + gstAmt };
  }, [billForm.subtotal, billForm.gstRate]);

  const handleGstFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      alert("GST invoice file should be under 5 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setGstFile({
        name: file.name,
        type: file.type,
        size: `${Math.round(file.size / 1024)} KB`,
        dataUrl: reader.result,
      });
    };
    reader.readAsDataURL(file);
  };

  const toggleCategory = (categoryName) => {
    setBillForm((prev) => {
      const exists = prev.categories.includes(categoryName);
      return {
        ...prev,
        categories: exists
          ? prev.categories.filter((c) => c !== categoryName)
          : [...prev.categories, categoryName],
      };
    });
  };

  const handleAddCustomCategory = () => {
    const trimmed = customCategoryInput.trim();
    if (!trimmed) return;
    setBillForm((prev) => ({
      ...prev,
      categories: prev.categories.includes(trimmed) ? prev.categories : [...prev.categories, trimmed],
    }));
    setCustomCategoryInput("");
  };

  const allCategoryOptions = useMemo(() => {
    const extras = billForm.categories.filter((c) => !CATEGORIES.includes(c));
    return [...CATEGORIES, ...extras];
  }, [billForm.categories]);

  const openAddPage = async () => {
    const fallbackVendorId = computeFallbackVendorId(bills);
    setBillForm({ ...createInitialBillForm(), vendorId: fallbackVendorId });
    setCustomCategoryInput("");
    setCategoryDropdownOpen(false);
    setGstFile(null);
    setShowAddPage(true);
    try {
      const res = await api.get("/api/vendor-bills/next-number");
      if (res.data?.nextVendorId) {
        setBillForm((prev) => ({ ...prev, vendorId: res.data.nextVendorId }));
      }
    } catch (err) {
      console.warn("Could not fetch next vendor ID:", err.message);
    }
  };

  const handleCreateBill = async (e) => {
    e.preventDefault();
    if (!billForm.vendorName.trim() || computedAddTotal.total <= 0) {
      alert("Please enter Vendor Name and Subtotal.");
      return;
    }

    setSavingBill(true);
    try {
      const payload = {
        ...billForm,
        categories: billForm.categories,
        category: billForm.categories.join(", "),
        subtotal: Number(billForm.subtotal) || 0,
        gstRate: Number(billForm.gstRate) || 0,
        gstAmount: Number(computedAddTotal.gstAmt.toFixed(2)),
        totalAmount: Number(computedAddTotal.total.toFixed(2)),
        gstInvoiceFile: gstFile || {},
        createdBy: currentUser?.name || "Accounts",
      };
      const res = await api.post("/api/vendor-bills", payload);
      if (res.data?.success && res.data?.data) {
        setBills((prev) => [res.data.data, ...prev]);
        setShowAddPage(false);
        setBillForm(createInitialBillForm());
        setCustomCategoryInput("");
        setCategoryDropdownOpen(false);
        setGstFile(null);
      }
    } catch (err) {
      alert("Failed to create vendor bill: " + (err.response?.data?.message || err.message));
    } finally {
      setSavingBill(false);
    }
  };

  const openBillDetail = (bill) => {
    setSelectedBillId(bill._id);
    setPayAmount(bill.balanceDue > 0 ? String(bill.balanceDue) : "");
    setPayRef("");
    setPayNote("");
    setPayDate(new Date().toISOString().split("T")[0]);
  };

  const closeBillDetail = () => {
    setSelectedBillId(null);
    if (searchParams.has("billId")) {
      searchParams.delete("billId");
      setSearchParams(searchParams, { replace: true });
    }
  };

  const handleRecordVendorPayment = async (e) => {
    e.preventDefault();
    if (!selectedBill) return;
    const amt = Number(payAmount);
    if (!amt || isNaN(amt) || amt <= 0) {
      alert("Please enter a valid payment amount greater than 0.");
      return;
    }

    setRecordingPay(true);
    try {
      const res = await api.post(`/api/vendor-bills/${selectedBill._id}/payments`, {
        amount: amt,
        mode: payMode,
        referenceId: payRef.trim(),
        date: payDate,
        note: payNote.trim(),
        recordedBy: currentUser?.name || "Accounts",
      });
      if (res.data?.success && res.data?.data) {
        const updated = res.data.data;
        setBills((prev) => prev.map((b) => (b._id === updated._id ? updated : b)));
        setPayAmount("");
        setPayRef("");
        setPayNote("");
        alert("Vendor payment recorded!");
      }
    } catch (err) {
      alert("Failed to record vendor payment: " + (err.response?.data?.message || err.message));
    } finally {
      setRecordingPay(false);
    }
  };

  // Full-Page Add Vendor Bill View
  if (showAddPage) {
    return (
      <div className="accounts-page">
        <div className="accounts-header">
          <div className="accounts-header-left">
            <button type="button" className="accounts-btn-secondary" onClick={() => setShowAddPage(false)}>
              <ArrowLeft size={15} /> Back
            </button>
            <div>
              <h1 className="accounts-title">Add Vendor Raw Material Bill</h1>
            </div>
          </div>
        </div>

        <form className="accounts-card" style={{ padding: 24, overflow: "visible" }} onSubmit={handleCreateBill}>
          <div className="accounts-form-grid">
            <div className="accounts-field">
              <label>Vendor ID (Auto-generated)</label>
              <input
                type="text"
                readOnly
                value={billForm.vendorId}
                placeholder="Auto-generated (e.g. VND-001)"
                style={{ background: "#f8fafc", color: "#0f766e", fontWeight: 700, cursor: "default" }}
              />
            </div>
            <div className="accounts-field">
              <label>Vendor Name *</label>
              <input
                type="text"
                required
                value={billForm.vendorName}
                onChange={(e) => setBillForm({ ...billForm, vendorName: e.target.value })}
                placeholder="e.g. Shree Ganesh Textiles"
              />
            </div>
            <div className="accounts-field">
              <label>Vendor Bill # (auto if blank)</label>
              <input
                type="text"
                value={billForm.billNumber}
                onChange={(e) => setBillForm({ ...billForm, billNumber: e.target.value })}
                placeholder="e.g. INV-SUP-042"
              />
            </div>
            <div className="accounts-field">
              <label>Vendor GSTIN</label>
              <input
                type="text"
                value={billForm.vendorGstin}
                onChange={(e) => setBillForm({ ...billForm, vendorGstin: e.target.value })}
                placeholder="e.g. 07AAACB1234F1Z5"
              />
            </div>
            <div className="accounts-field">
              <label>Vendor Phone</label>
              <input
                type="text"
                value={billForm.vendorPhone}
                onChange={(e) => setBillForm({ ...billForm, vendorPhone: e.target.value })}
                placeholder="+91 ..."
              />
            </div>
            <div className="accounts-field">
              <label>Linked Order ID (Optional)</label>
              <input
                type="text"
                value={billForm.orderId}
                onChange={(e) => setBillForm({ ...billForm, orderId: e.target.value })}
                placeholder="e.g. ORD000032"
              />
            </div>
            <div className="accounts-field" style={{ gridColumn: "1 / -1" }} ref={categoryDropdownRef}>
              <label>Category</label>
              <div className="accounts-multiselect">
                <div
                  role="button"
                  tabIndex={0}
                  className={`accounts-multiselect-trigger ${categoryDropdownOpen ? "open" : ""}`}
                  onClick={() => setCategoryDropdownOpen((prev) => !prev)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setCategoryDropdownOpen((prev) => !prev);
                    }
                  }}
                >
                  <div className="accounts-multiselect-values">
                    {billForm.categories.length > 0 ? (
                      billForm.categories.map((cat) => (
                        <span key={cat} className="accounts-multiselect-chip">
                          {cat}
                          <button
                            type="button"
                            aria-label={`Remove ${cat}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleCategory(cat);
                            }}
                          >
                            <X size={12} />
                          </button>
                        </span>
                      ))
                    ) : (
                      <span className="accounts-multiselect-placeholder">Select categories...</span>
                    )}
                  </div>
                  <ChevronDown
                    size={15}
                    style={{
                      color: "#64748b",
                      flexShrink: 0,
                      transform: categoryDropdownOpen ? "rotate(180deg)" : "none",
                      transition: "transform 0.15s ease",
                    }}
                  />
                </div>

                {categoryDropdownOpen && (
                  <div className="accounts-multiselect-menu">
                    {allCategoryOptions.map((cat) => {
                      const isSelected = billForm.categories.includes(cat);
                      return (
                        <div
                          key={cat}
                          role="option"
                          aria-selected={isSelected}
                          className={`accounts-multiselect-option ${isSelected ? "selected" : ""}`}
                          onClick={() => toggleCategory(cat)}
                        >
                          <span className="accounts-multiselect-checkbox">
                            {isSelected && <Check size={11} strokeWidth={3} />}
                          </span>
                          <span>{cat}</span>
                        </div>
                      );
                    })}
                    <div className="accounts-multiselect-custom" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="text"
                        value={customCategoryInput}
                        onChange={(e) => setCustomCategoryInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleAddCustomCategory();
                          }
                        }}
                        placeholder="Add custom category..."
                      />
                      <button type="button" onClick={handleAddCustomCategory}>
                        Add
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
            <div className="accounts-field" style={{ gridColumn: "1 / -1" }}>
              <label>Raw Material / Item Description</label>
              <input
                type="text"
                value={billForm.materialDescription}
                onChange={(e) => setBillForm({ ...billForm, materialDescription: e.target.value })}
                placeholder="e.g. 200 pcs 240 GSM Blank T-Shirts / DTF Film Rolls"
              />
            </div>
            <div className="accounts-field">
              <label>Bill Date</label>
              <input
                type="date"
                value={billForm.billDate}
                onChange={(e) => setBillForm({ ...billForm, billDate: e.target.value })}
              />
            </div>
            <div className="accounts-field">
              <label>Due Date</label>
              <input
                type="date"
                value={billForm.dueDate}
                onChange={(e) => setBillForm({ ...billForm, dueDate: e.target.value })}
              />
            </div>
            <div className="accounts-field">
              <label>Subtotal (Before GST) (₹) *</label>
              <input
                type="number"
                min="1"
                step="0.01"
                required
                value={billForm.subtotal}
                onChange={(e) => setBillForm({ ...billForm, subtotal: e.target.value })}
                placeholder="e.g. 25423.73"
              />
            </div>
            <div className="accounts-field">
              <label>GST (%)</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={billForm.gstRate}
                onChange={(e) => setBillForm({ ...billForm, gstRate: e.target.value })}
              />
            </div>
          </div>

          <div className="accounts-detail-item" style={{ background: "#f0fdfa", borderColor: "#99f6e4", margin: "16px 0" }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 14 }}>
              <span>GST ({billForm.gstRate || 0}%): <strong>{formatINR(computedAddTotal.gstAmt)}</strong></span>
              <span>Total Bill: <strong style={{ color: "#0f766e", fontSize: 16 }}>{formatINR(computedAddTotal.total)}</strong></span>
            </div>
          </div>

          <div className="accounts-form-grid">
            <div className="accounts-field">
              <label>Initial Payment Made (Optional ₹)</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={billForm.initialPaidAmount}
                onChange={(e) => setBillForm({ ...billForm, initialPaidAmount: e.target.value })}
                placeholder="0"
              />
            </div>
            <div className="accounts-field">
              <label>Upload GST Tax Invoice (PDF / Image)</label>
              <label
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  padding: "8px 14px",
                  border: "1px dashed #0f766e",
                  borderRadius: 8,
                  cursor: "pointer",
                  fontSize: 13,
                  color: "#0f766e",
                  background: "#f0fdfa",
                }}
              >
                <Upload size={15} />
                <span>{gstFile ? gstFile.name : "Choose GST Tax Invoice"}</span>
                <input
                  type="file"
                  accept=".pdf,image/*"
                  onChange={handleGstFileChange}
                  style={{ display: "none" }}
                />
              </label>
            </div>
          </div>

          <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 20 }}>
            <button type="button" className="accounts-btn-secondary" onClick={() => setShowAddPage(false)}>
              Cancel
            </button>
            <button type="submit" className="accounts-btn-primary" disabled={savingBill}>
              {savingBill ? "Saving..." : "Save Vendor Bill"}
            </button>
          </div>
        </form>
      </div>
    );
  }

  // Full-Page Vendor Bill & Payment Detail View
  if (selectedBill) {
    return (
      <div className="accounts-page">
        <div className="accounts-header">
          <div className="accounts-header-left">
            <button type="button" className="accounts-btn-secondary" onClick={closeBillDetail}>
              <ArrowLeft size={15} /> Back
            </button>
            <div>
              <h1 className="accounts-title">
                {selectedBill.vendorName} • {selectedBill.billNumber}
              </h1>
              <p className="accounts-subtitle">
                {selectedBill.vendorId ? `Vendor ID: ${selectedBill.vendorId} • ` : ""}
                {getBillCategories(selectedBill).join(", ") || "Uncategorized"}
                {selectedBill.orderId ? ` • Linked Order: ${selectedBill.orderId}` : ""}
                {selectedBill.vendorGstin ? ` • GSTIN: ${selectedBill.vendorGstin}` : ""}
              </p>
            </div>
          </div>
          <span
            className={`acc-badge ${
              selectedBill.status === "Paid"
                ? "paid"
                : selectedBill.status === "Partially Paid"
                ? "partial"
                : "due"
            }`}
          >
            {selectedBill.status}
          </span>
        </div>

        <div className="accounts-detail-grid" style={{ marginBottom: 20 }}>
          <div className="accounts-detail-item">
            <label>Vendor ID</label>
            <span style={{ color: "#0f766e" }}>{selectedBill.vendorId || "—"}</span>
          </div>
          <div className="accounts-detail-item">
            <label>Bill Date</label>
            <span>{formatDateIN(selectedBill.billDate)}</span>
          </div>
          <div className="accounts-detail-item">
            <label>Due Date</label>
            <span style={{ color: isBillOverdue(selectedBill) ? "#dc2626" : "#0f172a" }}>
              {formatDateIN(selectedBill.dueDate)} {isBillOverdue(selectedBill) ? "(Overdue)" : ""}
            </span>
          </div>
          <div className="accounts-detail-item">
            <label>Subtotal + GST ({selectedBill.gstRate || 0}%)</label>
            <span>{formatINR(selectedBill.subtotal)} + {formatINR(selectedBill.gstAmount)}</span>
          </div>
          <div className="accounts-detail-item">
            <label>Total Bill Amount</label>
            <span>{formatINR(selectedBill.totalAmount)}</span>
          </div>
          <div className="accounts-detail-item">
            <label>Total Paid So Far</label>
            <span style={{ color: "#059669" }}>{formatINR(selectedBill.paidAmount)}</span>
          </div>
          <div
            className="accounts-detail-item"
            style={{ background: selectedBill.balanceDue > 0 ? "#fef2f2" : "#f0fdf4" }}
          >
            <label>Remaining / Pending Due</label>
            <span style={{ color: selectedBill.balanceDue > 0 ? "#dc2626" : "#15803d" }}>
              {formatINR(selectedBill.balanceDue)}
            </span>
          </div>
          {selectedBill.materialDescription && (
            <div className="accounts-detail-item" style={{ gridColumn: "span 2" }}>
              <label>Raw Material Details</label>
              <span style={{ fontWeight: 500, fontSize: 13.5 }}>{selectedBill.materialDescription}</span>
            </div>
          )}
        </div>

        {selectedBill.gstInvoiceFile?.dataUrl && (
          <div className="accounts-detail-item" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
            <div>
              <label>Uploaded GST Tax Invoice</label>
              <span style={{ fontSize: 13.5 }}>{selectedBill.gstInvoiceFile.name}</span>
            </div>
            <a
              href={selectedBill.gstInvoiceFile.dataUrl}
              download={selectedBill.gstInvoiceFile.name || "gst-tax-invoice"}
              className="accounts-btn-secondary"
              style={{ textDecoration: "none" }}
            >
              <Download size={14} /> Download Tax Invoice
            </a>
          </div>
        )}

        <div className="accounts-two-col">
          {/* Left: Record Vendor Payment */}
          <div className="accounts-card" style={{ padding: 20 }}>
            {selectedBill.balanceDue > 0 ? (
              <form className="accounts-form-box" onSubmit={handleRecordVendorPayment}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14, flexWrap: "wrap", gap: 8 }}>
                  <strong style={{ fontSize: 15, color: "#0f766e", display: "flex", alignItems: "center", gap: 6 }}>
                    <IndianRupee size={16} /> Record Vendor Payment
                  </strong>
                  <button
                    type="button"
                    className="accounts-btn-secondary"
                    style={{ padding: "5px 12px", fontSize: 12 }}
                    onClick={() => setPayAmount(String(selectedBill.balanceDue))}
                  >
                    Pay Full Due ({formatINR(selectedBill.balanceDue)})
                  </button>
                </div>

                <div className="accounts-form-grid">
                  <div className="accounts-field">
                    <label>Amount Paying Now (₹) *</label>
                    <input
                      type="number"
                      min="1"
                      step="0.01"
                      required
                      value={payAmount}
                      onChange={(e) => setPayAmount(e.target.value)}
                    />
                  </div>
                  <div className="accounts-field">
                    <label>Payment Mode</label>
                    <select value={payMode} onChange={(e) => setPayMode(e.target.value)}>
                      <option value="UPI">UPI</option>
                      <option value="Bank Transfer">Bank Transfer (NEFT / IMPS)</option>
                      <option value="Cash">Cash</option>
                      <option value="Cheque">Cheque</option>
                    </select>
                  </div>
                  <div className="accounts-field">
                    <label>UTR / Reference #</label>
                    <input
                      type="text"
                      value={payRef}
                      onChange={(e) => setPayRef(e.target.value)}
                      placeholder="e.g. UTR-551290"
                    />
                  </div>
                  <div className="accounts-field">
                    <label>Payment Date</label>
                    <input
                      type="date"
                      value={payDate}
                      onChange={(e) => setPayDate(e.target.value)}
                    />
                  </div>
                </div>
                <div className="accounts-field" style={{ marginTop: 12 }}>
                  <label>Note</label>
                  <input
                    type="text"
                    value={payNote}
                    onChange={(e) => setPayNote(e.target.value)}
                    placeholder="Optional remark..."
                  />
                </div>
                <div style={{ marginTop: 14, display: "flex", justifyContent: "flex-end" }}>
                  <button type="submit" className="accounts-btn-primary" disabled={recordingPay}>
                    {recordingPay ? "Saving..." : "Record Vendor Payment"}
                  </button>
                </div>
              </form>
            ) : (
              <div className="accounts-form-box" style={{ background: "#f0fdf4", borderColor: "#bbf7d0" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, color: "#166534", fontWeight: 700, fontSize: 14 }}>
                  <CheckCircle2 size={18} /> Vendor bill is fully paid!
                </div>
              </div>
            )}
          </div>

          {/* Right: Vendor Payment History */}
          <div className="accounts-card" style={{ padding: 20 }}>
            <h3 style={{ margin: "0 0 14px", fontSize: 15.5, fontWeight: 700, color: "#0f172a" }}>
              Vendor Payment History
            </h3>
            <div className="accounts-history-list">
              {(selectedBill.payments || []).map((p, idx) => (
                <div key={idx} className="accounts-history-row">
                  <div>
                    <strong>
                      {p.mode || "Payment"} {p.referenceId ? `• ${p.referenceId}` : ""}
                    </strong>
                    <div style={{ color: "#64748b", fontSize: 12 }}>
                      {formatDateIN(p.date || p.createdAt)} • By {p.recordedBy || "Accounts"}
                      {p.note ? ` — ${p.note}` : ""}
                    </div>
                  </div>
                  <strong style={{ color: "#059669" }}>{formatINR(p.amount)}</strong>
                </div>
              ))}
              {(selectedBill.payments || []).length === 0 && (
                <div style={{ color: "#64748b", fontSize: 13 }}>No payments made yet.</div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="accounts-page">
      <div className="accounts-header">
        <div className="accounts-header-left">
          <div>
            <h1 className="accounts-title">Vendors — Raw Material Bills &amp; Dues</h1>
          </div>
        </div>
        <button type="button" className="accounts-btn-primary" onClick={openAddPage}>
          <Plus size={16} /> Add Vendor Bill
        </button>
      </div>

      {/* Summary Strip */}
      <div className="accounts-kpi-grid">
        <div className="accounts-kpi-card" onClick={() => setFilter("all")}>
          <div className="accounts-kpi-label">Total Billed</div>
          <div className="accounts-kpi-value" style={{ marginTop: 6 }}>{formatINR(totals.total)}</div>
          <div className="accounts-kpi-meta">{bills.length} vendor bills</div>
        </div>
        <div className="accounts-kpi-card" onClick={() => setFilter("paid")}>
          <div className="accounts-kpi-label">Total Paid</div>
          <div className="accounts-kpi-value" style={{ marginTop: 6, color: "#059669" }}>
            {formatINR(totals.paid)}
          </div>
          <div className="accounts-kpi-meta">Cleared towards suppliers</div>
        </div>
        <div className="accounts-kpi-card" onClick={() => setFilter("due")}>
          <div className="accounts-kpi-label">Remaining / Pending Due</div>
          <div className="accounts-kpi-value" style={{ marginTop: 6, color: "#dc2626" }}>
            {formatINR(totals.due)}
          </div>
          <div className="accounts-kpi-meta">Still payable to vendors</div>
        </div>
        <div className="accounts-kpi-card" onClick={() => setFilter("overdue")}>
          <div className="accounts-kpi-label">Overdue Bills</div>
          <div className="accounts-kpi-value" style={{ marginTop: 6, color: "#b45309" }}>
            {totals.overdue}
          </div>
          <div className="accounts-kpi-meta">Past due date</div>
        </div>
      </div>

      {/* Table Card */}
      <div className="accounts-card">
        <div className="accounts-toolbar">
          <div className="accounts-filter-pills">
            {[
              { key: "all", label: `All (${bills.length})` },
              { key: "due", label: `Due (${bills.filter((b) => (b.balanceDue || 0) > 0).length})` },
              { key: "partial", label: `Partially Paid (${bills.filter((b) => b.status === "Partially Paid").length})` },
              { key: "paid", label: `Paid (${bills.filter((b) => b.status === "Paid").length})` },
              { key: "overdue", label: `Overdue (${totals.overdue})` },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                className={`accounts-pill ${filter === tab.key ? "active" : ""}`}
                onClick={() => setFilter(tab.key)}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="accounts-search-box">
            <Search size={15} />
            <input
              type="text"
              placeholder="Search vendor ID, vendor, bill #, material, order..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        {loading && bills.length === 0 ? (
          <div className="accounts-empty">
            <Clock size={24} style={{ marginBottom: 8 }} />
            <div>Loading vendor bills...</div>
          </div>
        ) : filteredBills.length === 0 ? (
          <div className="accounts-empty">
            <Building2 size={30} color="#94a3b8" style={{ marginBottom: 6 }} />
            <div>No vendor bills found. Click &ldquo;Add Vendor Bill&rdquo; to record a raw material purchase.</div>
          </div>
        ) : (
          <div className="accounts-table-wrap">
            <table className="accounts-table">
              <thead>
                <tr>
                  <th>Vendor ID</th>
                  <th>Bill #</th>
                  <th>Vendor</th>
                  <th>Raw Material / Order</th>
                  <th>Due Date</th>
                  <th>GST Invoice</th>
                  <th>Total Bill</th>
                  <th>Paid</th>
                  <th>Remaining Due</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {filteredBills.map((b) => {
                  const overdue = isBillOverdue(b);
                  return (
                    <tr key={b._id} onClick={() => openBillDetail(b)}>
                      <td><strong style={{ color: "#0f766e" }}>{b.vendorId || "—"}</strong></td>
                      <td><strong>{b.billNumber}</strong></td>
                      <td>
                        <div style={{ fontWeight: 600, color: "#0f172a" }}>{b.vendorName}</div>
                        {b.vendorGstin && (
                          <div style={{ fontSize: 11, color: "#64748b" }}>GSTIN: {b.vendorGstin}</div>
                        )}
                      </td>
                      <td>
                        <div style={{ fontWeight: 500 }}>
                          {b.materialDescription || getBillCategories(b).join(", ") || "—"}
                        </div>
                        {b.orderId && (
                          <div style={{ fontSize: 11, color: "#64748b" }}>Order: {b.orderId}</div>
                        )}
                      </td>
                      <td style={{ whiteSpace: "nowrap" }}>
                        {formatDateIN(b.dueDate)}
                        {overdue && (
                          <span className="acc-badge overdue" style={{ marginLeft: 6 }}>
                            Overdue
                          </span>
                        )}
                      </td>
                      <td>
                        {b.gstInvoiceFile?.dataUrl ? (
                          <span className="acc-badge neutral">
                            <FileText size={12} /> Uploaded
                          </span>
                        ) : (
                          <span style={{ color: "#94a3b8", fontSize: 12 }}>—</span>
                        )}
                      </td>
                      <td style={{ fontWeight: 600 }}>{formatINR(b.totalAmount)}</td>
                      <td style={{ color: "#059669", fontWeight: 600 }}>{formatINR(b.paidAmount)}</td>
                      <td style={{ color: b.balanceDue > 0 ? "#dc2626" : "#64748b", fontWeight: 700 }}>
                        {formatINR(b.balanceDue)}
                      </td>
                      <td>
                        <span
                          className={`acc-badge ${
                            b.status === "Paid"
                              ? "paid"
                              : b.status === "Partially Paid"
                              ? "partial"
                              : "due"
                          }`}
                        >
                          {b.status}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
