import { useState, useEffect, useMemo, useRef } from "react";
import { useSearchParams, useNavigate, useParams, useLocation } from "react-router-dom";
import {
  ClipboardCheck,
  CheckCircle,
  RotateCcw,
  ArrowLeft,
  ArrowRight,
  Search,
  Clock,
  CheckCircle2,
  AlertCircle,
  Eye,
  MessageSquare,
  Building,
  User,
  Phone,
  Calendar,
  Layers,
  IndianRupee,
  Package,
  FileText,
  Send,
  Sparkles,
  Cpu,
  Boxes,
  ShieldCheck,
  Tag,
  SlidersHorizontal,
  Check,
  CheckSquare,
  Paperclip,
  Upload,
  Printer,
  Scissors,
  Save,
  X,
  Settings,
  BookmarkCheck,
  ChevronDown
} from "lucide-react";
import api from "../api";
import { useLiveSync } from "../utils/liveSync";
import { useAuth } from "../context/AuthContext";
import { getAllEmployeeNames, getStaticEmployeeNames } from "../utils/employeeList";
import StageAttachmentField from "../components/StageAttachmentField";
import {
  getBatchKey,
  getStageAttachmentList,
  buildStageAttachmentPatch,
} from "../utils/stageAttachments";
import "./Approvals.css";
import "./Tasks/TasksPage.css";

export default function Approvals({ defaultTab = "all" }) {
  const { currentUser, profiles } = useAuth();
  const [employeeList, setEmployeeList] = useState(() => getStaticEmployeeNames());

  useEffect(() => {
    let isMounted = true;
    const refreshEmployees = () => {
      getAllEmployeeNames(profiles).then((names) => {
        if (isMounted && Array.isArray(names) && names.length > 0) {
          setEmployeeList(names);
        }
      });
    };
    refreshEmployees();
    window.addEventListener("focus", refreshEmployees);
    return () => {
      isMounted = false;
      window.removeEventListener("focus", refreshEmployees);
    };
  }, [profiles]);

  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { status } = useParams();
  let currentTaskTab = (status || "all").toLowerCase();
  if (location.pathname.includes("/tasks/embroidery/")) {
    const sub = location.pathname.split("/").pop();
    currentTaskTab = `embroidery-${sub}`;
  }

  const isOrderEmbroidery = (order) => {
    if (!order) return false;
    if (String(order.printingType || "").toLowerCase().trim() === "embroidery") return true;
    if (Array.isArray(order.items) && order.items.some((it) => String(it?.printingType || "").toLowerCase().trim() === "embroidery")) return true;
    return false;
  };

  // Helper to map route status param to internal statusTab
  const getTabFromParam = (paramVal) => {
    if (!paramVal) return defaultTab || "all";
    if (paramVal === "approve" || paramVal === "pending") return "pending";
    if (paramVal === "refer-back" || paramVal === "referred-back") return "referred-back";
    if (paramVal === "approved") return "approved";
    return "all";
  };

  // Role identity detection
  const isStockProfile =
    currentUser?.id === "stock" ||
    Boolean(currentUser?.role && currentUser.role.toLowerCase().includes("stock"));
  const isProdProfile =
    currentUser?.id === "production" ||
    Boolean(currentUser?.role && currentUser.role.toLowerCase().includes("production"));
  const isCoordinator =
    currentUser?.id === "coordinator" ||
    Boolean(currentUser?.role && currentUser.role.toLowerCase().includes("coordinator")) ||
    Boolean(currentUser?.department && currentUser.department.toLowerCase().includes("coordinator"));
  const isAdminProfile = currentUser?.id === "admin" || (!isStockProfile && !isProdProfile && !isCoordinator);
  const [previewImageModal, setPreviewImageModal] = useState(null);
  const openAttachmentPreview = (src, name) => {
    if (!src) return;
    setPreviewImageModal({ src, name: name || "Image Preview" });
  };

  // Submenus based on profile
  const taskSubMenus = useMemo(() => {
    if (isCoordinator) {
      return [
        { key: "ready-to-pick", label: "From Stock", path: "/tasks/ready-to-pick" },
      ];
    }
    if (isStockProfile) {
      return [
        { key: "verification", label: "Verification", path: "/tasks/verification" },
        { key: "ready-to-pick", label: "From Stock", path: "/tasks/ready-to-pick" },
        { key: "staging-room", label: "Staging Room", path: "/tasks/staging-room" },
      ];
    }
    if (isProdProfile) {
      return [
        { key: "logo-printing", label: "Logo Printing", path: "/tasks/logo-printing" },
        { key: "logo-cutting", label: "Logo Cutting", path: "/tasks/logo-cutting" },
        { key: "production-staging-room", label: "Staging Room", path: "/tasks/production-staging-room" },
      ];
    }
    return [
      { key: "verification", label: "Verification", path: "/tasks/verification" },
      { key: "ready-to-pick", label: "From Stock", path: "/tasks/ready-to-pick" },
      { key: "staging-room", label: "Staging Room", path: "/tasks/staging-room" },
      { key: "logo-printing", label: "Logo Printing", path: "/tasks/logo-printing" },
      { key: "logo-cutting", label: "Logo Cutting", path: "/tasks/logo-cutting" },
      { key: "production-staging-room", label: "Staging Room (Production)", path: "/tasks/production-staging-room" },
    ];
  }, [isStockProfile, isProdProfile, isCoordinator]);

  // Active Role View perspective: "stock" (Case 1) | "production" (Case 2) | "all" (Admin Master)
  const [roleView, setRoleView] = useState(() => {
    if (isProdProfile) return "production";
    if (isStockProfile) return "stock";
    return "stock"; // Default view
  });

  // Sync role view when user switches profile
  useEffect(() => {
    if (isProdProfile) {
      setRoleView("production");
    } else if (isStockProfile || isCoordinator) {
      setRoleView("stock");
    }
  }, [currentUser?.id, isProdProfile, isStockProfile, isCoordinator]);

  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [taskCounts, setTaskCounts] = useState({});
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [activeActivityTab, setActiveActivityTab] = useState("department");
  const [managerComment, setManagerComment] = useState("");
  const [submittingAction, setSubmittingAction] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusTab, setStatusTab] = useState(() => getTabFromParam(status)); // 'all' | 'pending' | 'referred-back' | 'approved'
  const [toast, setToast] = useState(null);

  // Reservation states for Stock Room tasks
  const SIZES = ["XS", "S", "M", "L", "XL", "XXL"];
  const [orderReservations, setOrderReservations] = useState([]);
  const [stocks, setStocks] = useState([]);
  const [loadingStocks, setLoadingStocks] = useState(false);
  const [showReserveModal, setShowReserveModal] = useState(false);
  const [selectedReserveProduct, setSelectedReserveProduct] = useState("");
  const [reserveProductSearch, setReserveProductSearch] = useState("");
  const [reserveVariantSearch, setReserveVariantSearch] = useState("");
  const [openReserveDropdown, setOpenReserveDropdown] = useState(null); // null | "product" | "variant"
  const [selectedReserveStockId, setSelectedReserveStockId] = useState("");
  const [selectedReserveSize, setSelectedReserveSize] = useState("M");
  const [reserveQty, setReserveQty] = useState(1);
  const [reserveNotes, setReserveNotes] = useState("");
  const [reserveError, setReserveError] = useState("");
  const [isSubmittingReserve, setIsSubmittingReserve] = useState(false);
  const [clickedReserveItem, setClickedReserveItem] = useState(null);
  const reserveUserTouchedRef = useRef(false);
  const reserveProductDropdownRef = useRef(null);
  const reserveVariantDropdownRef = useRef(null);

  useEffect(() => {
    if (!openReserveDropdown) return;
    const handleOutsideClick = (e) => {
      if (
        openReserveDropdown === "product" &&
        reserveProductDropdownRef.current &&
        !reserveProductDropdownRef.current.contains(e.target)
      ) {
        setOpenReserveDropdown(null);
      } else if (
        openReserveDropdown === "variant" &&
        reserveVariantDropdownRef.current &&
        !reserveVariantDropdownRef.current.contains(e.target)
      ) {
        setOpenReserveDropdown(null);
      }
    };
    const handleEsc = (e) => {
      if (e.key === "Escape") {
        setOpenReserveDropdown(null);
      }
    };
    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleEsc);
    };
  }, [openReserveDropdown]);

  // Release Modal State with mandatory notes (*)
  const [releaseModal, setReleaseModal] = useState({
    isOpen: false,
    stockId: "",
    reservationId: "",
    product: "",
    colour: "",
    size: "",
    quantity: 0,
    orderId: "",
    notes: "",
    error: "",
    isSubmitting: false,
  });

  const getStockSizeAvailable = (stock, size) => {
    if (!stock || !size) return 0;
    const phys = Number(stock.sizes?.[size] || 0);
    const resv = (stock.reservations || [])
      .filter((r) => r.size === size && r.status === "Active")
      .reduce((a, b) => a + (b.quantity || 0), 0);
    return Math.max(0, phys - resv);
  };

  const getStockTotalAvailable = (stock) => {
    if (!stock) return 0;
    return SIZES.reduce((acc, sz) => acc + getStockSizeAvailable(stock, sz), 0);
  };

  const getAvailableStock = (stockId, size) => {
    if (!stockId || !size) return 0;
    const sel = stocks.find((s) => s._id === stockId);
    return getStockSizeAvailable(sel, size);
  };

  const getReserveColorHex = (colour) => {
    const c = String(colour || "").toLowerCase().trim();
    if (c.includes("black")) return "#0f172a";
    if (c.includes("white") || c.includes("without color")) return "#cbd5e1";
    if (c.includes("navy")) return "#1e3a8a";
    if (c.includes("sky") || c.includes("light blue")) return "#38bdf8";
    if (c.includes("blue")) return "#2563eb";
    if (c.includes("orange")) return "#ea580c";
    if (c.includes("red") || c.includes("maroon")) return "#dc2626";
    if (c.includes("green")) return "#16a34a";
    if (c.includes("grey") || c.includes("gray")) return "#64748b";
    if (c.includes("yellow")) return "#eab308";
    if (c.includes("purple")) return "#9333ea";
    if (c.includes("pink")) return "#ec4899";
    return "#94a3b8";
  };

  const reserveProductGroups = useMemo(() => {
    const groupMap = new Map();
    (stocks || []).forEach((s) => {
      const label = String(s.product || "Other").trim() || "Other";
      const key = label.toLowerCase();
      if (!groupMap.has(key)) {
        groupMap.set(key, {
          key,
          label,
          items: [],
          totalFree: 0,
          sizeFree: 0,
        });
      }
      const grp = groupMap.get(key);
      grp.items.push(s);
      grp.totalFree += getStockTotalAvailable(s);
      grp.sizeFree += getStockSizeAvailable(s, selectedReserveSize);
    });

    const groups = Array.from(groupMap.values());
    groups.forEach((grp) => {
      grp.items.sort((a, b) => {
        const colCmp = String(a.colour || "").localeCompare(String(b.colour || ""), undefined, { sensitivity: "base" });
        if (colCmp !== 0) return colCmp;
        return String(a.cut || "").localeCompare(String(b.cut || ""), undefined, { sensitivity: "base" });
      });
    });
    groups.sort((a, b) => a.label.localeCompare(b.label, undefined, { sensitivity: "base" }));
    return groups;
  }, [stocks, selectedReserveSize]);

  const filteredReserveProducts = useMemo(() => {
    const q = reserveProductSearch.trim().toLowerCase();
    if (!q) return reserveProductGroups;
    return reserveProductGroups.filter((g) => g.label.toLowerCase().includes(q));
  }, [reserveProductGroups, reserveProductSearch]);

  const activeReserveProductGroup = useMemo(() => {
    if (!selectedReserveProduct) return null;
    return reserveProductGroups.find((g) => g.key === selectedReserveProduct) || null;
  }, [reserveProductGroups, selectedReserveProduct]);

  const filteredReserveVariants = useMemo(() => {
    if (!activeReserveProductGroup) return [];
    const q = reserveVariantSearch.trim().toLowerCase();
    if (!q) return activeReserveProductGroup.items;
    return activeReserveProductGroup.items.filter((s) => {
      const col = String(s.colour || "").toLowerCase();
      const cut = String(s.cut || "").toLowerCase();
      const loc = String(s.location || "").toLowerCase();
      return col.includes(q) || cut.includes(q) || loc.includes(q);
    });
  }, [activeReserveProductGroup, reserveVariantSearch]);

  const selectedReserveStock = useMemo(() => {
    return stocks.find((s) => s._id === selectedReserveStockId) || null;
  }, [stocks, selectedReserveStockId]);

  const currentReserveAvail = useMemo(() => {
    return getAvailableStock(selectedReserveStockId, selectedReserveSize);
  }, [stocks, selectedReserveStockId, selectedReserveSize]);

  const getOrderItemRowKey = (it, idx) => {
    if (it && it.id !== undefined && it.id !== null && it.id !== "") return String(it.id);
    if (it && it._id !== undefined && it._id !== null && it._id !== "") return String(it._id);
    return `row-${idx}`;
  };

  const getOrderItemReservations = (it, idx) => {
    if (!it || !selectedOrder) return [];
    const currentOrdId = String(selectedOrder?.orderId || selectedOrder?.taskId || selectedOrder?._id || "").trim().toLowerCase();
    const rowKey = getOrderItemRowKey(it, idx);
    const itProd = String(it.item || it.enterItem || it.itemType || "").trim().toLowerCase();
    const itCol = String(it.color || "").trim().toLowerCase();
    const itSz = String(it.size || "M").trim().toUpperCase();

    return (orderReservations || []).filter((r) => {
      const rOrd = String(r.orderId || "").trim().toLowerCase();
      if (currentOrdId && rOrd && rOrd !== currentOrdId) return false;
      const rItemKey = String(r.orderItemKey || "").trim();
      if (rItemKey) {
        return rItemKey === rowKey;
      }
      const rProd = String(r.product || "").trim().toLowerCase();
      const rCol = String(r.colour || "").trim().toLowerCase();
      const rSz = String(r.size || "").trim().toUpperCase();
      return (
        (rProd.includes(itProd) || itProd.includes(rProd)) &&
        (!itCol || !rCol || rCol.includes(itCol) || itCol.includes(rCol)) &&
        rSz === itSz
      );
    });
  };

  const activeReserveItemReservation = useMemo(() => {
    if (!clickedReserveItem || !selectedOrder) return null;
    const matches = getOrderItemReservations(clickedReserveItem, clickedReserveItem.rowIndex ?? 0);
    return matches[0] || null;
  }, [clickedReserveItem, orderReservations, selectedOrder]);

  const latestReservationOrderRef = useRef("");

  const fetchOrderReservations = async (ordId) => {
    const cleanOrdId = String(ordId || "").trim();
    latestReservationOrderRef.current = cleanOrdId;
    if (!cleanOrdId) {
      setOrderReservations([]);
      return;
    }
    try {
      const res = await api.get(`/api/stock-room/reservations/order/${encodeURIComponent(cleanOrdId)}`);
      if (latestReservationOrderRef.current !== cleanOrdId) return;
      if (res.data?.success) {
        setOrderReservations(res.data.data || []);
      } else {
        setOrderReservations([]);
      }
    } catch (err) {
      if (latestReservationOrderRef.current !== cleanOrdId) return;
      console.warn("Could not fetch order reservations:", err.message);
      setOrderReservations([]);
    }
  };

  const fetchWarehouseStocks = async () => {
    try {
      setLoadingStocks(true);
      const res = await api.get("/api/stock-room");
      if (res.data?.success) {
        const list = res.data.data || [];
        setStocks(list);
        return list;
      }
      return [];
    } catch (err) {
      console.warn("Could not fetch warehouse stocks:", err.message);
      return [];
    } finally {
      setLoadingStocks(false);
    }
  };

  const [showColumnSettings, setShowColumnSettings] = useState(false);
  const columnSettingsRef = useRef(null);
  const [extraColumns, setExtraColumns] = useState({
    clientName: false,
    phoneNumber: false,
    companyAddress: false,
    state: false,
    pincode: false,
    repeatedOrder: false,
    additionalNote: false,
    orderStage: false,
    subStage: false,
    logoName: false,
    totalQuantity: false,
    totalAmount: false,
    gst: false,
    netAmount: false,
    advanceAmount: false,
    pendingAmount: false,
    urgency: false,
    deliveryDate: false,
    modeOfDelivery: false,
  });

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (columnSettingsRef.current && !columnSettingsRef.current.contains(e.target)) {
        setShowColumnSettings(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const EXTRA_COLUMN_DEFS = [
    { key: "clientName", label: "Client Name" },
    { key: "phoneNumber", label: "Phone Number" },
    { key: "companyAddress", label: "Company Address" },
    { key: "state", label: "State" },
    { key: "pincode", label: "Pincode" },
    { key: "repeatedOrder", label: "Repeated Order" },
    { key: "additionalNote", label: "Additional Note" },
    { key: "orderStage", label: "Order Stage" },
    { key: "subStage", label: "Sub Stage" },
    { key: "logoName", label: "Logo Name" },
    { key: "totalQuantity", label: "Total Quantity" },
    { key: "totalAmount", label: "Total Amount" },
    { key: "gst", label: "GST (%)" },
    { key: "netAmount", label: "Net Amount" },
    { key: "advanceAmount", label: "Advance Amount" },
    { key: "pendingAmount", label: "Pending Amount" },
    { key: "urgency", label: "Urgency" },
    { key: "deliveryDate", label: "Delivery Date" },
    { key: "modeOfDelivery", label: "Mode of Delivery" },
  ];

  const renderExtraHeaders = () =>
    EXTRA_COLUMN_DEFS.filter((col) => extraColumns[col.key]).map((col) => (
      <th key={col.key}>{col.label}</th>
    ));

  const renderExtraCells = (order) =>
    EXTRA_COLUMN_DEFS.filter((col) => extraColumns[col.key]).map((col) => {
      let val = order[col.key];
      if (col.key === "totalQuantity") val = val ? `${val} pcs` : "—";
      else if (["totalAmount", "netAmount", "advanceAmount", "pendingAmount"].includes(col.key))
        val = val !== undefined && val !== "" ? `₹${val}` : "—";
      else if (col.key === "gst") val = val ? `${val}%` : "—";
      else if (col.key === "deliveryDate")
        val = val ? (String(val).includes("T") ? String(val).split("T")[0] : val) : "—";
      return (
        <td key={col.key} style={{ color: "#475569", fontSize: "13px", whiteSpace: "nowrap" }}>
          {val || "—"}
        </td>
      );
    });

  // Action Modal State for Ready to Pick, Staging Room, and Logo Cutting
  const [taskActionModal, setTaskActionModal] = useState({
    isOpen: false,
    order: null,
    actionType: "submit", // "submit" | "refer_back"
    taskType: "ready_to_pick", // "ready_to_pick" | "staging_room" | "logo_cutting"
    note: "",
    isStockAvailable: true,
    sampleDeduction: 0,
    notInStockCount: 0,
    stockDepreciation: "",
    receivedCount: 0,
    pendingCount: 0,
    logosPrinted: "",
    logosCutGiven: "",
    sampleLogosCount: 0,
  });

  const handleOpenTaskModal = (order, actionType, taskType) => {
    const totalQty = order.totalQuantity || order.items?.reduce((s, it) => s + (Number(it.quantity) || 0), 0) || 100;
    const sampleQty = order.stockTaskData?.sampleDeduction !== undefined ? Number(order.stockTaskData.sampleDeduction) : 0;

    setTaskActionModal({
      isOpen: true,
      order,
      actionType,
      taskType,
      note: "",
      isStockAvailable: order.stockTaskData?.isStockAvailable !== false,
      sampleDeduction: sampleQty,
      notInStockCount: 0,
      stockDepreciation: order.stockTaskData?.stockDepreciation || `${Math.max(0, totalQty - sampleQty)} pcs`,
      receivedCount: order.stockTaskData?.receivedCount !== undefined ? Number(order.stockTaskData.receivedCount) : sampleQty,
      pendingCount: order.stockTaskData?.pendingCount || 0,
      logosPrinted: (order.productionTaskData?.printingSubmitted && order.productionTaskData?.logosPrinted !== undefined && order.productionTaskData?.logosPrinted !== null) ? order.productionTaskData.logosPrinted : "",
      logosCutGiven: (order.productionTaskData?.printingSubmitted && (order.productionTaskData?.logosCutGiven !== undefined || order.productionTaskData?.logosGivenForCutting !== undefined)) ? (order.productionTaskData.logosGivenForCutting ?? order.productionTaskData.logosCutGiven) : "",
      sampleLogosCount: order.productionTaskData?.sampleLogosCount !== undefined ? Number(order.productionTaskData.sampleLogosCount) : sampleQty,
    });
  };

  const handleCloseTaskModal = () => {
    setTaskActionModal(prev => ({ ...prev, isOpen: false, order: null }));
  };

  // Production Room Form State (on-page form instead of modal)
  const [prodForm, setProdForm] = useState({
    receivedNoOfLogos: "yes",
    logosPrinted: "",
    logosGivenForCutting: "",
    logosReceivedForCutting: "",
    logosForPrinting: "",
    sampleLogosCount: 0,
    note: "",
    assignedTo: "",
  });

  const [stockAssignedTo, setStockAssignedTo] = useState("");

  useEffect(() => {
    if (selectedOrder) {
      const prevData = selectedOrder.productionTaskData || {};
      const isSubmitted = Boolean(prevData.printingSubmitted);
      const isPartial = selectedOrder.orderStage === "partial";
      const isComplete = selectedOrder.orderStage === "complete";
      const totalOrderQty = selectedOrder.totalQuantity || selectedOrder.items?.reduce((s, it) => s + (Number(it.quantity) || 0), 0) || 100;
      const defaultBatchQty = isPartial
        ? totalOrderQty
        : isComplete
        ? Math.max(0, totalOrderQty - (Number(selectedOrder.customerApprovalData?.partialQuantity) || 0))
        : (selectedOrder.productionTaskData?.batchQuantity || totalOrderQty);

      const printed = (isSubmitted && prevData.logosPrinted !== undefined && prevData.logosPrinted !== null && prevData.logosPrinted !== "")
        ? prevData.logosPrinted
        : "";
      const givenForCut = (isSubmitted && ((prevData.logosGivenForCutting !== undefined && prevData.logosGivenForCutting !== null && prevData.logosGivenForCutting !== "") || (prevData.logosCutGiven !== undefined && prevData.logosCutGiven !== null && prevData.logosCutGiven !== "")))
        ? (prevData.logosGivenForCutting ?? prevData.logosCutGiven)
        : "";
      const recForCut = prevData.logosReceivedForCutting !== undefined && prevData.logosReceivedForCutting !== null && prevData.logosReceivedForCutting !== ""
        ? prevData.logosReceivedForCutting
        : (givenForCut || (isPartial || isComplete ? defaultBatchQty : ""));
      const forPrint = prevData.logosForPrinting !== undefined && prevData.logosForPrinting !== null ? prevData.logosForPrinting : "";
      const sampleCount = prevData.sampleLogosCount !== undefined && prevData.sampleLogosCount !== null && prevData.sampleLogosCount !== ""
        ? prevData.sampleLogosCount
        : (isPartial || isComplete ? defaultBatchQty : 0);
      const recLogos = prevData.receivedNoOfLogos !== undefined ? (prevData.receivedNoOfLogos === false || prevData.receivedNoOfLogos === "no" ? "no" : "yes") : "yes";

      setProdForm({
        receivedNoOfLogos: recLogos,
        logosPrinted: printed,
        logosGivenForCutting: givenForCut,
        logosReceivedForCutting: recForCut,
        logosForPrinting: forPrint,
        sampleLogosCount: sampleCount,
        note: prevData.note || "",
        assignedTo: prevData.assignedTo || selectedOrder.assignedTo || "",
      });

      setStockAssignedTo(selectedOrder.stockTaskData?.assignedTo || selectedOrder.assignedTo || "");

      // Initialize per-stage attachment states cleanly for the active batch (sample / partial / complete)
      const activeBatchKey = getBatchKey(selectedOrder);
      setStockVerificationAttachments(
        getStageAttachmentList(selectedOrder.stockTaskData, activeBatchKey, "verification")
      );
      setCoordVerificationToStagingAttachments(
        getStageAttachmentList(selectedOrder.stockHandoverData, activeBatchKey, "verificationToStaging")
      );
      setStockStagingRoomAttachments(
        getStageAttachmentList(selectedOrder.stockTaskData, activeBatchKey, "stagingRoom")
      );
      setCoordStagingToPrintingAttachments(
        getStageAttachmentList(selectedOrder.stockHandoverData, activeBatchKey, "stagingToPrinting")
      );
      setProdLogoPrintingAttachments(
        getStageAttachmentList(selectedOrder.productionTaskData, activeBatchKey, "logoPrinting")
      );
      setProdLogoCuttingAttachments(
        getStageAttachmentList(selectedOrder.productionTaskData, activeBatchKey, "logoCutting")
      );
      setProdStagingRoomAttachments(
        getStageAttachmentList(selectedOrder.productionTaskData, activeBatchKey, "stagingRoom")
      );
      setProdStagingLogosCorrect(selectedOrder.productionTaskData?.stagingLogosCorrect === false ? "no" : "yes");
      setProdStagingNotReceivedCount(selectedOrder.productionTaskData?.stagingNotReceivedCount || "");
    }
  }, [selectedOrder]);

  // Per-item stock verification state (for Verification & previous stage review)
  const [itemsStockData, setItemsStockData] = useState([]);

  // Ready to pick state
  const [readyToPickReceived, setReadyToPickReceived] = useState("yes"); // "yes" | "no"
  const [readyToPickAttachments, setReadyToPickAttachments] = useState([]); // [{ name, url, size, type }]
  const [readyToPickNotReceivedCount, setReadyToPickNotReceivedCount] = useState("");

  // Per-stage attachments scoped by active batch (sample / partial / complete)
  const [stockVerificationAttachments, setStockVerificationAttachments] = useState([]);
  const [coordVerificationToStagingAttachments, setCoordVerificationToStagingAttachments] = useState([]);
  const [stockStagingRoomAttachments, setStockStagingRoomAttachments] = useState([]);
  const [coordStagingToPrintingAttachments, setCoordStagingToPrintingAttachments] = useState([]);
  const [prodLogoPrintingAttachments, setProdLogoPrintingAttachments] = useState([]);
  const [prodLogoCuttingAttachments, setProdLogoCuttingAttachments] = useState([]);
  const [prodStagingRoomAttachments, setProdStagingRoomAttachments] = useState([]);
  const [prodStagingLogosCorrect, setProdStagingLogosCorrect] = useState("yes"); // "yes" | "no"
  const [prodStagingNotReceivedCount, setProdStagingNotReceivedCount] = useState("");

  // Staging room state
  const [stagingSampleCorrect, setStagingSampleCorrect] = useState("yes"); // "yes" | "no"
  const [stagingNotReceivedCount, setStagingNotReceivedCount] = useState("");

  // Stock note for remarks / feedback
  const [stockNote, setStockNote] = useState("");

  // Helper to determine exact stock stage of an order
  const getStockStage = (order) => {
    if (!order) return "verification";
    if (order.stockTaskStage === "completed") return "completed";
    if (order.stockTaskStage === "staging_room") return "staging_room";
    if (
      order.stockTaskStage === "ready_to_pick" ||
      order.stockTaskData?.verificationSubmitted === true
    ) {
      return "ready_to_pick";
    }
    return "verification";
  };

  // Helper for stock ALL view stage badges
  const getStageBadgeInfo = (order) => {
    const stage = getStockStage(order);
    if (stage === "completed") return { label: "Completed", color: "#059669", bg: "#f8fafc", border: "#cbd5e1" };
    if (stage === "staging_room") return { label: "Staging Room", color: "#334155", bg: "#f8fafc", border: "#cbd5e1" };
    if (stage === "ready_to_pick") return { label: "From Stock", color: "#334155", bg: "#f8fafc", border: "#cbd5e1" };
    return { label: "Verification", color: "#334155", bg: "#f8fafc", border: "#cbd5e1" };
  };

  // Helper to determine exact production stage of an order
  const getProductionStage = (order) => {
    if (!order) return "logo_printing";
    if (order.productionTaskStage === "completed") {
      return "completed";
    }

    // Move to staging_room if logo cutting has been submitted or stage is staging_room
    if (
      order.productionTaskStage === "staging_room" ||
      order.productionTaskData?.cuttingSubmitted === true
    ) {
      return "staging_room";
    }

    // Only move to logo_cutting if logo printing has been submitted or stage is logo_cutting
    if (
      order.productionTaskStage === "logo_cutting" ||
      order.productionTaskData?.printingSubmitted === true ||
      order.productionTaskData?.submittedToLogoCutting === true
    ) {
      return "logo_cutting";
    }

    // Default starting stage for production is ALWAYS logo_printing
    return "logo_printing";
  };

  // Helper for production ALL view stage badges
  const getProductionStageBadgeInfo = (order) => {
    const stage = getProductionStage(order);
    if (stage === "completed") return { label: "Completed", color: "#059669", bg: "#f8fafc", border: "#cbd5e1" };
    if (stage === "staging_room") return { label: "Staging Room", color: "#334155", bg: "#f8fafc", border: "#cbd5e1" };
    if (stage === "logo_cutting") return { label: "Logo Cutting", color: "#334155", bg: "#f8fafc", border: "#cbd5e1" };
    return { label: "Logo Printing", color: "#334155", bg: "#f8fafc", border: "#cbd5e1" };
  };

  // Helper for Coordinator Task Handover routes
  const coordHandoverInfo = useMemo(() => {
    if (!selectedOrder) {
      return {
        route: "verification-to-staging",
        pickFrom: "Stock Room (Verified)",
        deliverTo: "Staging Room",
        cardTitle: "From Stock",
        submitButtonText: "Submit to Staging Room",
      };
    }

    const routeParam = searchParams.get("route");
    let resolvedRoute = routeParam;
    if (!resolvedRoute) {
      const stockStage = getStockStage(selectedOrder);
      const prodStage = getProductionStage(selectedOrder);
      const subStage = (selectedOrder.subStage || "").toLowerCase().trim();
      if (
        subStage === "ready-to-pick-up" ||
        subStage === "ready-to-pick-printing" ||
        selectedOrder.printingStageData?.printingStatus === "Complete" ||
        selectedOrder.samplePrintingStatus === "Complete" ||
        selectedOrder.partialPrintingStatus === "Complete" ||
        selectedOrder.completePrintingStatus === "Complete"
      ) {
        resolvedRoute = "printing-to-staging";
      } else if (
        prodStage === "completed" ||
        selectedOrder.productionApproval?.status === "Approved"
      ) {
        resolvedRoute = "logo-cutting-to-printing";
      } else if (
        stockStage === "staging_room" ||
        subStage === "staging-room" ||
        subStage === "staging-ground" ||
        Boolean(selectedOrder.sampleStagingGroundData?.stagedRackNumber) ||
        Boolean(selectedOrder.partialStagingRoomData?.stagedRackNumber)
      ) {
        resolvedRoute = "staging-to-printing";
      } else {
        resolvedRoute = "verification-to-staging";
      }
    }

    const isEmb = isOrderEmbroidery(selectedOrder);
    let pickFrom = "Stock Room (Verified)";
    let deliverTo = isEmb ? "Embroidery Staging Room" : "Staging Room";
    let cardTitle = "From Stock";
    let submitButtonText = isEmb ? "Submit to Embroidery Staging Room" : "Submit to Staging Room";

    if (resolvedRoute === "staging-to-printing") {
      pickFrom = isEmb ? "Embroidery Staging Room" : "Stock Staging Room";
      deliverTo = isEmb ? "Pending Dispatch" : "Production Printing Floor";
      cardTitle = isEmb ? "From Stock (Staging Room to Pending Dispatch)" : "From Stock (Staging Room to Printing)";
      submitButtonText = isEmb ? "Deliver to Pending Dispatch" : "Deliver to Printing Floor";
    } else if (resolvedRoute === "logo-cutting-to-printing" || resolvedRoute === "production-staging-to-printing") {
      pickFrom = "Production Staging Room";
      deliverTo = "Production Printing Floor";
      cardTitle = "From Production Staging Room to Printing";
      submitButtonText = "Deliver Logos to Printing Floor";
    } else if (resolvedRoute === "printing-to-staging") {
      pickFrom = "Production Printing Floor";
      deliverTo = isEmb ? "Embroidery Staging Room" : "Staging Room";
      cardTitle = "From Printing to Staging Room";
      submitButtonText = isEmb ? "Submit to Embroidery Staging Room" : "Submit to Staging Room";
    } else {
      pickFrom = "Stock Room (Verified)";
      deliverTo = isEmb ? "Embroidery Staging Room" : "Staging Room";
      cardTitle = "From Stock";
      submitButtonText = isEmb ? "Submit to Embroidery Staging Room" : "Submit to Staging Room";
    }

    return {
      route: resolvedRoute,
      pickFrom,
      deliverTo,
      cardTitle,
      submitButtonText,
    };
  }, [selectedOrder, searchParams]);

  useEffect(() => {
    if (selectedOrder) {
      const items = Array.isArray(selectedOrder.items) && selectedOrder.items.length > 0
        ? selectedOrder.items
        : [{ item: selectedOrder.item || "Apparel Item", quantity: selectedOrder.totalQuantity || 100 }];

      const prevItemsStockData = selectedOrder.stockTaskData?.itemsStockData || [];
      const partialItemsList = selectedOrder.stockTaskData?.partialItemsStockData || [];

      const isPartial = selectedOrder.orderStage === "partial" || String(selectedOrder.currentStageId || selectedOrder.stageId || "").startsWith("PRT");
      const isComplete = selectedOrder.orderStage === "complete" || String(selectedOrder.currentStageId || selectedOrder.stageId || "").startsWith("CMP");
      const totalStockQty = selectedOrder.totalQuantity || items.reduce((s, it) => s + (Number(it.quantity) || 0), 0) || 100;
      const explicitBatch = Number(selectedOrder.stockTaskData?.batchQuantity) || Number(selectedOrder.customerApprovalData?.partialQuantity);
      const targetBatch = explicitBatch > 0
        ? explicitBatch
        : (isPartial
          ? Math.floor(totalStockQty / 2)
          : isComplete
          ? Math.max(0, totalStockQty - (Number(selectedOrder.customerApprovalData?.partialQuantity) || 0))
          : 5);

      const getPartialDeduction = (it, idx) => {
        const pItem = partialItemsList.find(
          (p, i) => (p.id && (p.id === it.id || p.id === it._id)) || i === idx
        ) || partialItemsList[idx] || (isComplete && !selectedOrder.stockTaskData?.verificationSubmitted ? prevItemsStockData[idx] : null);

        if (pItem && pItem.sampleDeduction !== undefined && pItem.sampleDeduction !== "") {
          return Number(pItem.sampleDeduction) || 0;
        }
        const partialQty = Number(selectedOrder.customerApprovalData?.partialQuantity) || 0;
        if (partialQty > 0) {
          return idx === 0 ? Math.min(Number(it.quantity) || 0, partialQty) : 0;
        }
        return 0;
      };

      const isNewBatchRun = (isPartial || isComplete) && (!selectedOrder.stockTaskData?.verificationSubmitted);

      let allocatedRunning = 0;
      const initializedItemsData = items.map((it, idx) => {
        const saved = prevItemsStockData[idx] || {};
        const isAvail = saved.isStockAvailable !== undefined ? saved.isStockAvailable : (selectedOrder.stockTaskData?.isStockAvailable !== false);
        const qty = Number(it.quantity) || 0;
        const partialDed = getPartialDeduction(it, idx);
        const remainingToComplete = Math.max(0, qty - partialDed);

        let sampleCount;
        if (isComplete) {
          if (isNewBatchRun) {
            sampleCount = remainingToComplete;
          } else if (saved.sampleDeduction !== undefined) {
            sampleCount = Number(saved.sampleDeduction) || 0;
          } else {
            sampleCount = remainingToComplete;
          }
        } else if (isPartial) {
          if (isNewBatchRun) {
            const neededRemaining = Math.max(0, targetBatch - allocatedRunning);
            sampleCount = Math.min(qty, neededRemaining);
            allocatedRunning += sampleCount;
          } else if (saved.sampleDeduction !== undefined) {
            sampleCount = Number(saved.sampleDeduction) || 0;
          } else {
            sampleCount = idx === 0 ? Math.min(qty, targetBatch) : 0;
          }
        } else {
          sampleCount = saved.sampleDeduction !== undefined ? Number(saved.sampleDeduction) : (idx === 0 ? 1 : 0);
        }

        const deficitCount = saved.notInStockCount !== undefined ? saved.notInStockCount : (selectedOrder.stockTaskData?.notInStockCount || "");
        const deficitNum = Number(deficitCount) || 0;

        let rem;
        let defaultDeprec;
        if (isComplete) {
          rem = Math.max(0, remainingToComplete - sampleCount);
          defaultDeprec = `${rem} pcs`;
        } else {
          rem = isAvail ? Math.max(0, qty - sampleCount) : Math.max(0, qty - deficitNum - sampleCount);
          defaultDeprec = saved.stockDepreciation;
          if (!defaultDeprec || /full\s*stock|deficit|giving|available/i.test(defaultDeprec) || isNewBatchRun) {
            defaultDeprec = `${rem} pcs`;
          }
        }

        return {
          id: it.id || it._id || idx,
          item: it.item || it.enterItem || it.itemType || "Apparel Item",
          printingType: it.printingType || "",
          sublimationOption: it.sublimationOption || it.sublimation || "",
          fabric: it.fabric || "-",
          quantity: it.quantity || 0,
          size: it.size || "M",
          color: it.color || "-",
          isStockAvailable: isAvail,
          notInStockCount: deficitCount,
          sampleDeduction: sampleCount,
          stockDepreciation: defaultDeprec,
          partialDeduction: partialDed,
          remainingToComplete: remainingToComplete,
        };
      });

      setItemsStockData(initializedItemsData);

      const coordRouteParam = searchParams.get("route");
      const isCoordStagingToPrint = isCoordinator && coordRouteParam === "staging-to-printing";

      if (isCoordStagingToPrint) {
        const stagingData = selectedOrder.stockHandoverData?.stagingToPrinting || {};
        const fallbackAttachments = isPartial
          ? (selectedOrder.stockTaskData?.partialReadyToPickAttachments || selectedOrder.stockTaskData?.readyToPickAttachments || [])
          : isComplete
          ? (selectedOrder.stockTaskData?.completeReadyToPickAttachments || selectedOrder.stockTaskData?.readyToPickAttachments || [])
          : (selectedOrder.stockTaskData?.readyToPickAttachments || []);
        setReadyToPickReceived(stagingData.receivedFromStaging === false ? "no" : "yes");
        setReadyToPickAttachments(
          Array.isArray(stagingData.attachments) && stagingData.attachments.length > 0
            ? stagingData.attachments
            : fallbackAttachments
        );
        setReadyToPickNotReceivedCount(stagingData.notReceivedCount || "");
        setStagingSampleCorrect(selectedOrder.stockTaskData?.stagingSampleCorrect === false ? "no" : "yes");
        setStagingNotReceivedCount(selectedOrder.stockTaskData?.stagingNotReceivedCount || "");
        setStockNote(stagingData.note || "");
      } else {
        // Ready to Pick state
        setReadyToPickReceived(selectedOrder.stockTaskData?.readyToPickReceived === false ? "no" : "yes");

        let initialReadyAttachments = [];
        if (isPartial) {
          const sampleNames = new Set([
            "bestseller-banne.png",
            "bestseller-banner.png",
            ...(selectedOrder.stockTaskData?.sampleReadyToPickAttachments || []).map(a => a?.name || a?.filename || String(a))
          ]);

          const rawPartial = Array.isArray(selectedOrder.stockTaskData?.partialReadyToPickAttachments)
            ? selectedOrder.stockTaskData.partialReadyToPickAttachments
            : [];

          // Exclude sample files so stock room manager gets a clean upload state for the partial order
          initialReadyAttachments = rawPartial.filter(a => {
            const name = (a?.name || a?.filename || String(a)).toLowerCase();
            return !sampleNames.has(name) && !name.includes("bestseller");
          });
        } else if (isComplete) {
          const prevNames = new Set([
            "bestseller-banne.png",
            "bestseller-banner.png",
            ...(selectedOrder.stockTaskData?.sampleReadyToPickAttachments || []).map(a => a?.name || a?.filename || String(a)),
            ...(selectedOrder.stockTaskData?.partialReadyToPickAttachments || []).map(a => a?.name || a?.filename || String(a))
          ]);

          const rawComplete = Array.isArray(selectedOrder.stockTaskData?.completeReadyToPickAttachments)
            ? selectedOrder.stockTaskData.completeReadyToPickAttachments
            : [];

          initialReadyAttachments = rawComplete.filter(a => {
            const name = (a?.name || a?.filename || String(a)).toLowerCase();
            return !prevNames.has(name) && !name.includes("bestseller");
          });
        } else {
          initialReadyAttachments = selectedOrder.stockTaskData?.readyToPickAttachments || [];
        }

        setReadyToPickAttachments(initialReadyAttachments);
        setReadyToPickNotReceivedCount(selectedOrder.stockTaskData?.readyToPickNotReceivedCount || "");

        // Staging Room state
        setStagingSampleCorrect(selectedOrder.stockTaskData?.stagingSampleCorrect === false ? "no" : "yes");
        setStagingNotReceivedCount(selectedOrder.stockTaskData?.stagingNotReceivedCount || "");

        // Reset stockNote
        setStockNote("");
      }
    }
  }, [selectedOrder, isCoordinator, searchParams]);

  const handleItemStockChange = (idx, field, value) => {
    setItemsStockData((prev) => {
      const copy = [...prev];
      const current = { ...copy[idx], [field]: value };

      if (field !== "stockDepreciation") {
        const qty = Number(current.quantity) || 0;
        const sample = Number(field === "sampleDeduction" ? value : current.sampleDeduction) || 0;
        const isAvail = field === "isStockAvailable" ? (value === true || value === "yes") : (current.isStockAvailable !== false);
        const deficit = field === "notInStockCount" ? value : current.notInStockCount;
        const deficitNum = Number(deficit) || 0;

        current.isStockAvailable = isAvail;
        if (isAvail) {
          current.notInStockCount = "";
          const rem = Math.max(0, qty - sample);
          current.stockDepreciation = `${rem} pcs`;
        } else {
          current.notInStockCount = deficit;
          const rem = Math.max(0, qty - deficitNum - sample);
          current.stockDepreciation = `${rem} pcs`;
        }
      }

      copy[idx] = current;
      return copy;
    });
  };

  const handleMultiFileUpload = (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    files.forEach((file) => {
      // Compress image files to avoid exceeding MongoDB 16MB document limit
      if (file.type && file.type.startsWith("image/")) {
        const reader = new FileReader();
        reader.onload = (evt) => {
          const img = new Image();
          img.onload = () => {
            const maxDim = 1400;
            let { width, height } = img;
            if (width > maxDim || height > maxDim) {
              if (width > height) {
                height = Math.round((height * maxDim) / width);
                width = maxDim;
              } else {
                width = Math.round((width * maxDim) / height);
                height = maxDim;
              }
            }
            const canvas = document.createElement("canvas");
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext("2d");
            ctx.drawImage(img, 0, 0, width, height);

            const compressedUrl = canvas.toDataURL("image/jpeg", 0.82);
            const approxKb = Math.round((compressedUrl.length * 3) / 4 / 1024);

            setReadyToPickAttachments((prev) => [
              ...prev,
              {
                name: file.name.replace(/\.[^/.]+$/, "") + ".jpg",
                url: compressedUrl,
                size: (approxKb > 0 ? approxKb : (file.size / 1024).toFixed(1)) + " KB",
                type: "image/jpeg",
              },
            ]);
          };
          img.onerror = () => {
            setReadyToPickAttachments((prev) => [
              ...prev,
              {
                name: file.name,
                url: evt.target.result,
                size: (file.size / 1024).toFixed(1) + " KB",
                type: file.type,
              },
            ]);
          };
          img.src = evt.target.result;
        };
        reader.readAsDataURL(file);
      } else {
        const reader = new FileReader();
        reader.onload = () => {
          setReadyToPickAttachments((prev) => [
            ...prev,
            {
              name: file.name,
              url: reader.result,
              size: (file.size / 1024).toFixed(1) + " KB",
              type: file.type,
            },
          ]);
        };
        reader.readAsDataURL(file);
      }
    });
  };

  const handleRemoveReadyToPickAttachment = (idxToRemove) => {
    setReadyToPickAttachments((prev) => prev.filter((_, idx) => idx !== idxToRemove));
  };

  
  const applyInitialReserveSelection = (stockList, item) => {
    const refItem = item || (selectedOrder?.items?.length > 0 ? selectedOrder.items[0] : null);
    const itSz = String(refItem?.size || "M").toUpperCase();
    const chosenSize = SIZES.includes(itSz) ? itSz : "M";
    setSelectedReserveSize(chosenSize);

    if (!stockList || stockList.length === 0) {
      setSelectedReserveProduct("");
      setSelectedReserveStockId("");
      setReserveQty(0);
      return;
    }

    const itName = String(refItem?.item || refItem?.enterItem || refItem?.itemType || "").trim().toLowerCase();
    const itCol = String(refItem?.color || "").trim().toLowerCase();
    const itFabric = String(refItem?.fabric || "").trim().toLowerCase();
    const itQty = Number(refItem?.quantity) || 1;

    if (!itName) {
      setSelectedReserveProduct("");
      setSelectedReserveStockId("");
      setReserveQty(1);
      return;
    }

    // Match product category: exact match first, then closest substring match
    const uniqueProducts = Array.from(
      new Set(stockList.map((s) => String(s.product || "").trim().toLowerCase()).filter(Boolean))
    );
    let matchedProductKey = uniqueProducts.find((p) => p === itName) || "";
    if (!matchedProductKey) {
      const partial = uniqueProducts
        .filter((p) => p.includes(itName) || itName.includes(p))
        .sort((a, b) => Math.abs(a.length - itName.length) - Math.abs(b.length - itName.length));
      matchedProductKey = partial[0] || "";
    }

    if (!matchedProductKey) {
      setSelectedReserveProduct("");
      setSelectedReserveStockId("");
      setReserveQty(1);
      return;
    }

    setSelectedReserveProduct(matchedProductKey);

    const productVariants = stockList.filter(
      (s) => String(s.product || "").trim().toLowerCase() === matchedProductKey
    );

    // Score variants by colour, fabric/cut, and live availability in chosenSize
    let bestVariant = productVariants[0];
    let bestScore = -1;
    productVariants.forEach((s) => {
      const sCol = String(s.colour || "").trim().toLowerCase();
      const sCut = String(s.cut || "").trim().toLowerCase();
      const sizeAvail = getStockSizeAvailable(s, chosenSize);
      const totalAvail = getStockTotalAvailable(s);

      let score = 0;
      if (itCol) {
        if (sCol === itCol) score += 12;
        else if (sCol.includes(itCol) || itCol.includes(sCol)) score += 6;
      }
      if (itFabric) {
        if (sCut === itFabric) score += 8;
        else if (sCut.includes(itFabric) || itFabric.includes(sCut)) score += 4;
      }
      if (sizeAvail > 0) score += 3;
      if (totalAvail > 0) score += 1;

      if (score > bestScore) {
        bestScore = score;
        bestVariant = s;
      }
    });

    if (bestVariant) {
      setSelectedReserveStockId(bestVariant._id);
      const avail = getStockSizeAvailable(bestVariant, chosenSize);
      setReserveQty(avail > 0 ? (item ? Math.min(itQty, avail) : 1) : 0);
    } else {
      setSelectedReserveStockId("");
      setReserveQty(0);
    }
  };

  const handleOpenReserveModal = async (item = null, rowIdx = 0) => {
    if (!selectedOrder) return;
    reserveUserTouchedRef.current = false;
    setReserveError("");
    const enrichedItem = item
      ? {
          ...item,
          orderItemKey: getOrderItemRowKey(item, rowIdx),
          orderItemLabel: [
            item.item || item.enterItem || item.itemType || "Apparel",
            item.fabric && item.fabric !== "-" ? item.fabric : "",
            item.color && item.color !== "-" ? item.color : "",
            item.size ? `Size ${item.size}` : "",
          ]
            .filter(Boolean)
            .join(" • "),
          rowIndex: rowIdx,
        }
      : null;
    setClickedReserveItem(enrichedItem);
    setReserveProductSearch("");
    setReserveVariantSearch("");
    setOpenReserveDropdown(null);
    setShowReserveModal(true);

    if (stocks.length > 0) {
      applyInitialReserveSelection(stocks, enrichedItem);
    } else {
      setSelectedReserveProduct("");
      setSelectedReserveStockId("");
      setReserveQty(1);
    }

    const freshStocks = await fetchWarehouseStocks();
    if (!reserveUserTouchedRef.current && freshStocks.length > 0) {
      applyInitialReserveSelection(freshStocks, enrichedItem);
    }
  };

  const handleSelectReserveProduct = (productKey) => {
    reserveUserTouchedRef.current = true;
    setReserveError("");
    setSelectedReserveProduct(productKey);
    setReserveProductSearch("");
    setReserveVariantSearch("");
    setOpenReserveDropdown(null);

    const grp = reserveProductGroups.find((g) => g.key === productKey);
    const variants = grp?.items || [];
    if (variants.length === 0) {
      setSelectedReserveStockId("");
      setReserveQty(0);
      return;
    }

    const itCol = String(clickedReserveItem?.color || "").trim().toLowerCase();
    const itFabric = String(clickedReserveItem?.fabric || "").trim().toLowerCase();
    const reqQty = Number(clickedReserveItem?.quantity) || 1;

    const best =
      variants.find((s) => {
        const sCol = String(s.colour || "").trim().toLowerCase();
        const colMatch = itCol && (sCol === itCol || sCol.includes(itCol) || itCol.includes(sCol));
        return colMatch && getStockSizeAvailable(s, selectedReserveSize) > 0;
      }) ||
      variants.find((s) => {
        const sCut = String(s.cut || "").trim().toLowerCase();
        const fabMatch = itFabric && (sCut.includes(itFabric) || itFabric.includes(sCut));
        return fabMatch && getStockSizeAvailable(s, selectedReserveSize) > 0;
      }) ||
      variants.find((s) => getStockSizeAvailable(s, selectedReserveSize) > 0) ||
      variants.find((s) => getStockTotalAvailable(s) > 0) ||
      variants[0];

    setSelectedReserveStockId(best._id);
    const avail = getStockSizeAvailable(best, selectedReserveSize);
    if (avail > 0) {
      setReserveQty(clickedReserveItem?.quantity ? Math.min(reqQty, avail) : 1);
    } else {
      setReserveQty(0);
    }
  };

  const handleSelectReserveVariant = (stock) => {
    reserveUserTouchedRef.current = true;
    setReserveError("");
    setSelectedReserveStockId(stock._id);
    setOpenReserveDropdown(null);
    const avail = getStockSizeAvailable(stock, selectedReserveSize);
    if (avail <= 0) {
      setReserveQty(0);
    } else {
      const reqQty = Number(clickedReserveItem?.quantity) || 1;
      setReserveQty((prev) => {
        const current = Number(prev) || 0;
        if (current <= 0) return Math.min(reqQty, avail);
        return Math.min(current, avail);
      });
    }
  };

  const handleSelectReserveSize = (sz) => {
    reserveUserTouchedRef.current = true;
    setReserveError("");
    setSelectedReserveSize(sz);
    const avail = getAvailableStock(selectedReserveStockId, sz);
    if (avail <= 0) {
      setReserveQty(0);
    } else {
      const reqQty = Number(clickedReserveItem?.quantity) || 1;
      setReserveQty((prev) => {
        const current = Number(prev) || 0;
        if (current <= 0) return Math.min(reqQty, avail);
        return Math.min(current, avail);
      });
    }
  };

  const handleCreateReservation = async (e) => {
    e.preventDefault();
    if (isSubmittingReserve) return;
    if (activeReserveItemReservation) {
      const msg = `This item already has an active reservation of ${activeReserveItemReservation.quantity} pcs. Release it first before creating a new reservation.`;
      setReserveError(msg);
      showToast(msg, "error");
      return;
    }
    if (!selectedOrder || !selectedReserveStockId) {
      setReserveError("Please select a product variant to reserve.");
      return;
    }
    const ordId = selectedOrder.orderId || selectedOrder.taskId || selectedOrder._id;
    if (!ordId) {
      const msg = "Selected order has no Order ID or Task ID.";
      setReserveError(msg);
      showToast(msg, "error");
      return;
    }
    const qty = Number(reserveQty);
    if (!Number.isInteger(qty) || qty <= 0) {
      const msg = "Reservation quantity must be a whole number of at least 1 pc.";
      setReserveError(msg);
      showToast(msg, "error");
      return;
    }
    const avail = getAvailableStock(selectedReserveStockId, selectedReserveSize);
    if (qty > avail) {
      const msg = `Only ${avail} pcs available for size ${selectedReserveSize}.`;
      setReserveError(msg);
      showToast(msg, "error");
      return;
    }

    try {
      setReserveError("");
      setIsSubmittingReserve(true);
      const res = await api.post("/api/stock-room/reserve", {
        stockId: selectedReserveStockId,
        orderId: ordId,
        orderItemKey: clickedReserveItem?.orderItemKey || "",
        orderItemLabel: clickedReserveItem?.orderItemLabel || "",
        clientName: selectedOrder.clientName || selectedOrder.companyName || "",
        size: selectedReserveSize,
        quantity: qty,
        notes: reserveNotes.trim(),
        loggedBy: `${currentUser?.name || "Elena Rostova"} (${currentUser?.role || "Stock Room Manager"})`,
      });

      if (res.data?.success) {
        if (res.data.data?._id) {
          setStocks((prev) =>
            prev.map((s) => (s._id === res.data.data._id ? res.data.data : s))
          );
        }
        showToast(`Reserved ${qty} pcs for Order #${ordId} successfully!`, "success");
        setShowReserveModal(false);
        setReserveNotes("");
        setReserveError("");
        setReserveQty(1);
        await Promise.all([fetchOrderReservations(ordId), fetchWarehouseStocks()]);
      } else {
        const msg = res.data?.message || "Failed to create reservation.";
        setReserveError(msg);
        showToast(msg, "error");
      }
    } catch (err) {
      console.error("Error creating reservation:", err);
      const msg = err.response?.data?.message || "Failed to create reservation.";
      setReserveError(msg);
      showToast(msg, "error");
    } finally {
      setIsSubmittingReserve(false);
    }
  };

  const handleOpenReleaseModal = (reservation) => {
    setReleaseModal({
      isOpen: true,
      stockId: reservation.stockId,
      reservationId: reservation.reservationId || reservation._id,
      product: reservation.product,
      colour: reservation.colour,
      size: reservation.size,
      quantity: reservation.quantity,
      orderId: reservation.orderId || selectedOrder?.orderId || selectedOrder?.taskId || "",
      notes: "",
      error: "",
      isSubmitting: false,
    });
  };

  const handleConfirmReleaseReservation = async (e) => {
    e.preventDefault();
    if (releaseModal.isSubmitting) return;
    if (!releaseModal.notes || !releaseModal.notes.trim()) {
      const msg = "Release notes / reason is mandatory (*).";
      setReleaseModal((prev) => ({ ...prev, error: msg }));
      showToast(msg, "error");
      return;
    }

    try {
      setReleaseModal((prev) => ({ ...prev, error: "", isSubmitting: true }));
      const res = await api.post("/api/stock-room/release-reservation", {
        stockId: releaseModal.stockId,
        reservationId: releaseModal.reservationId,
        notes: releaseModal.notes.trim(),
        loggedBy: `${currentUser?.name || "Elena Rostova"} (${currentUser?.role || "Stock Room Manager"})`,
      });

      if (res.data?.success) {
        if (res.data.data?._id) {
          setStocks((prev) =>
            prev.map((s) => (s._id === res.data.data._id ? res.data.data : s))
          );
        }
        showToast(`Released ${releaseModal.quantity} pcs back to warehouse stock.`, "success");
        setReleaseModal({
          isOpen: false,
          stockId: "",
          reservationId: "",
          product: "",
          colour: "",
          size: "",
          quantity: 0,
          orderId: "",
          notes: "",
          error: "",
          isSubmitting: false,
        });
        const ordId = selectedOrder?.orderId || selectedOrder?.taskId || selectedOrder?._id;
        await Promise.all([fetchOrderReservations(ordId), fetchWarehouseStocks()]);
      } else {
        const msg = res.data?.message || "Failed to release reservation.";
        setReleaseModal((prev) => ({ ...prev, error: msg, isSubmitting: false }));
        showToast(msg, "error");
      }
    } catch (err) {
      console.error("Error releasing reservation:", err);
      const msg = err.response?.data?.message || "Failed to release reservation.";
      setReleaseModal((prev) => ({ ...prev, error: msg, isSubmitting: false }));
      showToast(msg, "error");
    }
  };

  const handleExecutePageAction = async (actionType) => {
    if (!selectedOrder) return;
    const orderId = selectedOrder._id || selectedOrder.id;

    if (roleView === "production" || currentTaskTab === "logo-printing" || currentTaskTab === "logo-cutting" || currentTaskTab === "production-staging-room") {
      if (currentTaskTab === "all") {
        alert("Cannot submit or refer back from ALL view. Please select Logo Printing, Logo Cutting, or Staging Room.");
        return;
      }

      const activeProdStage = currentTaskTab === "logo-printing"
        ? "logo_printing"
        : currentTaskTab === "logo-cutting"
        ? "logo_cutting"
        : "staging_room";

      const isPartialStage = selectedOrder?.orderStage === "partial" || String(selectedOrder?.currentStageId || selectedOrder?.stageId || "").startsWith("PRT");
      const isCompleteStage = selectedOrder?.orderStage === "complete" || String(selectedOrder?.currentStageId || selectedOrder?.stageId || "").startsWith("CMP");
      const totalStockQty = selectedOrder?.totalQuantity || selectedOrder?.items?.reduce((s, it) => s + (Number(it.quantity) || 0), 0) || 0;
      const partialBatchQty = Number(selectedOrder?.customerApprovalData?.partialQuantity) || Math.floor(totalStockQty / 2);
      const remainingCompleteQty = Math.max(0, totalStockQty - partialBatchQty);

      const targetBatchLimit = isCompleteStage
        ? (Number(selectedOrder?.productionTaskData?.batchQuantity) || remainingCompleteQty || totalStockQty)
        : isPartialStage
        ? totalStockQty
        : (Number(selectedOrder?.productionTaskData?.batchQuantity) || totalStockQty);

      if (actionType === "submit" && activeProdStage === "logo_printing") {
        if (prodForm.logosPrinted === "" || prodForm.logosGivenForCutting === "") {
          alert("Please fill in Printed (pcs) and For Cutting (pcs) before submitting.");
          return;
        }
        if (Number(prodForm.logosPrinted) > targetBatchLimit) {
          alert(`Printed logos (${prodForm.logosPrinted} pcs) cannot exceed the needed limit of ${targetBatchLimit} pcs.`);
          return;
        }
        if (Number(prodForm.logosGivenForCutting) > targetBatchLimit) {
          alert(`Logos for cutting (${prodForm.logosGivenForCutting} pcs) cannot exceed the needed limit of ${targetBatchLimit} pcs.`);
          return;
        }
        if (Number(prodForm.logosGivenForCutting) > Number(prodForm.logosPrinted)) {
          alert(`Logos for cutting (${prodForm.logosGivenForCutting} pcs) cannot exceed printed logos (${prodForm.logosPrinted} pcs).`);
          return;
        }
      }

      if (actionType === "submit" && activeProdStage === "logo_cutting") {
        if (prodForm.receivedNoOfLogos === "no") {
          alert("Logos marked as not received. Please refer back to Logo Printing.");
          return;
        }
        if (prodForm.logosReceivedForCutting !== "" && Number(prodForm.logosReceivedForCutting) > targetBatchLimit) {
          alert(`Logos received for cutting (${prodForm.logosReceivedForCutting} pcs) cannot exceed the limit of ${targetBatchLimit} pcs.`);
          return;
        }
        if (prodForm.sampleLogosCount !== "" && Number(prodForm.sampleLogosCount) > targetBatchLimit) {
          alert(`Logos cut for batch (${prodForm.sampleLogosCount} pcs) cannot exceed the limit of ${targetBatchLimit} pcs.`);
          return;
        }
      }

      if (actionType === "submit" && activeProdStage === "staging_room") {
        if (prodStagingLogosCorrect === "no") {
          alert("Logos are marked as not received/incorrect. Please refer back to Logo Cutting.");
          return;
        }
      }

      if (actionType === "refer_back" && !prodForm.note.trim()) {
        alert(
          activeProdStage === "logo_printing"
            ? "Please provide production remarks/feedback explaining why this order is being referred back to Sales."
            : activeProdStage === "logo_cutting"
            ? "Please provide production remarks/feedback explaining why this order is being referred back to Logo Printing."
            : "Please provide production remarks/feedback explaining why this order is being referred back to Logo Cutting."
        );
        return;
      }

      setSubmittingAction(true);
      try {
        const activeBatchKey = getBatchKey(selectedOrder);
        const prodAttachmentKey =
          activeProdStage === "logo_printing"
            ? "logoPrinting"
            : activeProdStage === "logo_cutting"
            ? "logoCutting"
            : "stagingRoom";
        const prodAttachmentFiles =
          activeProdStage === "logo_printing"
            ? prodLogoPrintingAttachments
            : activeProdStage === "logo_cutting"
            ? prodLogoCuttingAttachments
            : prodStagingRoomAttachments;
        const payload = {
          action: actionType,
          stage: activeProdStage,
          comment: prodForm.note.trim(),
          author: currentUser?.name || "Marcus Vance",
          assignedTo: prodForm.assignedTo || selectedOrder?.assignedTo || "",
          productionTaskData: {
            printingSubmitted: activeProdStage === "logo_printing" ? (actionType === "submit") : true,
            cuttingSubmitted:
              activeProdStage === "logo_cutting"
                ? (actionType === "submit")
                : activeProdStage === "staging_room"
                ? (actionType === "refer_back" ? false : true)
                : false,
            stagingSubmitted: activeProdStage === "staging_room" ? (actionType === "submit") : false,
            stagingLogosCorrect: prodStagingLogosCorrect !== "no",
            stagingNotReceivedCount: prodStagingLogosCorrect === "no" ? (Number(prodStagingNotReceivedCount) || 0) : 0,
            receivedNoOfLogos: prodForm.receivedNoOfLogos !== "no",
            logosPrinted: prodForm.logosPrinted !== "" ? Number(prodForm.logosPrinted) : "",
            logosGivenForCutting: prodForm.logosGivenForCutting !== "" ? Number(prodForm.logosGivenForCutting) : "",
            logosCutGiven: prodForm.logosGivenForCutting !== "" ? Number(prodForm.logosGivenForCutting) : "",
            logosReceivedForCutting: Number(prodForm.logosReceivedForCutting) || Number(prodForm.logosGivenForCutting) || 0,
            logosForPrinting: Number(prodForm.logosForPrinting) || 0,
            sampleLogosCount: Number(prodForm.sampleLogosCount) || 0,
            note: prodForm.note.trim(),
            assignedTo: prodForm.assignedTo || selectedOrder?.assignedTo || "",
            ...buildStageAttachmentPatch(
              selectedOrder?.productionTaskData,
              activeBatchKey,
              prodAttachmentKey,
              prodAttachmentFiles
            ),
          }
        };

        const res = await api.patch(`/api/leads/${orderId}/production-task`, payload);
        if (res.data?.success) {
          if (actionType === "save") {
            showToast(`Order #${selectedOrder.orderId || "Order"} production task saved successfully!`);
            if (res.data.data) {
              setSelectedOrder(res.data.data);
            }
            fetchOrders();
            return;
          }
          showToast(
            actionType === "submit"
              ? (activeProdStage === "logo_printing"
                  ? `Order #${selectedOrder.orderId || "Order"} submitted to Logo Cutting!`
                  : activeProdStage === "logo_cutting"
                  ? `Order #${selectedOrder.orderId || "Order"} submitted to Staging Room!`
                  : `Order #${selectedOrder.orderId || "Order"} staging room cleared & approved! Sent to Floor Coordinator.`)
              : (activeProdStage === "staging_room"
                  ? `Order #${selectedOrder.orderId || "Order"} referred back to Logo Cutting.`
                  : activeProdStage === "logo_cutting"
                  ? `Order #${selectedOrder.orderId || "Order"} referred back to Logo Printing.`
                  : `Order #${selectedOrder.orderId || "Order"} referred back to Sales.`)
          );
          setSelectedOrder(null);
          setManagerComment("");
          setSearchParams({});
          navigate(
            activeProdStage === "logo_printing" && actionType === "submit"
              ? "/tasks/logo-cutting"
              : activeProdStage === "logo_cutting" && actionType === "submit"
              ? "/tasks/production-staging-room"
              : activeProdStage === "staging_room" && actionType === "refer_back"
              ? "/tasks/logo-cutting"
              : activeProdStage === "logo_cutting" && actionType === "refer_back"
              ? "/tasks/logo-printing"
              : activeProdStage === "logo_printing"
              ? "/tasks/logo-printing"
              : activeProdStage === "logo_cutting"
              ? "/tasks/logo-cutting"
              : "/tasks/production-staging-room"
          );
          fetchOrders();
        }
      } catch (err) {
        console.error("Error executing production action:", err);
        showToast(err.response?.data?.message || "Failed to update production task", "error");
      } finally {
        setSubmittingAction(false);
      }
      return;
    }

    // For Coordinator Sample Handovers (From Verification to Staging Room / From Staging Room to Printing):
    if (isCoordinator) {
      const resolvedCoordRoute = searchParams.get("route") || coordHandoverInfo.route || "verification-to-staging";
      if (actionType === "submit" && readyToPickReceived === "no") {
        alert(
          resolvedCoordRoute === "staging-to-printing"
            ? "Sample is marked as not received from Staging Room. Please refer back to Staging Room or mark sample as received before delivering to Printing."
            : "Sample is marked as not received. Please refer back to Verification or mark sample as received before submitting to Staging Room."
        );
        return;
      }
      if (actionType === "refer_back" && !stockNote.trim()) {
        alert(
          resolvedCoordRoute === "staging-to-printing"
            ? "Please provide correction notes explaining why this order is being referred back to Stock Staging Room."
            : "Please provide correction notes explaining why this order is being referred back to Stock Verification."
        );
        return;
      }

      setSubmittingAction(true);
      try {
        const activeBatchKey = getBatchKey(selectedOrder);
        const handoverData =
          resolvedCoordRoute === "staging-to-printing"
            ? {
                receivedFromStaging: readyToPickReceived === "yes",
                attachments: coordStagingToPrintingAttachments,
                notReceivedCount: readyToPickReceived === "no" ? (Number(readyToPickNotReceivedCount) || 0) : 0,
                note: stockNote.trim(),
                assignedTo: stockAssignedTo || selectedOrder?.assignedTo || "",
                ...buildStageAttachmentPatch(
                  selectedOrder?.stockHandoverData,
                  activeBatchKey,
                  "stagingToPrinting",
                  coordStagingToPrintingAttachments
                ),
              }
            : {
                readyToPickReceived: readyToPickReceived === "yes",
                readyToPickAttachments: coordVerificationToStagingAttachments,
                readyToPickNotReceivedCount: readyToPickReceived === "no" ? (Number(readyToPickNotReceivedCount) || 0) : 0,
                note: stockNote.trim(),
                assignedTo: stockAssignedTo || selectedOrder?.assignedTo || "",
                ...buildStageAttachmentPatch(
                  selectedOrder?.stockHandoverData,
                  activeBatchKey,
                  "verificationToStaging",
                  coordVerificationToStagingAttachments
                ),
              };

        const res = await api.patch(`/api/leads/${orderId}/coordinator-handover`, {
          route: resolvedCoordRoute,
          action: actionType,
          comment: stockNote.trim(),
          author: currentUser?.name || "Alex Rivera (Coordinator)",
          assignedTo: stockAssignedTo || selectedOrder?.assignedTo || "",
          handoverData,
        });

        if (res.data?.success) {
          if (res.data.data) {
            setOrders((prev) => prev.map((o) => (o._id === res.data.data._id ? res.data.data : o)));
          }
          if (actionType === "save") {
            showToast(`Order #${selectedOrder.orderId || "Order"} handover draft saved!`);
            if (res.data.data) setSelectedOrder(res.data.data);
            fetchOrders();
            return;
          }

          if (resolvedCoordRoute === "staging-to-printing") {
            const normCoordStage = (selectedOrder.orderStage || "sample").toLowerCase().trim();
            const stageTitle = normCoordStage === "partial" ? "Partial" : normCoordStage === "complete" ? "Complete" : "Sample";
            const isEmbSelected = isOrderEmbroidery(selectedOrder);
            showToast(
              actionType === "submit"
                ? (res.data.movedToPendingDispatch || isEmbSelected
                  ? `Order #${selectedOrder.orderId || "Order"} delivered to Pending Dispatch! Moved to Embroidery → Pending Dispatch.`
                  : res.data.movedToPrinting
                  ? (normCoordStage === "complete"
                    ? `Order #${selectedOrder.orderId || "Order"} delivered to Printing! Moved directly to Complete → Printing.`
                    : `Order #${selectedOrder.orderId || "Order"} delivered to Printing! Both Stock & Production handovers complete — moved to ${stageTitle} → Printing.`)
                  : `Order #${selectedOrder.orderId || "Order"} delivered from Staging Room! Waiting for Logo Cutting handover to enter ${stageTitle} → Printing.`)
                : `Order #${selectedOrder.orderId || "Order"} referred back to Stock Staging Room.`
            );
          } else {
            showToast(
              actionType === "submit"
                ? `Order #${selectedOrder.orderId || "Order"} handed over to Stock Staging Room!`
                : `Order #${selectedOrder.orderId || "Order"} referred back to Stock Verification.`
            );
          }

          setSelectedOrder(null);
          const fromParam = searchParams.get("from");
          if (fromParam) {
            navigate(fromParam);
          } else {
            const nextParams = new URLSearchParams(searchParams);
            nextParams.delete("id");
            setSearchParams(nextParams);
          }
          fetchOrders();
        }
      } catch (err) {
        console.error("Error executing coordinator handover:", err);
        showToast(err.response?.data?.message || "Failed to update coordinator handover", "error");
      } finally {
        setSubmittingAction(false);
      }
      return;
    }

    // For stock room:
    if (roleView === "stock" || isStockProfile) {
      if (currentTaskTab === "all") {
        alert("Cannot submit or refer back from ALL view. Please select the specific stage (Verification, From Stock, or Staging Room).");
        return;
      }

      const activeStage =
        currentTaskTab === "verification" || currentTaskTab === "embroidery-verification"
          ? "verification"
          : currentTaskTab === "ready-to-pick" || currentTaskTab === "embroidery-ready-to-pick"
          ? "ready_to_pick"
          : "staging_room";

      setSubmittingAction(true);
      try {
        let payload;

        if (activeStage === "verification") {
          if (actionType === "refer_back" && !stockNote.trim()) {
            alert("Please provide correction notes explaining why this order is being referred back to Sales.");
            setSubmittingAction(false);
            return;
          }

          const totalQty = itemsStockData.reduce((s, it) => s + (Number(it.quantity) || 0), 0);
          const totalDeficit = itemsStockData.reduce((s, it) => s + (it.isStockAvailable === false ? (Number(it.notInStockCount) || 0) : 0), 0);
          const totalSample = itemsStockData.reduce((s, it) => s + (Number(it.sampleDeduction) || 0), 0);
          const allAvailable = itemsStockData.every(it => it.isStockAvailable !== false);
          const totalRem = Math.max(0, totalQty - totalDeficit - totalSample);
          const overallDeprec = `${totalRem} pcs`;

          const normOrderStage = (selectedOrder?.orderStage || "").toLowerCase().trim();
          const currStageIdStr = String(selectedOrder?.currentStageId || selectedOrder?.stageId || "");
          const isPartialOrder = normOrderStage === "partial" || currStageIdStr.startsWith("PRT");
          const isCompleteOrder = normOrderStage === "complete" || currStageIdStr.startsWith("CMP");
          if (actionType === "submit" && (isPartialOrder || isCompleteOrder)) {
            const partialQty = Number(selectedOrder?.customerApprovalData?.partialQuantity) || Math.floor(totalQty / 2);
            const batchTargetLimit = isCompleteOrder
              ? (Number(selectedOrder?.stockTaskData?.batchQuantity) || Math.max(0, totalQty - partialQty) || totalQty)
              : (Number(selectedOrder?.stockTaskData?.batchQuantity) || partialQty);
            const batchLabel = isCompleteOrder ? "Complete" : "Partial";
            if (totalSample > batchTargetLimit) {
              alert(`Total allocated for ${batchLabel} (${totalSample} pcs) cannot exceed the ${batchLabel} batch limit of ${batchTargetLimit} pcs.`);
              setSubmittingAction(false);
              return;
            }
            if (totalSample !== batchTargetLimit) {
              alert(`Please allocate exactly ${batchTargetLimit} pcs across the items for this ${batchLabel} batch (currently ${totalSample} pcs allocated).`);
              setSubmittingAction(false);
              return;
            }
          }

          const activeBatchKey = getBatchKey(selectedOrder);
          payload = {
            action: actionType,
            stage: "verification",
            comment: stockNote.trim(),
            author: currentUser?.name || "Elena Rostova",
            assignedTo: stockAssignedTo || selectedOrder?.assignedTo || "",
            stockTaskData: {
              itemsStockData,
              isStockAvailable: allAvailable,
              sampleDeduction: totalSample,
              stockDepreciation: overallDeprec,
              verificationSubmitted: actionType === "submit",
              verifiedAt: new Date(),
              assignedTo: stockAssignedTo || selectedOrder?.assignedTo || "",
              ...buildStageAttachmentPatch(
                selectedOrder?.stockTaskData,
                activeBatchKey,
                "verification",
                stockVerificationAttachments
              ),
            }
          };
        } else if (activeStage === "ready_to_pick") {
          if (actionType === "submit" && readyToPickReceived === "no") {
            alert("Sample is marked as not received. Please refer back to Verification or mark sample as received before submitting to Staging Room.");
            setSubmittingAction(false);
            return;
          }
          if (actionType === "refer_back" && !stockNote.trim()) {
            alert("Please provide correction notes explaining why this order is being referred back to Verification.");
            setSubmittingAction(false);
            return;
          }

          const isPartial = selectedOrder?.orderStage === "partial" || String(selectedOrder?.currentStageId || selectedOrder?.stageId || "").startsWith("PRT");
          const isComplete = selectedOrder?.orderStage === "complete" || String(selectedOrder?.currentStageId || selectedOrder?.stageId || "").startsWith("CMP");
          const activeBatchKey = getBatchKey(selectedOrder);
          payload = {
            action: actionType,
            stage: "ready_to_pick",
            comment: stockNote.trim(),
            author: currentUser?.name || "Elena Rostova",
            assignedTo: stockAssignedTo || selectedOrder?.assignedTo || "",
            stockTaskData: {
              readyToPickReceived: readyToPickReceived === "yes",
              readyToPickAttachments: coordVerificationToStagingAttachments,
              ...(isPartial ? { partialReadyToPickAttachments: coordVerificationToStagingAttachments } : {}),
              ...(isComplete ? { completeReadyToPickAttachments: coordVerificationToStagingAttachments } : {}),
              readyToPickNotReceivedCount: readyToPickReceived === "no" ? (Number(readyToPickNotReceivedCount) || 0) : 0,
              readyToPickSubmitted: actionType === "submit",
              readyToPickAt: new Date(),
              assignedTo: stockAssignedTo || selectedOrder?.assignedTo || "",
              ...buildStageAttachmentPatch(
                selectedOrder?.stockTaskData,
                activeBatchKey,
                "verificationToStaging",
                coordVerificationToStagingAttachments
              ),
            }
          };
        } else if (activeStage === "staging_room") {
          if (actionType === "submit" && stagingSampleCorrect === "no") {
            alert("Sample count is marked as incorrect. Please refer back to From Stock or verify sample count before submitting clearance.");
            setSubmittingAction(false);
            return;
          }
          if (actionType === "refer_back" && !stockNote.trim()) {
            alert("Please provide correction notes explaining why this order is being referred back to From Stock.");
            setSubmittingAction(false);
            return;
          }

          const activeBatchKey = getBatchKey(selectedOrder);
          payload = {
            action: actionType,
            stage: "staging_room",
            comment: stockNote.trim(),
            author: currentUser?.name || "Elena Rostova",
            assignedTo: stockAssignedTo || selectedOrder?.assignedTo || "",
            stockTaskData: {
              stagingSampleCorrect: stagingSampleCorrect === "yes",
              stagingNotReceivedCount: stagingSampleCorrect === "no" ? (Number(stagingNotReceivedCount) || 0) : 0,
              stagingSubmitted: actionType === "submit",
              stagingApprovedAt: new Date(),
              assignedTo: stockAssignedTo || selectedOrder?.assignedTo || "",
              ...buildStageAttachmentPatch(
                selectedOrder?.stockTaskData,
                activeBatchKey,
                "stagingRoom",
                stockStagingRoomAttachments
              ),
            }
          };
        }

        const res = await api.patch(`/api/leads/${orderId}/stock-task`, payload);
        if (res.data?.success) {
          if (res.data.data) {
            setOrders((prev) => prev.map((o) => (o._id === res.data.data._id ? res.data.data : o)));
          }
          if (actionType === "save") {
            showToast(`Order #${selectedOrder.orderId || "Order"} stock task saved successfully!`);
            if (res.data.data) {
              setSelectedOrder(res.data.data);
            }
            fetchOrders();
            return;
          }
          const isEmb = isOrderEmbroidery(selectedOrder) || currentTaskTab.startsWith("embroidery-");
          if (activeStage === "verification") {
            showToast(
              actionType === "submit"
                ? `Order #${selectedOrder.orderId || "Order"} verified and moved to From Stock!`
                : `Order #${selectedOrder.orderId || "Order"} referred back to Sales.`
            );
            setSelectedOrder(null);
            setSearchParams({});
            navigate(
              actionType === "submit"
                ? (isEmb ? "/tasks/embroidery-ready-to-pick" : "/tasks/ready-to-pick")
                : (isEmb ? "/tasks/embroidery-verification" : "/tasks/verification")
            );
            fetchOrders();
          } else if (activeStage === "ready_to_pick" || isCoordinator) {
            showToast(
              actionType === "submit"
                ? "Submitted"
                : `Order #${selectedOrder.orderId || "Order"} referred back.`
            );
            setSelectedOrder(null);
            const fromParam = searchParams.get("from");
            if (fromParam) {
              navigate(fromParam);
            } else {
              setSearchParams({});
              if (actionType !== "submit") {
                navigate(isEmb ? "/tasks/embroidery-verification" : "/tasks/verification");
              } else {
                navigate(isEmb ? "/tasks/embroidery-ready-to-pick" : "/tasks/ready-to-pick");
              }
            }
            fetchOrders();
          } else {
            showToast(
              actionType === "submit"
                ? "Submitted"
                : `Order #${selectedOrder.orderId || "Order"} referred back to From Stock.`
            );
            setSelectedOrder(null);
            setSearchParams({});
            if (actionType !== "submit") {
              navigate(isEmb ? "/tasks/embroidery-ready-to-pick" : "/tasks/ready-to-pick");
            } else {
              navigate(isEmb ? "/tasks/embroidery-staging-room" : "/tasks/staging-room");
            }
            fetchOrders();
          }
        }
      } catch (err) {
        console.error("Error executing stock action:", err);
        showToast(err.response?.data?.message || "Failed to update stock task", "error");
      } finally {
        setSubmittingAction(false);
      }
      return;
    }
  };

  const handleConfirmTaskModal = async () => {
    if (!taskActionModal.order) return;
    const { actionType, taskType, order, note, isStockAvailable, sampleDeduction, stockDepreciation, receivedCount, pendingCount, logosPrinted, logosCutGiven, sampleLogosCount } = taskActionModal;

    if (actionType === "refer_back" && !note.trim()) {
      alert("Please provide correction notes explaining why this order is being referred back.");
      return;
    }

    setSubmittingAction(true);
    try {
      const orderId = order._id || order.id;
      if (taskType === "ready_to_pick") {
          const totalQty = order.totalQuantity || order.items?.reduce((s, it) => s + (Number(it.quantity) || 0), 0) || 100;
          const rem = Math.max(0, totalQty - (Number(sampleDeduction) || 0));
          const payload = {
            action: actionType,
            stage: "ready_to_pick",
            comment: note.trim(),
            author: currentUser?.name || "Elena Rostova",
            stockTaskData: {
              isStockAvailable,
              sampleDeduction: Number(sampleDeduction) >= 0 ? Number(sampleDeduction) : 0,
              stockDepreciation: stockDepreciation.trim() || `${rem} pcs`,
            }
          };
        const res = await api.patch(`/api/leads/${orderId}/stock-task`, payload);
        if (res.data?.success) {
          showToast(actionType === "submit" ? "Submitted" : `Order #${order.orderId || "Order"} referred back.`);
          handleCloseTaskModal();
          if (selectedOrder) {
            handleBackToList();
          } else {
            fetchOrders();
          }
        }
      } else if (taskType === "staging_room") {
        const payload = {
          action: actionType,
          stage: "staging_room",
          comment: note.trim(),
          author: currentUser?.name || "Elena Rostova",
          stockTaskData: {
            receivedCount: Number(receivedCount) >= 0 ? Number(receivedCount) : 0,
            pendingCount: Number(pendingCount) || 0,
          }
        };
        const res = await api.patch(`/api/leads/${orderId}/stock-task`, payload);
        if (res.data?.success) {
          showToast(actionType === "submit" ? "Submitted" : `Order #${order.orderId || "Order"} referred back to From Stock.`);
          handleCloseTaskModal();
          if (selectedOrder) {
            handleBackToList();
          } else {
            fetchOrders();
          }
        }
      } else if (taskType === "logo_cutting") {
        if (actionType === "submit") {
          const mIsPartial = order.orderStage === "partial" || String(order.currentStageId || order.stageId || "").startsWith("PRT");
          const mIsComplete = order.orderStage === "complete" || String(order.currentStageId || order.stageId || "").startsWith("CMP");
          const mTotalQty = order.totalQuantity || order.items?.reduce((s, it) => s + (Number(it.quantity) || 0), 0) || 0;
          const mPartialQty = Number(order.customerApprovalData?.partialQuantity) || Math.floor(mTotalQty / 2);
          const mRemainingQty = Math.max(0, mTotalQty - mPartialQty);
          const mTargetQty = mIsComplete
            ? (Number(order.productionTaskData?.batchQuantity) || mRemainingQty || mTotalQty)
            : mIsPartial
            ? mTotalQty
            : (Number(order.productionTaskData?.batchQuantity) || mTotalQty);

          if (Number(logosPrinted) > mTargetQty) {
            alert(`Logos printed (${logosPrinted} pcs) cannot exceed the limit of ${mTargetQty} pcs.`);
            return;
          }
          if (Number(logosCutGiven) > mTargetQty) {
            alert(`Logos cut or given (${logosCutGiven} pcs) cannot exceed the limit of ${mTargetQty} pcs.`);
            return;
          }
          if (Number(sampleLogosCount) > mTargetQty) {
            alert(`Logos giving (${sampleLogosCount} pcs) cannot exceed the limit of ${mTargetQty} pcs.`);
            return;
          }
        }
        const payload = {
          action: actionType,
          comment: note.trim(),
          author: currentUser?.name || "Marcus Vance",
          productionTaskData: {
            logosPrinted: Number(logosPrinted) || order.totalQuantity || 100,
            logosCutGiven: Number(logosCutGiven) || order.totalQuantity || 100,
            sampleLogosCount: Number(sampleLogosCount) || 1,
          }
        };
        const res = await api.patch(`/api/leads/${orderId}/production-task`, payload);
        if (res.data?.success) {
          showToast(actionType === "submit" ? `Order #${order.orderId || "Order"} logo cutting approved!` : `Order #${order.orderId || "Order"} referred back.`);
          handleCloseTaskModal();
          setSelectedOrder(null);
          setManagerComment("");
          setSearchParams({});
          navigate("/tasks/logo-cutting");
          fetchOrders();
        }
      }
    } catch (err) {
      console.error("Error confirming task action:", err);
      showToast(err.response?.data?.message || "Failed to update task", "error");
    } finally {
      setSubmittingAction(false);
    }
  };

  useEffect(() => {
    setStatusTab(getTabFromParam(status));
  }, [status, defaultTab]);

  useEffect(() => {
    api.get("/api/tasks")
      .then((res) => {
        if (res.data?.counts) {
          setTaskCounts(res.data.counts);
        }
      })
      .catch(() => {});
  }, []);

  const selectedIdFromUrl = searchParams.get("id");

  // Show Toast Helper
  const showToast = (message, type = "success") => {
    setToast({ message, type });
    setTimeout(() => {
      setToast(null);
    }, 4500);
  };

  // Helper date formatter
  const formatLeadDate = (dateVal) => {
    if (!dateVal) return "Recent";
    try {
      const d = new Date(dateVal);
      if (isNaN(d.getTime())) return String(dateVal);
      return d.toLocaleDateString("en-US", {
        year: "numeric",
        month: "short",
        day: "numeric",
      });
    } catch (_) {
      return String(dateVal);
    }
  };

  const formatPrintingType = (pt) => {
    if (!pt) return "-";
    const s = String(pt).trim();
    if (s.toLowerCase() === "dtf") return "DTF";
    if (s.toLowerCase() === "sublimation") return "Sublimation";
    if (s.toLowerCase() === "embroidery") return "Embroidery";
    return s;
  };

  // Helper: Derive stage-specific ID (SMP-00001, PRT-00001, CMP-00001)
  const getStageId = (order) => {
    if (!order) return "";
    const stage = (order.orderStage || "sample").toLowerCase();
    const rawNum = (order.orderId || (order._id ? String(order._id).slice(-5) : "00001")).replace(/^ORD-?/i, "");
    const numPart = rawNum || "00001";
    if (stage === "complete") return order.completeId || `CMP-${numPart}`;
    if (stage === "partial") return order.partialId || `PRT-${numPart}`;
    return order.sampleId || `SMP-${numPart}`;
  };

  // Helper: Stage badge styling and label (clean neutral styling, no color grading)
  const getStageBadgeData = (order) => {
    const stage = (order?.orderStage || "sample").toLowerCase();
    const stageId = getStageId(order);
    return {
      stage,
      label: stage === "complete" ? "Complete Run" : stage === "partial" ? "Partial Batch" : "Sample Stage",
      stageId,
      color: "#0f172a",
      bg: "#f8fafc",
      border: "#cbd5e1",
    };
  };

  // Helper: Payment status information for Stock & Production profiles (clean neutral styling, no color grading)
  const getPaymentDisplayInfo = (order) => {
    if (!order) {
      return {
        status: "pending",
        label: "Pending",
        amountReceived: 0,
        balanceRemaining: 0,
        mode: "-",
        refId: "",
        color: "#64748b",
        bg: "#f8fafc",
        border: "#cbd5e1",
        detail: "Payment verification pending",
      };
    }

    const stage = (order.orderStage || "sample").toLowerCase();
    const cust = order.customerApprovalData || {};
    const stock = order.stockTaskData || {};
    const prod = order.productionTaskData || {};

    const paymentStatus =
      cust.paymentStatus ||
      stock.paymentStatus ||
      prod.paymentStatus ||
      (stage === "complete" ? "fully_received" : stage === "partial" ? "partial_received" : "");

    const mode =
      cust.paymentMode ||
      order.paymentDetails?.paymentMethod ||
      order.paymentMethod ||
      "-";

    const refId =
      cust.transactionRef ||
      cust.referenceId ||
      order.paymentDetails?.referenceId ||
      "";

    const recAmount = Number(
      cust.amountReceived ??
      cust.remainingAmountReceived ??
      stock.amountReceived ??
      prod.amountReceived ??
      (stage === "complete" ? (order.netAmount || order.totalAmount) : 0)
    ) || 0;

    const balAmount = Number(
      cust.balanceRemaining ??
      stock.balanceRemaining ??
      prod.balanceRemaining ??
      0
    ) || 0;

    if (paymentStatus === "fully_received" || stage === "complete") {
      const finalAmount = recAmount || Number(order.netAmount || order.totalAmount || 0);
      return {
        status: "fully_received",
        label: "Fully Received",
        amountReceived: finalAmount,
        balanceRemaining: 0,
        mode,
        refId,
        color: "#15803d",
        bg: "#f8fafc",
        border: "#cbd5e1",
        detail: `₹${finalAmount.toLocaleString()} full cleared${mode !== "-" ? ` via ${mode}` : ""}${refId ? ` (Ref: ${refId})` : ""}`,
      };
    }

    if (paymentStatus === "partial_received" || stage === "partial") {
      return {
        status: "partial_received",
        label: "Partially Received",
        amountReceived: recAmount,
        balanceRemaining: balAmount,
        mode,
        refId,
        color: "#b45309",
        bg: "#f8fafc",
        border: "#cbd5e1",
        detail: `₹${recAmount.toLocaleString()} rec. (₹${balAmount.toLocaleString()} bal.)${mode !== "-" ? ` via ${mode}` : ""}${refId ? ` (Ref: ${refId})` : ""}`,
      };
    }

    const adv = Number(order.paymentDetails?.advanceAmount) || 0;
    if (adv > 0) {
      return {
        status: "advance_received",
        label: "Advance Received",
        amountReceived: adv,
        balanceRemaining: Math.max(0, (Number(order.netAmount || order.totalAmount) || 0) - adv),
        mode,
        refId,
        color: "#334155",
        bg: "#f8fafc",
        border: "#cbd5e1",
        detail: `₹${adv.toLocaleString()} advance paid${mode !== "-" ? ` via ${mode}` : ""}`,
      };
    }

    return {
      status: "sample",
      label: "Sample Stage",
      amountReceived: 0,
      balanceRemaining: Number(order.netAmount || order.totalAmount || 0),
      mode: "-",
      refId: "",
      color: "#475569",
      bg: "#f8fafc",
      border: "#cbd5e1",
      detail: "Sample verification in progress",
    };
  };

  // Fetch all orders
  const fetchOrders = async (showSpinner = false) => {
    if (showSpinner || orders.length === 0) setLoading(true);
    try {
      const res = await api.get("/api/leads?query=order");
      if (res.data && res.data.data) {
        const sorted = [...res.data.data].sort(
          (a, b) => new Date(b.updatedAt || b.createdAt || 0) - new Date(a.updatedAt || a.createdAt || 0)
        );
        setOrders(sorted);
      }
    } catch (err) {
      console.error("Error fetching approval orders:", err);
      showToast("Failed to load approval orders", "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOrders();
    fetchWarehouseStocks();
  }, []);

  useLiveSync(
    () => {
      fetchOrders(false);
      fetchWarehouseStocks();
    },
    { resources: ["leads", "tasks", "stock-room"] }
  );

  // Keep order-specific reservations synced whenever the selected order changes
  useEffect(() => {
    const ordId = selectedOrder?.orderId || selectedOrder?.taskId || selectedOrder?._id || "";
    setOrderReservations([]);
    if (ordId) {
      fetchOrderReservations(ordId);
      fetchWarehouseStocks();
    } else {
      latestReservationOrderRef.current = "";
    }
  }, [selectedOrder?._id, selectedOrder?.orderId, selectedOrder?.taskId]);

  // Fetch single order when selectedIdFromUrl changes
  useEffect(() => {
    if (selectedIdFromUrl) {
      api
        .get(`/api/leads/${selectedIdFromUrl}`)
        .then((res) => {
          if (res.data?.data) {
            setSelectedOrder(res.data.data);
          }
        })
        .catch((err) => {
          console.error("Error fetching selected order:", err);
        });
    } else {
      setSelectedOrder(null);
    }
  }, [selectedIdFromUrl]);

  // Select an order to review
  const handleSelectOrder = async (order) => {
    if (currentTaskTab === "logo-printing" || currentTaskTab === "logo-cutting" || currentTaskTab === "production-staging-room" || isProdProfile) {
      setRoleView("production");
    } else if (currentTaskTab === "verification" || currentTaskTab === "ready-to-pick" || currentTaskTab === "staging-room" || isStockProfile || isCoordinator) {
      setRoleView("stock");
    }
    setOrderReservations([]);
    setSelectedOrder(order);
    setManagerComment("");
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set("id", order._id || order.id);
    setSearchParams(nextParams);
    try {
      const res = await api.get(`/api/leads/${order._id || order.id}`);
      if (res.data?.data) {
        setSelectedOrder(res.data.data);
      }
    } catch (_) { }
  };

  // Return to list view
  const handleBackToList = () => {
    const fromParam = searchParams.get("from");
    if (fromParam) {
      navigate(fromParam);
      return;
    }
    latestReservationOrderRef.current = "";
    setOrderReservations([]);
    setSelectedOrder(null);
    setManagerComment("");
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete("id");
    setSearchParams(nextParams);
    fetchOrders();
  };

  // Handle Approve or Refer Back Action
  const handleApprovalAction = async (status) => {
    if (!selectedOrder) return;

    if (status === "Referred Back" && !managerComment.trim()) {
      alert(
        "Please provide correction notes in the comment box so the sales team knows what needs to be changed."
      );
      return;
    }

    setSubmittingAction(true);
    try {
      const orderId = selectedOrder._id || selectedOrder.id;
      const authorName =
        currentUser?.name ||
        (roleView === "stock"
          ? "Elena Rostova"
          : roleView === "production"
            ? "Marcus Vance"
            : "Manager");
      const authorRole =
        currentUser?.role ||
        (roleView === "stock"
          ? "Stock Room Manager"
          : roleView === "production"
            ? "Production Lead"
            : "Manager");

      const payload = {
        status,
        department: roleView === "stock" ? "stock" : roleView === "production" ? "production" : "admin",
        comment:
          managerComment.trim() ||
          (status === "Approved"
            ? `Approved by ${authorRole}`
            : `Referred back for corrections by ${authorRole}`),
        author: authorName,
        role: authorRole,
      };

      const res = await api.patch(`/api/leads/${orderId}/approval`, payload);
      if (res.data && res.data.success) {
        const updatedLead = res.data.data;
        setSelectedOrder(updatedLead);
        setManagerComment("");
        showToast(
          status === "Approved"
            ? `Order #${updatedLead.orderId || "Order"} has been Approved! Task created in Task -> ALL.`
            : `Order #${updatedLead.orderId || "Order"} has been Referred Back to sales.`,
          status === "Approved" ? "success" : "info"
        );
        fetchOrders();
      }
    } catch (err) {
      console.error("Error submitting approval action:", err);
      showToast(err.response?.data?.message || "Failed to update order status", "error");
    } finally {
      setSubmittingAction(false);
    }
  };

  const isAllView = currentTaskTab === "all";

  // Helper to get role-specific task approval status
  const getOrderTaskStatus = (order) => {
    if (!order) return "Pending";
    if (
      currentTaskTab === "logo-printing" ||
      currentTaskTab === "logo-cutting" ||
      currentTaskTab === "production-staging-room" ||
      roleView === "production" ||
      isProdProfile
    ) {
      if (order.productionApproval?.status === "Referred Back") return "Referred Back";
      // Production is ONLY approved once productionTaskStage is completed or productionApproval is Approved
      if (order.productionApproval?.status === "Approved" || order.productionTaskStage === "completed") return "Approved";
      return "Pending";
    }
    if (
      currentTaskTab === "verification" ||
      currentTaskTab === "ready-to-pick" ||
      currentTaskTab === "staging-room" ||
      currentTaskTab?.startsWith("embroidery-") ||
      roleView === "stock" ||
      isStockProfile
    ) {
      if (isCoordinator) {
        const cRoute = searchParams.get("route");
        if (cRoute === "staging-to-printing") {
          return order.stockHandoverComplete ? "Submitted" : "Pending";
        }
        return order.stockTaskStage === "staging_room" || order.stockTaskStage === "completed" ? "Submitted" : "Pending";
      }
      if (order.stockApproval?.status === "Referred Back") return "Referred Back";
      // Stock is ONLY approved once stockTaskStage is completed or stockApproval is Approved
      if (order.stockApproval?.status === "Approved" || order.stockTaskStage === "completed") return "Approved";
      return "Pending";
    }
    return order.approvalStatus || "Pending";
  };

  // Visible orders for current role (Stock Room and Production only see leads approved by Lead Manager)
  const visibleOrders = useMemo(() => {
    const nonDraftOrders = orders.filter((o) => {
      const appStatus = (o.approvalStatus || "").toLowerCase().trim();
      const leadStatus = (o.leadApproval?.status || "").toLowerCase().trim();
      return appStatus !== "draft" && leadStatus !== "draft" && o.isDraft !== true;
    });

    if (isProdProfile) {
      // Production Lead only handles DTF tasks - NO Embroidery tasks!
      return nonDraftOrders.filter(
        (o) =>
          !isOrderEmbroidery(o) &&
          (o.orderStage === "partial" ||
            o.orderStage === "complete" ||
            o.leadApproval?.status === "Approved" ||
            (!o.leadApproval && o.approvalStatus === "Approved") ||
            o.subStage === "dtf-pending" ||
            o.subStage === "printing" ||
            o.approvalComments?.some((c) => c.role === "Lead Manager" && c.status === "Approved"))
      );
    }
    if (isStockProfile) {
      return nonDraftOrders.filter(
        (o) =>
          o.orderStage === "partial" ||
          o.orderStage === "complete" ||
          o.leadApproval?.status === "Approved" ||
          (!o.leadApproval && o.approvalStatus === "Approved") ||
          o.subStage === "dtf-pending" ||
          o.subStage === "printing" ||
          isOrderEmbroidery(o) ||
          o.approvalComments?.some((c) => c.role === "Lead Manager" && c.status === "Approved")
      );
    }
    return nonDraftOrders;
  }, [orders, isStockProfile, isProdProfile]);

  // Filtered orders for the active task tab
  const filteredOrders = useMemo(() => {
    return visibleOrders.filter((order) => {
      // Direct tab-specific matching
      if (currentTaskTab === "logo-printing") {
        if (isOrderEmbroidery(order) || getProductionStage(order) !== "logo_printing") return false;
      } else if (currentTaskTab === "logo-cutting") {
        if (isOrderEmbroidery(order) || getProductionStage(order) !== "logo_cutting") return false;
      } else if (currentTaskTab === "production-staging-room") {
        if (isOrderEmbroidery(order) || getProductionStage(order) !== "staging_room") return false;
      } else if (currentTaskTab === "verification") {
        // DTF Verification
        if (isOrderEmbroidery(order) || getStockStage(order) !== "verification") return false;
      } else if (currentTaskTab === "ready-to-pick") {
        // Coordinator Sample, Partial & Complete tile routes
        const cStage = (searchParams.get("stage") || "").toLowerCase().trim();
        const cWorkflow = (searchParams.get("workflow") || "dtf").toLowerCase().trim();
        if (isCoordinator && (cStage === "sample" || cStage === "partial" || cStage === "complete")) {
          if (cStage === "sample") {
            if (cWorkflow === "embroidery" && !isOrderEmbroidery(order)) return false;
            if (cWorkflow !== "embroidery" && isOrderEmbroidery(order)) return false;
          } else if (isOrderEmbroidery(order)) {
            return false;
          }
          const oStage = (order.orderStage || "sample").toLowerCase().trim();
          if (oStage !== cStage) return false;
          const cRoute = searchParams.get("route");
          if (cRoute === "verification-to-staging") {
            if (getStockStage(order) !== "ready_to_pick") return false;
          } else if (cRoute === "staging-to-printing") {
            const sub = (order.subStage || "").toLowerCase().trim().replace(/\s+/g, "-");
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
            ].includes(sub);
            if (
              isAlreadyPastPrePrinting ||
              !(getStockStage(order) === "completed" && order.stockApproval?.status === "Approved" && !order.stockHandoverComplete)
            ) {
              return false;
            }
          } else {
            if (getStockStage(order) === "verification") return false;
          }
        } else {
          // DTF Ready to Pick (Stock Room Manager)
          if (isOrderEmbroidery(order) || getStockStage(order) === "verification") return false;
        }
      } else if (currentTaskTab === "staging-room") {
        // DTF Staging Room
        if (isOrderEmbroidery(order)) return false;
        const stg = getStockStage(order);
        if (stg !== "staging_room" && stg !== "completed") return false;
      } else if (currentTaskTab === "embroidery-verification") {
        // Embroidery Verification
        if (!isOrderEmbroidery(order) || getStockStage(order) !== "verification") return false;
      } else if (currentTaskTab === "embroidery-ready-to-pick") {
        // Embroidery Ready to Pick
        if (!isOrderEmbroidery(order) || getStockStage(order) === "verification") return false;
      } else if (currentTaskTab === "embroidery-staging-room") {
        // Embroidery Staging Room
        if (!isOrderEmbroidery(order)) return false;
        const stg = getStockStage(order);
        if (stg !== "staging_room" && stg !== "completed") return false;
      } else if (currentTaskTab === "all") {
        const orderStatus = getOrderTaskStatus(order).toLowerCase();
        if (isProdProfile || roleView === "production") {
          if (isOrderEmbroidery(order)) return false;
          const prodStage = getProductionStage(order);
          if (statusTab === "pending" && (prodStage === "completed" || orderStatus !== "pending")) return false;
          if (statusTab === "referred-back" && orderStatus !== "referred back") return false;
          if (statusTab === "approved" && (prodStage !== "completed" && orderStatus !== "approved")) return false;
        } else if (isStockProfile || roleView === "stock") {
          const stockStage = getStockStage(order);
          if (statusTab === "pending" && (stockStage === "completed" || orderStatus !== "pending")) return false;
          if (statusTab === "referred-back" && orderStatus !== "referred back") return false;
          if (statusTab === "approved" && (stockStage !== "completed" && orderStatus !== "approved")) return false;
        } else {
          // Admin Master View
          if (statusTab === "pending" && orderStatus !== "pending") return false;
          if (statusTab === "referred-back" && orderStatus !== "referred back") return false;
          if (statusTab === "approved" && orderStatus !== "approved") return false;
        }
      }

      // Search filter
      if (searchTerm.trim()) {
        const term = searchTerm.toLowerCase();
        const stageId = getStageId(order).toLowerCase();
        const paymentDisplay = getPaymentDisplayInfo(order);
        const paymentTerm = `${paymentDisplay.label} ${paymentDisplay.mode} ${paymentDisplay.detail}`.toLowerCase();
        const taskId = (order.taskId || (order.orderId ? `TSK-${order.orderId.replace(/^ORD-?/i, "")}` : "")).toLowerCase();
        const orderId = (order.orderId || "").toLowerCase();
        const client = (order.clientName || "").toLowerCase();
        const company = (order.companyName || "").toLowerCase();
        const employee = (order.employeeName || "").toLowerCase();
        const logoName = (order.logoName || "").toLowerCase();
        const itemsMatch = Array.isArray(order.items)
          ? order.items.some(
            (it) =>
              (it.item || "").toLowerCase().includes(term) ||
              (it.fabric || "").toLowerCase().includes(term) ||
              (it.printingType || "").toLowerCase().includes(term)
          )
          : false;

        return (
          stageId.includes(term) ||
          paymentTerm.includes(term) ||
          taskId.includes(term) ||
          orderId.includes(term) ||
          employee.includes(term) ||
          logoName.includes(term) ||
          client.includes(term) ||
          company.includes(term) ||
          itemsMatch
        );
      }
      return true;
    }).sort((a, b) => new Date(b.updatedAt || b.createdAt || 0) - new Date(a.updatedAt || a.createdAt || 0));
  }, [visibleOrders, currentTaskTab, statusTab, searchTerm, roleView, isProdProfile, isStockProfile, isCoordinator, searchParams]);

  // Statistics
  const stats = useMemo(() => {
    let pending = 0;
    let referredBack = 0;
    let approved = 0;
    visibleOrders.forEach((o) => {
      const st = getOrderTaskStatus(o).toLowerCase();
      if (st === "pending") pending++;
      else if (st === "referred back") referredBack++;
      else if (st === "approved") approved++;
    });
    return { total: visibleOrders.length, pending, referredBack, approved };
  }, [visibleOrders, roleView, isProdProfile, isStockProfile]);

  const currentApprovalStatus = selectedOrder?.approvalStatus || "Pending";

  return (
    <div className="approvals-page">
      {/* Toast Notification */}
      {toast && (
        <div className={`approvals-toast ${toast.type}`}>
          {toast.type === "success" && <CheckCircle size={18} />}
          {toast.type === "info" && <RotateCcw size={18} />}
          {toast.type === "error" && <AlertCircle size={18} />}
          <span>{toast.message}</span>
        </div>
      )}

      {/* VIEW MODE 1: LIST VIEW */}
      {!selectedOrder ? (
        <div className="approvals-container">
          {/* Top Bar with Back (for Coordinator), Search & Column Settings */}
          <div style={{ display: "flex", justifyContent: isCoordinator ? "space-between" : "flex-end", alignItems: "center", flexWrap: "wrap", gap: "10px", marginBottom: "16px", position: "relative" }} ref={columnSettingsRef}>
            {isCoordinator && (
              <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                <button
                  type="button"
                  onClick={() => navigate("/")}
                  title="Back to Coordinator Dashboard"
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "6px",
                    padding: "7px 14px",
                    borderRadius: "8px",
                    border: "1px solid #cbd5e1",
                    background: "#ffffff",
                    color: "#334155",
                    fontSize: "13px",
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  <ArrowLeft size={15} />
                  <span>Back</span>
                </button>
                <span style={{ fontSize: "16px", fontWeight: 700, color: "#0f172a" }}>
                  {searchParams.get("route") === "staging-to-printing"
                    ? (searchParams.get("stage") === "sample"
                        ? "From Staging Room to Printing Room / Pending Dispatch"
                        : "From Staging Room to Printing")
                    : "From Verification to Staging Room"}
                </span>
                {searchParams.get("stage") === "sample" && (() => {
                  const activeWf = (searchParams.get("workflow") || "dtf").toLowerCase();
                  const cRoute = searchParams.get("route");
                  const isPastPrePrint = (o) => [
                    "printing", "quality-check", "packaging", "ready-to-pick-up", "staging-room",
                    "staging-ground", "customer-approval-awaiting", "payment-confirmation",
                    "pending-dispatch", "stock-dispatch", "vendor-received",
                    "received-at-staging-room", "vendor-dispatch-at-staging-room", "vendor-dispatch",
                    "delivery-pending", "delivered", "customer-support",
                  ].includes((o.subStage || "").toLowerCase().trim().replace(/\s+/g, "-"));
                  const matchesRoute = (o) => {
                    if ((o.orderStage || "sample").toLowerCase().trim() !== "sample") return false;
                    if (cRoute === "verification-to-staging") return getStockStage(o) === "ready_to_pick";
                    if (cRoute === "staging-to-printing") {
                      return !isPastPrePrint(o) && getStockStage(o) === "completed" && o.stockApproval?.status === "Approved" && !o.stockHandoverComplete;
                    }
                    return getStockStage(o) !== "verification";
                  };
                  const dtfCnt = visibleOrders.filter((o) => !isOrderEmbroidery(o) && matchesRoute(o)).length;
                  const embCnt = visibleOrders.filter((o) => isOrderEmbroidery(o) && matchesRoute(o)).length;
                  const setWf = (wf) => {
                    const next = new URLSearchParams(searchParams);
                    next.set("workflow", wf);
                    setSearchParams(next);
                  };
                  return (
                    <div style={{ display: "inline-flex", gap: "6px", marginLeft: "6px" }}>
                      <button
                        type="button"
                        onClick={() => setWf("dtf")}
                        style={{
                          padding: "6px 12px",
                          borderRadius: "8px",
                          border: activeWf !== "embroidery" ? "1px solid #2563eb" : "1px solid #cbd5e1",
                          background: activeWf !== "embroidery" ? "#2563eb" : "#ffffff",
                          color: activeWf !== "embroidery" ? "#ffffff" : "#334155",
                          fontSize: "12.5px",
                          fontWeight: 700,
                          cursor: "pointer",
                        }}
                      >
                        DTF ({dtfCnt})
                      </button>
                      <button
                        type="button"
                        onClick={() => setWf("embroidery")}
                        style={{
                          padding: "6px 12px",
                          borderRadius: "8px",
                          border: activeWf === "embroidery" ? "1px solid #2563eb" : "1px solid #cbd5e1",
                          background: activeWf === "embroidery" ? "#2563eb" : "#ffffff",
                          color: activeWf === "embroidery" ? "#ffffff" : "#334155",
                          fontSize: "12.5px",
                          fontWeight: 700,
                          cursor: "pointer",
                        }}
                      >
                        Embroidery ({embCnt})
                      </button>
                    </div>
                  );
                })()}
              </div>
            )}

            <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
            <div className="search-box" style={{ width: "320px", maxWidth: "100%" }}>
              <Search size={16} className="search-icon" />
              <input
                type="text"
                placeholder={
                  currentTaskTab === "verification" || currentTaskTab === "embroidery-verification"
                    ? "Search verification..."
                    : currentTaskTab === "ready-to-pick" || currentTaskTab === "embroidery-ready-to-pick"
                    ? "Search from stock..."
                    : currentTaskTab === "staging-room" || currentTaskTab === "embroidery-staging-room"
                    ? (currentTaskTab === "embroidery-staging-room" ? "Search embroidery staging room..." : "Search staging room...")
                    : currentTaskTab === "logo-printing"
                    ? "Search logo printing..."
                    : currentTaskTab === "logo-cutting"
                    ? "Search logo cutting..."
                    : currentTaskTab === "production-staging-room"
                    ? "Search production staging room..."
                    : "Search tasks..."
                }
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>

            <button
              type="button"
              onClick={() => setShowColumnSettings((prev) => !prev)}
              title="Customize Table Columns"
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                padding: "9px 11px",
                borderRadius: "8px",
                border: "1px solid #cbd5e1",
                background: showColumnSettings ? "#eff6ff" : "#ffffff",
                color: showColumnSettings ? "#2563eb" : "#475569",
                cursor: "pointer",
              }}
            >
              <Settings size={17} />
            </button>

            {showColumnSettings && (
              <div
                style={{
                  position: "absolute",
                  top: "calc(100% + 6px)",
                  right: 0,
                  width: "240px",
                  maxHeight: "340px",
                  overflowY: "auto",
                  background: "#ffffff",
                  border: "1px solid #e2e8f0",
                  borderRadius: "10px",
                  boxShadow: "0 10px 25px rgba(15, 23, 42, 0.12)",
                  padding: "10px 12px",
                  zIndex: 50,
                }}
              >
                <div style={{ fontSize: "12px", fontWeight: 700, color: "#334155", marginBottom: "8px", paddingBottom: "6px", borderBottom: "1px solid #f1f5f9" }}>
                  Additional Columns
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                  {EXTRA_COLUMN_DEFS.map((col) => (
                    <label
                      key={col.key}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "8px",
                        fontSize: "12.5px",
                        color: "#334155",
                        cursor: "pointer",
                        userSelect: "none",
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(extraColumns[col.key])}
                        onChange={() =>
                          setExtraColumns((prev) => ({
                            ...prev,
                            [col.key]: !prev[col.key],
                          }))
                        }
                        style={{ width: "14px", height: "14px", accentColor: "#2563eb", cursor: "pointer", margin: 0 }}
                      />
                      <span>{col.label}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}
            </div>
          </div>

          {/* Orders Table */}
          <div className="table-card">
            <div className="table-responsive">
              <table className="approvals-table">
                <thead>
                  {/* VERIFICATION TABLE HEADERS */}
                  {(currentTaskTab === "verification" || currentTaskTab === "embroidery-verification") && (
                    <tr>
                      <th>Stage ID</th>
                      <th>Order ID</th>
                      <th>Employee Name</th>
                      <th>Company Name</th>
                      <th>Payment Status</th>
                      <th>Date</th>
                      <th>Items</th>
                      <th>Status</th>
                      {renderExtraHeaders()}
                    </tr>
                  )}

                  {/* READY TO PICK TABLE HEADERS */}
                  {(currentTaskTab === "ready-to-pick" || currentTaskTab === "embroidery-ready-to-pick") && (
                    <tr>
                      <th>Stage ID</th>
                      <th>Order ID</th>
                      <th>Employee Name</th>
                      <th>Company Name</th>
                      <th>Payment Status</th>
                      <th>Date</th>
                      <th>Items</th>
                      <th>Status</th>
                      {renderExtraHeaders()}
                    </tr>
                  )}

                  {/* STAGING ROOM TABLE HEADERS */}
                  {(currentTaskTab === "staging-room" || currentTaskTab === "embroidery-staging-room") && (
                    <tr>
                      <th>Stage ID</th>
                      <th>Order ID</th>
                      <th>Employee Name</th>
                      <th>Company Name</th>
                      <th>Payment Status</th>
                      <th>Date</th>
                      <th>Items</th>
                      <th>Status</th>
                      {renderExtraHeaders()}
                    </tr>
                  )}

                  {/* LOGO PRINTING TABLE HEADERS */}
                  {currentTaskTab === "logo-printing" && (
                    <tr>
                      <th>Stage ID</th>
                      <th>Order ID</th>
                      <th>Employee Name</th>
                      <th>Company Name</th>
                      <th>Payment Status</th>
                      <th>Status</th>
                      {renderExtraHeaders()}
                    </tr>
                  )}

                  {/* LOGO CUTTING & PRODUCTION STAGING ROOM TABLE HEADERS */}
                  {(currentTaskTab === "logo-cutting" || currentTaskTab === "production-staging-room") && (
                    <tr>
                      <th>Stage ID</th>
                      <th>Order ID</th>
                      <th>Employee Name</th>
                      <th>Company Name</th>
                      <th>Payment Status</th>
                      <th>Date</th>
                      <th>Attachments</th>
                      <th>Status</th>
                      {renderExtraHeaders()}
                    </tr>
                  )}

                  {/* ALL VIEW HEADERS */}
                  {currentTaskTab === "all" && roleView === "stock" && (
                    <tr>
                      <th>Order ID</th>
                      <th>Employee Name</th>
                      <th>Company Name</th>
                      <th>Payment Status</th>
                      <th>Stage</th>
                      <th>Status</th>
                      {renderExtraHeaders()}
                    </tr>
                  )}

                  {currentTaskTab === "all" && roleView === "production" && (
                    <tr>
                      <th>Stage ID</th>
                      <th>Order ID</th>
                      <th>Employee Name</th>
                      <th>Company Name</th>
                      <th>Payment Status</th>
                      <th>Stage</th>
                      <th>Status</th>
                      {renderExtraHeaders()}
                    </tr>
                  )}

                  {currentTaskTab === "all" && roleView === "all" && (
                    <tr>
                      <th>Task ID</th>
                      <th>Stage ID</th>
                      <th>Order ID</th>
                      <th>Client / Company</th>
                      <th>Sales Rep</th>
                      <th>Payment Status</th>
                      <th>Stage</th>
                      <th>Quantity</th>
                      <th>Net Amount</th>
                      <th>Date Created</th>
                      <th>Status</th>
                      {renderExtraHeaders()}
                      <th style={{ textAlign: "right" }}>Action</th>
                    </tr>
                  )}
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td
                        colSpan={12}
                        style={{
                          textAlign: "center",
                          padding: "60px 20px",
                          color: "#64748b",
                        }}
                      >
                        <Clock size={36} className="spinning" style={{ display: "inline-block", marginBottom: "8px" }} />
                        <p style={{ margin: 0 }}>Loading tasks...</p>
                      </td>
                    </tr>
                  ) : filteredOrders.length === 0 ? (
                    <tr>
                      <td
                        colSpan={12}
                        style={{
                          textAlign: "center",
                          padding: "60px 20px",
                          color: "#64748b",
                        }}
                      >
                        <ClipboardCheck size={36} color="#94a3b8" style={{ marginBottom: "8px", display: "inline-block" }} />
                        <div style={{ fontWeight: 600, fontSize: "14px", color: "#64748b" }}>
                          No Orders Found
                        </div>
                      </td>
                    </tr>
                  ) : (
                    filteredOrders.map((order) => {
                      const st = getOrderTaskStatus(order);
                      const dateStr = formatLeadDate(order.createdAt);
                      const itemsList = Array.isArray(order.items) ? order.items : [];
                      const totalItemsCount = itemsList.length;
                      const totalStockQty = order.totalQuantity || itemsList.reduce((s, it) => s + (Number(it.quantity) || 0), 0) || 0;
                      const taskIdDisplay = order.taskId || (order.orderId ? `TSK-${order.orderId.replace(/^ORD-?/i, "")}` : `TSK-${String(order._id || order.id).slice(-5).toUpperCase()}`);
                      const stageData = getStageBadgeData(order);
                      const payInfo = getPaymentDisplayInfo(order);

                      /* =========================================================================
                         1. VERIFICATION (Stock Room Manager Task)
                         ========================================================================= */
                      if (currentTaskTab === "verification" || currentTaskTab === "embroidery-verification") {
                        return (
                          <tr
                            key={order._id || order.id}
                            onClick={() => handleSelectOrder(order)}
                            style={{ cursor: "pointer" }}
                            title="Click to view and verify stock"
                          >
                            <td>
                              <span
                                style={{
                                  display: "inline-flex",
                                  alignItems: "center",
                                  padding: "2px 7px",
                                  borderRadius: "5px",
                                  fontSize: "12px",
                                  fontWeight: 700,
                                  fontFamily: "monospace",
                                  backgroundColor: stageData.bg,
                                  color: stageData.color,
                                  border: `1px solid ${stageData.border}`,
                                  width: "fit-content",
                                }}
                              >
                                {stageData.stageId}
                              </span>
                            </td>
                            <td>
                              <span style={{ fontWeight: 600, color: "#0f172a", fontFamily: "monospace", fontSize: "13px" }}>
                                {order.orderId || "Pending ID"}
                              </span>
                            </td>
                            <td>
                              <span style={{ color: "#334155", fontSize: "13px" }}>{order.employeeName || "Sales Executive"}</span>
                            </td>
                            <td>
                              <span style={{ fontWeight: 600, color: "#1e293b" }}>
                                {order.companyName || order.clientName || "-"}
                              </span>
                            </td>
                            <td>
                              <span
                                style={{
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: "5px",
                                  padding: "2px 8px",
                                  borderRadius: "12px",
                                  fontSize: "11.5px",
                                  fontWeight: 600,
                                  backgroundColor: payInfo.bg,
                                  color: payInfo.color,
                                  border: `1px solid ${payInfo.border}`,
                                  width: "fit-content",
                                }}
                                title={payInfo.detail}
                              >
                                <span
                                  style={{
                                    width: "6px",
                                    height: "6px",
                                    borderRadius: "50%",
                                    backgroundColor: payInfo.color,
                                  }}
                                />
                                {payInfo.label}
                              </span>
                            </td>
                            <td>
                              <span style={{ color: "#64748b", fontSize: "13px" }}>{dateStr}</span>
                            </td>
                            <td>
                              <div className="items-summary-cell">
                                <span className="items-preview-text">
                                  {itemsList.length > 0
                                    ? itemsList
                                      .map((it) => `${it.item || it.enterItem || "Apparel"} (${it.quantity || 0} pcs${it.fabric ? `, ${it.fabric}` : ""})`)
                                      .join(", ")
                                    : "No items"}
                                </span>
                              </div>
                            </td>
                            <td>
                              <span className={`status-pill ${st.toLowerCase().replace(/\s+/g, "-")}`}>
                                <span className="status-dot"></span>
                                {st}
                              </span>
                            </td>
                            {renderExtraCells(order)}
                          </tr>
                        );
                      }

                      /* =========================================================================
                         2. READY TO PICK (Stock Room Manager Task)
                         ========================================================================= */
                      if (currentTaskTab === "ready-to-pick" || currentTaskTab === "embroidery-ready-to-pick") {
                        const isAvail = order.stockTaskData?.isStockAvailable !== false;
                        const isCoordStagingRoute = isCoordinator && searchParams.get("route") === "staging-to-printing";
                        const isReadyToPickSubmitted = isCoordStagingRoute
                          ? Boolean(order.stockHandoverComplete)
                          : (order.stockTaskStage === "staging_room" || order.stockTaskStage === "completed" || order.stockTaskData?.readyToPickSubmitted || order.stockApproval?.status === "Approved");
                        const isPartialOrComplete = order.orderStage === "partial" || order.orderStage === "complete";
                        const targetBatch = order.stockTaskData?.batchQuantity ||
                          (order.orderStage === "partial"
                            ? (Number(order.customerApprovalData?.partialQuantity) || Math.floor((order.totalQuantity || 100) / 2))
                            : order.orderStage === "complete"
                            ? Math.max(0, (order.totalQuantity || 100) - (Number(order.customerApprovalData?.partialQuantity) || 0))
                            : (order.stockTaskData?.sampleDeduction || 1));
                        const sampleDeduction = isPartialOrComplete ? targetBatch : (order.stockTaskData?.sampleDeduction !== undefined ? Number(order.stockTaskData.sampleDeduction) : 0);

                        return (
                          <tr
                            key={order._id || order.id}
                            onClick={() => handleSelectOrder(order)}
                            style={{ cursor: "pointer" }}
                            title="Click to view ready to pick details"
                          >
                            <td>
                              <span
                                style={{
                                  display: "inline-flex",
                                  alignItems: "center",
                                  padding: "2px 7px",
                                  borderRadius: "5px",
                                  fontSize: "12px",
                                  fontWeight: 700,
                                  fontFamily: "monospace",
                                  backgroundColor: stageData.bg,
                                  color: stageData.color,
                                  border: `1px solid ${stageData.border}`,
                                  width: "fit-content",
                                }}
                              >
                                {stageData.stageId}
                              </span>
                            </td>
                            <td>
                              <span style={{ fontWeight: 600, color: "#0f172a", fontFamily: "monospace", fontSize: "13px" }}>
                                {order.orderId || "Pending ID"}
                              </span>
                            </td>
                            <td>
                              <span style={{ color: "#334155", fontSize: "13px" }}>{order.employeeName || "Sales Executive"}</span>
                            </td>
                            <td>
                              <span style={{ fontWeight: 600, color: "#1e293b" }}>
                                {order.companyName || order.clientName || "-"}
                              </span>
                            </td>
                            <td>
                              <span
                                style={{
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: "5px",
                                  padding: "2px 8px",
                                  borderRadius: "12px",
                                  fontSize: "11.5px",
                                  fontWeight: 600,
                                  backgroundColor: payInfo.bg,
                                  color: payInfo.color,
                                  border: `1px solid ${payInfo.border}`,
                                  width: "fit-content",
                                }}
                                title={payInfo.detail}
                              >
                                <span
                                  style={{
                                    width: "6px",
                                    height: "6px",
                                    borderRadius: "50%",
                                    backgroundColor: payInfo.color,
                                  }}
                                />
                                {payInfo.label}
                              </span>
                            </td>
                            <td>
                              <span style={{ color: "#64748b", fontSize: "13px" }}>{dateStr}</span>
                            </td>
                            <td>
                              <div className="items-summary-cell">
                                <span className="items-preview-text">
                                  {itemsList.length > 0
                                    ? itemsList
                                      .map((it) => `${it.item || it.enterItem || "Apparel"} (${it.quantity || 0} pcs${it.fabric ? `, ${it.fabric}` : ""})`)
                                      .join(", ")
                                    : "No items"}
                                </span>
                              </div>
                            </td>
                            <td>
                              <span className={`status-pill ${isReadyToPickSubmitted ? "approved" : st.toLowerCase().replace(/\s+/g, "-")}`}>
                                <span className="status-dot"></span>
                                {isReadyToPickSubmitted ? "Submitted" : st}
                              </span>
                            </td>
                            {renderExtraCells(order)}
                          </tr>
                        );
                      }

                      /* =========================================================================
                         3. STAGING ROOM (Stock Room Manager Task)
                         ========================================================================= */
if (currentTaskTab === "staging-room" || currentTaskTab === "embroidery-staging-room") {
                        const isPartialOrComplete = order.orderStage === "partial" || order.orderStage === "complete";
                        const targetBatch = order.stockTaskData?.batchQuantity ||
                          (order.orderStage === "partial"
                            ? (Number(order.customerApprovalData?.partialQuantity) || Math.floor((order.totalQuantity || 100) / 2))
                            : order.orderStage === "complete"
                            ? Math.max(0, (order.totalQuantity || 100) - (Number(order.customerApprovalData?.partialQuantity) || 0))
                            : (order.stockTaskData?.sampleDeduction || 1));
                        const sampleDeduction = isPartialOrComplete ? targetBatch : (order.stockTaskData?.sampleDeduction !== undefined ? Number(order.stockTaskData.sampleDeduction) : 0);
                        const sampleReceived = order.stockTaskData?.readyToPickReceived !== false;
                        const isOrderPartial = order.orderStage === "partial" || String(order.currentStageId || order.stageId || "").startsWith("PRT");
                        const isOrderComplete = order.orderStage === "complete" || String(order.currentStageId || order.stageId || "").startsWith("CMP");
                        const attCount = isOrderPartial
                          ? (order.stockTaskData?.partialReadyToPickAttachments?.length || 0)
                          : isOrderComplete
                          ? (order.stockTaskData?.completeReadyToPickAttachments?.length || 0)
                          : (order.stockTaskData?.readyToPickAttachments?.length || 0);
                        const isStagingSubmitted = order.stockTaskStage === "completed" || order.stockTaskData?.stagingSubmitted || order.stockApproval?.status === "Approved";

                        return (
                          <tr
                            key={order._id || order.id}
                            onClick={() => handleSelectOrder(order)}
                            style={{ cursor: "pointer" }}
                            title="Click to view staging details"
                          >
                            <td>
                              <span
                                style={{
                                  display: "inline-flex",
                                  alignItems: "center",
                                  padding: "2px 7px",
                                  borderRadius: "5px",
                                  fontSize: "12px",
                                  fontWeight: 700,
                                  fontFamily: "monospace",
                                  backgroundColor: stageData.bg,
                                  color: stageData.color,
                                  border: `1px solid ${stageData.border}`,
                                  width: "fit-content",
                                }}
                              >
                                {stageData.stageId}
                              </span>
                            </td>
                            <td>
                              <span style={{ fontWeight: 600, color: "#0f172a", fontFamily: "monospace", fontSize: "13px" }}>
                                {order.orderId || "Pending ID"}
                              </span>
                            </td>
                            <td>
                              <span style={{ color: "#334155", fontSize: "13px" }}>{order.employeeName || "Sales Executive"}</span>
                            </td>
                            <td>
                              <span style={{ fontWeight: 600, color: "#1e293b" }}>
                                {order.companyName || order.clientName || "-"}
                              </span>
                            </td>
                            <td>
                              <span
                                style={{
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: "5px",
                                  padding: "2px 8px",
                                  borderRadius: "12px",
                                  fontSize: "11.5px",
                                  fontWeight: 600,
                                  backgroundColor: payInfo.bg,
                                  color: payInfo.color,
                                  border: `1px solid ${payInfo.border}`,
                                  width: "fit-content",
                                }}
                                title={payInfo.detail}
                              >
                                <span
                                  style={{
                                    width: "6px",
                                    height: "6px",
                                    borderRadius: "50%",
                                    backgroundColor: payInfo.color,
                                  }}
                                />
                                {payInfo.label}
                              </span>
                            </td>
                            <td>
                              <span style={{ color: "#64748b", fontSize: "13px" }}>{dateStr}</span>
                            </td>
                            <td>
                              <div className="items-summary-cell">
                                <span className="items-preview-text">
                                  {itemsList.length > 0
                                    ? itemsList
                                      .map((it) => `${it.item || it.enterItem || "Apparel"} (${it.quantity || 0} pcs${it.fabric ? `, ${it.fabric}` : ""})`)
                                      .join(", ")
                                    : "No items"}
                                </span>
                              </div>
                            </td>
                            <td>
                              <span className={`status-pill ${isStagingSubmitted ? "approved" : st.toLowerCase().replace(/\s+/g, "-")}`}>
                                <span className="status-dot"></span>
                                {isStagingSubmitted ? "Submitted" : st}
                              </span>
                            </td>
                            {renderExtraCells(order)}
                          </tr>
                        );
                      }

                      /* =========================================================================
                         3. LOGO PRINTING (Production Lead Task)
                         ========================================================================= */
                      if (currentTaskTab === "logo-printing") {
                        return (
                          <tr
                            key={order._id || order.id}
                            onClick={() => handleSelectOrder(order)}
                            style={{ cursor: "pointer" }}
                            title="Click to review and print logos"
                          >
                            <td>
                              <span
                                style={{
                                  display: "inline-flex",
                                  alignItems: "center",
                                  padding: "2px 7px",
                                  borderRadius: "5px",
                                  fontSize: "12px",
                                  fontWeight: 700,
                                  fontFamily: "monospace",
                                  backgroundColor: stageData.bg,
                                  color: stageData.color,
                                  border: `1px solid ${stageData.border}`,
                                  width: "fit-content",
                                }}
                              >
                                {stageData.stageId}
                              </span>
                            </td>
                            <td>
                              <span style={{ fontWeight: 600, color: "#0f172a", fontFamily: "monospace", fontSize: "13px" }}>
                                {order.orderId || "Pending ID"}
                              </span>
                            </td>
                            <td>
                              <span style={{ color: "#334155" }}>{order.employeeName || "Sales Executive"}</span>
                            </td>
                            <td>
                              <span style={{ fontWeight: 600, color: "#1e293b" }}>
                                {order.companyName || order.clientName || "-"}
                              </span>
                            </td>
                            <td>
                              <span
                                style={{
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: "5px",
                                  padding: "2px 8px",
                                  borderRadius: "12px",
                                  fontSize: "11.5px",
                                  fontWeight: 600,
                                  backgroundColor: payInfo.bg,
                                  color: payInfo.color,
                                  border: `1px solid ${payInfo.border}`,
                                  width: "fit-content",
                                }}
                                title={payInfo.detail}
                              >
                                <span
                                  style={{
                                    width: "6px",
                                    height: "6px",
                                    borderRadius: "50%",
                                    backgroundColor: payInfo.color,
                                  }}
                                />
                                {payInfo.label}
                              </span>
                            </td>
                            <td>
                              <span className={`status-pill ${st.toLowerCase().replace(/\s+/g, "-")}`}>
                                <span className="status-dot"></span>
                                {st}
                              </span>
                            </td>
                            {renderExtraCells(order)}
                          </tr>
                        );
                      }

                      /* =========================================================================
                         4. LOGO CUTTING & PRODUCTION STAGING ROOM (Production Lead Tasks)
                         ========================================================================= */
                      if (currentTaskTab === "logo-cutting" || currentTaskTab === "production-staging-room") {
                        const logoDesignFile = order.logoDesign || order.attachment;
                        const logoDesignName = order.logoDesignName || order.attachmentName || "";
                        const digitalDesignFile = order.digitalDesign;
                        const digitalDesignName = order.digitalDesignName || "";

                        return (
                          <tr
                            key={order._id || order.id}
                            onClick={() => handleSelectOrder(order)}
                            style={{ cursor: "pointer" }}
                            title={currentTaskTab === "production-staging-room" ? "Click to verify logos in Production Staging Room" : "Click to review and cut logos"}
                          >
                            <td>
                              <span
                                style={{
                                  display: "inline-flex",
                                  alignItems: "center",
                                  padding: "2px 7px",
                                  borderRadius: "5px",
                                  fontSize: "12px",
                                  fontWeight: 700,
                                  fontFamily: "monospace",
                                  backgroundColor: stageData.bg,
                                  color: stageData.color,
                                  border: `1px solid ${stageData.border}`,
                                  width: "fit-content",
                                }}
                              >
                                {stageData.stageId}
                              </span>
                            </td>
                            <td>
                              <span style={{ fontWeight: 600, color: "#0f172a", fontFamily: "monospace", fontSize: "13px" }}>
                                {order.orderId || "Pending ID"}
                              </span>
                            </td>
                            <td>
                              <span style={{ color: "#334155" }}>{order.employeeName || "Sales Executive"}</span>
                            </td>
                            <td>
                              <span style={{ fontWeight: 600, color: "#1e293b" }}>
                                {order.companyName || order.clientName || "-"}
                              </span>
                            </td>
                            <td>
                              <span
                                style={{
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: "5px",
                                  padding: "2px 8px",
                                  borderRadius: "12px",
                                  fontSize: "11.5px",
                                  fontWeight: 600,
                                  backgroundColor: payInfo.bg,
                                  color: payInfo.color,
                                  border: `1px solid ${payInfo.border}`,
                                  width: "fit-content",
                                }}
                                title={payInfo.detail}
                              >
                                <span
                                  style={{
                                    width: "6px",
                                    height: "6px",
                                    borderRadius: "50%",
                                    backgroundColor: payInfo.color,
                                  }}
                                />
                                {payInfo.label}
                              </span>
                            </td>
                            <td>
                              <span style={{ color: "#64748b", fontSize: "13px" }}>{dateStr}</span>
                            </td>
                            <td>
                              <div style={{ display: "flex", flexDirection: "column", gap: "3px" }}>
                                {logoDesignFile ? (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      openAttachmentPreview(logoDesignFile, logoDesignName || "Logo Design");
                                    }}
                                    title={logoDesignName || "Logo Design"}
                                    style={{
                                      border: "none",
                                      background: "transparent",
                                      padding: 0,
                                      cursor: "pointer",
                                      display: "inline-flex",
                                      alignItems: "center",
                                      gap: "4px",
                                      color: "#2563eb",
                                      fontSize: "12px",
                                      textDecoration: "underline",
                                      maxWidth: "130px",
                                      overflow: "hidden",
                                      textOverflow: "ellipsis",
                                      whiteSpace: "nowrap"
                                    }}
                                  >
                                    <Paperclip size={11} style={{ flexShrink: 0 }} />
                                    <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{logoDesignName || "Logo Design"}</span>
                                  </button>
                                ) : logoDesignName ? (
                                  <span
                                    style={{
                                      display: "inline-flex",
                                      alignItems: "center",
                                      gap: "4px",
                                      color: "#2563eb",
                                      fontSize: "12px",
                                      maxWidth: "130px",
                                      overflow: "hidden",
                                      textOverflow: "ellipsis",
                                      whiteSpace: "nowrap"
                                    }}
                                    title={logoDesignName}
                                  >
                                    <Paperclip size={11} style={{ flexShrink: 0 }} />
                                    <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{logoDesignName}</span>
                                  </span>
                                ) : (
                                  <span style={{ fontSize: "11.5px", color: "#94a3b8" }}>No file</span>
                                )}

                                {digitalDesignFile ? (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      openAttachmentPreview(digitalDesignFile, digitalDesignName || "Digital Design");
                                    }}
                                    title={digitalDesignName || "Digital Design"}
                                    style={{
                                      border: "none",
                                      background: "transparent",
                                      padding: 0,
                                      cursor: "pointer",
                                      display: "inline-flex",
                                      alignItems: "center",
                                      gap: "4px",
                                      color: "#2563eb",
                                      fontSize: "12px",
                                      textDecoration: "underline",
                                      maxWidth: "130px",
                                      overflow: "hidden",
                                      textOverflow: "ellipsis",
                                      whiteSpace: "nowrap"
                                    }}
                                  >
                                    <Paperclip size={11} style={{ flexShrink: 0 }} />
                                    <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{digitalDesignName || "Digital Design"}</span>
                                  </button>
                                ) : digitalDesignName ? (
                                  <span
                                    style={{
                                      display: "inline-flex",
                                      alignItems: "center",
                                      gap: "4px",
                                      color: "#2563eb",
                                      fontSize: "12px",
                                      maxWidth: "130px",
                                      overflow: "hidden",
                                      textOverflow: "ellipsis",
                                      whiteSpace: "nowrap"
                                    }}
                                    title={digitalDesignName}
                                  >
                                    <Paperclip size={11} style={{ flexShrink: 0 }} />
                                    <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{digitalDesignName}</span>
                                  </span>
                                ) : (
                                  <span style={{ fontSize: "11.5px", color: "#94a3b8" }}>No file</span>
                                )}
                              </div>
                            </td>
                            <td>
                              <span className={`status-pill ${st.toLowerCase().replace(/\s+/g, "-")}`}>
                                <span className="status-dot"></span>
                                {st}
                              </span>
                            </td>
                            {renderExtraCells(order)}
                          </tr>
                        );
                      }

                      /* =========================================================================
                         4. ALL VIEW (Role-Based Ledger Overview)
                         ========================================================================= */
                      if (roleView === "stock") {
                        const stockStatus = getOrderTaskStatus(order);
                        const stageInfo = getStageBadgeInfo(order);
                        return (
                          <tr
                            key={order._id || order.id}
                            onClick={() => handleSelectOrder(order)}
                            style={{ cursor: "pointer" }}
                          >
                            <td>
                              <span style={{ fontWeight: 600, color: "#0f172a", fontFamily: "monospace", fontSize: "13px" }}>
                                {order.orderId || "Pending ID"}
                              </span>
                            </td>
                            <td>
                              <div className="user-cell">
                                <span className="rep-name bold">
                                  {order.employeeName || "Sales Executive"}
                                </span>
                              </div>
                            </td>
                            <td>
                              <span style={{ fontWeight: 600, color: "#1e293b" }}>
                                {order.companyName || order.clientName || "-"}
                              </span>
                            </td>
                            <td>
                              <span
                                style={{
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: "5px",
                                  padding: "2px 8px",
                                  borderRadius: "12px",
                                  fontSize: "11.5px",
                                  fontWeight: 600,
                                  backgroundColor: payInfo.bg,
                                  color: payInfo.color,
                                  border: `1px solid ${payInfo.border}`,
                                  width: "fit-content",
                                }}
                                title={payInfo.detail}
                              >
                                <span
                                  style={{
                                    width: "6px",
                                    height: "6px",
                                    borderRadius: "50%",
                                    backgroundColor: payInfo.color,
                                  }}
                                />
                                {payInfo.label}
                              </span>
                            </td>
                            <td>
                              <span
                                style={{
                                  display: "inline-flex",
                                  alignItems: "center",
                                  padding: "3px 8px",
                                  borderRadius: "6px",
                                  fontSize: "12px",
                                  fontWeight: 600,
                                  backgroundColor: stageInfo.bg,
                                  color: stageInfo.color,
                                  border: `1px solid ${stageInfo.border}`,
                                }}
                              >
                                {stageInfo.label}
                              </span>
                            </td>
                            <td>
                              <span
                                className={`status-pill ${
                                  stockStatus === "Approved"
                                    ? "approved"
                                    : stockStatus === "Referred Back"
                                    ? "referred"
                                    : "pending"
                                }`}
                              >
                                <span className="status-dot"></span>
                                {stockStatus}
                              </span>
                            </td>
                            {renderExtraCells(order)}
                          </tr>
                        );
                      }

                      if (roleView === "production") {
                        const prodStatus = getOrderTaskStatus(order);
                        const stageInfo = getProductionStageBadgeInfo(order);
                        return (
                          <tr
                            key={order._id || order.id}
                            onClick={() => handleSelectOrder(order)}
                            style={{ cursor: "pointer" }}
                            title="Click to view order details"
                          >
                            <td>
                              <span
                                style={{
                                  display: "inline-flex",
                                  alignItems: "center",
                                  padding: "2px 7px",
                                  borderRadius: "5px",
                                  fontSize: "12px",
                                  fontWeight: 700,
                                  fontFamily: "monospace",
                                  backgroundColor: stageData.bg,
                                  color: stageData.color,
                                  border: `1px solid ${stageData.border}`,
                                  width: "fit-content",
                                }}
                              >
                                {stageData.stageId}
                              </span>
                            </td>
                            <td>
                              <span style={{ fontWeight: 600, color: "#0f172a", fontFamily: "monospace", fontSize: "13px" }}>
                                {order.orderId || "Pending ID"}
                              </span>
                            </td>
                            <td>
                              <div className="user-cell">
                                <span style={{ color: "#334155" }}>
                                  {order.employeeName || "Sales Executive"}
                                </span>
                              </div>
                            </td>
                            <td>
                              <span style={{ fontWeight: 600, color: "#1e293b" }}>
                                {order.companyName || order.clientName || "-"}
                              </span>
                            </td>
                            <td>
                              <span
                                style={{
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: "5px",
                                  padding: "2px 8px",
                                  borderRadius: "12px",
                                  fontSize: "11.5px",
                                  fontWeight: 600,
                                  backgroundColor: payInfo.bg,
                                  color: payInfo.color,
                                  border: `1px solid ${payInfo.border}`,
                                  width: "fit-content",
                                }}
                                title={payInfo.detail}
                              >
                                <span
                                  style={{
                                    width: "6px",
                                    height: "6px",
                                    borderRadius: "50%",
                                    backgroundColor: payInfo.color,
                                  }}
                                />
                                {payInfo.label}
                              </span>
                            </td>
                            <td>
                              <span
                                style={{
                                  display: "inline-flex",
                                  alignItems: "center",
                                  padding: "3px 8px",
                                  borderRadius: "6px",
                                  fontSize: "12px",
                                  fontWeight: 600,
                                  backgroundColor: stageInfo.bg,
                                  color: stageInfo.color,
                                  border: `1px solid ${stageInfo.border}`,
                                }}
                              >
                                {stageInfo.label}
                              </span>
                            </td>
                            <td>
                              <span
                                className={`status-pill ${
                                  prodStatus === "Approved"
                                    ? "approved"
                                    : prodStatus === "Referred Back"
                                    ? "referred"
                                    : "pending"
                                }`}
                              >
                                <span className="status-dot"></span>
                                {prodStatus}
                              </span>
                            </td>
                            {renderExtraCells(order)}
                          </tr>
                        );
                      }

                      /* MASTER ALL ROWS */
                      return (
                        <tr
                          key={order._id || order.id}
                          onClick={() => handleSelectOrder(order)}
                        >
                          <td>
                            <span style={{ fontFamily: "monospace", fontSize: "12.5px", color: "#64748b" }} title="Auto-generated, non-editable Task ID">
                              {taskIdDisplay}
                            </span>
                          </td>
                          <td>
                            <span
                              style={{
                                display: "inline-flex",
                                alignItems: "center",
                                padding: "2px 7px",
                                borderRadius: "5px",
                                fontSize: "12px",
                                fontWeight: 700,
                                fontFamily: "monospace",
                                backgroundColor: stageData.bg,
                                color: stageData.color,
                                border: `1px solid ${stageData.border}`,
                                width: "fit-content",
                              }}
                            >
                              {stageData.stageId}
                            </span>
                          </td>
                          <td>
                            <span style={{ fontWeight: 600, color: "#0f172a", fontFamily: "monospace", fontSize: "13px" }}>
                              {order.orderId || "Pending ID"}
                            </span>
                          </td>
                          <td>
                            <div className="client-cell">
                              <span className="client-name">
                                {order.clientName || "Unnamed Client"}
                              </span>
                              <span className="company-sub">
                                {order.companyName || "No Company"}
                              </span>
                            </div>
                          </td>
                          <td>
                            <span className="rep-name">
                              {order.employeeName || "Sales Executive"}
                            </span>
                          </td>
                          <td>
                            <span
                              style={{
                                display: "inline-flex",
                                alignItems: "center",
                                gap: "5px",
                                padding: "2px 8px",
                                borderRadius: "12px",
                                fontSize: "11.5px",
                                fontWeight: 600,
                                backgroundColor: payInfo.bg,
                                color: payInfo.color,
                                border: `1px solid ${payInfo.border}`,
                                width: "fit-content",
                              }}
                              title={payInfo.detail}
                            >
                              <span
                                style={{
                                  width: "6px",
                                  height: "6px",
                                  borderRadius: "50%",
                                  backgroundColor: payInfo.color,
                                }}
                              />
                              {payInfo.label}
                            </span>
                          </td>
                          <td>
                            <div className="stage-cell">
                              <span className="stage-tag">{order.orderStage || "Sample"}</span>
                              {order.subStage && (
                                <span className="substage-tag">{order.subStage}</span>
                              )}
                            </div>
                          </td>
                          <td>
                            <span className="qty-value">{order.totalQuantity || 0} pcs</span>
                          </td>
                          <td>
                            <span className="amount-value">
                              ₹
                              {order.netAmount
                                ? Number(order.netAmount).toLocaleString()
                                : order.totalAmount || 0}
                            </span>
                          </td>
                          <td>
                            <span className="date-value">{dateStr}</span>
                          </td>
                          <td>
                            <span
                              className={`status-pill ${st === "Approved"
                                  ? "approved"
                                  : st === "Referred Back"
                                    ? "referred"
                                    : "pending"
                                }`}
                            >
                              <span className="status-dot"></span>
                              {st}
                            </span>
                          </td>
                          {renderExtraCells(order)}
                          <td style={{ textAlign: "right" }}>
                            <button
                              type="button"
                              className="review-btn"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleSelectOrder(order);
                              }}
                            >
                              <Eye size={15} />
                              Review
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        /* VIEW MODE 2: ROLE-SPECIFIC REVIEW & APPROVAL FORM */
        <div className="approvals-container">
          {/* Top Navigation & Action Header */}
          <div className="review-top-bar">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px" }}>
              <button type="button" onClick={handleBackToList} className="back-link-btn">
                <ArrowLeft size={18} />
                <span>Back</span>
              </button>

              {!isAdminProfile && (
                <div className="review-action-buttons">
                  {roleView === "production" && (selectedOrder.productionApproval?.status === "Approved" || selectedOrder.productionTaskStage === "completed") && (
                    <span className="status-pill approved" style={{ padding: "6px 14px", fontSize: "13px" }}>
                      <span className="status-dot"></span>
                      Approved
                    </span>
                  )}
                  {roleView === "stock" && (
                    isCoordinator
                      ? (searchParams.get("route") === "staging-to-printing"
                        ? Boolean(selectedOrder.stockHandoverComplete)
                        : (selectedOrder.stockTaskStage === "staging_room" || selectedOrder.stockTaskStage === "completed" || selectedOrder.stockApproval?.status === "Approved"))
                      : ((currentTaskTab === "ready-to-pick" || currentTaskTab === "embroidery-ready-to-pick")
                        ? (selectedOrder.stockTaskStage === "staging_room" || selectedOrder.stockTaskStage === "completed" || selectedOrder.stockApproval?.status === "Approved")
                        : (selectedOrder.stockApproval?.status === "Approved" || selectedOrder.stockTaskStage === "completed"))
                  ) && (
                    <span className="status-pill approved" style={{ padding: "6px 14px", fontSize: "13px" }}>
                      <span className="status-dot"></span>
                      Submitted
                    </span>
                  )}
                  {((roleView === "stock" || roleView === "production") && currentTaskTab === "all") ? (
                    <span
                      style={{
                        fontSize: "13px",
                        color: "#475569",
                        fontWeight: 600,
                        padding: "7px 14px",
                        background: "#f8fafc",
                        border: "1px solid #cbd5e1",
                        borderRadius: "8px",
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "6px",
                      }}
                    >
                      <Eye size={15} color="#64748b" /> View Only ({roleView === "production" ? getProductionStageBadgeInfo(selectedOrder).label : getStageBadgeInfo(selectedOrder).label})
                    </span>
                  ) : (!isCoordinator && isStockProfile && (currentTaskTab === "ready-to-pick" || currentTaskTab === "embroidery-ready-to-pick") && ["sample", "partial"].includes((selectedOrder.orderStage || "sample").toLowerCase())) ? (
                    <span
                      style={{
                        fontSize: "13px",
                        color: "#7e22ce",
                        fontWeight: 600,
                        padding: "7px 14px",
                        background: "#faf5ff",
                        border: "1px solid #d8b4fe",
                        borderRadius: "8px",
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "6px",
                      }}
                    >
                      <Clock size={15} color="#7e22ce" />
                      {getStockStage(selectedOrder) === "ready_to_pick"
                        ? "Awaiting Coordinator Handover (Verification → Staging Room)"
                        : getStockStage(selectedOrder) === "staging_room"
                        ? "Moved to Staging Room by Coordinator"
                        : "Handed Over to Printing"}
                    </span>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="btn-refer-back"
                        onClick={() => handleExecutePageAction("refer_back")}
                        disabled={submittingAction}
                      >
                        <RotateCcw size={15} />
                        <span>Refer Back</span>
                      </button>
                      <button
                        type="button"
                        className="btn-save-task"
                        onClick={() => handleExecutePageAction("save")}
                        disabled={submittingAction}
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "6px",
                          background: "#ffffff",
                          color: "#0f172a",
                          border: "1px solid #cbd5e1",
                          padding: "8px 18px",
                          borderRadius: "8px",
                          fontSize: "13px",
                          fontWeight: 600,
                          cursor: submittingAction ? "not-allowed" : "pointer",
                          boxShadow: "0 1px 2px rgba(0,0,0,0.05)",
                          transition: "all 0.15s ease",
                        }}
                      >
                        <Save size={15} />
                        <span>{submittingAction ? "Saving..." : "Save"}</span>
                      </button>
                      {(() => {
                        const isReadyToPickNotReceived =
                          (currentTaskTab === "ready-to-pick" || currentTaskTab === "embroidery-ready-to-pick" || getStockStage(selectedOrder) === "ready_to_pick") &&
                          readyToPickReceived === "no";
                        const isStagingNotCorrect =
                          (currentTaskTab === "staging-room" || currentTaskTab === "embroidery-staging-room" || getStockStage(selectedOrder) === "staging_room") &&
                          stagingSampleCorrect === "no";
                        const isLogoCuttingNotReceived =
                          (currentTaskTab === "logo-cutting" || getProductionStage(selectedOrder) === "logo_cutting") &&
                          prodForm.receivedNoOfLogos === "no";
                        const isProdStagingNotCorrect =
                          (currentTaskTab === "production-staging-room" || getProductionStage(selectedOrder) === "staging_room") &&
                          prodStagingLogosCorrect === "no";

                        const isPartialStage = selectedOrder?.orderStage === "partial" || String(selectedOrder?.currentStageId || selectedOrder?.stageId || "").startsWith("PRT");
                        const isCompleteStage = selectedOrder?.orderStage === "complete" || String(selectedOrder?.currentStageId || selectedOrder?.stageId || "").startsWith("CMP");
                        const totalStockQty = selectedOrder?.totalQuantity || selectedOrder?.items?.reduce((s, it) => s + (Number(it.quantity) || 0), 0) || 0;
                        const partialBatchQty = Number(selectedOrder?.customerApprovalData?.partialQuantity) || Math.floor(totalStockQty / 2);
                        const remainingCompleteQty = Math.max(0, totalStockQty - partialBatchQty);

                        const targetBatchLimit = isCompleteStage
                          ? (Number(selectedOrder?.productionTaskData?.batchQuantity) || remainingCompleteQty || totalStockQty)
                          : isPartialStage
                          ? totalStockQty
                          : (Number(selectedOrder?.productionTaskData?.batchQuantity) || totalStockQty);

                        const isPrintedExceeded =
                          (currentTaskTab === "logo-printing" || getProductionStage(selectedOrder) === "logo_printing") &&
                          prodForm.logosPrinted !== "" &&
                          Number(prodForm.logosPrinted) > targetBatchLimit;

                        const isForCuttingExceeded =
                          (currentTaskTab === "logo-printing" || getProductionStage(selectedOrder) === "logo_printing") &&
                          prodForm.logosGivenForCutting !== "" &&
                          Number(prodForm.logosGivenForCutting) > targetBatchLimit;

                        const isCuttingGreaterThanPrinted =
                          (currentTaskTab === "logo-printing" || getProductionStage(selectedOrder) === "logo_printing") &&
                          prodForm.logosGivenForCutting !== "" &&
                          prodForm.logosPrinted !== "" &&
                          Number(prodForm.logosGivenForCutting) > Number(prodForm.logosPrinted);

                        const isCuttingReceivedExceeded =
                          (currentTaskTab === "logo-cutting" || getProductionStage(selectedOrder) === "logo_cutting") &&
                          prodForm.logosReceivedForCutting !== "" &&
                          Number(prodForm.logosReceivedForCutting) > targetBatchLimit;

                        const isCuttingSampleExceeded =
                          (currentTaskTab === "logo-cutting" || getProductionStage(selectedOrder) === "logo_cutting") &&
                          prodForm.sampleLogosCount !== "" &&
                          Number(prodForm.sampleLogosCount) > targetBatchLimit;

                        const stockBatchTarget = isCompleteStage
                          ? (Number(selectedOrder?.stockTaskData?.batchQuantity) || remainingCompleteQty || totalStockQty)
                          : (Number(selectedOrder?.stockTaskData?.batchQuantity) || partialBatchQty);
                        const stockBatchLabel = isCompleteStage ? "Complete" : "Partial";
                        const totalAllocatedStockBatch = itemsStockData.reduce((s, it) => s + (Number(it.sampleDeduction) || 0), 0);
                        const isPartialStockAllocationMismatch =
                          roleView === "stock" &&
                          (currentTaskTab === "verification" || getStockStage(selectedOrder) === "verification") &&
                          (isPartialStage || isCompleteStage) &&
                          totalAllocatedStockBatch !== stockBatchTarget;

                        const isSubmitBlocked =
                          Boolean(
                            (roleView === "stock" && (isReadyToPickNotReceived || isStagingNotCorrect || isPartialStockAllocationMismatch)) ||
                            (roleView === "production" && (
                              isLogoCuttingNotReceived ||
                              isProdStagingNotCorrect ||
                              isPrintedExceeded ||
                              isForCuttingExceeded ||
                              isCuttingGreaterThanPrinted ||
                              isCuttingReceivedExceeded ||
                              isCuttingSampleExceeded
                            ))
                          );

                        return (
                          <button
                            type="button"
                            className="btn-approve"
                            onClick={isSubmitBlocked ? undefined : () => handleExecutePageAction("submit")}
                            disabled={submittingAction || isSubmitBlocked}
                            style={
                              isSubmitBlocked
                                ? {
                                    background: "#94a3b8",
                                    borderColor: "#94a3b8",
                                    cursor: "not-allowed",
                                    opacity: 0.55,
                                    boxShadow: "none",
                                    pointerEvents: "none",
                                  }
                                : undefined
                            }
                            title={
                              isSubmitBlocked
                                ? isPrintedExceeded
                                  ? `Printed logos (${prodForm.logosPrinted} pcs) cannot exceed the needed limit of ${targetBatchLimit} pcs. Submit is disabled.`
                                  : isForCuttingExceeded
                                  ? `Logos for cutting (${prodForm.logosGivenForCutting} pcs) cannot exceed the needed limit of ${targetBatchLimit} pcs. Submit is disabled.`
                                  : isCuttingGreaterThanPrinted
                                  ? `Logos for cutting (${prodForm.logosGivenForCutting} pcs) cannot exceed printed logos (${prodForm.logosPrinted} pcs). Submit is disabled.`
                                  : isCuttingReceivedExceeded || isCuttingSampleExceeded
                                  ? `Logos count cannot exceed the batch limit of ${targetBatchLimit} pcs. Submit is disabled.`
                                  : isReadyToPickNotReceived || isStagingNotCorrect || isLogoCuttingNotReceived || isProdStagingNotCorrect
                                  ? "Sample/Logos marked as not received or incorrect. Submit is not clickable; only Save and Refer Back are available."
                                  : isPartialStockAllocationMismatch
                                  ? (totalAllocatedStockBatch > stockBatchTarget
                                      ? `Allocated ${stockBatchLabel} stock (${totalAllocatedStockBatch} pcs) exceeds the ${stockBatchLabel} batch limit of ${stockBatchTarget} pcs. Submit is disabled.`
                                      : `Total allocated ${stockBatchLabel} stock (${totalAllocatedStockBatch} pcs) must equal ${stockBatchTarget} pcs. Submit is disabled.`)
                                  : "Cannot submit with current entries."
                                : undefined
                            }
                          >
                            <CheckCircle size={15} />
                            <span>
                              {roleView === "stock"
                                ? (isCoordinator
                                  ? coordHandoverInfo.submitButtonText
                                  : (currentTaskTab === "verification" || currentTaskTab === "embroidery-verification"
                                    ? "Submit to From Stock"
                                    : currentTaskTab === "ready-to-pick" || currentTaskTab === "embroidery-ready-to-pick"
                                    ? (isOrderEmbroidery(selectedOrder) || currentTaskTab === "embroidery-ready-to-pick" ? "Submit to Embroidery Staging Room" : "Submit to Staging Room")
                                    : (currentTaskTab === "staging-room" || currentTaskTab === "embroidery-staging-room")
                                    ? "Submit Clearance"
                                    : "Submit"))
                                : (currentTaskTab === "logo-printing"
                                  ? "Submit to Logo Cutting"
                                  : currentTaskTab === "logo-cutting"
                                  ? "Submit to Staging Room"
                                  : currentTaskTab === "production-staging-room"
                                  ? "Submit Clearance"
                                  : (selectedOrder.productionApproval?.status === "Approved" || selectedOrder.productionTaskStage === "completed")
                                  ? "Update & Submit"
                                  : "Submit")}
                            </span>
                          </button>
                        );
                      })()}

                    </>
                  )}
                </div>
              )}
            </div>

            {isAdminProfile && (
              <div className="review-header-content">
                <div className="review-title-group">
                  <div className="detail-role-toggle">
                    <span className="detail-role-label">Viewing As:</span>
                    <div className="role-perspective-pills mini">
                      <button
                        type="button"
                        className={`role-pill-btn stock ${roleView === "stock" ? "active" : ""}`}
                        onClick={() => setRoleView("stock")}
                      >
                        <Boxes size={13} />
                        <span>Stock Room</span>
                      </button>
                      <button
                        type="button"
                        className={`role-pill-btn production ${roleView === "production" ? "active" : ""
                          }`}
                        onClick={() => setRoleView("production")}
                      >
                        <Cpu size={13} />
                        <span>Production Room</span>
                      </button>
                      <button
                        type="button"
                        className={`role-pill-btn admin ${roleView === "all" ? "active" : ""}`}
                        onClick={() => setRoleView("all")}
                      >
                        <Layers size={13} />
                        <span>All</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* ACTION BUTTONS ON TOP (Only Admin can approve; Refer Back is removed completely) */}
                <div className="review-action-buttons">
                  <button
                    type="button"
                    className="btn-approve"
                    onClick={() => handleApprovalAction("Approved")}
                    disabled={submittingAction}
                  >
                    <CheckCircle size={16} />
                    <span>{submittingAction ? "Processing..." : "Approve"}</span>
                  </button>
                </div>
              </div>
            )}
          </div>



          {/* =========================================================================
              CASE 1: STOCK ROOM MANAGER VIEW
              Fields:
              - Order ID
              - Employee Name
              - Date when the lead was created
              - All the items that are in the "Add Item" field in the create lead form
              - Refer Back and Approve buttons
             ========================================================================= */}
          {roleView === "stock" && (
            <div className="review-form-wrapper">
              {(() => {
                const activeStockStage = currentTaskTab === "all"
                  ? getStockStage(selectedOrder)
                  : (currentTaskTab === "verification" || currentTaskTab === "embroidery-verification"
                    ? "verification"
                    : currentTaskTab === "ready-to-pick" || currentTaskTab === "embroidery-ready-to-pick"
                    ? "ready_to_pick"
                    : "staging_room");
                const isSampleStockFromStockLocked =
                  !isCoordinator &&
                  isStockProfile &&
                  currentTaskTab === "ready-to-pick" &&
                  ["sample", "partial"].includes((selectedOrder?.orderStage || "sample").toLowerCase());
                const isViewOnlyStock =
                  currentTaskTab === "all" ||
                  isSampleStockFromStockLocked ||
                  (isCoordinator
                    ? (searchParams.get("route") === "staging-to-printing"
                        ? Boolean(selectedOrder?.stockHandoverComplete)
                        : getStockStage(selectedOrder) === "completed")
                    : getStockStage(selectedOrder) === "completed");
                const stageBadge = getStageBadgeInfo(selectedOrder);
                const isPartial = selectedOrder?.orderStage === "partial" || String(selectedOrder?.currentStageId || selectedOrder?.stageId || "").startsWith("PRT");
                const isComplete = selectedOrder?.orderStage === "complete" || String(selectedOrder?.currentStageId || selectedOrder?.stageId || "").startsWith("CMP");
                const totalStockQty = selectedOrder?.totalQuantity || selectedOrder?.items?.reduce((s, it) => s + (Number(it.quantity) || 0), 0) || 0;
                const explicitBatchQty = Number(selectedOrder?.stockTaskData?.batchQuantity) || Number(selectedOrder?.customerApprovalData?.partialQuantity);
                const targetBatchQty = explicitBatchQty > 0
                  ? explicitBatchQty
                  : isPartial
                  ? Math.floor(totalStockQty / 2)
                  : isComplete
                  ? Math.max(0, totalStockQty - (Number(selectedOrder?.customerApprovalData?.partialQuantity) || 0))
                  : totalStockQty;
                const itemsToRender = itemsStockData.length > 0
                  ? itemsStockData
                  : (Array.isArray(selectedOrder.items) && selectedOrder.items.length > 0
                    ? selectedOrder.items.map((it, idx) => ({
                        id: it.id || it._id || idx,
                        item: it.item || it.enterItem || it.itemType || "Apparel Item",
                        printingType: it.printingType || "",
                        sublimationOption: it.sublimationOption || it.sublimation || "",
                        fabric: it.fabric || "-",
                        quantity: it.quantity || 0,
                        size: it.size || "M",
                        color: it.color || "-",
                        isStockAvailable: true,
                        notInStockCount: "",
                        sampleDeduction: 0,
                        stockDepreciation: `${it.quantity || 0} pcs`,
                      }))
                    : [{
                        id: 0,
                        item: selectedOrder.item || "Apparel Item",
                        printingType: selectedOrder.printingType || "",
                        sublimationOption: selectedOrder.sublimationOption || selectedOrder.sublimation || "",
                        fabric: selectedOrder.fabric || "-",
                        quantity: selectedOrder.totalQuantity || 100,
                        size: "M",
                        color: "-",
                        isStockAvailable: true,
                        notInStockCount: "",
                        sampleDeduction: 0,
                        stockDepreciation: `${selectedOrder.totalQuantity || 100} pcs`,
                      }]);

                const totalAllocatedBatch = itemsToRender.reduce((sum, it) => sum + (Number(it.sampleDeduction) || 0), 0);
                const allocationDiff = targetBatchQty - totalAllocatedBatch;

                const hasSublimation = itemsToRender.some(
                  (it) =>
                    String(it.printingType || "").toLowerCase().trim() === "sublimation" ||
                    (it.sublimationOption && it.sublimationOption !== "-" && it.sublimationOption !== "") ||
                    (it.sublimation && it.sublimation !== "-" && it.sublimation !== "")
                );

                return (
                  <div className="form-card">
                    {/* Header */}
                    <div className="form-card-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                        <Package size={18} />
                        <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 700, color: "#1e293b" }}>
                          {isCoordinator
                            ? coordHandoverInfo.cardTitle
                            : (currentTaskTab === "verification" || currentTaskTab === "embroidery-verification"
                              ? "Verification"
                              : currentTaskTab === "ready-to-pick" || currentTaskTab === "embroidery-ready-to-pick"
                              ? "From Stock"
                              : currentTaskTab === "staging-room" || currentTaskTab === "embroidery-staging-room"
                              ? (isOrderEmbroidery(selectedOrder) || currentTaskTab === "embroidery-staging-room" ? "Embroidery Staging Room" : "Staging Room")
                              : `Overview (${stageBadge.label})`)}
                        </h3>
                      </div>
                      {currentTaskTab === "all" && (
                        <span
                          style={{
                            fontSize: "12px",
                            fontWeight: 600,
                            padding: "4px 10px",
                            borderRadius: "6px",
                            backgroundColor: "#f8fafc",
                            color: "#334155",
                            border: "1px solid #e2e8f0",
                          }}
                        >
                          Stage: {stageBadge.label}
                        </span>
                      )}
                    </div>

                    {/* 1. ORDER & LEAD DETAILS */}
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "16px", marginBottom: "20px" }}>
                      <div className="form-field">
                        <label style={{ fontSize: "13px", fontWeight: 600, color: "#475569", marginBottom: "6px" }}>Stage ID</label>
                        <input
                          type="text"
                          readOnly
                          value={getStageId(selectedOrder) || "Pending Stage ID"}
                          className="read-only-input bold"
                          style={{ fontSize: "14px", fontFamily: "monospace" }}
                        />
                      </div>

                      <div className="form-field">
                        <label style={{ fontSize: "13px", fontWeight: 600, color: "#475569", marginBottom: "6px" }}>Base Order ID</label>
                        <input
                          type="text"
                          readOnly
                          value={selectedOrder.orderId || "Pending Order ID"}
                          className="read-only-input bold"
                          style={{ fontSize: "14px", fontFamily: "monospace" }}
                        />
                      </div>

                      <div className="form-field">
                        <label style={{ fontSize: "13px", fontWeight: 600, color: "#475569", marginBottom: "6px" }}>Employee Name</label>
                        <input
                          type="text"
                          readOnly
                          value={selectedOrder.employeeName || "Sales Executive"}
                          className="read-only-input bold"
                          style={{ fontSize: "14px" }}
                        />
                      </div>

                      <div className="form-field">
                        <label style={{ fontSize: "13px", fontWeight: 600, color: "#475569", marginBottom: "6px" }}>Company Name</label>
                        <input
                          type="text"
                          readOnly
                          value={selectedOrder.companyName || selectedOrder.clientName || "-"}
                          className="read-only-input bold"
                          style={{ fontSize: "14px" }}
                        />
                      </div>

                      <div className="form-field">
                        <label style={{ fontSize: "13px", fontWeight: 600, color: "#475569", marginBottom: "6px" }}>Date</label>
                        <input
                          type="text"
                          readOnly
                          value={formatLeadDate(selectedOrder.createdAt)}
                          className="read-only-input bold"
                          style={{ fontSize: "14px" }}
                        />
                      </div>

                      <div className="form-field">
                        <label style={{ fontSize: "13px", fontWeight: 600, color: "#475569", marginBottom: "6px" }}>Assigned To</label>
                        {isViewOnlyStock ? (
                          <input
                            type="text"
                            readOnly
                            value={stockAssignedTo || (isCoordinator ? (currentUser?.name || "Alex Rivera (Coordinator)") : "Unassigned")}
                            className="read-only-input bold"
                            style={{ fontSize: "14px", backgroundColor: "#f8fafc" }}
                          />
                        ) : (
                          <select
                            value={stockAssignedTo || (isCoordinator ? (currentUser?.name || "Alex Rivera (Coordinator)") : "")}
                            onChange={(e) => setStockAssignedTo(e.target.value)}
                            style={{
                              width: "100%",
                              padding: "8px 12px",
                              borderRadius: "6px",
                              border: "1px solid #cbd5e1",
                              backgroundColor: "#ffffff",
                              fontSize: "13.5px",
                              fontWeight: 600,
                              color: "#0f172a",
                              outline: "none",
                              boxSizing: "border-box"
                            }}
                          >
                            <option value="">-- Unassigned (Optional) --</option>
                            {isCoordinator && currentUser?.name && !employeeList.includes(currentUser.name) && (
                              <option value={currentUser.name}>{currentUser.name}</option>
                            )}
                            {employeeList.map((name) => (
                              <option key={name} value={name}>{name}</option>
                            ))}
                          </select>
                        )}
                      </div>
                    </div>

                    {/* BATCH ALLOCATION SUMMARY BANNER (For Partial & Complete Runs) */}
                    {(isPartial || isComplete) && (
                      <div
                        style={{
                          marginBottom: "16px",
                          padding: "12px 16px",
                          borderRadius: "8px",
                          backgroundColor: allocationDiff === 0 ? "#f0fdf4" : allocationDiff > 0 ? "#fffbeb" : "#fef2f2",
                          border: `1px solid ${allocationDiff === 0 ? "#bbf7d0" : allocationDiff > 0 ? "#fde68a" : "#fecaca"}`,
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          flexWrap: "wrap",
                          gap: "10px",
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                          <Package size={17} color={allocationDiff === 0 ? "#15803d" : allocationDiff > 0 ? "#b45309" : "#dc2626"} />
                          <div>
                            <span style={{ fontSize: "13.5px", fontWeight: 700, color: "#1e293b" }}>
                              {isPartial ? "Partial Batch Garment Allocation:" : "Remaining Complete Batch Garment Allocation:"}
                            </span>
                            <span style={{ fontSize: "13px", marginLeft: "8px", color: "#334155" }}>
                              Target: <strong>{targetBatchQty} pcs</strong> {isPartial ? "(Partial Batch Limit)" : "(Remaining Complete Batch)"} &nbsp;|&nbsp;
                              Currently Allocated: <strong style={{ color: allocationDiff === 0 ? "#15803d" : allocationDiff > 0 ? "#b45309" : "#dc2626" }}>{totalAllocatedBatch} pcs</strong>
                            </span>
                          </div>
                        </div>

                        <span
                          style={{
                            fontSize: "12px",
                            fontWeight: 700,
                            padding: "4px 12px",
                            borderRadius: "6px",
                            backgroundColor: allocationDiff === 0 ? "#dcfce7" : allocationDiff > 0 ? "#fef3c7" : "#fee2e2",
                            color: allocationDiff === 0 ? "#15803d" : allocationDiff > 0 ? "#b45309" : "#dc2626",
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "5px",
                          }}
                        >
                          {allocationDiff === 0
                            ? "✓ Fully Allocated"
                            : allocationDiff > 0
                            ? `⚠ ${allocationDiff} pcs remaining to allocate across items`
                            : `⚠ ${Math.abs(allocationDiff)} pcs over target`}
                        </span>
                      </div>
                    )}

                    {/* 2. ITEMS ATTACHED TABLE (Stage-Specific Columns) */}
                    <div className="table-responsive" style={activeStockStage === "ready_to_pick" ? { overflowX: "hidden", width: "100%" } : {}}>
                      <table className="items-review-table stock-review-table" style={activeStockStage === "ready_to_pick" ? { width: "100%", tableLayout: "fixed" } : {}}>
                        <thead>
                          {activeStockStage === "verification" ? (
                            <tr>
                              <th style={{ minWidth: "36px", textAlign: "center", padding: "10px 6px", fontSize: "12.5px" }}>S.N</th>
                              <th style={{ minWidth: "90px", padding: "10px 8px", fontSize: "12.5px" }}>Item</th>
                              <th style={{ minWidth: "75px", padding: "10px 8px", fontSize: "12.5px" }}>Printing Type</th>
                              {hasSublimation && (
                                <th style={{ minWidth: "65px", padding: "10px 8px", fontSize: "12.5px" }}>Sublimation</th>
                              )}
                              <th style={{ minWidth: "65px", padding: "10px 8px", fontSize: "12.5px" }}>Fabric</th>
                              <th style={{ minWidth: "65px", padding: "10px 8px", fontSize: "12.5px" }}>Quantity</th>
                              <th style={{ minWidth: "40px", padding: "10px 8px", fontSize: "12.5px" }}>Size</th>
                              <th style={{ minWidth: "55px", padding: "10px 8px", fontSize: "12.5px" }}>Color</th>
                              <th style={{ minWidth: "120px", padding: "10px 8px", fontSize: "12.5px" }}>Stock Available</th>
                              <th style={{ minWidth: "100px", padding: "10px 8px", fontSize: "12.5px" }}>Deficit</th>
                              <th style={{ minWidth: "110px", padding: "10px 8px", fontSize: "12.5px" }}>{isPartial ? "For Partial (pcs)" : isComplete ? "For Remaining (pcs)" : "For Sample (pcs)"}</th>
                              <th style={{ minWidth: "160px", padding: "10px 8px", fontSize: "12.5px" }}>Depreciation Note</th>
                            </tr>
                          ) : activeStockStage === "ready_to_pick" ? (
                            <tr>
                              <th style={{ width: "4%", textAlign: "center", padding: "7px 3px", fontSize: "11.5px" }}>S.N</th>
                              <th style={{ width: "18%", padding: "7px 6px", fontSize: "11.5px" }}>Item</th>
                              <th style={{ width: hasSublimation ? "11%" : "14%", padding: "7px 6px", fontSize: "11.5px" }}>Printing Type</th>
                              {hasSublimation && (
                                <th style={{ width: "9%", padding: "7px 5px", fontSize: "11.5px" }}>Sublimation</th>
                              )}
                              <th style={{ width: "10%", padding: "7px 5px", fontSize: "11.5px" }}>Fabric</th>
                              <th style={{ width: "8%", padding: "7px 5px", fontSize: "11.5px" }}>Qty</th>
                              <th style={{ width: "6%", padding: "7px 4px", fontSize: "11.5px" }}>Size</th>
                              <th style={{ width: "7%", padding: "7px 5px", fontSize: "11.5px" }}>Color</th>
                              <th style={{ width: "12%", padding: "7px 5px", fontSize: "11.5px" }}>Stock Status</th>
                              <th style={{ width: "10%", padding: "7px 5px", fontSize: "11.5px" }}>{isPartial ? "For Partial" : isComplete ? "For Remaining" : "For Sample"}</th>
                              <th style={{ width: "12%", padding: "7px 5px", fontSize: "11.5px" }}>Depreciation</th>
                            </tr>
                          ) : (
                            <tr>
                              <th style={{ minWidth: "36px", textAlign: "center", padding: "10px 6px", fontSize: "12.5px" }}>S.N</th>
                              <th style={{ minWidth: "90px", padding: "10px 8px", fontSize: "12.5px" }}>Item</th>
                              <th style={{ minWidth: "75px", padding: "10px 8px", fontSize: "12.5px" }}>Printing Type</th>
                              {hasSublimation && (
                                <th style={{ minWidth: "65px", padding: "10px 8px", fontSize: "12.5px" }}>Sublimation</th>
                              )}
                              <th style={{ minWidth: "65px", padding: "10px 8px", fontSize: "12.5px" }}>Fabric</th>
                              <th style={{ minWidth: "65px", padding: "10px 8px", fontSize: "12.5px" }}>Quantity</th>
                              <th style={{ minWidth: "40px", padding: "10px 8px", fontSize: "12.5px" }}>Size</th>
                              <th style={{ minWidth: "55px", padding: "10px 8px", fontSize: "12.5px" }}>Color</th>
                              <th style={{ minWidth: "120px", padding: "10px 8px", fontSize: "12.5px" }}>Stock Status</th>
                              <th style={{ minWidth: "100px", padding: "10px 8px", fontSize: "12.5px" }}>{isPartial ? "For Partial" : isComplete ? "For Remaining" : "For Sample"}</th>
                              <th style={{ minWidth: "130px", padding: "10px 8px", fontSize: "12.5px" }}>Pickup Status</th>
                            </tr>
                          )}
                        </thead>
                        <tbody>
                          {itemsToRender.map((it, idx) => {
                            const isAvail = it.isStockAvailable !== false;
                            const samplePcs = Number(it.sampleDeduction) || 0;
                            const deficitPcs = it.notInStockCount || "";
                            const deficitNum = Number(deficitPcs) || 0;

                            const partialDed = it.partialDeduction !== undefined
                              ? Number(it.partialDeduction)
                              : (isComplete ? (selectedOrder.customerApprovalData?.partialQuantity ? (idx === 0 ? Number(selectedOrder.customerApprovalData.partialQuantity) : 0) : 0) : 0);

                            const remainingToComplete = it.remainingToComplete !== undefined
                              ? Number(it.remainingToComplete)
                              : (isComplete ? Math.max(0, (Number(it.quantity) || 0) - partialDed) : (Number(it.quantity) || 0));

                            const isYetToBeCompleted = isComplete
                              ? (remainingToComplete > 0 || samplePcs > 0)
                              : isPartial
                              ? (activeStockStage === "verification" ? true : samplePcs > 0)
                              : true;

                            const rem = isAvail ? Math.max(0, (Number(it.quantity) || 0) - samplePcs) : Math.max(0, (Number(it.quantity) || 0) - deficitNum - samplePcs);
                            const rawDeprec = it.stockDepreciation;
                            const deprecNote = (!rawDeprec || /full\s*stock|deficit|giving|available/i.test(rawDeprec))
                              ? `${rem} pcs`
                              : rawDeprec;

                            return (
                              <tr
                                key={it.id || idx}
                                style={{
                                  borderBottom: "1px solid #e2e8f0",
                                  backgroundColor: isYetToBeCompleted ? "#f0fdf4" : "#f8fafc",
                                  borderLeft: isYetToBeCompleted ? "4px solid #10b981" : "4px solid #cbd5e1",
                                  opacity: isYetToBeCompleted ? 1 : 0.65,
                                  transition: "all 0.15s ease",
                                }}
                              >
                                <td style={{ textAlign: "center", padding: "10px 6px", fontSize: "13.5px", color: isYetToBeCompleted ? "#0f172a" : "#94a3b8", fontWeight: isYetToBeCompleted ? 700 : 500 }}>
                                  {idx + 1}
                                </td>
                                <td className="item-name-cell" style={{ padding: "10px 8px", fontSize: "13.5px", color: isYetToBeCompleted ? "#0f172a" : "#64748b", fontWeight: isYetToBeCompleted ? 700 : 500 }}>
                                  <span>{it.item || it.enterItem || it.itemType || "Apparel Item"}</span>
                                  {isComplete && (
                                    isYetToBeCompleted ? (
                                      <span style={{ marginLeft: "8px", display: "inline-block", padding: "2px 7px", borderRadius: "4px", background: "#dcfce7", border: "1px solid #86efac", color: "#15803d", fontSize: "11px", fontWeight: 700 }}>
                                        ● To Verify ({remainingToComplete} pcs)
                                      </span>
                                    ) : (
                                      <span style={{ marginLeft: "8px", display: "inline-block", padding: "2px 7px", borderRadius: "4px", background: "#f1f5f9", border: "1px solid #cbd5e1", color: "#64748b", fontSize: "11px", fontWeight: 600 }}>
                                        ✓ Completed in Partial ({partialDed} pcs)
                                      </span>
                                    )
                                  )}
                                  {isPartial && (
                                    samplePcs > 0 ? (
                                      <span style={{ marginLeft: "8px", display: "inline-block", padding: "2px 7px", borderRadius: "4px", background: "#dcfce7", border: "1px solid #86efac", color: "#15803d", fontSize: "11px", fontWeight: 700 }}>
                                        ● For Partial ({samplePcs} pcs)
                                      </span>
                                    ) : (
                                      <span style={{ marginLeft: "8px", display: "inline-block", padding: "2px 7px", borderRadius: "4px", background: "#f1f5f9", border: "1px solid #cbd5e1", color: "#64748b", fontSize: "11px", fontWeight: 500 }}>
                                        {activeStockStage === "verification" ? "0 pcs allocated" : "0 pcs (In Complete Stage)"}
                                      </span>
                                    )
                                  )}
                                </td>
                                <td style={{ padding: "9px 8px", fontSize: "13.5px", color: isYetToBeCompleted ? "#334155" : "#94a3b8" }}>{formatPrintingType(it.printingType)}</td>
                                {hasSublimation && (
                                  <td style={{ padding: "9px 8px", fontSize: "13.5px", color: isYetToBeCompleted ? "#334155" : "#94a3b8" }}>{it.sublimationOption || it.sublimation || "-"}</td>
                                )}
                                <td style={{ padding: "9px 8px", fontSize: "13.5px", color: isYetToBeCompleted ? "#334155" : "#94a3b8" }}>{it.fabric || "-"}</td>
                                <td style={{ padding: "9px 8px", fontSize: "13.5px", verticalAlign: "middle" }}>
                                  {(() => {
                                    const matched = getOrderItemReservations(it, idx);
                                    const resQty = matched.reduce((a, b) => a + (b.quantity || 0), 0);
                                    return (
                                      <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "nowrap" }}>
                                        <span style={{ fontWeight: isYetToBeCompleted ? 700 : 500, color: isYetToBeCompleted ? "#0f172a" : "#94a3b8" }}>
                                          {it.quantity ? `${it.quantity} pcs` : "0 pcs"}
                                        </span>
                                        {resQty > 0 && (
                                          <span style={{
                                            fontSize: "11px",
                                            fontWeight: 600,
                                            color: "#166534",
                                            background: "#dcfce7",
                                            padding: "1px 6px",
                                            borderRadius: "4px",
                                            whiteSpace: "nowrap"
                                          }}>
                                            {resQty} reserved
                                          </span>
                                        )}
                                        {roleView === "stock" && (
                                          <button
                                            type="button"
                                            onClick={() => handleOpenReserveModal(it, idx)}
                                            style={{
                                              background: "none",
                                              border: "none",
                                              padding: "0 2px",
                                              color: "#2563eb",
                                              fontSize: "11.5px",
                                              fontWeight: 600,
                                              cursor: "pointer",
                                              textDecoration: "underline",
                                              whiteSpace: "nowrap"
                                            }}
                                            title="Reserve stock for this garment item"
                                          >
                                            Reserve
                                          </button>
                                        )}
                                      </div>
                                    );
                                  })()}
                                </td>
                                <td style={{ padding: "9px 8px", fontSize: "13.5px", color: isYetToBeCompleted ? "#334155" : "#94a3b8" }}>{it.size || "M"}</td>
                                <td style={{ padding: "9px 8px", fontSize: "13.5px", color: isYetToBeCompleted ? "#334155" : "#94a3b8" }}>{it.color || "-"}</td>

                                {activeStockStage === "verification" ? (
                                  <>
                                    {/* Stock Available */}
                                    <td style={{ verticalAlign: "middle", padding: "9px 8px" }}>
                                      {!isYetToBeCompleted ? (
                                        <span style={{ display: "inline-block", padding: "4px 8px", borderRadius: "5px", background: "#f1f5f9", border: "1px solid #e2e8f0", color: "#64748b", fontSize: "12px", fontWeight: 600 }}>
                                          {isComplete ? "Already Fulfilled" : "In Complete Stage"}
                                        </span>
                                      ) : isViewOnlyStock ? (
                                        <span style={{ fontWeight: 600, color: "#1e293b", fontSize: "13px" }}>
                                          {isAvail ? "In Stock" : "Deficit"}
                                        </span>
                                      ) : (
                                        <select
                                          value={isAvail ? "yes" : "no"}
                                          onChange={(e) => handleItemStockChange(idx, "isStockAvailable", e.target.value === "yes")}
                                          style={{
                                            padding: "7px 10px",
                                            borderRadius: "6px",
                                            border: "1px solid #cbd5e1",
                                            fontSize: "13.5px",
                                            fontWeight: 500,
                                            color: "#1e293b",
                                            backgroundColor: "#ffffff",
                                            outline: "none",
                                            width: "100%",
                                            minWidth: "115px",
                                            boxSizing: "border-box"
                                          }}
                                        >
                                          <option value="yes">In Stock</option>
                                          <option value="no">Deficit</option>
                                        </select>
                                      )}
                                    </td>

                                    {/* Depreciation / Deficit */}
                                    <td style={{ verticalAlign: "middle", padding: "9px 8px" }}>
                                      {!isYetToBeCompleted ? (
                                        <span style={{ color: "#94a3b8", fontSize: "13px" }}>-</span>
                                      ) : isAvail ? (
                                        <span style={{ color: "#475569", fontSize: "13px", fontWeight: 500 }}>
                                          Full ({isComplete ? remainingToComplete : (it.quantity || 0)} pcs)
                                        </span>
                                      ) : (
                                        isViewOnlyStock ? (
                                          <span style={{ color: "#1e293b", fontWeight: 600, fontSize: "13px" }}>
                                            {deficitPcs ? `${deficitPcs} pcs` : "Deficit"}
                                          </span>
                                        ) : (
                                          <input
                                            type="number"
                                            min="1"
                                            placeholder="Deficit"
                                            value={deficitPcs}
                                            onChange={(e) => handleItemStockChange(idx, "notInStockCount", e.target.value)}
                                            style={{
                                              width: "100%",
                                              padding: "7px 10px",
                                              borderRadius: "6px",
                                              border: "1px solid #cbd5e1",
                                              backgroundColor: "#ffffff",
                                              fontSize: "13.5px",
                                              fontWeight: 500,
                                              color: "#1e293b",
                                              outline: "none",
                                              boxSizing: "border-box"
                                            }}
                                          />
                                        )
                                      )}
                                    </td>

                                    {/* How many given for sample / batch */}
                                    <td style={{ verticalAlign: "middle", padding: "9px 8px" }}>
                                      {!isYetToBeCompleted ? (
                                        <span style={{ fontWeight: 600, fontSize: "13px", color: "#94a3b8" }}>
                                          0 pcs
                                        </span>
                                      ) : isViewOnlyStock ? (
                                        <span style={{ fontWeight: 600, fontSize: "13.5px", color: "#1e293b" }}>
                                          {samplePcs} pcs
                                        </span>
                                      ) : (
                                        <input
                                          type="number"
                                          min="0"
                                          max={isComplete ? remainingToComplete : (Number(it.quantity) || 0)}
                                          value={it.sampleDeduction ?? 0}
                                          onChange={(e) => handleItemStockChange(idx, "sampleDeduction", e.target.value)}
                                          style={{
                                            width: "100%",
                                            maxWidth: "80px",
                                            padding: "7px 8px",
                                            borderRadius: "6px",
                                            border: "1px solid #86efac",
                                            fontSize: "13.5px",
                                            fontWeight: 700,
                                            color: "#15803d",
                                            backgroundColor: "#ffffff",
                                            outline: "none",
                                            textAlign: "center",
                                            boxSizing: "border-box"
                                          }}
                                        />
                                      )}
                                    </td>

                                    {/* Stock Depreciation Note */}
                                    <td style={{ verticalAlign: "middle", padding: "9px 8px" }}>
                                      {!isYetToBeCompleted ? (
                                        <span style={{ fontSize: "12.5px", color: "#94a3b8" }}>
                                          {isComplete ? "0 pcs (Fulfilled in Partial)" : `${it.quantity || 0} pcs (In Complete Stage)`}
                                        </span>
                                      ) : isViewOnlyStock ? (
                                        <span style={{ fontSize: "13px", fontWeight: 600, color: "#1e293b" }}>
                                          {deprecNote}
                                        </span>
                                      ) : (
                                        <input
                                          type="text"
                                          value={deprecNote}
                                          onChange={(e) => handleItemStockChange(idx, "stockDepreciation", e.target.value)}
                                          placeholder={`${rem} pcs`}
                                          style={{
                                            width: "100%",
                                            minWidth: "130px",
                                            padding: "7px 10px",
                                            borderRadius: "6px",
                                            border: "1px solid #cbd5e1",
                                            fontSize: "13.5px",
                                            fontWeight: 600,
                                            color: "#1e293b",
                                            backgroundColor: "#ffffff",
                                            outline: "none",
                                            boxSizing: "border-box"
                                          }}
                                        />
                                      )}
                                    </td>
                                  </>
                                ) : activeStockStage === "ready_to_pick" ? (
                                  <>
                                    {/* Stock Status from Verification */}
                                    <td style={{ verticalAlign: "middle", padding: "7px 5px", fontSize: "12px" }}>
                                      {!isYetToBeCompleted ? (
                                        <span style={{ color: "#94a3b8", fontSize: "11.5px" }}>Fulfilled in Partial</span>
                                      ) : (
                                        <span style={{ color: "#1e293b", fontWeight: 600 }}>
                                          {isAvail ? "In Stock" : `Deficit (${deficitPcs || "0"})`}
                                        </span>
                                      )}
                                    </td>

                                    {/* Given for Sample / Batch */}
                                    <td style={{ verticalAlign: "middle", padding: "7px 5px", fontSize: "12px" }}>
                                      {!isYetToBeCompleted ? (
                                        <span style={{ color: "#94a3b8" }}>0 pcs</span>
                                      ) : (
                                        <span style={{ display: "inline-block", padding: "2px 6px", borderRadius: "4px", background: "#dcfce7", color: "#15803d", fontWeight: 700 }}>
                                          {samplePcs} pcs
                                        </span>
                                      )}
                                    </td>

                                    {/* Depreciation Note */}
                                    <td style={{ verticalAlign: "middle", padding: "7px 5px", fontSize: "12px", wordBreak: "break-word" }}>
                                      {!isYetToBeCompleted ? (
                                        <span style={{ color: "#94a3b8" }}>-</span>
                                      ) : (
                                        <span style={{ color: "#1e293b", fontWeight: 500 }}>
                                          {deprecNote}
                                        </span>
                                      )}
                                    </td>
                                  </>
                                ) : (
                                  <>
                                    {/* Stock Status */}
                                    <td style={{ verticalAlign: "middle", padding: "9px 8px" }}>
                                      {!isYetToBeCompleted ? (
                                        <span style={{ color: "#94a3b8", fontSize: "12px" }}>Fulfilled in Partial</span>
                                      ) : (
                                        <span style={{ color: "#1e293b", fontWeight: 600, fontSize: "13px" }}>
                                          {isAvail ? "In Stock" : `Deficit (${deficitPcs || 0} pcs)`}
                                        </span>
                                      )}
                                    </td>

                                    {/* Given for Sample / Batch */}
                                    <td style={{ verticalAlign: "middle", padding: "9px 8px" }}>
                                      {!isYetToBeCompleted ? (
                                        <span style={{ color: "#94a3b8" }}>0 pcs</span>
                                      ) : (
                                        <span style={{ display: "inline-block", padding: "2px 7px", borderRadius: "4px", background: "#dcfce7", color: "#15803d", fontWeight: 700, fontSize: "13px" }}>
                                          {samplePcs} pcs
                                        </span>
                                      )}
                                    </td>

                                    {/* Ready to Pick Status */}
                                    <td style={{ verticalAlign: "middle", padding: "9px 8px" }}>
                                      {!isYetToBeCompleted ? (
                                        <span style={{ color: "#94a3b8" }}>-</span>
                                      ) : (
                                        <span style={{ color: "#1e293b", fontWeight: 600, fontSize: "13px" }}>
                                          {selectedOrder.stockTaskData?.readyToPickReceived !== false
                                            ? "Received"
                                            : `Deficit (${selectedOrder.stockTaskData?.readyToPickNotReceivedCount || 0} pcs)`}
                                        </span>
                                      )}
                                    </td>
                                  </>
                                )}
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    {/* STOCK VERIFICATION ATTACHMENTS (DTF & Embroidery) */}
                    {activeStockStage === "verification" && (
                      <div
                        style={{
                          marginTop: "14px",
                          paddingTop: "12px",
                          borderTop: "1px solid #e2e8f0"
                        }}
                      >
                        <StageAttachmentField
                          showPrevious={false}
                          showUpload={true}
                          readOnly={isViewOnlyStock}
                          attachments={stockVerificationAttachments}
                          uploadLabel="Verification Attachments (Optional):"
                          inputId="stockVerificationUploadInput"
                          onAddFiles={(files) => setStockVerificationAttachments((prev) => [...prev, ...files])}
                          onRemoveFile={(idx) => setStockVerificationAttachments((prev) => prev.filter((_, i) => i !== idx))}
                          onPreview={openAttachmentPreview}
                        />
                      </div>
                    )}

                    {/* READY TO PICK CLEARANCE & MULTI-FILE ATTACHMENT */}
                    {(activeStockStage === "ready_to_pick" || isCoordinator) && (
                      <div
                        style={{
                          marginTop: "14px",
                          paddingTop: "12px",
                          borderTop: "1px solid #e2e8f0"
                        }}
                      >

                        {/* STAGING ROOM INFORMATION CARD (Shown in Coordinator's From Staging Room to Printing) */}
                        {isCoordinator && (searchParams.get("route") === "staging-to-printing" || coordHandoverInfo.route === "staging-to-printing") && (
                          <div
                            style={{
                              background: "#f8fafc",
                              border: "1px solid #cbd5e1",
                              borderRadius: "10px",
                              padding: "14px 16px",
                              marginBottom: "16px",
                            }}
                          >
                            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "8px", marginBottom: "10px" }}>
                              <div style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "14px", fontWeight: 700, color: "#1e293b" }}>
                                <Boxes size={16} color="#047857" />
                                <span>Staging Room Information (Verified by Stock Room)</span>
                              </div>
                              <span
                                style={{
                                  fontSize: "11.5px",
                                  fontWeight: 700,
                                  padding: "3px 9px",
                                  borderRadius: "6px",
                                  background: selectedOrder.stockTaskData?.stagingSampleCorrect === false ? "#fef2f2" : "#dcfce7",
                                  color: selectedOrder.stockTaskData?.stagingSampleCorrect === false ? "#dc2626" : "#15803d",
                                  border: `1px solid ${selectedOrder.stockTaskData?.stagingSampleCorrect === false ? "#fecaca" : "#86efac"}`,
                                }}
                              >
                                {selectedOrder.stockTaskData?.stagingSampleCorrect === false
                                  ? `Deficit (${selectedOrder.stockTaskData?.stagingNotReceivedCount || 0} pcs)`
                                  : "✓ Staging Room Cleared"}
                              </span>
                            </div>

                            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: "12px", fontSize: "13px", color: "#334155" }}>
                              <div>
                                Sample Received Correct?:{" "}
                                <strong style={{ color: selectedOrder.stockTaskData?.stagingSampleCorrect === false ? "#dc2626" : "#15803d" }}>
                                  {selectedOrder.stockTaskData?.stagingSampleCorrect === false
                                    ? `No (Deficit: ${selectedOrder.stockTaskData?.stagingNotReceivedCount || 0} pcs)`
                                    : "Yes"}
                                </strong>
                              </div>
                              <div>
                                Approved By: <strong>{selectedOrder.stockApproval?.author || "Elena Rostova"}</strong>
                              </div>
                              <div>
                                Staging Approved Date:{" "}
                                <strong>
                                  {selectedOrder.stockApproval?.updatedAt
                                    ? formatLeadDate(selectedOrder.stockApproval.updatedAt)
                                    : (selectedOrder.stockTaskData?.stagingApprovedAt ? formatLeadDate(selectedOrder.stockTaskData.stagingApprovedAt) : "Recently Cleared")}
                                </strong>
                              </div>
                            </div>

                            {(selectedOrder.stockApproval?.note || selectedOrder.stockTaskData?.note) && (
                              <div style={{ marginTop: "10px", fontSize: "12.5px", color: "#334155", background: "#ffffff", padding: "8px 12px", borderRadius: "6px", border: "1px solid #e2e8f0" }}>
                                <strong>Staging Room Remarks:</strong> &ldquo;{selectedOrder.stockApproval?.note || selectedOrder.stockTaskData?.note}&rdquo;
                              </div>
                            )}
                          </div>
                        )}

                        {/* Directional Pickup & Handover Route Banner */}
                        <div
                          style={{
                            background: "linear-gradient(135deg, #eff6ff 0%, #f0fdf4 100%)",
                            border: "1px solid #bfdbfe",
                            borderRadius: "10px",
                            padding: "12px 16px",
                            marginBottom: "16px",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            flexWrap: "wrap",
                            gap: "10px",
                          }}
                        >
                          <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
                            <span
                              style={{
                                background: "#0284c7",
                                color: "#ffffff",
                                padding: "5px 12px",
                                borderRadius: "6px",
                                fontSize: "11.5px",
                                fontWeight: 700,
                                textTransform: "uppercase",
                                letterSpacing: "0.4px",
                              }}
                            >
                              📍 Pick From: {(isCoordinator ? coordHandoverInfo.pickFrom : "Stock Room (Verified)").toUpperCase()}
                            </span>

                            <ArrowRight size={16} color="#64748b" />

                            <span
                              style={{
                                background: "#059669",
                                color: "#ffffff",
                                padding: "5px 12px",
                                borderRadius: "6px",
                                fontSize: "11.5px",
                                fontWeight: 700,
                                textTransform: "uppercase",
                                letterSpacing: "0.4px",
                              }}
                            >
                              🎯 Deliver To: {(isCoordinator ? coordHandoverInfo.deliverTo : (isOrderEmbroidery(selectedOrder) ? "Embroidery Staging Room" : "Production Printing Floor")).toUpperCase()}
                            </span>
                          </div>

                          <div style={{ fontSize: "12px", color: "#334155", fontWeight: 600 }}>
                            Coordinator Task Handover
                          </div>
                        </div>

                        {/* Question: Sample Received? */}
                        <div style={{ marginBottom: "16px" }}>
                          <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#475569", marginBottom: "8px" }}>
                            {isPartial ? `Partial Batch Received? (${targetBatchQty} pcs)` : isComplete ? `Remaining Batch Received? (${targetBatchQty} pcs)` : "Sample Received?"}
                          </label>
                          {isViewOnlyStock ? (
                            <span style={{ fontWeight: 600, color: "#1e293b", fontSize: "13.5px" }}>
                              {readyToPickReceived === "yes" ? "Yes" : `No (${readyToPickNotReceivedCount || 0} pcs)`}
                            </span>
                          ) : (
                            <div style={{ display: "flex", gap: "12px", alignItems: "center" }}>
                              <button
                                type="button"
                                onClick={() => setReadyToPickReceived("yes")}
                                style={{
                                  padding: "8px 18px",
                                  borderRadius: "6px",
                                  fontSize: "13.5px",
                                  fontWeight: 600,
                                  border: readyToPickReceived === "yes" ? "2px solid #0f172a" : "1px solid #cbd5e1",
                                  background: "#ffffff",
                                  color: "#0f172a",
                                  cursor: "pointer",
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: "6px"
                                }}
                              >
                                <CheckCircle size={15} />
                                Yes
                              </button>

                              <button
                                type="button"
                                onClick={() => setReadyToPickReceived("no")}
                                style={{
                                  padding: "8px 18px",
                                  borderRadius: "6px",
                                  fontSize: "13.5px",
                                  fontWeight: 600,
                                  border: readyToPickReceived === "no" ? "2px solid #0f172a" : "1px solid #cbd5e1",
                                  background: "#ffffff",
                                  color: "#0f172a",
                                  cursor: "pointer",
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: "6px"
                                }}
                              >
                                <AlertCircle size={15} />
                                No
                              </button>
                            </div>
                          )}
                        </div>

                        {/* PER-STAGE ATTACHMENTS: Strict next-stage visibility + upload for next stage */}
                        {(() => {
                          const isStagingToPrint =
                            isCoordinator &&
                            (searchParams.get("route") === "staging-to-printing" ||
                              coordHandoverInfo.route === "staging-to-printing");
                          const isEmb = isOrderEmbroidery(selectedOrder) || currentTaskTab.startsWith("embroidery-");
                          const currFiles = isStagingToPrint
                            ? coordStagingToPrintingAttachments
                            : coordVerificationToStagingAttachments;

                          return (
                            <StageAttachmentField
                              showPrevious={true}
                              previousLabel={
                                isStagingToPrint
                                  ? (isEmb ? "Attachments from Embroidery Staging Room:" : "Attachments from Stock Staging Room:")
                                  : "Attachments from Stock Verification:"
                              }
                              previousAttachments={
                                isStagingToPrint ? stockStagingRoomAttachments : stockVerificationAttachments
                              }
                              showUpload={true}
                              readOnly={isViewOnlyStock}
                              attachments={currFiles}
                              uploadLabel={
                                isCoordinator
                                  ? "Coordinator Handover Attachments (Optional):"
                                  : "From Stock Attachments (Optional):"
                              }
                              inputId={isStagingToPrint ? "coordStagingToPrintUploadInput" : "coordVerifToStagingUploadInput"}
                              onAddFiles={(files) => {
                                if (isStagingToPrint) {
                                  setCoordStagingToPrintingAttachments((prev) => [...prev, ...files]);
                                } else {
                                  setCoordVerificationToStagingAttachments((prev) => [...prev, ...files]);
                                }
                              }}
                              onRemoveFile={(idx) => {
                                if (isStagingToPrint) {
                                  setCoordStagingToPrintingAttachments((prev) => prev.filter((_, i) => i !== idx));
                                } else {
                                  setCoordVerificationToStagingAttachments((prev) => prev.filter((_, i) => i !== idx));
                                }
                              }}
                              onPreview={openAttachmentPreview}
                            />
                          );
                        })()}

                        {/* IF NO: How many not received */}
                        {readyToPickReceived === "no" && (
                          <div style={{ marginTop: "16px" }}>
                            <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#475569", marginBottom: "6px" }}>
                              Quantity Not Received:
                            </label>
                            {isViewOnlyStock ? (
                              <span style={{ fontWeight: 600, color: "#1e293b", fontSize: "14px" }}>
                                {readyToPickNotReceivedCount || 0} pcs
                              </span>
                            ) : (
                              <div style={{ maxWidth: "240px" }}>
                                <input
                                  type="number"
                                  min="1"
                                  placeholder="Quantity"
                                  value={readyToPickNotReceivedCount}
                                  onChange={(e) => setReadyToPickNotReceivedCount(e.target.value)}
                                  style={{
                                    width: "100%",
                                    padding: "8px 12px",
                                    borderRadius: "6px",
                                    border: "1px solid #cbd5e1",
                                    fontSize: "13.5px",
                                    fontWeight: 500,
                                    color: "#1e293b",
                                    background: "#ffffff",
                                    outline: "none"
                                  }}
                                />
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    {/* STAGING ROOM CLEARANCE & VERIFICATION */}
                    {activeStockStage === "staging_room" && (
                      <div
                        style={{
                          marginTop: "24px",
                          paddingTop: "20px",
                          borderTop: "1px solid #e2e8f0",
                          display: "flex",
                          flexDirection: "column",
                          gap: "18px"
                        }}
                      >
                        {/* Attachments: Show only previous stage (Coordinator / From Stock) + upload for Staging Room */}
                        <StageAttachmentField
                          showPrevious={true}
                          previousLabel={
                            isOrderEmbroidery(selectedOrder) || currentTaskTab === "embroidery-staging-room"
                              ? "Attachments from From Stock:"
                              : "Attachments from Coordinator (From Verification to Staging Room):"
                          }
                          previousAttachments={coordVerificationToStagingAttachments}
                          showUpload={true}
                          readOnly={isViewOnlyStock}
                          attachments={stockStagingRoomAttachments}
                          uploadLabel="Staging Room Attachments (Optional):"
                          inputId="stockStagingRoomUploadInput"
                          onAddFiles={(files) => setStockStagingRoomAttachments((prev) => [...prev, ...files])}
                          onRemoveFile={(idx) => setStockStagingRoomAttachments((prev) => prev.filter((_, i) => i !== idx))}
                          onPreview={openAttachmentPreview}
                        />

                        {/* Staging Room Verification Box */}
                        <div>
                          <h4
                            style={{
                              margin: "0 0 14px 0",
                              fontSize: "15px",
                              fontWeight: 600,
                              color: "#1e293b",
                              display: "flex",
                              alignItems: "center",
                              gap: "8px"
                            }}
                          >
                            <Boxes size={17} />
                            Staging Verification
                          </h4>

                          {/* Question: Sample Received Correct? */}
                          <div style={{ marginBottom: "16px" }}>
                            <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#475569", marginBottom: "8px" }}>
                              {isPartial ? `Partial Batch Received Correct? (${targetBatchQty} pcs)` : isComplete ? `Remaining Batch Received Correct? (${targetBatchQty} pcs)` : "Sample Received Correct?"}
                            </label>
                            {isViewOnlyStock ? (
                              <span style={{ fontWeight: 600, color: "#1e293b", fontSize: "13.5px" }}>
                                {stagingSampleCorrect === "yes" ? "Yes" : `No (${stagingNotReceivedCount || 0} pcs)`}
                              </span>
                            ) : (
                              <div style={{ display: "flex", gap: "12px", alignItems: "center" }}>
                                <button
                                  type="button"
                                  onClick={() => setStagingSampleCorrect("yes")}
                                  style={{
                                    padding: "8px 18px",
                                    borderRadius: "6px",
                                    fontSize: "13.5px",
                                    fontWeight: 600,
                                    border: stagingSampleCorrect === "yes" ? "2px solid #0f172a" : "1px solid #cbd5e1",
                                    background: "#ffffff",
                                    color: "#0f172a",
                                    cursor: "pointer",
                                    display: "inline-flex",
                                    alignItems: "center",
                                    gap: "6px"
                                  }}
                                >
                                  <CheckCircle size={15} />
                                  Yes
                                </button>

                                <button
                                  type="button"
                                  onClick={() => setStagingSampleCorrect("no")}
                                  style={{
                                    padding: "8px 18px",
                                    borderRadius: "6px",
                                    fontSize: "13.5px",
                                    fontWeight: 600,
                                    border: stagingSampleCorrect === "no" ? "2px solid #0f172a" : "1px solid #cbd5e1",
                                    background: "#ffffff",
                                    color: "#0f172a",
                                    cursor: "pointer",
                                    display: "inline-flex",
                                    alignItems: "center",
                                    gap: "6px"
                                  }}
                                >
                                  <AlertCircle size={15} />
                                  No
                                </button>
                              </div>
                            )}
                          </div>

                          {/* IF NO: How many not received */}
                          {stagingSampleCorrect === "no" && (
                            <div style={{ marginTop: "16px" }}>
                              <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#475569", marginBottom: "6px" }}>
                                Quantity Not Received:
                              </label>
                              {isViewOnlyStock ? (
                                <span style={{ fontWeight: 600, color: "#1e293b", fontSize: "14px" }}>
                                  {stagingNotReceivedCount || 0} pcs
                                </span>
                              ) : (
                                <div style={{ maxWidth: "240px" }}>
                                  <input
                                    type="number"
                                    min="1"
                                    placeholder="Quantity"
                                    value={stagingNotReceivedCount}
                                    onChange={(e) => setStagingNotReceivedCount(e.target.value)}
                                    style={{
                                      width: "100%",
                                      padding: "8px 12px",
                                      borderRadius: "6px",
                                      border: "1px solid #cbd5e1",
                                      fontSize: "13.5px",
                                      fontWeight: 500,
                                      color: "#1e293b",
                                      background: "#ffffff",
                                      outline: "none"
                                    }}
                                  />
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    )}

                    
                {/* ACTIVE STOCK RESERVATIONS FOR THIS ORDER */}
                {orderReservations.length > 0 && (
                  <div style={{
                    marginTop: "14px",
                    padding: "10px 14px",
                    background: "#f8fafc",
                    border: "1px solid #e2e8f0",
                    borderRadius: "8px",
                    display: "flex",
                    flexDirection: "column",
                    gap: "8px"
                  }}>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                      <span style={{ fontSize: "12.5px", fontWeight: 600, color: "#334155" }}>
                        Active Reservations ({orderReservations.reduce((acc, r) => acc + (r.quantity || 0), 0)} pcs)
                      </span>
                    </div>

                    <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                      {orderReservations.map((r) => (
                        <div key={r._id} style={{
                          background: "#ffffff",
                          border: "1px solid #e2e8f0",
                          borderRadius: "6px",
                          padding: "7px 12px",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: "10px",
                          fontSize: "12.5px"
                        }}>
                          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap", color: "#334155" }}>
                            <strong style={{ color: "#0f172a" }}>{r.quantity} pcs</strong>
                            <span>{r.product}</span>
                            <span style={{ color: "#64748b" }}>• {r.colour}, Size {r.size}</span>
                            {(() => {
                              const days = Math.floor((Date.now() - new Date(r.createdAt).getTime()) / (1000 * 60 * 60 * 24));
                              const isOverdue = days >= 5;
                              return isOverdue ? (
                                <span style={{
                                  fontSize: "11px",
                                  fontWeight: 700,
                                  color: "#dc2626",
                                  background: "#fef2f2",
                                  border: "1px solid #fecaca",
                                  padding: "1px 6px",
                                  borderRadius: "4px",
                                  whiteSpace: "nowrap"
                                }}>
                                  🚨 Day {days} (Overdue ≥5d)
                                </span>
                              ) : (
                                <span style={{
                                  fontSize: "11px",
                                  fontWeight: 500,
                                  color: "#64748b",
                                  background: "#f1f5f9",
                                  padding: "1px 6px",
                                  borderRadius: "4px",
                                  whiteSpace: "nowrap"
                                }}>
                                  {days === 0 ? "Reserved today" : `Day ${days} of 5`}
                                </span>
                              );
                            })()}
                            {r.notes && (
                              <span style={{ color: "#94a3b8", fontSize: "11.5px" }}>— Note: {r.notes}</span>
                            )}
                          </div>
                          {roleView === "stock" && (
                            <button
                              type="button"
                              onClick={() => handleOpenReleaseModal(r)}
                              style={{
                                padding: "2px 8px",
                                borderRadius: "4px",
                                border: "1px solid #fecaca",
                                background: "#ffffff",
                                color: "#dc2626",
                                fontSize: "11.5px",
                                fontWeight: 500,
                                cursor: "pointer",
                                flexShrink: 0
                              }}
                              title="Release this reservation back to stock"
                            >
                              Release
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                    {/* REMARKS */}
                    <div style={{ marginTop: "22px" }}>
                      <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#475569", marginBottom: "6px" }}>
                        Remarks:
                      </label>
                      <textarea
                        rows={2}
                        placeholder="Enter remarks..."
                        value={stockNote}
                        onChange={(e) => setStockNote(e.target.value)}
                        disabled={isViewOnlyStock}
                        style={{
                          width: "100%",
                          padding: "10px 12px",
                          borderRadius: "8px",
                          border: "1px solid #cbd5e1",
                          fontSize: "13.5px",
                          color: "#1e293b",
                          backgroundColor: "#ffffff",
                          outline: "none",
                          resize: "vertical",
                          boxSizing: "border-box"
                        }}
                      />
                    </div>
                  </div>
                );
              })()}

              {/* Audit Trail / History */}
              {selectedOrder.approvalComments && selectedOrder.approvalComments.length > 0 && (
                <div className="comment-history-list" style={{ marginTop: "20px" }}>
                  <h4 className="history-title">Activity & Review History</h4>
                  <div className="timeline-items">
                    {selectedOrder.approvalComments.map((entry, idx) => (
                      <div key={idx} className="timeline-item">
                        <div
                          className={`timeline-indicator ${
                            entry.status === "Approved" ? "approved" : "referred"
                          }`}
                        >
                          {entry.status === "Approved" ? (
                            <CheckCircle size={14} />
                          ) : (
                            <RotateCcw size={14} />
                          )}
                        </div>
                        <div className="timeline-body">
                          <div className="timeline-header">
                            <span className="timeline-author">
                              {entry.author || "Stock Manager"}
                            </span>
                            <span className="timeline-role">({entry.role || "Stock Room"})</span>
                            <span
                              className={`timeline-action-tag ${
                                entry.status === "Approved" ? "approved" : "referred"
                              }`}
                            >
                              {entry.status}
                            </span>
                            <span className="timeline-time">
                              {entry.createdAt
                                ? new Date(entry.createdAt).toLocaleString()
                                : "Recently"}
                            </span>
                          </div>
                          <p className="timeline-comment-text">{entry.comment}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}


            </div>
          )}

          {/* =========================================================================
              CASE 2: PRODUCTION ROOM MANAGER VIEW
              Fields:
              - Order ID
              - Employee Name
              - Company Name
              - Date of created lead
              - Attachment & Logo Name
              - Logos Needed, Printed, Cut / Given, Sample
              - Remarks / Feedback
             ========================================================================= */}
          {roleView === "production" && (
            <div className="review-form-wrapper">
              {(() => {
                const activeProdStage = currentTaskTab === "all"
                  ? getProductionStage(selectedOrder)
                  : (currentTaskTab === "logo-printing"
                    ? "logo_printing"
                    : currentTaskTab === "logo-cutting"
                    ? "logo_cutting"
                    : "staging_room");
                const isViewOnlyProd = currentTaskTab === "all" || getProductionStage(selectedOrder) === "completed";
                const stageBadge = getProductionStageBadgeInfo(selectedOrder);
                const isPartial = selectedOrder?.orderStage === "partial" || String(selectedOrder?.currentStageId || selectedOrder?.stageId || "").startsWith("PRT");
                const isComplete = selectedOrder?.orderStage === "complete" || String(selectedOrder?.currentStageId || selectedOrder?.stageId || "").startsWith("CMP");
                const totalStockQty = selectedOrder?.totalQuantity || selectedOrder?.items?.reduce((s, it) => s + (Number(it.quantity) || 0), 0) || 0;
                const explicitBatchQty = Number(selectedOrder?.productionTaskData?.batchQuantity) || Number(selectedOrder?.customerApprovalData?.partialQuantity);
                const targetBatchQty = isPartial
                  ? totalStockQty
                  : isComplete
                  ? (Number(selectedOrder?.productionTaskData?.batchQuantity) || Math.max(0, totalStockQty - (Number(selectedOrder?.customerApprovalData?.partialQuantity) || 0)) || totalStockQty)
                  : (explicitBatchQty > 0 ? explicitBatchQty : totalStockQty);

                const logoDesignFile = selectedOrder.logoDesign || selectedOrder.attachment;
                const logoDesignName = selectedOrder.logoDesignName || selectedOrder.attachmentName || "Logo Design";
                const digitalDesignFile = selectedOrder.digitalDesign;
                const digitalDesignName = selectedOrder.digitalDesignName || "Digital Design";

                return (
                  <div className="form-card">
                    {/* Header */}
                    <div className="form-card-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                        <Cpu size={18} />
                        <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 700, color: "#1e293b" }}>
                          {currentTaskTab === "logo-printing"
                            ? "Logo Printing"
                            : currentTaskTab === "logo-cutting"
                            ? "Logo Cutting"
                            : currentTaskTab === "production-staging-room"
                            ? "Staging Room"
                            : `Production (${stageBadge.label})`}
                        </h3>
                      </div>
                      <span
                        style={{
                          fontSize: "12px",
                          fontWeight: 600,
                          padding: "3px 10px",
                          borderRadius: "6px",
                          background: "#f8fafc",
                          color: "#334155",
                          border: "1px solid #cbd5e1"
                        }}
                      >
                        Stage: {stageBadge.label}
                      </span>
                    </div>

                    {/* 1. ORDER & LEAD DETAILS */}
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "16px", marginBottom: "20px" }}>
                      <div className="form-field">
                        <label style={{ fontSize: "13px", fontWeight: 600, color: "#475569", marginBottom: "6px" }}>Stage ID</label>
                        <input
                          type="text"
                          readOnly
                          value={getStageId(selectedOrder) || "Pending Stage ID"}
                          className="read-only-input bold"
                          style={{ fontSize: "14px", fontFamily: "monospace" }}
                        />
                      </div>

                      <div className="form-field">
                        <label style={{ fontSize: "13px", fontWeight: 600, color: "#475569", marginBottom: "6px" }}>Base Order ID</label>
                        <input
                          type="text"
                          readOnly
                          value={selectedOrder.orderId || "Pending Order ID"}
                          className="read-only-input bold"
                          style={{ fontSize: "14px", fontFamily: "monospace" }}
                        />
                      </div>

                      <div className="form-field">
                        <label style={{ fontSize: "13px", fontWeight: 600, color: "#475569", marginBottom: "6px" }}>Employee Name</label>
                        <input
                          type="text"
                          readOnly
                          value={selectedOrder.employeeName || "Sales Executive"}
                          className="read-only-input bold"
                          style={{ fontSize: "14px" }}
                        />
                      </div>

                      <div className="form-field">
                        <label style={{ fontSize: "13px", fontWeight: 600, color: "#475569", marginBottom: "6px" }}>Company Name</label>
                        <input
                          type="text"
                          readOnly
                          value={selectedOrder.companyName || selectedOrder.clientName || "-"}
                          className="read-only-input bold"
                          style={{ fontSize: "14px" }}
                        />
                      </div>

                      <div className="form-field">
                        <label style={{ fontSize: "13px", fontWeight: 600, color: "#475569", marginBottom: "6px" }}>Date</label>
                        <input
                          type="text"
                          readOnly
                          value={formatLeadDate(selectedOrder.createdAt)}
                          className="read-only-input bold"
                          style={{ fontSize: "14px" }}
                        />
                      </div>

                      <div className="form-field">
                        <label style={{ fontSize: "13px", fontWeight: 600, color: "#475569", marginBottom: "6px" }}>Assigned To</label>
                        {isViewOnlyProd ? (
                          <input
                            type="text"
                            readOnly
                            value={prodForm.assignedTo || "Unassigned"}
                            className="read-only-input bold"
                            style={{ fontSize: "14px", backgroundColor: "#f8fafc" }}
                          />
                        ) : (
                          <select
                            value={prodForm.assignedTo || ""}
                            onChange={(e) => setProdForm({ ...prodForm, assignedTo: e.target.value })}
                            style={{
                              width: "100%",
                              padding: "8px 12px",
                              borderRadius: "6px",
                              border: "1px solid #cbd5e1",
                              backgroundColor: "#ffffff",
                              fontSize: "13.5px",
                              fontWeight: 600,
                              color: "#0f172a",
                              outline: "none",
                              boxSizing: "border-box"
                            }}
                          >
                            <option value="">-- Unassigned (Optional) --</option>
                            {employeeList.map((name) => (
                              <option key={name} value={name}>{name}</option>
                            ))}
                          </select>
                        )}
                      </div>
                    </div>

                    {/* STAGE 1: LOGO PRINTING FIELDS */}
                    <div style={{ marginBottom: "20px", borderTop: "1px solid #e2e8f0", paddingTop: "18px" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "14px" }}>
                        <Printer size={16} color="#334155" />
                        <h4 style={{ margin: 0, fontSize: "14px", fontWeight: 700, color: "#1e293b" }}>
                          {currentTaskTab === "logo-cutting" || activeProdStage === "logo_cutting"
                            ? "Data from Logo Printing"
                            : "Logo Printing"}
                        </h4>
                      </div>

                      {/* Attachments: Both Logo Design and Digital Design */}
                      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px", marginBottom: "16px" }}>
                        {/* Logo Design Attachment */}
                        <div className="form-field">
                          <label style={{ fontSize: "13px", fontWeight: 600, color: "#475569", marginBottom: "6px" }}>
                            Logo Design
                          </label>
                          <div
                            style={{
                              padding: "8px 12px",
                              borderRadius: "8px",
                              border: "1px solid #cbd5e1",
                              backgroundColor: "#ffffff",
                              minHeight: "42px",
                              display: "flex",
                              alignItems: "center"
                            }}
                          >
                            {logoDesignFile ? (
                              <button
                                type="button"
                                onClick={() => openAttachmentPreview(logoDesignFile, logoDesignName || "Logo Design")}
                                style={{
                                  border: "none",
                                  background: "transparent",
                                  padding: 0,
                                  cursor: "pointer",
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: "6px",
                                  color: "#2563eb",
                                  fontSize: "13.5px",
                                  fontWeight: 600,
                                  textDecoration: "underline"
                                }}
                              >
                                <Paperclip size={15} />
                                <span>{logoDesignName}</span>
                              </button>
                            ) : (
                              <span style={{ fontSize: "13px", color: "#94a3b8" }}>
                                No file
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Digital Design Attachment */}
                        <div className="form-field">
                          <label style={{ fontSize: "13px", fontWeight: 600, color: "#475569", marginBottom: "6px" }}>
                            Digital Design
                          </label>
                          <div
                            style={{
                              padding: "8px 12px",
                              borderRadius: "8px",
                              border: "1px solid #cbd5e1",
                              backgroundColor: "#ffffff",
                              minHeight: "42px",
                              display: "flex",
                              alignItems: "center"
                            }}
                          >
                            {digitalDesignFile ? (
                              <button
                                type="button"
                                onClick={() => openAttachmentPreview(digitalDesignFile, digitalDesignName || "Digital Design")}
                                style={{
                                  border: "none",
                                  background: "transparent",
                                  padding: 0,
                                  cursor: "pointer",
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: "6px",
                                  color: "#2563eb",
                                  fontSize: "13.5px",
                                  fontWeight: 600,
                                  textDecoration: "underline"
                                }}
                              >
                                <Paperclip size={15} />
                                <span>{digitalDesignName}</span>
                              </button>
                            ) : (
                              <span style={{ fontSize: "13px", color: "#94a3b8" }}>
                                No file
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Logo Name, Needs by Client, Printed, Giving for Cutting */}
                      <div className="form-grid-4">
                        {/* Logo Name */}
                        <div className="form-field">
                          <label style={{ fontSize: "13px", fontWeight: 600, color: "#475569", marginBottom: "6px" }}>
                            Logo Name
                          </label>
                          <input
                            type="text"
                            readOnly
                            value={selectedOrder.logoName || "Plain / No Logo"}
                            className="read-only-input bold"
                            style={{ fontSize: "14px" }}
                          />
                        </div>

                        {/* Logo Needs by Client */}
                        <div className="form-field">
                          <label style={{ fontSize: "13px", fontWeight: 600, color: "#475569", marginBottom: "6px" }}>
                            {isPartial ? "Logos Needed (Full Order)" : isComplete ? "Logos Needed (Remaining Batch)" : "Logos Needed"}
                          </label>
                          <input
                            type="text"
                            readOnly
                            value={`${targetBatchQty} pcs`}
                            className="read-only-input bold"
                            style={{ fontSize: "14px" }}
                          />
                        </div>

                        {/* Logo Printed */}
                        <div className="form-field">
                          <label style={{ fontSize: "13px", fontWeight: 600, color: "#475569", marginBottom: "6px" }}>
                            Printed (pcs)
                          </label>
                          {isViewOnlyProd || activeProdStage !== "logo_printing" ? (
                            <input
                              type="text"
                              readOnly
                              value={prodForm.logosPrinted !== "" && prodForm.logosPrinted !== undefined && prodForm.logosPrinted !== null ? `${prodForm.logosPrinted} pcs` : "-"}
                              className="read-only-input bold"
                              style={{ fontSize: "14px" }}
                            />
                          ) : (
                            <div>
                              <input
                                type="number"
                                min="0"
                                max={targetBatchQty}
                                placeholder={`Enter printed... (max ${targetBatchQty})`}
                                value={prodForm.logosPrinted}
                                onChange={(e) => setProdForm({ ...prodForm, logosPrinted: e.target.value })}
                                onBlur={(e) => {
                                  const val = Number(e.target.value);
                                  if (e.target.value !== "" && val > targetBatchQty) {
                                    setProdForm((prev) => ({ ...prev, logosPrinted: targetBatchQty }));
                                  }
                                }}
                                style={{
                                  width: "100%",
                                  padding: "8px 12px",
                                  borderRadius: "8px",
                                  border: (prodForm.logosPrinted !== "" && Number(prodForm.logosPrinted) > targetBatchQty) ? "1.5px solid #ef4444" : "1px solid #cbd5e1",
                                  fontSize: "14px",
                                  fontWeight: 600,
                                  color: "#1e293b",
                                  backgroundColor: (prodForm.logosPrinted !== "" && Number(prodForm.logosPrinted) > targetBatchQty) ? "#fef2f2" : "#ffffff",
                                  outline: "none",
                                  boxSizing: "border-box"
                                }}
                              />
                              {prodForm.logosPrinted !== "" && Number(prodForm.logosPrinted) > targetBatchQty && (
                                <p style={{ margin: "4px 0 0", fontSize: "11.5px", color: "#dc2626", fontWeight: 600 }}>
                                  ⚠️ Cannot exceed needed limit ({targetBatchQty} pcs)
                                </p>
                              )}
                            </div>
                          )}
                        </div>

                        {/* Logo Giving for Cutting */}
                        <div className="form-field">
                          <label style={{ fontSize: "13px", fontWeight: 600, color: "#475569", marginBottom: "6px" }}>
                            For Cutting (pcs)
                          </label>
                          {isViewOnlyProd || activeProdStage !== "logo_printing" ? (
                            <input
                              type="text"
                              readOnly
                              value={prodForm.logosGivenForCutting !== "" && prodForm.logosGivenForCutting !== undefined && prodForm.logosGivenForCutting !== null ? `${prodForm.logosGivenForCutting} pcs` : "-"}
                              className="read-only-input bold"
                              style={{ fontSize: "14px" }}
                            />
                          ) : (
                            <div>
                              <input
                                type="number"
                                min="0"
                                max={targetBatchQty}
                                placeholder={`Enter for cutting... (max ${targetBatchQty})`}
                                value={prodForm.logosGivenForCutting}
                                onChange={(e) => setProdForm({ ...prodForm, logosGivenForCutting: e.target.value })}
                                onBlur={(e) => {
                                  const val = Number(e.target.value);
                                  if (e.target.value !== "" && val > targetBatchQty) {
                                    setProdForm((prev) => ({ ...prev, logosGivenForCutting: targetBatchQty }));
                                  }
                                }}
                                style={{
                                  width: "100%",
                                  padding: "8px 12px",
                                  borderRadius: "8px",
                                  border: ((prodForm.logosGivenForCutting !== "" && Number(prodForm.logosGivenForCutting) > targetBatchQty) || (prodForm.logosGivenForCutting !== "" && prodForm.logosPrinted !== "" && Number(prodForm.logosGivenForCutting) > Number(prodForm.logosPrinted))) ? "1.5px solid #ef4444" : "1px solid #cbd5e1",
                                  fontSize: "14px",
                                  fontWeight: 600,
                                  color: "#1e293b",
                                  backgroundColor: ((prodForm.logosGivenForCutting !== "" && Number(prodForm.logosGivenForCutting) > targetBatchQty) || (prodForm.logosGivenForCutting !== "" && prodForm.logosPrinted !== "" && Number(prodForm.logosGivenForCutting) > Number(prodForm.logosPrinted))) ? "#fef2f2" : "#ffffff",
                                  outline: "none",
                                  boxSizing: "border-box"
                                }}
                              />
                              {prodForm.logosGivenForCutting !== "" && Number(prodForm.logosGivenForCutting) > targetBatchQty ? (
                                <p style={{ margin: "4px 0 0", fontSize: "11.5px", color: "#dc2626", fontWeight: 600 }}>
                                  ⚠️ Cannot exceed needed limit ({targetBatchQty} pcs)
                                </p>
                              ) : prodForm.logosGivenForCutting !== "" && prodForm.logosPrinted !== "" && Number(prodForm.logosGivenForCutting) > Number(prodForm.logosPrinted) ? (
                                <p style={{ margin: "4px 0 0", fontSize: "11.5px", color: "#dc2626", fontWeight: 600 }}>
                                  ⚠️ Cannot exceed printed logos ({prodForm.logosPrinted} pcs)
                                </p>
                              ) : null}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Logo Printing Upload Attachments (visible in Logo Cutting) */}
                      {(activeProdStage === "logo_printing" || currentTaskTab === "logo-printing") && (
                        <StageAttachmentField
                          showPrevious={false}
                          showUpload={true}
                          readOnly={isViewOnlyProd || activeProdStage !== "logo_printing"}
                          attachments={prodLogoPrintingAttachments}
                          uploadLabel="Logo Printing Attachments (Optional):"
                          inputId="prodLogoPrintingUploadInput"
                          onAddFiles={(files) => setProdLogoPrintingAttachments((prev) => [...prev, ...files])}
                          onRemoveFile={(idx) => setProdLogoPrintingAttachments((prev) => prev.filter((_, i) => i !== idx))}
                          onPreview={openAttachmentPreview}
                        />
                      )}
                    </div>

                    {/* STAGE 2: LOGO CUTTING SECTION */}
                    {(activeProdStage === "logo_cutting" ||
                      currentTaskTab === "logo-cutting" ||
                      activeProdStage === "staging_room" ||
                      currentTaskTab === "production-staging-room" ||
                      (currentTaskTab === "all" && ["logo_cutting", "staging_room", "completed"].includes(selectedOrder.productionTaskStage))) && (
                      <div style={{ marginBottom: "20px", borderTop: "1px solid #e2e8f0", paddingTop: "18px" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "14px" }}>
                          <Scissors size={16} color="#334155" />
                          <h4 style={{ margin: 0, fontSize: "14px", fontWeight: 700, color: "#1e293b" }}>
                            Logo Cutting
                          </h4>
                        </div>

                        {/* Received No. of Logos: Yes or No */}
                        <div style={{ marginBottom: "16px", background: "#f8fafc", padding: "12px 14px", borderRadius: "8px", border: "1px solid #e2e8f0" }}>
                          <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#334155", marginBottom: "8px" }}>
                            Received No. of Logos?
                          </label>
                          {isViewOnlyProd || activeProdStage !== "logo_cutting" ? (
                            <span style={{ fontWeight: 600, color: "#1e293b", fontSize: "13.5px" }}>
                              {prodForm.receivedNoOfLogos === "no" ? "No" : "Yes"}
                            </span>
                          ) : (
                            <div style={{ display: "flex", gap: "20px", alignItems: "center" }}>
                              <label style={{ display: "inline-flex", alignItems: "center", gap: "6px", cursor: "pointer", fontSize: "13.5px", fontWeight: 600, color: "#1e293b" }}>
                                <input
                                  type="radio"
                                  name="receivedNoOfLogos"
                                  value="yes"
                                  checked={prodForm.receivedNoOfLogos !== "no"}
                                  onChange={() => setProdForm((prev) => ({ ...prev, receivedNoOfLogos: "yes" }))}
                                  style={{ accentColor: "#2563eb", cursor: "pointer" }}
                                />
                                <span>Yes</span>
                              </label>
                              <label style={{ display: "inline-flex", alignItems: "center", gap: "6px", cursor: "pointer", fontSize: "13.5px", fontWeight: 600, color: "#1e293b" }}>
                                <input
                                  type="radio"
                                  name="receivedNoOfLogos"
                                  value="no"
                                  checked={prodForm.receivedNoOfLogos === "no"}
                                  onChange={() => setProdForm((prev) => ({ ...prev, receivedNoOfLogos: "no" }))}
                                  style={{ accentColor: "#2563eb", cursor: "pointer" }}
                                />
                                <span>No</span>
                              </label>
                            </div>
                          )}
                          {prodForm.receivedNoOfLogos === "no" && !isViewOnlyProd && (
                            <div style={{ marginTop: "10px", padding: "8px 12px", borderRadius: "6px", background: "#fef2f2", border: "1px solid #fecaca", color: "#dc2626", fontSize: "12.5px", fontWeight: 500 }}>
                              Logos marked as not received. Please provide remarks below and click <strong>Refer Back</strong> to send this order back to Logo Printing.
                            </div>
                          )}
                        </div>

                        {/* Cutting Fields: Received for Cutting, Giving for Sample */}
                        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "16px" }}>
                          {/* How many logo received for cutting */}
                          <div className="form-field">
                            <label style={{ fontSize: "13px", fontWeight: 600, color: "#475569", marginBottom: "6px" }}>
                              {isPartial ? "Received for Cutting (Full Order)" : isComplete ? "Received for Cutting (Remaining Batch)" : "Received for Cutting (pcs)"}
                            </label>
                            {isViewOnlyProd || activeProdStage !== "logo_cutting" ? (
                              <input
                                type="text"
                                readOnly
                                value={`${prodForm.logosReceivedForCutting || prodForm.logosGivenForCutting || targetBatchQty} pcs`}
                                className="read-only-input bold"
                                style={{ fontSize: "14px" }}
                              />
                            ) : (
                              <div>
                                <input
                                  type="number"
                                  min="0"
                                  max={targetBatchQty}
                                  value={prodForm.logosReceivedForCutting}
                                  onChange={(e) => setProdForm({ ...prodForm, logosReceivedForCutting: e.target.value })}
                                  onBlur={(e) => {
                                    const val = Number(e.target.value);
                                    if (e.target.value !== "" && val > targetBatchQty) {
                                      setProdForm((prev) => ({ ...prev, logosReceivedForCutting: targetBatchQty }));
                                    }
                                  }}
                                  style={{
                                    width: "100%",
                                    padding: "8px 12px",
                                    borderRadius: "8px",
                                    border: (prodForm.logosReceivedForCutting !== "" && Number(prodForm.logosReceivedForCutting) > targetBatchQty) ? "1.5px solid #ef4444" : "1px solid #cbd5e1",
                                    fontSize: "14px",
                                    fontWeight: 600,
                                    color: "#1e293b",
                                    backgroundColor: (prodForm.logosReceivedForCutting !== "" && Number(prodForm.logosReceivedForCutting) > targetBatchQty) ? "#fef2f2" : "#ffffff",
                                    outline: "none",
                                    boxSizing: "border-box"
                                  }}
                                />
                                {prodForm.logosReceivedForCutting !== "" && Number(prodForm.logosReceivedForCutting) > targetBatchQty && (
                                  <p style={{ margin: "4px 0 0", fontSize: "11.5px", color: "#dc2626", fontWeight: 600 }}>
                                    ⚠️ Cannot exceed needed limit ({targetBatchQty} pcs)
                                  </p>
                                )}
                              </div>
                            )}
                          </div>

                          {/* How many giving for sample / batch */}
                          <div className="form-field">
                            <label style={{ fontSize: "13px", fontWeight: 600, color: "#475569", marginBottom: "6px" }}>
                              {isPartial ? "Logos Cut (Full Order) (pcs)" : isComplete ? "For Complete Batch (pcs)" : "For Sample (pcs)"}
                            </label>
                            {isViewOnlyProd || activeProdStage !== "logo_cutting" ? (
                              <input
                                type="text"
                                readOnly
                                value={`${prodForm.sampleLogosCount !== "" && prodForm.sampleLogosCount !== undefined ? prodForm.sampleLogosCount : targetBatchQty} pcs`}
                                className="read-only-input bold"
                                style={{ fontSize: "14px" }}
                              />
                            ) : (
                              <div>
                                <input
                                  type="number"
                                  min="0"
                                  max={targetBatchQty}
                                  value={prodForm.sampleLogosCount}
                                  onChange={(e) => setProdForm({ ...prodForm, sampleLogosCount: e.target.value })}
                                  onBlur={(e) => {
                                    const val = Number(e.target.value);
                                    if (e.target.value !== "" && val > targetBatchQty) {
                                      setProdForm((prev) => ({ ...prev, sampleLogosCount: targetBatchQty }));
                                    }
                                  }}
                                  style={{
                                    width: "100%",
                                    padding: "8px 12px",
                                    borderRadius: "8px",
                                    border: (prodForm.sampleLogosCount !== "" && Number(prodForm.sampleLogosCount) > targetBatchQty) ? "1.5px solid #ef4444" : "1px solid #cbd5e1",
                                    fontSize: "14px",
                                    fontWeight: 600,
                                    color: "#1e293b",
                                    backgroundColor: (prodForm.sampleLogosCount !== "" && Number(prodForm.sampleLogosCount) > targetBatchQty) ? "#fef2f2" : "#ffffff",
                                    outline: "none",
                                    boxSizing: "border-box"
                                  }}
                                />
                                {prodForm.sampleLogosCount !== "" && Number(prodForm.sampleLogosCount) > targetBatchQty && (
                                  <p style={{ margin: "4px 0 0", fontSize: "11.5px", color: "#dc2626", fontWeight: 600 }}>
                                    ⚠️ Cannot exceed needed limit ({targetBatchQty} pcs)
                                  </p>
                                )}
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Logo Cutting: View Logo Printing attachments + upload Logo Cutting attachments (when in Logo Cutting) */}
                        {(activeProdStage === "logo_cutting" || currentTaskTab === "logo-cutting") && (
                          <StageAttachmentField
                            showPrevious={true}
                            previousLabel="Attachments from Logo Printing:"
                            previousAttachments={prodLogoPrintingAttachments}
                            showUpload={true}
                            readOnly={isViewOnlyProd || activeProdStage !== "logo_cutting"}
                            attachments={prodLogoCuttingAttachments}
                            uploadLabel="Logo Cutting Attachments (Optional):"
                            inputId="prodLogoCuttingUploadInput"
                            onAddFiles={(files) => setProdLogoCuttingAttachments((prev) => [...prev, ...files])}
                            onRemoveFile={(idx) => setProdLogoCuttingAttachments((prev) => prev.filter((_, i) => i !== idx))}
                            onPreview={openAttachmentPreview}
                          />
                        )}
                      </div>
                    )}

                    {/* STAGE 3: PRODUCTION STAGING ROOM CLEARANCE & VERIFICATION */}
                    {(activeProdStage === "staging_room" ||
                      currentTaskTab === "production-staging-room" ||
                      (currentTaskTab === "all" && (selectedOrder.productionTaskStage === "staging_room" || selectedOrder.productionTaskStage === "completed"))) && (
                      <div
                        style={{
                          marginBottom: "20px",
                          paddingTop: "18px",
                          borderTop: "1px solid #e2e8f0",
                          display: "flex",
                          flexDirection: "column",
                          gap: "18px"
                        }}
                      >
                        <StageAttachmentField
                          showPrevious={true}
                          previousLabel="Attachments from Logo Cutting:"
                          previousAttachments={prodLogoCuttingAttachments}
                          showUpload={true}
                          readOnly={isViewOnlyProd || activeProdStage !== "staging_room"}
                          attachments={prodStagingRoomAttachments}
                          uploadLabel="Staging Room Attachments (Optional):"
                          inputId="prodStagingRoomUploadInput"
                          onAddFiles={(files) => setProdStagingRoomAttachments((prev) => [...prev, ...files])}
                          onRemoveFile={(idx) => setProdStagingRoomAttachments((prev) => prev.filter((_, i) => i !== idx))}
                          onPreview={openAttachmentPreview}
                        />

                        <div>
                          <h4
                            style={{
                              margin: "0 0 14px 0",
                              fontSize: "15px",
                              fontWeight: 600,
                              color: "#1e293b",
                              display: "flex",
                              alignItems: "center",
                              gap: "8px"
                            }}
                          >
                            <Boxes size={17} />
                            Staging Verification
                          </h4>

                          {/* Question: Logos Received Correct? */}
                          <div style={{ marginBottom: "16px" }}>
                            <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#475569", marginBottom: "8px" }}>
                              {isPartial
                                ? `Logos Received Correct? (Full Order - ${targetBatchQty} pcs)`
                                : isComplete
                                ? `Logos Received Correct? (Remaining Batch - ${targetBatchQty} pcs)`
                                : `Sample Logos Received Correct? (${targetBatchQty} pcs)`}
                            </label>
                            {isViewOnlyProd || activeProdStage !== "staging_room" ? (
                              <span style={{ fontWeight: 600, color: "#1e293b", fontSize: "13.5px" }}>
                                {prodStagingLogosCorrect === "yes" ? "Yes" : `No (${prodStagingNotReceivedCount || 0} pcs)`}
                              </span>
                            ) : (
                              <div style={{ display: "flex", gap: "12px", alignItems: "center" }}>
                                <button
                                  type="button"
                                  onClick={() => setProdStagingLogosCorrect("yes")}
                                  style={{
                                    padding: "8px 18px",
                                    borderRadius: "6px",
                                    fontSize: "13.5px",
                                    fontWeight: 600,
                                    border: prodStagingLogosCorrect === "yes" ? "2px solid #0f172a" : "1px solid #cbd5e1",
                                    background: "#ffffff",
                                    color: "#0f172a",
                                    cursor: "pointer",
                                    display: "inline-flex",
                                    alignItems: "center",
                                    gap: "6px"
                                  }}
                                >
                                  <CheckCircle size={15} />
                                  Yes
                                </button>

                                <button
                                  type="button"
                                  onClick={() => setProdStagingLogosCorrect("no")}
                                  style={{
                                    padding: "8px 18px",
                                    borderRadius: "6px",
                                    fontSize: "13.5px",
                                    fontWeight: 600,
                                    border: prodStagingLogosCorrect === "no" ? "2px solid #0f172a" : "1px solid #cbd5e1",
                                    background: "#ffffff",
                                    color: "#0f172a",
                                    cursor: "pointer",
                                    display: "inline-flex",
                                    alignItems: "center",
                                    gap: "6px"
                                  }}
                                >
                                  <AlertCircle size={15} />
                                  No
                                </button>
                              </div>
                            )}
                          </div>

                          {/* IF NO: How many not received */}
                          {prodStagingLogosCorrect === "no" && (
                            <div style={{ marginTop: "16px" }}>
                              <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#475569", marginBottom: "6px" }}>
                                Quantity Not Received:
                              </label>
                              {isViewOnlyProd || activeProdStage !== "staging_room" ? (
                                <span style={{ fontWeight: 600, color: "#1e293b", fontSize: "14px" }}>
                                  {prodStagingNotReceivedCount || 0} pcs
                                </span>
                              ) : (
                                <div style={{ maxWidth: "240px" }}>
                                  <input
                                    type="number"
                                    min="1"
                                    placeholder="Quantity"
                                    value={prodStagingNotReceivedCount}
                                    onChange={(e) => setProdStagingNotReceivedCount(e.target.value)}
                                    style={{
                                      width: "100%",
                                      padding: "8px 12px",
                                      borderRadius: "6px",
                                      border: "1px solid #cbd5e1",
                                      fontSize: "13.5px",
                                      fontWeight: 500,
                                      color: "#1e293b",
                                      background: "#ffffff",
                                      outline: "none"
                                    }}
                                  />
                                </div>
                              )}
                              {!isViewOnlyProd && activeProdStage === "staging_room" && (
                                <div style={{ marginTop: "10px", padding: "8px 12px", borderRadius: "6px", background: "#fef2f2", border: "1px solid #fecaca", color: "#dc2626", fontSize: "12.5px", fontWeight: 500 }}>
                                  Logos marked as incorrect/missing. Please provide remarks below and click <strong>Refer Back</strong> to return this order to Logo Cutting.
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    )}

                    {/* CORRECTION NOTES / REMARKS (UNDERNEATH) */}
                    <div style={{ marginTop: "18px", borderTop: "1px solid #e2e8f0", paddingTop: "16px" }}>
                      <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#475569", marginBottom: "6px" }}>
                        Remarks:
                      </label>
                      <textarea
                        rows={2}
                        placeholder="Enter remarks..."
                        value={prodForm.note}
                        onChange={(e) => setProdForm({ ...prodForm, note: e.target.value })}
                        disabled={isViewOnlyProd}
                        style={{
                          width: "100%",
                          padding: "10px 12px",
                          borderRadius: "8px",
                          border: "1px solid #cbd5e1",
                          fontSize: "13.5px",
                          color: "#1e293b",
                          backgroundColor: "#ffffff",
                          outline: "none",
                          resize: "vertical",
                          boxSizing: "border-box"
                        }}
                      />
                    </div>
                  </div>
                );
              })()}

              {/* Audit Trail / History */}
              {selectedOrder.approvalComments && selectedOrder.approvalComments.length > 0 && (
                <div className="comment-history-list" style={{ marginTop: "20px" }}>
                  <h4 className="history-title">Activity & Review History</h4>
                  <div className="timeline-items">
                    {selectedOrder.approvalComments.map((entry, idx) => (
                      <div key={idx} className="timeline-item">
                        <div
                          className={`timeline-indicator ${
                            entry.status === "Approved" ? "approved" : "referred"
                          }`}
                        >
                          {entry.status === "Approved" ? (
                            <CheckCircle size={14} />
                          ) : (
                            <RotateCcw size={14} />
                          )}
                        </div>
                        <div className="timeline-body">
                          <div className="timeline-header">
                            <span className="timeline-author">
                              {entry.author || "Production Manager"}
                            </span>
                            <span className="timeline-role">({entry.role || "Production"})</span>
                            <span
                              className={`timeline-action-tag ${
                                entry.status === "Approved" ? "approved" : "referred"
                              }`}
                            >
                              {entry.status}
                            </span>
                            <span className="timeline-time">
                              {entry.createdAt
                                ? new Date(entry.createdAt).toLocaleString()
                                : "Recently"}
                            </span>
                          </div>
                          <p className="timeline-comment-text">{entry.comment}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}



            </div>
          )}

          {/* =========================================================================
              CASE 3: ALL FIELDS (ADMIN MASTER VIEW)
             ========================================================================= */}
          {roleView === "all" && (
            <div className="review-form-wrapper">

              {/* SINGLE UNIFIED FORM CARD */}
              <div className="form-card">
                <div className="form-card-header">
                  <Layers size={18} />
                  <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 700, color: "#1e293b" }}>
                    Order Details & Approval
                  </h3>
                </div>

                {/* 1. ORDER & LEAD DETAILS (4 COLUMNS) */}
                <div className="form-grid-4" style={{ marginBottom: "20px" }}>
                  <div className="form-field">
                    <label style={{ fontSize: "13px", fontWeight: 600, color: "#475569", marginBottom: "6px" }}>Order ID</label>
                    <input
                      type="text"
                      readOnly
                      value={selectedOrder.orderId || "-"}
                      className="read-only-input bold"
                      style={{ fontSize: "14px" }}
                    />
                  </div>
                  <div className="form-field">
                    <label style={{ fontSize: "13px", fontWeight: 600, color: "#475569", marginBottom: "6px" }}>Sales Representative</label>
                    <input
                      type="text"
                      readOnly
                      value={selectedOrder.employeeName || "Sales Executive"}
                      className="read-only-input bold"
                      style={{ fontSize: "14px" }}
                    />
                  </div>
                  <div className="form-field">
                    <label style={{ fontSize: "13px", fontWeight: 600, color: "#475569", marginBottom: "6px" }}>Company Name</label>
                    <input
                      type="text"
                      readOnly
                      value={selectedOrder.companyName || "-"}
                      className="read-only-input bold"
                      style={{ fontSize: "14px" }}
                    />
                  </div>
                  <div className="form-field">
                    <label style={{ fontSize: "13px", fontWeight: 600, color: "#475569", marginBottom: "6px" }}>Client Name</label>
                    <input
                      type="text"
                      readOnly
                      value={selectedOrder.clientName || "-"}
                      className="read-only-input bold"
                      style={{ fontSize: "14px" }}
                    />
                  </div>
                  <div className="form-field">
                    <label style={{ fontSize: "13px", fontWeight: 600, color: "#475569", marginBottom: "6px" }}>Phone Number</label>
                    <input
                      type="text"
                      readOnly
                      value={selectedOrder.phoneNumber || "-"}
                      className="read-only-input bold"
                      style={{ fontSize: "14px" }}
                    />
                  </div>
                  <div className="form-field">
                    <label style={{ fontSize: "13px", fontWeight: 600, color: "#475569", marginBottom: "6px" }}>Lead Created Date</label>
                    <input
                      type="text"
                      readOnly
                      value={formatLeadDate(selectedOrder.createdAt)}
                      className="read-only-input bold"
                      style={{ fontSize: "14px" }}
                    />
                  </div>
                  <div className="form-field">
                    <label style={{ fontSize: "13px", fontWeight: 600, color: "#475569", marginBottom: "6px" }}>Order Stage</label>
                    <input
                      type="text"
                      readOnly
                      value={selectedOrder.orderStage || "-"}
                      className="read-only-input bold"
                      style={{ fontSize: "14px" }}
                    />
                  </div>
                  <div className="form-field">
                    <label style={{ fontSize: "13px", fontWeight: 600, color: "#475569", marginBottom: "6px" }}>Total Quantity</label>
                    <input
                      type="text"
                      readOnly
                      value={`${selectedOrder.totalQuantity || 0} pcs`}
                      className="read-only-input bold"
                      style={{ fontSize: "14px" }}
                    />
                  </div>
                  <div className="form-field">
                    <label style={{ fontSize: "13px", fontWeight: 600, color: "#475569", marginBottom: "6px" }}>Net Amount</label>
                    <input
                      type="text"
                      readOnly
                      value={`₹${Number(selectedOrder.netAmount || 0).toLocaleString()}`}
                      className="read-only-input bold"
                      style={{ fontSize: "14px" }}
                    />
                  </div>
                  <div className="form-field">
                    <label style={{ fontSize: "13px", fontWeight: 600, color: "#475569", marginBottom: "6px" }}>Delivery Date</label>
                    <input
                      type="text"
                      readOnly
                      value={selectedOrder.deliveryDate || "-"}
                      className="read-only-input bold"
                      style={{ fontSize: "14px" }}
                    />
                  </div>
                  <div className="form-field">
                    <label style={{ fontSize: "13px", fontWeight: 600, color: "#475569", marginBottom: "6px" }}>Logo Name / Branding</label>
                    <input
                      type="text"
                      readOnly
                      value={selectedOrder.logoName || "-"}
                      className="read-only-input bold"
                      style={{ fontSize: "14px" }}
                    />
                  </div>
                  <div className="form-field">
                    <label style={{ fontSize: "13px", fontWeight: 600, color: "#475569", marginBottom: "6px" }}>Company Address</label>
                    <input
                      type="text"
                      readOnly
                      value={selectedOrder.companyAddress || "-"}
                      className="read-only-input bold"
                      style={{ fontSize: "14px" }}
                    />
                  </div>
                </div>

                {/* 2. ORDERED ITEMS TABLE */}
                <div style={{ marginBottom: "20px" }}>
                  <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#334155", marginBottom: "8px" }}>
                    Ordered Items ({selectedOrder.items?.length || 0})
                  </label>
                  {!selectedOrder.items || selectedOrder.items.length === 0 ? (
                    <p className="no-items-text" style={{ fontSize: "13.5px" }}>No detailed items attached.</p>
                  ) : (() => {
                      const hasSublimation = selectedOrder.items.some(
                        (it) =>
                          String(it.printingType || "").toLowerCase().trim() === "sublimation" ||
                          (it.sublimationOption && it.sublimationOption !== "-" && it.sublimationOption !== "") ||
                          (it.sublimation && it.sublimation !== "-" && it.sublimation !== "")
                      );

                      return (
                        <div className="table-responsive">
                          <table className="items-review-table stock-review-table">
                            <thead>
                              <tr>
                                <th style={{ minWidth: "36px", textAlign: "center", padding: "10px 6px", fontSize: "12.5px" }}>S.N</th>
                                <th style={{ padding: "10px 8px", fontSize: "12.5px" }}>Item Description</th>
                                <th style={{ padding: "10px 8px", fontSize: "12.5px" }}>Printing Type</th>
                                {hasSublimation && (
                                  <th style={{ padding: "10px 8px", fontSize: "12.5px" }}>Sublimation</th>
                                )}
                                <th style={{ padding: "10px 8px", fontSize: "12.5px" }}>Fabric</th>
                                <th style={{ padding: "10px 8px", fontSize: "12.5px" }}>Quantity</th>
                                <th style={{ padding: "10px 8px", fontSize: "12.5px" }}>Size</th>
                                <th style={{ padding: "10px 8px", fontSize: "12.5px" }}>Color</th>
                              </tr>
                            </thead>
                            <tbody>
                              {selectedOrder.items.map((it, idx) => (
                                <tr key={it.id || idx}>
                                  <td style={{ textAlign: "center", padding: "9px 6px", fontSize: "13.5px" }}>{idx + 1}</td>
                                  <td className="item-name-cell" style={{ padding: "9px 8px", fontSize: "13.5px" }}>
                                    {it.item || it.enterItem || it.itemType || "Apparel Item"}
                                  </td>
                                  <td style={{ padding: "9px 8px", fontSize: "13.5px" }}>{formatPrintingType(it.printingType)}</td>
                                  {hasSublimation && (
                                    <td style={{ padding: "9px 8px", fontSize: "13.5px" }}>{it.sublimationOption || it.sublimation || "-"}</td>
                                  )}
                                  <td style={{ padding: "9px 8px", fontSize: "13.5px" }}>{it.fabric || "-"}</td>
                                  <td style={{ padding: "9px 8px", fontSize: "13.5px", fontWeight: 600 }}>{it.quantity || 0}</td>
                                  <td style={{ padding: "9px 8px", fontSize: "13.5px" }}>{it.size || "-"}</td>
                                  <td style={{ padding: "9px 8px", fontSize: "13.5px" }}>{it.color || "-"}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      );
                    })()}
                </div>

                {/* 3. MANAGER FEEDBACK & CORRECTION NOTES */}
                <div style={{ marginTop: "18px" }}>
                  <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#334155", marginBottom: "6px" }}>
                    Manager Feedback & Correction Notes:
                  </label>
                  <textarea
                    rows={3}
                    placeholder="Enter instructions, adjustments, or reasons if referring back..."
                    value={managerComment}
                    onChange={(e) => setManagerComment(e.target.value)}
                    style={{
                      width: "100%",
                      padding: "10px 12px",
                      borderRadius: "8px",
                      border: "1px solid #cbd5e1",
                      fontSize: "13.5px",
                      color: "#1e293b",
                      backgroundColor: "#ffffff",
                      outline: "none",
                      resize: "vertical",
                      boxSizing: "border-box"
                    }}
                  />
                  <div style={{ display: "flex", alignItems: "center", gap: "6px", marginTop: "8px", color: "#64748b", fontSize: "12.5px" }}>
                    <User size={14} />
                    <span>
                      Reviewing as: <strong>{currentUser?.name || "Manager"}</strong> ({currentUser?.role || "Reviewer"})
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ACTIVITY LOG SECTION (Department Log, Application Log, Inventory Log) */}
          {selectedOrder && (() => {
            const leadAppr = selectedOrder.leadApproval?.status
              ? selectedOrder.leadApproval
              : {
                  status: selectedOrder.approvalStatus === "Referred Back" ? "Referred Back" : (selectedOrder.approvalStatus || "Pending"),
                  note: "",
                  author: "Sarah Jenkins",
                };
            const stockAppr = selectedOrder.stockApproval?.status
              ? selectedOrder.stockApproval
              : { status: "Pending", note: "", author: "Elena Rostova" };
            const prodAppr = selectedOrder.productionApproval?.status
              ? selectedOrder.productionApproval
              : { status: "Pending", note: "", author: "Marcus Vance" };

            return (
              <div
                style={{
                  marginTop: "20px",
                  background: "#ffffff",
                  border: "1px solid #e2e8f0",
                  borderRadius: "12px",
                  padding: "16px 20px",
                  boxShadow: "0 1px 3px rgba(15, 23, 42, 0.05)",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "flex-start",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: "18px",
                    paddingBottom: "12px",
                    borderBottom: "1px solid #e2e8f0",
                    marginBottom: "14px",
                  }}
                >
                  <div style={{ fontSize: "16px", fontWeight: 700, color: "#0f172a" }}>
                    Activity Log
                  </div>

                  <div
                    style={{
                      display: "inline-flex",
                      background: "#f1f5f9",
                      padding: "3px",
                      borderRadius: "8px",
                      gap: "4px",
                      border: "1px solid #e2e8f0",
                    }}
                  >
                    {[
                      { key: "department", label: "Department Log" },
                      { key: "application", label: "Application Log" },
                      { key: "inventory", label: "Inventory Log" },
                    ].map((tab) => {
                      const isActive = activeActivityTab === tab.key;
                      return (
                        <button
                          key={tab.key}
                          type="button"
                          onClick={() => setActiveActivityTab(tab.key)}
                          style={{
                            border: "none",
                            background: isActive ? "#ffffff" : "transparent",
                            color: isActive ? "#2563eb" : "#475569",
                            fontWeight: isActive ? 700 : 600,
                            fontSize: "12.5px",
                            padding: "6px 14px",
                            borderRadius: "6px",
                            cursor: "pointer",
                            boxShadow: isActive ? "0 1px 2px rgba(15, 23, 42, 0.08)" : "none",
                            transition: "all 0.15s ease",
                          }}
                        >
                          {tab.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* MINI TAB 1: DEPARTMENT LOG */}
                {activeActivityTab === "department" && (
                  <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                    {[
                      {
                        title: "Task 0 - Lead Manager Clearance",
                        sub: `${leadAppr.author || "Sarah Jenkins"} (Lead Manager)`,
                        status: leadAppr.status || "Pending",
                        noteLabel: "Lead Manager Notes",
                        note: leadAppr.note,
                        defaultNote: leadAppr.status === "Approved" ? "Approved by Lead Manager" : "Awaiting Review",
                      },
                      {
                        title: "Task 1 - Stock Room",
                        sub: "Elena Rostova (Stock Room Manager)",
                        status: stockAppr.status || "Pending",
                        noteLabel: "Stock Room Notes",
                        note: stockAppr.note,
                        defaultNote: stockAppr.status === "Approved" ? "Approved by Stock Room" : "Awaiting Review",
                      },
                      ...(!isOrderEmbroidery(selectedOrder)
                        ? [
                            {
                              title: "Task 2 - Production Room",
                              sub: "Marcus Vance (Production Lead)",
                              status: prodAppr.status || "Pending",
                              noteLabel: "Production Notes",
                              note: prodAppr.note,
                              defaultNote: prodAppr.status === "Approved" ? "Approved by Production" : "Awaiting Review",
                            },
                          ]
                        : []),
                    ].map((t, tIdx) => {
                      const pillBg = t.status === "Approved" ? "#d1fae5" : t.status === "Referred Back" ? "#fee2e2" : "#fef3c7";
                      const pillColor = t.status === "Approved" ? "#065f46" : t.status === "Referred Back" ? "#b91c1c" : "#b45309";
                      return (
                        <div
                          key={tIdx}
                          style={{
                            display: "grid",
                            gridTemplateColumns: "1.2fr 150px 1.4fr",
                            alignItems: "center",
                            background: "#ffffff",
                            border: "1px solid #e2e8f0",
                            borderRadius: "9px",
                            padding: "10px 16px",
                            boxShadow: "0 1px 2px rgba(0, 0, 0, 0.03)",
                          }}
                        >
                          <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                            <div style={{ fontSize: "13.5px", fontWeight: 700, color: "#0f172a", lineHeight: 1.25 }}>{t.title}</div>
                            <div style={{ fontSize: "11.5px", color: "#64748b", lineHeight: 1.2 }}>{t.sub}</div>
                          </div>
                          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "3px" }}>
                            <span style={{ fontSize: "10.5px", fontWeight: 600, color: "#64748b", lineHeight: 1.1 }}>Status</span>
                            <span
                              style={{
                                display: "inline-flex",
                                alignItems: "center",
                                justifyContent: "center",
                                padding: "3px 12px",
                                borderRadius: "20px",
                                fontSize: "11.5px",
                                fontWeight: 700,
                                minWidth: "88px",
                                background: pillBg,
                                color: pillColor,
                              }}
                            >
                              {t.status}
                            </span>
                          </div>
                          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", textAlign: "right", gap: "2px" }}>
                            <span style={{ fontSize: "10.5px", fontWeight: 600, color: "#64748b", lineHeight: 1.1 }}>{t.noteLabel}</span>
                            {t.note ? (
                              <div style={{ fontSize: "12px", fontWeight: 600, color: t.status === "Referred Back" ? "#dc2626" : "#0f172a", lineHeight: 1.25 }}>
                                {t.note}
                              </div>
                            ) : (
                              <div style={{ fontSize: "11.5px", color: "#94a3b8", fontStyle: "italic", lineHeight: 1.2 }}>{t.defaultNote}</div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* MINI TAB 2: APPLICATION LOG */}
                {activeActivityTab === "application" && (() => {
                  const d = selectedOrder || {};
                  const rawLogs = Array.isArray(d.activityLogs) ? d.activityLogs : [];
                  const combinedLogs = [];

                  const normStage = (d.orderStage || "sample").toLowerCase().trim();
                  const normSub = (d.subStage || "order").toLowerCase().trim().replace(/\s+/g, "-");
                  const isOrd = (d.query || "order").toLowerCase().trim() === "order";
                  const sampleSubOrder = ["order", "dtf-pending", "stock", "printing", "ready-to-pick-up", "staging-ground", "customer-approval-awaiting"];
                  const curSampleIdx = normStage === "sample" ? (normSub === "staging-room" ? 5 : sampleSubOrder.indexOf(normSub)) : sampleSubOrder.length;

                  const hasLogMatching = (regex) =>
                    rawLogs.some((l) => regex.test(`${l.action || ""} ${l.stage || ""} ${l.details || ""}`));

                  // 1. Creation Log
                  if (!hasLogMatching(/created/i)) {
                    const initChanges = [];
                    if (d.orderId) initChanges.push(`Order ID: ${d.orderId}`);
                    if (d.employeeName) initChanges.push(`Employee Name: ${d.employeeName}`);
                    if (d.companyName) initChanges.push(`Company Name: ${d.companyName}`);
                    if (d.clientName) initChanges.push(`Client Name: ${d.clientName}`);
                    if (d.phoneNumber) initChanges.push(`Phone Number: ${d.phoneNumber}`);
                    if (d.totalQuantity) initChanges.push(`Total Quantity: ${d.totalQuantity} pcs`);
                    if (d.totalAmount) initChanges.push(`Total Amount: ₹${d.totalAmount}`);
                    if (d.netAmount) initChanges.push(`Net Amount: ₹${d.netAmount}`);
                    if (Array.isArray(d.items) && d.items.length > 0) {
                      d.items.forEach((it, idx) => {
                        const name = it.item || it.enterItem || it.itemType || "Item";
                        initChanges.push(
                          `Item #${idx + 1} (${name}): Printing: ${it.printingType || "-"}, Fabric: ${it.fabric || "-"}, Qty: ${it.quantity || 0} pcs, Size: ${it.size || "-"}, Color: ${it.color || "-"}`
                        );
                      });
                    }
                    combinedLogs.push({
                      action: "Order Created & Submitted",
                      stage: "Sample → Review",
                      performedBy: d.employeeName || "Sales Executive",
                      role: "Sales Executive",
                      details: `Application (${d.orderId || "Order"}) created and submitted by ${d.employeeName || "Sales Executive"}. Sent to Sample → Review for Lead Manager Clearance.`,
                      changes: initChanges,
                      timestamp: d.createdAt,
                    });
                  }

                  // 2. Task 0 - Lead Manager Clearance & Move to DTF Pending
                  const leadManagerApproved =
                    d.leadApproval?.status === "Approved" ||
                    curSampleIdx >= 1 ||
                    normStage === "partial" ||
                    normStage === "complete" ||
                    (Array.isArray(d.approvalComments) && d.approvalComments.some((c) => /lead manager/i.test(c.role || "") && c.status === "Approved"));

                  if (isOrd && leadManagerApproved && !hasLogMatching(/Task 0|Lead Manager Approved/i)) {
                    const lmComment = Array.isArray(d.approvalComments)
                      ? d.approvalComments.find((c) => /lead manager/i.test(c.role || "") && c.status === "Approved")
                      : null;
                    const lmAuthor = d.leadApproval?.author || lmComment?.author || "Sarah Jenkins";
                    const lmNote = d.leadApproval?.note || lmComment?.comment || "Approved by Lead Manager";
                    combinedLogs.push({
                      action: "Task 0 - Approved by Lead Manager (Moved to DTF Pending)",
                      stage: "Sample → DTF Pending",
                      performedBy: lmAuthor,
                      role: "Lead Manager",
                      details: `Task 0 (Lead Manager Clearance) approved by ${lmAuthor} (Lead Manager). Application moved from Sample → Review to Sample → DTF Pending, and assigned to Stock Room Manager (Elena Rostova) & Production Room (Marcus Vance).`,
                      changes: [
                        "From Stage: Sample → Review",
                        "To Stage: Sample → DTF Pending",
                        "Task 0 (Lead Manager Clearance): Approved",
                        "Assigned Task 1: Stock Room Clearance (Elena Rostova — Verification)",
                        "Assigned Task 2: Production Room Clearance (Marcus Vance — Logo Printing)",
                        ...(lmNote ? [`Lead Manager Note: "${lmNote}"`] : []),
                      ],
                      timestamp: d.leadApproval?.updatedAt || lmComment?.createdAt || d.createdAt,
                    });
                  }

                  // 3. Stock Room Manager Flow (Verification -> Ready to Pick -> Staging Room -> Task 1 Approved)
                  const stStage = (d.stockTaskStage || "").toLowerCase();
                  const stData = d.stockTaskData || {};
                  const isStockVerified =
                    stData.verificationSubmitted ||
                    ["ready_to_pick", "staging_room", "completed"].includes(stStage) ||
                    d.stockApproval?.status === "Approved";
                  const isStockReadyToPickDone =
                    stData.readyToPickSubmitted ||
                    ["staging_room", "completed"].includes(stStage) ||
                    d.stockApproval?.status === "Approved";
                  const isStockApproved =
                    stStage === "completed" || d.stockApproval?.status === "Approved";

                  if (isOrd && isStockVerified && !hasLogMatching(/Stock Task - Verification|Verification Submitted|Verification Completed/i)) {
                    const sampleQty = stData.sampleDeduction !== undefined ? stData.sampleDeduction : 1;
                    const stockChanges = [
                      "From: Sample → DTF Pending / Task 1 Stock Room (Verification)",
                      "To: Stock Room → Ready to Pick",
                      `Stock Availability Verified: ${stData.isStockAvailable === false ? "Partial / Deficit Noted" : "Yes (In Stock)"}`,
                      `Sample Quantity Allocated: ${sampleQty} pcs`,
                    ];
                    if (stData.stockDepreciation) {
                      stockChanges.push(`Remaining Stock After Sample Deduction: ${stData.stockDepreciation}`);
                    }
                    combinedLogs.push({
                      action: "Stock Room Manager - Verification Completed (Moved to Ready to Pick)",
                      stage: "Stock Room → Ready to Pick",
                      performedBy: d.stockApproval?.author || "Elena Rostova",
                      role: "Stock Room Manager",
                      details: `Stock Room inventory verification completed by ${d.stockApproval?.author || "Elena Rostova"} (Stock Room Manager). Application moved from Stock Verification to Ready to Pick.`,
                      changes: stockChanges,
                      timestamp: stData.verifiedAt || d.stockApproval?.updatedAt || d.updatedAt || d.createdAt,
                    });
                  }

                  if (isOrd && isStockReadyToPickDone && !hasLogMatching(/Stock Task - Ready To Pick|Ready to Pick Submitted|Ready to Pick Completed/i)) {
                    combinedLogs.push({
                      action: "Stock Room Manager - Ready to Pick Completed (Moved to Staging Room)",
                      stage: "Stock Room → Staging Room",
                      performedBy: d.stockApproval?.author || "Elena Rostova",
                      role: "Stock Room Manager",
                      details: `Sample items picked and verified in Ready to Pick by ${d.stockApproval?.author || "Elena Rostova"} (Stock Room Manager). Application moved from Ready to Pick to Staging Room.`,
                      changes: [
                        "From: Stock Room → Ready to Pick",
                        "To: Stock Room → Staging Room",
                        `Sample Received in Ready to Pick: ${stData.readyToPickReceived === false ? "No" : "Yes"}`,
                      ],
                      timestamp: stData.readyToPickAt || d.stockApproval?.updatedAt || d.updatedAt || d.createdAt,
                    });
                  }

                  if (isOrd && isStockApproved && !hasLogMatching(/Task 1 - Stock Room Approved/i)) {
                    const stAuthor = d.stockApproval?.author || "Elena Rostova";
                    const stNote = d.stockApproval?.note || "Approved by Stock Room";
                    combinedLogs.push({
                      action: "Task 1 - Stock Room Clearance Approved",
                      stage: "Stock Room → Approved",
                      performedBy: stAuthor,
                      role: "Stock Room Manager",
                      details: `Staging Room verification completed and Task 1 (Stock Room Clearance) approved by ${stAuthor} (Stock Room Manager). Stock items released to Sample → Stock / Printing.`,
                      changes: [
                        "From: Stock Room → Staging Room",
                        "To: Task 1 Stock Room Clearance Approved (Released to Sample → Stock / Printing)",
                        "Task 1 Status: Approved",
                        `Sample Quantity Released: ${stData.sampleDeduction !== undefined ? stData.sampleDeduction : 1} pcs`,
                        ...(stNote ? [`Stock Room Note: "${stNote}"`] : []),
                      ],
                      timestamp: stData.stagingApprovedAt || d.stockApproval?.updatedAt || d.updatedAt || d.createdAt,
                    });
                  }

                  // 4. Production Room Flow (Logo Printing -> Logo Cutting -> Staging Room -> Task 2 Approved)
                  const prStage = (d.productionTaskStage || "").toLowerCase();
                  const prData = d.productionTaskData || {};
                  const isLogoPrintingDone =
                    prData.printingSubmitted ||
                    ["logo_cutting", "staging_room", "completed"].includes(prStage) ||
                    d.productionApproval?.status === "Approved";
                  const isLogoCuttingDone =
                    prData.cuttingSubmitted ||
                    ["staging_room", "completed"].includes(prStage) ||
                    d.productionApproval?.status === "Approved";
                  const isProdApproved =
                    prStage === "completed" || d.productionApproval?.status === "Approved";

                  if (isOrd && isLogoPrintingDone && !hasLogMatching(/Logo Printing Submitted|Logo Printing Completed/i)) {
                    const prChanges = [
                      "From: Sample → DTF Pending / Task 2 Production Room (Logo Printing)",
                      "To: Production Room → Logo Cutting",
                    ];
                    if (prData.logosPrinted !== undefined && prData.logosPrinted !== "") {
                      prChanges.push(`Logos Printed: ${prData.logosPrinted} pcs`);
                    }
                    if (prData.logosGivenForCutting !== undefined && prData.logosGivenForCutting !== "") {
                      prChanges.push(`Logos Given for Cutting: ${prData.logosGivenForCutting} pcs`);
                    }
                    combinedLogs.push({
                      action: "Production Room - Logo Printing Completed (Moved to Logo Cutting)",
                      stage: "Production Room → Logo Cutting",
                      performedBy: d.productionApproval?.author || "Marcus Vance",
                      role: "Production Lead",
                      details: `DTF / Logo Printing completed in Production Room by ${d.productionApproval?.author || "Marcus Vance"} (Production Lead). Application moved from Logo Printing to Logo Cutting.`,
                      changes: prChanges,
                      timestamp: d.productionApproval?.updatedAt || d.updatedAt || d.createdAt,
                    });
                  }

                  if (isOrd && isLogoCuttingDone && !hasLogMatching(/Logo Cutting Submitted|Logo Cutting Completed/i)) {
                    const cutChanges = [
                      "From: Production Room → Logo Cutting",
                      "To: Production Room → Staging Room",
                    ];
                    if (prData.sampleLogosCount !== undefined && prData.sampleLogosCount !== "") {
                      cutChanges.push(`Logos Cut: ${prData.sampleLogosCount} pcs`);
                    }
                    combinedLogs.push({
                      action: "Production Room - Logo Cutting Completed (Moved to Staging Room)",
                      stage: "Production Room → Staging Room",
                      performedBy: d.productionApproval?.author || "Marcus Vance",
                      role: "Production Lead",
                      details: `Logo Cutting completed in Production Room by ${d.productionApproval?.author || "Marcus Vance"} (Production Lead). Moved to Production Staging Room.`,
                      changes: cutChanges,
                      timestamp: d.productionApproval?.updatedAt || d.updatedAt || d.createdAt,
                    });
                  }

                  if (isOrd && isProdApproved && !hasLogMatching(/Task 2 - Production Approved|Task 2 - Production Room Approved/i)) {
                    const prAuthor = d.productionApproval?.author || "Marcus Vance";
                    const prNote = d.productionApproval?.note || "Approved by Production Lead";
                    const prApproveChanges = [
                      "From: Production Room → Staging Room",
                      "To: Task 2 Production Room Clearance Approved (Sent to Floor Coordinator)",
                      "Task 2 Status: Approved",
                    ];
                    if (prData.logosForPrinting !== undefined && prData.logosForPrinting !== "") {
                      prApproveChanges.push(`Logos for Printing: ${prData.logosForPrinting} pcs`);
                    }
                    if (prData.sampleLogosCount !== undefined && prData.sampleLogosCount !== "") {
                      prApproveChanges.push(`Sample Logos Released: ${prData.sampleLogosCount} pcs`);
                    }
                    if (prNote) {
                      prApproveChanges.push(`Production Note: "${prNote}"`);
                    }
                    combinedLogs.push({
                      action: "Task 2 - Production Room Clearance Approved",
                      stage: "Production Room → Approved",
                      performedBy: prAuthor,
                      role: "Production Lead",
                      details: `Production Staging Room verification completed and Task 2 (Production Room Clearance) approved by ${prAuthor} (Production Lead). Released to Floor Coordinator.`,
                      changes: prApproveChanges,
                      timestamp: d.productionApproval?.updatedAt || d.updatedAt || d.createdAt,
                    });
                  }

                  // 5. How Application Came to Sample -> Stock
                  if (isOrd && curSampleIdx >= 2 && !hasLogMatching(/Moved from DTF Pending to Sample → Stock|Moved to Sample → Stock/i)) {
                    combinedLogs.push({
                      action: "Moved to Sample → Stock (From DTF Pending & Department Clearance)",
                      stage: "Sample → Stock",
                      performedBy: d.employeeName || "Sales / Operations",
                      role: "Order Workflow",
                      details: `Application moved from Sample → DTF Pending (and Stock Room / Production Room processing) to Sample → Stock for physical inventory & stock allocation verification.`,
                      changes: [
                        "From Stage: Sample → DTF Pending (after Task 0 Lead Manager Clearance)",
                        "To Stage: Sample → Stock",
                        "DTF Film Preparation: Prepared, printed, and verified in DTF Pending",
                        `Stock Room Status (Task 1 - Elena Rostova): ${d.stockApproval?.status || (isStockVerified ? "In Progress" : "Pending")}`,
                        `Production Room Status (Task 2 - Marcus Vance): ${d.productionApproval?.status || (isLogoPrintingDone ? "In Progress" : "Pending")}`,
                      ],
                      timestamp: d.updatedAt || d.createdAt,
                    });
                  }

                  // 6. How Application Came to Sample -> Printing
                  if (isOrd && curSampleIdx >= 3 && !hasLogMatching(/Moved to Printing|Moved from Stock to Sample → Printing|Moved to Sample → Printing/i)) {
                    combinedLogs.push({
                      action: "Moved to Sample → Printing (From Sample → Stock & Department Clearances)",
                      stage: "Sample → Printing",
                      performedBy:
                        d.stockApproval?.author && d.productionApproval?.author
                          ? `${d.stockApproval.author} & ${d.productionApproval.author}`
                          : d.employeeName || "Operations",
                      role: "Stock & Production Clearance",
                      details: `Application moved to Sample → Printing after Sample → Stock verification and both Task 1 (Stock Room Manager - Elena Rostova) & Task 2 (Production Lead - Marcus Vance) clearances were approved.`,
                      changes: [
                        "From Stage: Sample → Stock (with Stock Room & Production Room Clearances Approved)",
                        "To Stage: Sample → Printing",
                        "Stock Allocation: Verified and allocated for Printing stage",
                        `Stock Sample Released (Elena Rostova): ${stData.sampleDeduction !== undefined ? stData.sampleDeduction : 1} pcs`,
                        `Production Logo Sample Released (Marcus Vance): ${prData.sampleLogosCount !== undefined ? prData.sampleLogosCount : 1} pcs`,
                      ],
                      timestamp: d.productionApproval?.updatedAt || d.stockApproval?.updatedAt || d.updatedAt || d.createdAt,
                    });
                  }

                  // 7. How Application Came to Sample -> Ready to Pick Up
                  if (isOrd && curSampleIdx >= 4 && !hasLogMatching(/Moved from Printing to Sample → Ready To Pick Up|Moved to Sample → Ready to Pick Up/i)) {
                    const pData = d.printingStageData || {};
                    combinedLogs.push({
                      action: "Moved to Sample → Ready to Pick Up (From Sample → Printing)",
                      stage: "Sample → Ready to Pick Up",
                      performedBy: d.employeeName || "Printing Operator",
                      role: "Printing Stage",
                      details: `Sample Printing completed and verified. Application moved from Sample → Printing to Sample → Ready to Pick Up.`,
                      changes: [
                        "From Stage: Sample → Printing",
                        "To Stage: Sample → Ready to Pick Up",
                        `Stock Sample Received in Printing: ${pData.stockSampleReceived === "no" ? "No" : "Yes"}`,
                        `Production Logo Received in Printing: ${pData.prodSampleReceived === "no" ? "No" : "Yes"}`,
                        `Printed Count: ${pData.printedCount ?? 1} pcs`,
                        `Ready to Pick Up Count: ${pData.readyToPickupCount ?? 1} pcs`,
                      ],
                      timestamp: d.updatedAt || d.createdAt,
                    });
                  }

                  // 8. How Application Came to Sample -> Staging Ground
                  if (isOrd && curSampleIdx >= 5 && !hasLogMatching(/Moved from Ready To Pick Up to Sample → Staging Ground|Moved to Sample → Staging Ground/i)) {
                    const rtpData = d.sampleReadyToPickUpData || {};
                    combinedLogs.push({
                      action: "Moved to Sample → Staging Ground (From Sample → Ready to Pick Up)",
                      stage: "Sample → Staging Ground",
                      performedBy: d.employeeName || "Staging Operator",
                      role: "Ready to Pick Up Stage",
                      details: `Sample received from Printing in Ready to Pick Up and verified against client specifications. Application moved from Sample → Ready to Pick Up to Sample → Staging Ground.`,
                      changes: [
                        "From Stage: Sample → Ready to Pick Up",
                        "To Stage: Sample → Staging Ground",
                        "Sample Received from Printing: Yes",
                        `Final Samples for Staging Room: ${rtpData.stagingCount ?? rtpData.readyToPickupCount ?? 1} pcs`,
                      ],
                      timestamp: d.updatedAt || d.createdAt,
                    });
                  }

                  // 9. How Application Came to Sample -> Customer Approval Awaiting
                  if (isOrd && curSampleIdx >= 6 && !hasLogMatching(/Moved from Staging Ground to Sample → Customer Approval Awaiting|Moved to Sample → Customer Approval Awaiting/i)) {
                    const sgData = d.sampleStagingGroundData || {};
                    combinedLogs.push({
                      action: "Moved to Sample → Customer Approval Awaiting (From Sample → Staging Ground)",
                      stage: "Sample → Customer Approval Awaiting",
                      performedBy: d.employeeName || "Staging Operator",
                      role: "Staging Ground Stage",
                      details: `Sample verified in Staging Ground${sgData.rackNo ? ` (Rack No: ${sgData.rackNo})` : ""}. Application moved from Sample → Staging Ground to Sample → Customer Approval Awaiting.`,
                      changes: [
                        "From Stage: Sample → Staging Ground",
                        "To Stage: Sample → Customer Approval Awaiting",
                        "Items Received from Ready to Pick: Yes",
                        ...(sgData.rackNo ? [`Staged on Rack No.: ${sgData.rackNo}`] : []),
                      ],
                      timestamp: d.updatedAt || d.createdAt,
                    });
                  }

                  // 10. Transition to Partial / Complete
                  if (isOrd && (normStage === "partial" || normStage === "complete") && !hasLogMatching(/Partial →/i)) {
                    const caData = d.customerApprovalData || {};
                    combinedLogs.push({
                      action: "Customer Sample Approved — Moved to Partial Stage",
                      stage: "Partial → Order",
                      performedBy: d.employeeName || "Sales Executive",
                      role: "Sales Executive",
                      details: `Customer approved the sample in Sample → Customer Approval Awaiting. Application advanced from Sample stage to Partial → Order.`,
                      changes: [
                        "From Stage: Sample → Customer Approval Awaiting",
                        "To Stage: Partial → Order",
                        "Customer Approved Sample: Yes",
                        ...(caData.paymentStatus ? [`Payment Status: ${String(caData.paymentStatus).replace(/_/g, " ")}`] : []),
                        ...(caData.amountReceived !== undefined ? [`Amount Received: ₹${caData.amountReceived}`] : []),
                      ],
                      timestamp: d.updatedAt || d.createdAt,
                    });
                  }

                  if (isOrd && normStage === "complete" && !hasLogMatching(/Complete →/i)) {
                    combinedLogs.push({
                      action: "Partial Payment Confirmed — Moved to Complete Stage",
                      stage: "Complete → Order",
                      performedBy: d.employeeName || "Sales Executive",
                      role: "Sales Executive",
                      details: `Partial stage payment confirmation completed. Application advanced from Partial → Payment Confirmation to Complete → Order.`,
                      changes: [
                        "From Stage: Partial → Payment Confirmation",
                        "To Stage: Complete → Order",
                      ],
                      timestamp: d.updatedAt || d.createdAt,
                    });
                  }

                  // 11. Include any approvalComments not already covered
                  if (Array.isArray(d.approvalComments) && d.approvalComments.length > 0) {
                    d.approvalComments.forEach((c) => {
                      const commentText = (c.comment || "").trim();
                      const isAlreadyCovered =
                        combinedLogs.some((l) => (l.changes || []).some((ch) => commentText && ch.includes(commentText))) ||
                        rawLogs.some((l) => (l.changes || []).some((ch) => commentText && ch.includes(commentText))) ||
                        (/lead manager/i.test(c.role || "") && c.status === "Approved") ||
                        (/stock/i.test(c.role || "") && c.status === "Approved" && isStockApproved) ||
                        (/production/i.test(c.role || "") && c.status === "Approved" && isProdApproved);

                      if (!isAlreadyCovered) {
                        combinedLogs.push({
                          action: `${c.role || "Department"} - ${c.status || "Update"}`,
                          stage: d.orderStage ? `${d.orderStage.toUpperCase()} → ${(d.subStage || "order").replace(/-/g, " ").toUpperCase() === "ORDER" ? "REVIEW" : (d.subStage || "order").replace(/-/g, " ").toUpperCase()}` : "Sample → Review",
                          performedBy: c.author || "Manager",
                          role: c.role || "Manager",
                          details: c.comment || `Application ${c.status || "updated"} by ${c.author || "Manager"}.`,
                          changes: c.comment ? [`Note: "${c.comment}"`] : [],
                          timestamp: c.createdAt || d.updatedAt || d.createdAt,
                        });
                      }
                    });
                  }

                  // 12. Append all recorded activityLogs
                  rawLogs.forEach((l) => combinedLogs.push(l));

                  // Always display latest activity log first (reverse chronological order)
                  combinedLogs.sort((a, b) => new Date(b.timestamp || 0).getTime() - new Date(a.timestamp || 0).getTime());

                  return (
                    <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                      {combinedLogs.map((logItem, idx) => {
                        const timeStr = logItem.timestamp
                          ? new Date(logItem.timestamp).toLocaleString("en-IN", {
                              day: "2-digit",
                              month: "short",
                              year: "numeric",
                              hour: "2-digit",
                              minute: "2-digit",
                              second: "2-digit",
                              hour12: true,
                            })
                          : "—";
                        const isReferBack = /refer/i.test(logItem.action || "");
                        const isEdit = /edit/i.test(logItem.action || "");
                        const badgeBg = isReferBack ? "#fef2f2" : isEdit ? "#eff6ff" : "#ecfdf5";
                        const badgeColor = isReferBack ? "#dc2626" : isEdit ? "#2563eb" : "#059669";
                        const badgeBorder = isReferBack ? "#fecaca" : isEdit ? "#bfdbfe" : "#a7f3d0";

                        return (
                          <div
                            key={logItem._id || idx}
                            style={{
                              background: "#f8fafc",
                              border: "1px solid #e2e8f0",
                              borderLeft: `4px solid ${badgeColor}`,
                              borderRadius: "10px",
                              padding: "14px 18px",
                              display: "flex",
                              flexDirection: "column",
                              gap: "8px",
                            }}
                          >
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "10px" }}>
                              <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: "8px" }}>
                                <span style={{ fontSize: "11px", fontWeight: 700, padding: "2px 7px", borderRadius: "5px", background: "#e2e8f0", color: "#334155" }}>
                                  #{idx + 1}
                                </span>
                                <span style={{ fontSize: "14px", fontWeight: 700, color: "#0f172a" }}>
                                  {logItem.action || "Application Activity"}
                                </span>
                                {logItem.stage && (
                                  <span style={{ fontSize: "11.5px", fontWeight: 600, padding: "2px 9px", borderRadius: "999px", background: badgeBg, color: badgeColor, border: `1px solid ${badgeBorder}` }}>
                                    Stage: {logItem.stage}
                                  </span>
                                )}
                              </div>
                              <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
                                <span style={{ fontSize: "12px", fontWeight: 600, color: "#334155" }}>
                                  By: <strong style={{ color: "#0f172a" }}>{logItem.performedBy || "User"}</strong>
                                  {logItem.role ? ` (${logItem.role})` : ""}
                                </span>
                                <span style={{ fontSize: "11.5px", fontWeight: 600, color: "#64748b", background: "#ffffff", padding: "3px 9px", borderRadius: "6px", border: "1px solid #e2e8f0" }}>
                                  {timeStr}
                                </span>
                              </div>
                            </div>
                            {logItem.details && (
                              <div style={{ fontSize: "13px", color: "#334155", lineHeight: 1.45 }}>
                                {logItem.details}
                              </div>
                            )}
                            {Array.isArray(logItem.changes) && logItem.changes.length > 0 && (
                              <div style={{ display: "flex", flexDirection: "column", gap: "4px", background: "#ffffff", border: "1px solid #e2e8f0", borderRadius: "8px", padding: "9px 12px" }}>
                                <div style={{ fontSize: "11px", fontWeight: 700, color: "#64748b", textTransform: "uppercase", letterSpacing: "0.03em" }}>
                                  Process Flow &amp; Captured Changes
                                </div>
                                {logItem.changes.map((chg, cIdx) => (
                                  <div key={cIdx} style={{ fontSize: "12.5px", color: "#1e293b", fontWeight: 500, display: "flex", alignItems: "flex-start", gap: "6px" }}>
                                    <span style={{ color: "#2563eb", fontWeight: 700 }}>•</span>
                                    <span>{chg}</span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}

                {/* MINI TAB 3: INVENTORY LOG (Kept empty as requested) */}
                {activeActivityTab === "inventory" && (
                  <div
                    style={{
                      minHeight: "100px",
                      background: "#f8fafc",
                      border: "1px dashed #cbd5e1",
                      borderRadius: "10px",
                    }}
                  />
                )}
              </div>
            );
          })()}
        </div>
      )}

      {/* TASK ACTION CONFIRMATION MODAL (Ready to Pick, Staging Room, Logo Cutting) */}
      {taskActionModal.isOpen && (
        <div className="task-modal-overlay" onClick={handleCloseTaskModal}>
          <div className="task-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="task-modal-header">
              <h3>
                {taskActionModal.actionType === "submit" ? (
                  <CheckCircle size={18} color="#10b981" />
                ) : (
                  <RotateCcw size={18} color="#ef4444" />
                )}
                {taskActionModal.taskType === "ready_to_pick" &&
                  (taskActionModal.actionType === "submit"
                    ? `From Stock: Stock Clearance #${taskActionModal.order?.orderId || ""}`
                    : `From Stock: Refer Back #${taskActionModal.order?.orderId || ""}`)}
                {taskActionModal.taskType === "staging_room" &&
                  (taskActionModal.actionType === "submit"
                    ? `Staging Room: Stock Approval #${taskActionModal.order?.orderId || ""}`
                    : `Staging Room: Return to From Stock #${taskActionModal.order?.orderId || ""}`)}
                {taskActionModal.taskType === "logo_cutting" &&
                  (taskActionModal.actionType === "submit"
                    ? `Logo Cutting: Production Approval #${taskActionModal.order?.orderId || ""}`
                    : `Logo Cutting: Refer Back #${taskActionModal.order?.orderId || ""}`)}
              </h3>
              <button
                type="button"
                onClick={handleCloseTaskModal}
                style={{
                  background: "transparent",
                  border: "none",
                  fontSize: "18px",
                  cursor: "pointer",
                  color: "#64748b",
                }}
              >
                ✕
              </button>
            </div>

            <div className="task-modal-body">
              {/* READY TO PICK SUBMIT FIELDS */}
              {taskActionModal.taskType === "ready_to_pick" && taskActionModal.actionType === "submit" && (
                <>
                  <div className="task-modal-field">
                    <label>Is stock available?</label>
                    <select
                      value={taskActionModal.isStockAvailable ? "yes" : "no"}
                      onChange={(e) =>
                        setTaskActionModal({
                          ...taskActionModal,
                          isStockAvailable: e.target.value === "yes",
                        })
                      }
                    >
                      <option value="yes">Yes, in stock</option>
                      <option value="no">No, not enough stock</option>
                    </select>
                  </div>

                  {!taskActionModal.isStockAvailable && (
                    <div className="task-modal-field">
                      <label>How many pieces are missing? (Shortage pcs)</label>
                      <input
                        type="number"
                        min="1"
                        placeholder="e.g. 20"
                        value={taskActionModal.notInStockCount || ""}
                        onChange={(e) =>
                          setTaskActionModal({
                            ...taskActionModal,
                            notInStockCount: e.target.value,
                          })
                        }
                      />
                    </div>
                  )}

                  <div className="task-modal-field">
                    <label>Sample pieces to give (pcs)</label>
                    <input
                      type="number"
                      min="0"
                      value={taskActionModal.sampleDeduction}
                      onChange={(e) =>
                        setTaskActionModal({
                          ...taskActionModal,
                          sampleDeduction: e.target.value,
                        })
                      }
                    />
                  </div>

                  <div className="task-modal-field">
                    <label>Stock Notes / Items Taken Out</label>
                    <input
                      type="text"
                      placeholder="e.g. 1 pcs taken from stock for sample"
                      value={taskActionModal.stockDepreciation}
                      onChange={(e) =>
                        setTaskActionModal({
                          ...taskActionModal,
                          stockDepreciation: e.target.value,
                        })
                      }
                    />
                  </div>
                </>
              )}

              {/* STAGING ROOM SUBMIT FIELDS */}
              {taskActionModal.taskType === "staging_room" && taskActionModal.actionType === "submit" && (
                <>
                  <div className="task-modal-field">
                    <label>Given for Sample (pcs)</label>
                    <input
                      type="number"
                      value={taskActionModal.sampleDeduction}
                      onChange={(e) =>
                        setTaskActionModal({
                          ...taskActionModal,
                          sampleDeduction: e.target.value,
                        })
                      }
                    />
                  </div>

                  <div className="task-modal-field">
                    <label>How many received at staging? (pcs)</label>
                    <input
                      type="number"
                      min="0"
                      value={taskActionModal.receivedCount}
                      onChange={(e) =>
                        setTaskActionModal({
                          ...taskActionModal,
                          receivedCount: e.target.value,
                        })
                      }
                    />
                  </div>

                  <div className="task-modal-field">
                    <label>Pending if any (pcs)</label>
                    <input
                      type="number"
                      min="0"
                      value={taskActionModal.pendingCount}
                      onChange={(e) =>
                        setTaskActionModal({
                          ...taskActionModal,
                          pendingCount: e.target.value,
                        })
                      }
                    />
                  </div>
                </>
              )}

              {/* LOGO CUTTING SUBMIT FIELDS */}
              {taskActionModal.taskType === "logo_cutting" && taskActionModal.actionType === "submit" && (() => {
                const modalOrder = taskActionModal.order;
                const mIsPartial = modalOrder?.orderStage === "partial" || String(modalOrder?.currentStageId || modalOrder?.stageId || "").startsWith("PRT");
                const mIsComplete = modalOrder?.orderStage === "complete" || String(modalOrder?.currentStageId || modalOrder?.stageId || "").startsWith("CMP");
                const mTotalQty = modalOrder?.totalQuantity || modalOrder?.items?.reduce((s, it) => s + (Number(it.quantity) || 0), 0) || 0;
                const mPartialQty = Number(modalOrder?.customerApprovalData?.partialQuantity) || Math.floor(mTotalQty / 2);
                const mRemainingQty = Math.max(0, mTotalQty - mPartialQty);
                const mTargetQty = mIsComplete
                  ? (Number(modalOrder?.productionTaskData?.batchQuantity) || mRemainingQty || mTotalQty)
                  : mIsPartial
                  ? (Number(modalOrder?.productionTaskData?.batchQuantity) || mPartialQty || Math.floor(mTotalQty / 2))
                  : (Number(modalOrder?.productionTaskData?.batchQuantity) || mTotalQty);

                return (
                  <>
                    <div className="task-modal-field">
                      <label>How many logos printed? (pcs) {mTargetQty ? `(max ${mTargetQty})` : ""}</label>
                      <input
                        type="number"
                        min="0"
                        max={mTargetQty}
                        value={taskActionModal.logosPrinted}
                        onChange={(e) =>
                          setTaskActionModal({
                            ...taskActionModal,
                            logosPrinted: e.target.value,
                          })
                        }
                      />
                    </div>

                    <div className="task-modal-field">
                      <label>How many cut or given? (pcs) {mTargetQty ? `(max ${mTargetQty})` : ""}</label>
                      <input
                        type="number"
                        min="0"
                        max={mTargetQty}
                        value={taskActionModal.logosCutGiven}
                        onChange={(e) =>
                          setTaskActionModal({
                            ...taskActionModal,
                            logosCutGiven: e.target.value,
                          })
                        }
                      />
                    </div>

                    <div className="task-modal-field">
                      <label>How many giving for sample / batch? (pcs) {mTargetQty ? `(max ${mTargetQty})` : ""}</label>
                      <input
                        type="number"
                        min="1"
                        max={mTargetQty}
                        value={taskActionModal.sampleLogosCount}
                        onChange={(e) =>
                          setTaskActionModal({
                            ...taskActionModal,
                            sampleLogosCount: e.target.value,
                          })
                        }
                      />
                    </div>
                  </>
                );
              })()}

              {/* REFER BACK NOTES (Required for all refer-backs) */}
              {taskActionModal.actionType === "refer_back" && (
                <div className="task-modal-field">
                  <label>Mandatory Correction / Refer Back Notes *</label>
                  <textarea
                    rows={4}
                    placeholder="Provide specific notes and details on why this order is being referred back..."
                    value={taskActionModal.note}
                    onChange={(e) =>
                      setTaskActionModal({
                        ...taskActionModal,
                        note: e.target.value,
                      })
                    }
                  />
                </div>
              )}
            </div>

            <div className="task-modal-footer">
              <button
                type="button"
                onClick={handleCloseTaskModal}
                style={{
                  background: "#e2e8f0",
                  border: "none",
                  padding: "8px 16px",
                  borderRadius: "6px",
                  fontSize: "13px",
                  fontWeight: 600,
                  cursor: "pointer",
                  color: "#475569",
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmTaskModal}
                disabled={submittingAction}
                style={{
                  background: taskActionModal.actionType === "submit" ? "#10b981" : "#ef4444",
                  border: "none",
                  padding: "8px 20px",
                  borderRadius: "6px",
                  fontSize: "13px",
                  fontWeight: 600,
                  cursor: "pointer",
                  color: "#ffffff",
                }}
              >
                {submittingAction
                  ? "Processing..."
                  : taskActionModal.actionType === "submit"
                    ? "Confirm & Submit"
                    : "Confirm Refer Back"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* RESERVE FOR ORDER MODAL */}
      {showReserveModal && selectedOrder && (
        <div
          className="task-modal-overlay"
          onClick={() => setShowReserveModal(false)}
        >
          <div
            className="task-modal-card reserve-modal-card"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="task-modal-header">
              <h3 style={{ color: "#2563eb" }}>
                <BookmarkCheck size={18} color="#2563eb" />
                Reserve Stock for Order #{selectedOrder.orderId || selectedOrder.taskId}
              </h3>
              <button
                type="button"
                onClick={() => setShowReserveModal(false)}
                style={{ background: "none", border: "none", cursor: "pointer", color: "#64748b" }}
                aria-label="Close reservation modal"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateReservation} className="reserve-modal-form">
              <div className="task-modal-body reserve-modal-body">
                {clickedReserveItem && (
                  <div className="reserve-context-banner">
                    <div>
                      <span className="reserve-context-label">Order Item:</span>{" "}
                      <strong>{clickedReserveItem.item || clickedReserveItem.enterItem || "Apparel"}</strong>
                      {clickedReserveItem.fabric ? ` • ${clickedReserveItem.fabric}` : ""}
                      {clickedReserveItem.color ? ` • ${clickedReserveItem.color}` : ""}
                      {clickedReserveItem.size ? ` • Size ${clickedReserveItem.size}` : ""}
                      {clickedReserveItem.quantity ? ` • Qty: ${clickedReserveItem.quantity} pcs` : ""}
                    </div>
                  </div>
                )}

                {activeReserveItemReservation && (
                  <div
                    role="alert"
                    style={{
                      background: "#fffbeb",
                      border: "1px solid #fcd34d",
                      color: "#92400e",
                      borderRadius: "8px",
                      padding: "10px 14px",
                      fontSize: "12.5px",
                      display: "flex",
                      flexDirection: "column",
                      gap: "8px",
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "flex-start", gap: "8px" }}>
                      <AlertCircle size={16} color="#d97706" style={{ flexShrink: 0, marginTop: "2px" }} />
                      <div>
                        <strong style={{ display: "block", color: "#78350f", marginBottom: "2px" }}>
                          Already Reserved ({activeReserveItemReservation.quantity} pcs)
                        </strong>
                        <span>
                          This item already has an active reservation of{" "}
                          <strong>{activeReserveItemReservation.quantity} pcs</strong> (
                          {activeReserveItemReservation.product} • {activeReserveItemReservation.colour}, Size{" "}
                          {activeReserveItemReservation.size}). Only 1 active reservation is allowed per item—release
                          the existing reservation first to create a new reservation.
                        </span>
                      </div>
                    </div>
                    {roleView === "stock" && (
                      <div style={{ display: "flex", justifyContent: "flex-end" }}>
                        <button
                          type="button"
                          onClick={() => {
                            setShowReserveModal(false);
                            handleOpenReleaseModal(activeReserveItemReservation);
                          }}
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "6px",
                            background: "#dc2626",
                            border: "none",
                            padding: "6px 12px",
                            borderRadius: "6px",
                            fontSize: "12px",
                            fontWeight: 600,
                            cursor: "pointer",
                            color: "#ffffff",
                          }}
                        >
                          <RotateCcw size={13} />
                          Release Existing Reservation ({activeReserveItemReservation.quantity} pcs)
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* STEP 1: GARMENT TYPE DROPDOWN */}
                <div className="reserve-step-block" ref={reserveProductDropdownRef}>
                  <div className="reserve-step-header">
                    <span className="reserve-step-title">
                      <span className="reserve-step-badge">1</span>
                      What do you want to reserve?
                    </span>
                    <span className="reserve-step-meta">
                      {loadingStocks && reserveProductGroups.length === 0
                        ? "Loading catalog..."
                        : `${reserveProductGroups.length} product ${reserveProductGroups.length === 1 ? "type" : "types"}`}
                    </span>
                  </div>

                  <div className="reserve-dropdown">
                    <button
                      type="button"
                      className={`reserve-dropdown-trigger ${openReserveDropdown === "product" ? "is-open" : ""}`}
                      onClick={() =>
                        setOpenReserveDropdown((prev) => (prev === "product" ? null : "product"))
                      }
                      aria-expanded={openReserveDropdown === "product"}
                      aria-haspopup="listbox"
                    >
                      {activeReserveProductGroup ? (
                        <span className="reserve-dropdown-value">
                          <span className="reserve-dropdown-value-main">
                            {activeReserveProductGroup.label}
                          </span>
                          <span className="reserve-dropdown-value-meta">
                            <span className={activeReserveProductGroup.sizeFree > 0 ? "reserve-free-text" : "reserve-out-text"}>
                              {activeReserveProductGroup.sizeFree} free in {selectedReserveSize}
                            </span>
                            <span>• {activeReserveProductGroup.totalFree} all sizes • {activeReserveProductGroup.items.length} {activeReserveProductGroup.items.length === 1 ? "option" : "options"}</span>
                          </span>
                        </span>
                      ) : (
                        <span className="reserve-dropdown-placeholder">
                          {loadingStocks ? "Loading garment types..." : "Select garment type (e.g. Hoodie, T-Shirt)..."}
                        </span>
                      )}
                      <ChevronDown
                        size={16}
                        className={`reserve-dropdown-chevron ${openReserveDropdown === "product" ? "is-rotated" : ""}`}
                      />
                    </button>

                    {openReserveDropdown === "product" && (
                      <div className="reserve-dropdown-menu" role="listbox" aria-label="Garment types">
                        <div className="reserve-dropdown-search-wrap">
                          <Search size={14} className="reserve-variant-search-icon" />
                          <input
                            type="text"
                            autoFocus
                            value={reserveProductSearch}
                            onChange={(e) => setReserveProductSearch(e.target.value)}
                            placeholder="Search garment type..."
                            className="reserve-variant-search-input"
                          />
                          {reserveProductSearch && (
                            <button
                              type="button"
                              onClick={() => setReserveProductSearch("")}
                              className="reserve-variant-search-clear"
                              aria-label="Clear garment search"
                            >
                              <X size={13} />
                            </button>
                          )}
                        </div>

                        <div className="reserve-dropdown-options">
                          {filteredReserveProducts.length === 0 ? (
                            <div className="reserve-dropdown-empty">
                              {loadingStocks ? "Loading..." : `No garment types match "${reserveProductSearch}".`}
                            </div>
                          ) : (
                            filteredReserveProducts.map((grp) => {
                              const isSelected = selectedReserveProduct === grp.key;
                              return (
                                <button
                                  key={grp.key}
                                  type="button"
                                  role="option"
                                  aria-selected={isSelected}
                                  onClick={() => handleSelectReserveProduct(grp.key)}
                                  className={`reserve-dropdown-option ${isSelected ? "is-selected" : ""} ${grp.totalFree === 0 ? "is-empty" : ""}`}
                                >
                                  <span className="reserve-dropdown-option-left">
                                    <span className="reserve-dropdown-option-title">{grp.label}</span>
                                    <span className="reserve-dropdown-option-sub">
                                      {grp.items.length} {grp.items.length === 1 ? "option" : "options"}
                                    </span>
                                  </span>
                                  <span className="reserve-dropdown-option-right">
                                    <span className="reserve-variant-stock">
                                      <span className={grp.sizeFree > 0 ? "reserve-free-text" : "reserve-out-text"}>
                                        {grp.sizeFree} free in {selectedReserveSize}
                                      </span>
                                      <span className="reserve-total-muted">
                                        {grp.totalFree} all sizes
                                      </span>
                                    </span>
                                    {isSelected && <Check size={14} className="reserve-product-chip-check" />}
                                  </span>
                                </button>
                              );
                            })
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* STEP 2: VARIANT DROPDOWN FOR SELECTED GARMENT TYPE */}
                <div className="reserve-step-block" ref={reserveVariantDropdownRef}>
                  <div className="reserve-step-header">
                    <span className="reserve-step-title">
                      <span className="reserve-step-badge">2</span>
                      {activeReserveProductGroup
                        ? `Select ${activeReserveProductGroup.label} Option`
                        : "Select Variant (Colour & Cut / Fabric)"}
                    </span>
                    {activeReserveProductGroup && (
                      <span className="reserve-step-meta">
                        {activeReserveProductGroup.items.length} {activeReserveProductGroup.items.length === 1 ? "option" : "options"} available
                      </span>
                    )}
                  </div>

                  <div className="reserve-dropdown">
                    <button
                      type="button"
                      disabled={!activeReserveProductGroup}
                      className={`reserve-dropdown-trigger ${openReserveDropdown === "variant" ? "is-open" : ""} ${!activeReserveProductGroup ? "is-disabled" : ""}`}
                      onClick={() => {
                        if (!activeReserveProductGroup) return;
                        setOpenReserveDropdown((prev) => (prev === "variant" ? null : "variant"));
                      }}
                      aria-expanded={openReserveDropdown === "variant"}
                      aria-haspopup="listbox"
                    >
                      {!activeReserveProductGroup ? (
                        <span className="reserve-dropdown-placeholder">
                          Select a garment type in Step 1 first...
                        </span>
                      ) : selectedReserveStock ? (
                        <span className="reserve-dropdown-value">
                          <span className="reserve-dropdown-value-left">
                            <span
                              className="reserve-color-dot"
                              style={{ backgroundColor: getReserveColorHex(selectedReserveStock.colour) }}
                            />
                            <span className="reserve-dropdown-value-main">
                              {selectedReserveStock.colour || "Default"}
                            </span>
                            {selectedReserveStock.cut && (
                              <span className="reserve-cut-badge">{selectedReserveStock.cut}</span>
                            )}
                          </span>
                          <span className="reserve-dropdown-value-meta">
                            <span className={getStockSizeAvailable(selectedReserveStock, selectedReserveSize) > 0 ? "reserve-free-text" : "reserve-out-text"}>
                              {getStockSizeAvailable(selectedReserveStock, selectedReserveSize)} free in {selectedReserveSize}
                            </span>
                            <span>• {getStockTotalAvailable(selectedReserveStock)} all sizes</span>
                          </span>
                        </span>
                      ) : (
                        <span className="reserve-dropdown-placeholder">
                          Select {activeReserveProductGroup.label} colour &amp; cut...
                        </span>
                      )}
                      <ChevronDown
                        size={16}
                        className={`reserve-dropdown-chevron ${openReserveDropdown === "variant" ? "is-rotated" : ""}`}
                      />
                    </button>

                    {openReserveDropdown === "variant" && activeReserveProductGroup && (
                      <div className="reserve-dropdown-menu" role="listbox" aria-label="Garment variants">
                        <div className="reserve-dropdown-search-wrap">
                          <Search size={14} className="reserve-variant-search-icon" />
                          <input
                            type="text"
                            autoFocus
                            value={reserveVariantSearch}
                            onChange={(e) => setReserveVariantSearch(e.target.value)}
                            placeholder={`Search ${activeReserveProductGroup.label} by colour, cut, or location...`}
                            className="reserve-variant-search-input"
                          />
                          {reserveVariantSearch && (
                            <button
                              type="button"
                              onClick={() => setReserveVariantSearch("")}
                              className="reserve-variant-search-clear"
                              aria-label="Clear variant search"
                            >
                              <X size={13} />
                            </button>
                          )}
                        </div>

                        <div className="reserve-dropdown-options">
                          {filteredReserveVariants.length === 0 ? (
                            <div className="reserve-dropdown-empty">
                              No {activeReserveProductGroup.label} options match "{reserveVariantSearch}".
                            </div>
                          ) : (
                            filteredReserveVariants.map((s) => {
                              const isSelected = selectedReserveStockId === s._id;
                              const totalAvail = getStockTotalAvailable(s);
                              const sizeAvail = getStockSizeAvailable(s, selectedReserveSize);
                              const physicalTotal = SIZES.reduce((acc, sz) => acc + (Number(s.sizes?.[sz]) || 0), 0);
                              const isFullyReserved = totalAvail === 0 && physicalTotal > 0;
                              return (
                                <button
                                  key={s._id}
                                  type="button"
                                  role="option"
                                  aria-selected={isSelected}
                                  disabled={totalAvail === 0}
                                  onClick={() => handleSelectReserveVariant(s)}
                                  className={`reserve-dropdown-option ${isSelected ? "is-selected" : ""} ${totalAvail === 0 ? "is-empty" : ""}`}
                                  style={totalAvail === 0 ? { opacity: 0.55, cursor: "not-allowed" } : undefined}
                                  title={totalAvail === 0 ? (isFullyReserved ? "All stock for this variant is already reserved" : "Out of stock") : undefined}
                                >
                                  <span className="reserve-dropdown-option-left">
                                    <span
                                      className="reserve-color-dot"
                                      style={{ backgroundColor: getReserveColorHex(s.colour) }}
                                    />
                                    <span className="reserve-dropdown-option-title">{s.colour || "Default"}</span>
                                    {s.cut && <span className="reserve-cut-badge">{s.cut}</span>}
                                    {s.location && <span className="reserve-loc-text">{s.location}</span>}
                                  </span>

                                  <span className="reserve-dropdown-option-right">
                                    <span className="reserve-variant-stock">
                                      <span className={`reserve-size-pill-count ${sizeAvail > 0 ? "in-stock" : "no-stock"}`}>
                                        {sizeAvail} free in {selectedReserveSize}
                                      </span>
                                      <span className="reserve-total-muted">
                                        {totalAvail > 0 ? `${totalAvail} all sizes` : (isFullyReserved ? "Fully Reserved" : "Out of stock")}
                                      </span>
                                    </span>
                                    {isSelected && <Check size={14} className="reserve-product-chip-check" />}
                                  </span>
                                </button>
                              );
                            })
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* STEP 3: SIZE DROPDOWN & QUANTITY */}
                <div className="reserve-step-block">
                  <div className="reserve-step-header">
                    <span className="reserve-step-title">
                      <span className="reserve-step-badge">3</span>
                      Size &amp; Quantity
                    </span>
                    {selectedReserveStock && (
                      <span className="reserve-step-meta">
                        {selectedReserveStock.product} • {selectedReserveStock.colour}
                        {selectedReserveStock.cut ? ` (${selectedReserveStock.cut})` : ""}
                      </span>
                    )}
                  </div>

                  <div className="reserve-size-qty-grid">
                    <div className="task-modal-field" style={{ margin: 0 }}>
                      <label>Size</label>
                      <select
                        value={selectedReserveSize}
                        onChange={(e) => handleSelectReserveSize(e.target.value)}
                        disabled={!selectedReserveStockId}
                      >
                        {SIZES.map((sz) => {
                          const szAvail = selectedReserveStockId ? getAvailableStock(selectedReserveStockId, sz) : 0;
                          const szPhys = selectedReserveStock ? Number(selectedReserveStock.sizes?.[sz] || 0) : 0;
                          const szReserved = Math.max(0, szPhys - szAvail);
                          const isRequestedSize =
                            clickedReserveItem?.size &&
                            String(clickedReserveItem.size).toUpperCase() === sz;
                          return (
                            <option key={sz} value={sz}>
                              {sz} ({szAvail} free{szReserved > 0 ? `, ${szReserved} reserved` : ""}){isRequestedSize ? " ★ Req" : ""}
                            </option>
                          );
                        })}
                      </select>
                    </div>

                    <div className="task-modal-field" style={{ margin: 0 }}>
                      <label>
                        Quantity to Reserve
                        <span
                          style={{
                            fontSize: "11px",
                            color: currentReserveAvail > 0 ? "#16a34a" : "#dc2626",
                            marginLeft: "6px",
                          }}
                        >
                          ({currentReserveAvail} available)
                        </span>
                      </label>
                      <div className="reserve-qty-input-group">
                        <input
                          type="number"
                          min="1"
                          max={Math.max(1, currentReserveAvail)}
                          value={reserveQty === 0 && currentReserveAvail > 0 ? "" : reserveQty}
                          onChange={(e) => {
                            reserveUserTouchedRef.current = true;
                            const raw = e.target.value;
                            if (raw === "") {
                              setReserveQty(0);
                              return;
                            }
                            const num = Math.max(0, Math.floor(Number(raw) || 0));
                            setReserveQty(currentReserveAvail > 0 ? Math.min(num, currentReserveAvail) : num);
                          }}
                          disabled={!selectedReserveStockId || currentReserveAvail === 0}
                          required
                        />
                        {selectedReserveStockId && currentReserveAvail > 0 && (
                          <div className="reserve-quick-btns">
                            {clickedReserveItem?.quantity > 0 &&
                              Number(clickedReserveItem.quantity) <= currentReserveAvail && (
                                <button
                                  type="button"
                                  className="reserve-quick-btn"
                                  onClick={() => {
                                    reserveUserTouchedRef.current = true;
                                    setReserveQty(Number(clickedReserveItem.quantity));
                                  }}
                                >
                                  Req ({clickedReserveItem.quantity})
                                </button>
                              )}
                            <button
                              type="button"
                              className="reserve-quick-btn"
                              onClick={() => {
                                reserveUserTouchedRef.current = true;
                                setReserveQty(currentReserveAvail);
                              }}
                            >
                              Max
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                  {selectedReserveStockId && currentReserveAvail > 0 && reserveQty > 0 && (
                    <span className="reserve-after-hint">
                      After reservation: <strong>{Math.max(0, currentReserveAvail - reserveQty)} pcs</strong> remaining in size {selectedReserveSize}
                    </span>
                  )}
                  {selectedReserveStockId && currentReserveAvail === 0 && (
                    <span className="reserve-after-hint" style={{ color: "#dc2626", fontWeight: 600 }}>
                      All units of {selectedReserveStock?.product} ({selectedReserveStock?.colour}, Size {selectedReserveSize}) are already reserved or out of stock.
                    </span>
                  )}
                </div>

                <div className="task-modal-field" style={{ margin: 0 }}>
                  <label>Reservation Note / Tag (Optional)</label>
                  <input
                    type="text"
                    placeholder="e.g. Reserved for sample printing batch"
                    value={reserveNotes}
                    onChange={(e) => setReserveNotes(e.target.value)}
                  />
                  <span style={{ fontSize: "11.5px", color: "#64748b", marginTop: "3px", display: "block" }}>
                    Reserved stock will be held for up to 5 days before triggering overdue stock alerts.
                  </span>
                </div>

                {reserveError && (
                  <div
                    role="alert"
                    style={{
                      background: "#fef2f2",
                      border: "1px solid #fecaca",
                      color: "#b91c1c",
                      borderRadius: "8px",
                      padding: "8px 12px",
                      fontSize: "12.5px",
                      fontWeight: 500,
                      display: "flex",
                      alignItems: "center",
                      gap: "8px",
                    }}
                  >
                    <AlertCircle size={15} style={{ flexShrink: 0 }} />
                    <span>{reserveError}</span>
                  </div>
                )}
              </div>

              <div className="task-modal-footer">
                <button
                  type="button"
                  onClick={() => setShowReserveModal(false)}
                  style={{
                    background: "#e2e8f0",
                    border: "none",
                    padding: "8px 16px",
                    borderRadius: "6px",
                    fontSize: "13px",
                    fontWeight: 600,
                    cursor: "pointer",
                    color: "#475569",
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={
                    Boolean(activeReserveItemReservation) ||
                    isSubmittingReserve ||
                    !selectedReserveStockId ||
                    currentReserveAvail === 0 ||
                    Number(reserveQty) <= 0 ||
                    Number(reserveQty) > currentReserveAvail
                  }
                  style={{
                    background: "#2563eb",
                    border: "none",
                    padding: "8px 20px",
                    borderRadius: "6px",
                    fontSize: "13px",
                    fontWeight: 600,
                    cursor:
                      Boolean(activeReserveItemReservation) ||
                      isSubmittingReserve ||
                      !selectedReserveStockId ||
                      currentReserveAvail === 0 ||
                      Number(reserveQty) <= 0 ||
                      Number(reserveQty) > currentReserveAvail
                        ? "not-allowed"
                        : "pointer",
                    color: "#ffffff",
                    opacity:
                      Boolean(activeReserveItemReservation) ||
                      isSubmittingReserve ||
                      !selectedReserveStockId ||
                      currentReserveAvail === 0 ||
                      Number(reserveQty) <= 0 ||
                      Number(reserveQty) > currentReserveAvail
                        ? 0.6
                        : 1,
                  }}
                >
                  {isSubmittingReserve ? "Reserving..." : "Confirm Reservation"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* RELEASE RESERVATION MODAL WITH MANDATORY NOTES (*) */}
      {releaseModal.isOpen && (
        <div
          className="task-modal-overlay"
          onClick={() => setReleaseModal((prev) => ({ ...prev, isOpen: false }))}
        >
          <div
            className="task-modal-card"
            style={{ maxWidth: "480px" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="task-modal-header">
              <h3 style={{ color: "#dc2626" }}>
                <RotateCcw size={18} color="#dc2626" />
                Release Garment Reservation
              </h3>
              <button
                type="button"
                onClick={() => setReleaseModal((prev) => ({ ...prev, isOpen: false }))}
                style={{ background: "none", border: "none", cursor: "pointer", color: "#64748b" }}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleConfirmReleaseReservation}>
              <div className="task-modal-body">
                <div style={{
                  background: "#fef2f2",
                  border: "1px solid #fecaca",
                  borderRadius: "8px",
                  padding: "10px 14px",
                  fontSize: "13px",
                  color: "#991b1b"
                }}>
                  You are releasing <strong>{releaseModal.quantity} pcs</strong> of{" "}
                  <strong>{releaseModal.product}</strong> ({releaseModal.colour}, Size {releaseModal.size}) back to warehouse stock for Order #{releaseModal.orderId}.
                </div>

                <div className="task-modal-field">
                  <label style={{ color: "#dc2626", fontWeight: 700 }}>
                    Release Notes / Reason <span style={{ color: "#ef4444" }}>*</span>
                  </label>
                  <textarea
                    rows={3}
                    required
                    placeholder="Mandatory (*): e.g. Customer changed sizing, order cancelled, switched to different fabric..."
                    value={releaseModal.notes}
                    onChange={(e) => setReleaseModal((prev) => ({ ...prev, notes: e.target.value }))}
                    style={{
                      border: "1px solid #f87171",
                      borderRadius: "8px",
                      padding: "10px",
                      fontSize: "13.5px",
                      resize: "vertical"
                    }}
                  />
                  <span style={{ fontSize: "11.5px", color: "#64748b", marginTop: "3px", display: "block" }}>
                    * An audit release note is mandatory before releasing stock back to warehouse inventory.
                  </span>
                </div>

                {releaseModal.error && (
                  <div
                    role="alert"
                    style={{
                      background: "#fef2f2",
                      border: "1px solid #fecaca",
                      color: "#b91c1c",
                      borderRadius: "8px",
                      padding: "8px 12px",
                      fontSize: "12.5px",
                      fontWeight: 500,
                      display: "flex",
                      alignItems: "center",
                      gap: "8px",
                    }}
                  >
                    <AlertCircle size={15} style={{ flexShrink: 0 }} />
                    <span>{releaseModal.error}</span>
                  </div>
                )}
              </div>

              <div className="task-modal-footer">
                <button
                  type="button"
                  onClick={() => setReleaseModal((prev) => ({ ...prev, isOpen: false }))}
                  style={{
                    background: "#e2e8f0",
                    border: "none",
                    padding: "8px 16px",
                    borderRadius: "6px",
                    fontSize: "13px",
                    fontWeight: 600,
                    cursor: "pointer",
                    color: "#475569",
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={releaseModal.isSubmitting || !releaseModal.notes.trim()}
                  style={{
                    background: "#dc2626",
                    border: "none",
                    padding: "8px 20px",
                    borderRadius: "6px",
                    fontSize: "13px",
                    fontWeight: 600,
                    cursor: "pointer",
                    color: "#ffffff",
                    opacity: releaseModal.isSubmitting || !releaseModal.notes.trim() ? 0.6 : 1
                  }}
                >
                  {releaseModal.isSubmitting ? "Releasing..." : "Confirm Release (*)"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {previewImageModal && (
        <div
          onClick={() => setPreviewImageModal(null)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15, 23, 42, 0.65)",
            zIndex: 9999,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "20px",
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: "520px",
              background: "#ffffff",
              borderRadius: "14px",
              overflow: "hidden",
              boxShadow: "0 20px 50px rgba(0, 0, 0, 0.3)",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "12px 16px",
                borderBottom: "1px solid #e2e8f0",
                background: "#f8fafc",
              }}
            >
              <span style={{ fontSize: "14px", fontWeight: 700, color: "#0f172a", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", paddingRight: "12px" }}>
                {previewImageModal.name}
              </span>
              <button
                type="button"
                onClick={() => setPreviewImageModal(null)}
                title="Close"
                style={{
                  border: "none",
                  background: "#e2e8f0",
                  color: "#0f172a",
                  width: "28px",
                  height: "28px",
                  borderRadius: "50%",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  cursor: "pointer",
                  flexShrink: 0,
                }}
              >
                <X size={16} />
              </button>
            </div>
            <div style={{ padding: "16px", display: "flex", justifyContent: "center", alignItems: "center", background: "#f1f5f9" }}>
              {previewImageModal.src.startsWith("data:application/pdf") || previewImageModal.src.toLowerCase().endsWith(".pdf") ? (
                <iframe
                  src={previewImageModal.src}
                  title={previewImageModal.name}
                  style={{ width: "100%", height: "65vh", border: "none", borderRadius: "8px", background: "#fff" }}
                />
              ) : (
                <img
                  src={previewImageModal.src}
                  alt={previewImageModal.name}
                  style={{ maxWidth: "100%", maxHeight: "65vh", objectFit: "contain", borderRadius: "8px" }}
                />
              )}
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

