import { useState, useEffect } from "react";
import { NavLink, useLocation } from "react-router-dom";
import {
  LayoutDashboard,
  Users,
  ShoppingCart,
  ChevronDown,
  ChevronRight,
  ReceiptText,
  CheckSquare,
  ClipboardCheck,
  Lightbulb,
  SlidersHorizontal,
  Boxes,
  ShieldCheck,
  Package,
  CalendarDays,
  Building2
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { usePermissions } from "../context/PermissionContext";

function Sidebar() {
  const { currentUser } = useAuth();
  const isAdmin = currentUser?.id === "admin";
  const isSales = currentUser?.role === "Sales Executive" || currentUser?.id?.startsWith("sales");
  const isLeadManager =
    currentUser?.id === "lead_manager" ||
    Boolean(currentUser?.role && currentUser.role.toLowerCase() === "lead manager");
  const isCoordinator =
    currentUser?.id === "coordinator" ||
    Boolean(currentUser?.role && currentUser.role.toLowerCase() === "coordinator") ||
    Boolean(currentUser?.department && currentUser.department.toLowerCase() === "coordinator");
  const isInvoiceUser = isSales || currentUser?.id === "admin" || isLeadManager;
  const isTaskUser =
    isCoordinator ||
    currentUser?.id === "stock" ||
    currentUser?.id === "production" ||
    currentUser?.id === "admin" ||
    Boolean(currentUser?.role && (currentUser.role.toLowerCase().includes("stock") || (currentUser.role.toLowerCase().includes("production") && !currentUser.role.toLowerCase().includes("lead manager"))));
  const isStockUser =
    currentUser?.id === "stock" ||
    Boolean(currentUser?.role && currentUser.role.toLowerCase().includes("stock"));
  const isOnlyStockRoomUser =
    (currentUser?.id === "stock" ||
      currentUser?.role === "Stock Room Manager" ||
      Boolean(currentUser?.role && currentUser.role.toLowerCase().includes("stock"))) &&
    currentUser?.id !== "admin" &&
    currentUser?.role !== "CEO";
  const isProductionUser =
    currentUser?.id === "production" ||
    Boolean(currentUser?.role && currentUser.role.toLowerCase().includes("production") && !currentUser.role.toLowerCase().includes("lead manager"));
  const { canAccessMenu, isSuperAdmin, isAccountsUser } = usePermissions();
  const showDashboard = canAccessMenu('dashboard');
  const showEmployees = isSuperAdmin || canAccessMenu('employees');
  const showApprovals = isSuperAdmin || isLeadManager || canAccessMenu('approvals');
  const showOrders = canAccessMenu('orders');
  const showInvoices = isSuperAdmin || isInvoiceUser || isAccountsUser || canAccessMenu('invoices');
  const showVendors = isSuperAdmin || isAccountsUser || canAccessMenu('vendors');
  const showTasks = isSuperAdmin || isTaskUser || canAccessMenu('tasks');
  const showStockRoom = isSuperAdmin || isOnlyStockRoomUser || canAccessMenu('stockRoom');
  const showConsole = isSuperAdmin || canAccessMenu('console');

  const location = useLocation();
  const searchParams = new URLSearchParams(location.search);
  const isOrderRoute = location.pathname.startsWith('/order');
  const isInvoiceRoute = location.pathname.startsWith('/invoices');
  const isTaskRoute = location.pathname.startsWith('/tasks');
  const isConsoleRoute = location.pathname.startsWith('/console');

  const isViewingOrder = isOrderRoute && searchParams.has('id');
  const fromPath = isOrderRoute ? searchParams.get('from') : null;
  const stageParam = isOrderRoute ? (searchParams.get('stage') || 'sample') : 'sample';
  const activePath = isViewingOrder
    ? (fromPath || `/order/${stageParam}/order`)
    : location.pathname;

  const [isOrderMenuOpen, setIsOrderMenuOpen] = useState(isOrderRoute);
  const [isInvoiceMenuOpen, setIsInvoiceMenuOpen] = useState(isInvoiceRoute);
  const [isTaskMenuOpen, setIsTaskMenuOpen] = useState(isTaskRoute);
  const [isConsoleMenuOpen, setIsConsoleMenuOpen] = useState(isConsoleRoute);

  useEffect(() => {
    if (isConsoleRoute) {
      setIsConsoleMenuOpen(true);
    }
  }, [isConsoleRoute]);

  useEffect(() => {
    setIsInvoiceMenuOpen(isInvoiceRoute);
  }, [isInvoiceRoute]);

  useEffect(() => {
    setIsTaskMenuOpen(isTaskRoute);
  }, [isTaskRoute]);

  useEffect(() => {
    setIsOrderMenuOpen(isOrderRoute);
  }, [isOrderRoute]);

  const isEmbroideryOrderRoute = activePath.startsWith('/order/embroidery');
  const isDtfOrderRoute = isOrderRoute && !isEmbroideryOrderRoute && activePath !== '/order/create-lead';

  const [openOrderGroups, setOpenOrderGroups] = useState({
    dtf: true,
    embroidery: true,
  });

  const toggleOrderGroup = (groupKey) => {
    setOpenOrderGroups(prev => ({
      ...prev,
      [groupKey]: !prev[groupKey]
    }));
  };

  const [openSubMenus, setOpenSubMenus] = useState({
    leads: isOrderRoute && (activePath.startsWith('/order/leads') || activePath === '/order/leads'),
    sample: isOrderRoute && activePath.startsWith('/order/sample'),
    partial: isOrderRoute && activePath.startsWith('/order/partial'),
    complete: isOrderRoute && (activePath === '/order/complete' || activePath.startsWith('/order/complete/')),
    embroideryLeads: isOrderRoute && activePath.startsWith('/order/embroidery/leads'),
    embroiderySample: isOrderRoute && activePath.startsWith('/order/embroidery/sample'),
  });

  useEffect(() => {
    if (!isOrderRoute) {
      setOpenSubMenus({
        leads: false,
        sample: false,
        partial: false,
        complete: false,
        embroideryLeads: false,
        embroiderySample: false,
      });
    } else if (activePath.startsWith('/order/embroidery/sample')) {
      setOpenSubMenus(prev => ({ ...prev, embroiderySample: true }));
    } else if (activePath.startsWith('/order/embroidery/leads')) {
      setOpenSubMenus(prev => ({ ...prev, embroideryLeads: true }));
    } else if (activePath.startsWith('/order/leads')) {
      setOpenSubMenus(prev => ({ ...prev, leads: true }));
    } else if (activePath.startsWith('/order/sample')) {
      setOpenSubMenus(prev => ({ ...prev, sample: true }));
    } else if (activePath.startsWith('/order/partial')) {
      setOpenSubMenus(prev => ({ ...prev, partial: true }));
    } else if (activePath === '/order/complete' || activePath.startsWith('/order/complete/')) {
      setOpenSubMenus(prev => ({ ...prev, complete: true }));
    }
  }, [isOrderRoute, activePath]);

  const toggleSubMenu = (menuKey) => {
    setOpenSubMenus(prev => ({
      ...prev,
      [menuKey]: !prev[menuKey]
    }));
  };

  const isDtfTask =
    activePath === "/tasks/verification" ||
    activePath === "/tasks/ready-to-pick" ||
    activePath === "/tasks/staging-room";
  const isEmbroideryTask =
    activePath.startsWith("/tasks/embroidery");

  const [openTaskSubMenus, setOpenTaskSubMenus] = useState({
    dtf: true,
    embroidery: true,
  });

  const toggleTaskSubMenu = (menuKey) => {
    setOpenTaskSubMenus(prev => ({
      ...prev,
      [menuKey]: !prev[menuKey]
    }));
  };

  const sampleItems = isCoordinator
    ? [
        { name: 'All', path: '/order/sample/all' },
        { name: 'Review', path: '/order/sample/order' },
        { name: 'DTF Pending', path: '/order/sample/dtf-pending' },
        { name: 'Stock', path: '/order/sample/stock' },
        { name: 'From Stock', path: '/order/sample/ready-to-pick' },
        { name: 'Printing', path: '/order/sample/printing' },
        { name: 'From Printing', path: '/order/sample/ready-to-pick-up' },
        { name: 'Staging Room', path: '/order/sample/staging-room' },
        { name: 'Customer Approval Awaiting', path: '/order/sample/customer-approval-awaiting' },
      ]
    : [
        { name: 'All', path: '/order/sample/all' },
        { name: 'Review', path: '/order/sample/order' },
        { name: 'DTF Pending', path: '/order/sample/dtf-pending' },
        { name: 'Stock', path: '/order/sample/stock' },
        { name: 'Printing', path: '/order/sample/printing' },
        { name: 'Ready to Pick Up', path: '/order/sample/ready-to-pick-up' },
        { name: 'Staging Room', path: '/order/sample/staging-room' },
        { name: 'Customer Approval Awaiting', path: '/order/sample/customer-approval-awaiting' },
      ];

  const partialItems = isCoordinator
    ? [
        { name: 'All', path: '/order/partial/all' },
        { name: 'Review', path: '/order/partial/order' },
        { name: 'DTF Pending', path: '/order/partial/dtf-pending' },
        { name: 'Stock', path: '/order/partial/stock' },
        { name: 'From Stock', path: '/order/partial/ready-to-pick' },
        { name: 'From Production', path: '/order/partial/ready-to-pick-production' },
        { name: 'Printing', path: '/order/partial/printing' },
        { name: 'From Printing', path: '/order/partial/ready-to-pick-printing' },
        { name: 'Quality Check', path: '/order/partial/quality-check' },
        { name: 'Packaging', path: '/order/partial/packaging' },
        { name: 'From Packaging', path: '/order/partial/ready-to-pick-up' },
        { name: 'Staging Room', path: '/order/partial/staging-room' },
        { name: 'Payment Confirmation', path: '/order/partial/payment-confirmation' },
      ]
    : [
        { name: 'All', path: '/order/partial/all' },
        { name: 'Review', path: '/order/partial/order' },
        { name: 'DTF Pending', path: '/order/partial/dtf-pending' },
        { name: 'Stock', path: '/order/partial/stock' },
        { name: 'Printing', path: '/order/partial/printing' },
        { name: 'Quality Check', path: '/order/partial/quality-check' },
        { name: 'Packaging', path: '/order/partial/packaging' },
        { name: 'Ready to Pick Up', path: '/order/partial/ready-to-pick-up' },
        { name: 'Staging Room', path: '/order/partial/staging-room' },
        { name: 'Payment Confirmation', path: '/order/partial/payment-confirmation' },
      ];

  const completeItems = isCoordinator
    ? [
        { name: 'All', path: '/order/complete/all' },
        { name: 'Review', path: '/order/complete/order' },
        { name: 'Stock', path: '/order/complete/stock' },
        { name: 'From Stock', path: '/order/complete/ready-to-pick' },
        { name: 'From Production', path: '/order/complete/ready-to-pick-production' },
        { name: 'Printing', path: '/order/complete/printing' },
        { name: 'From Printing', path: '/order/complete/ready-to-pick-printing' },
        { name: 'Quality Check', path: '/order/complete/quality-check' },
        { name: 'Packaging', path: '/order/complete/packaging' },
        { name: 'From Packaging', path: '/order/complete/ready-to-pick-up' },
        { name: 'Staging Room', path: '/order/complete/staging-room' },
        { name: 'Ready to Deliver', path: '/order/complete/delivery-pending' },
        { name: 'Delivered', path: '/order/complete/delivered' },
      ]
    : [
        { name: 'All', path: '/order/complete/all' },
        { name: 'Review', path: '/order/complete/order' },
        { name: 'Stock', path: '/order/complete/stock' },
        { name: 'Printing', path: '/order/complete/printing' },
        { name: 'Quality Check', path: '/order/complete/quality-check' },
        { name: 'Packaging', path: '/order/complete/packaging' },
        { name: 'Ready to Pick Up', path: '/order/complete/ready-to-pick-up' },
        { name: 'Staging Room', path: '/order/complete/staging-room' },
        { name: 'Ready to Deliver', path: '/order/complete/delivery-pending' },
        { name: 'Delivered', path: '/order/complete/delivered' },
      ];

  const displaySampleItems = isCoordinator
    ? sampleItems.filter((it) => it.path.includes('/ready-to-pick'))
    : sampleItems;
  const displayPartialItems = isCoordinator
    ? partialItems.filter((it) => it.path.includes('/ready-to-pick'))
    : partialItems;
  const displayCompleteItems = isCoordinator
    ? completeItems.filter((it) => it.path.includes('/ready-to-pick'))
    : completeItems;

  const embroiderySampleItems = [
    { name: 'All', path: '/order/embroidery/sample/all' },
    { name: 'Review', path: '/order/embroidery/sample/order' },
    { name: 'Stock Dispatch', path: '/order/embroidery/sample/stock-dispatch' },
    { name: 'Vendor Received', path: '/order/embroidery/sample/vendor-received' },
    { name: 'Vendor Dispatch at Staging Room', path: '/order/embroidery/sample/vendor-dispatch-at-staging-room' },
    { name: 'Ready to Deliver', path: '/order/embroidery/sample/delivery-pending' },
    { name: 'Delivered', path: '/order/embroidery/sample/delivered' },
    { name: 'Customer Support', path: '/order/embroidery/sample/customer-support' },
  ];

  if (isAccountsUser) {
    return (
      <aside className="sidebar">
        <nav className="sidebar-menu">
          <NavLink
            to="/"
            className={({ isActive }) => `sidebar-item ${isActive ? "active" : ""}`}
          >
            <LayoutDashboard size={20} />
            <span>Dashboard</span>
          </NavLink>

          <NavLink
            to="/accounts/orders"
            className={({ isActive }) =>
              `sidebar-item ${isActive || location.pathname.startsWith("/accounts/orders") ? "active" : ""}`
            }
          >
            <ShoppingCart size={20} />
            <span>Orders</span>
          </NavLink>

          <div className="sidebar-accordion">
            <div
              className={`sidebar-item ${isInvoiceRoute ? "active" : ""}`}
              onClick={() => setIsInvoiceMenuOpen(!isInvoiceMenuOpen)}
              style={{ cursor: "pointer" }}
            >
              <ReceiptText size={20} />
              <span>Invoice</span>
              <div className="menu-toggle" style={{ marginLeft: "auto", display: "flex" }}>
                {isInvoiceMenuOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
              </div>
            </div>

            {isInvoiceMenuOpen && (
              <div className="sidebar-submenu">
                <NavLink
                  to="/invoices"
                  end
                  className={({ isActive }) =>
                    `sidebar-submenu-item ${isActive ? "active" : ""}`
                  }
                >
                  <span className="submenu-dot"></span>
                  All Invoices
                </NavLink>

                <NavLink
                  to="/invoices/create"
                  className={({ isActive }) =>
                    `sidebar-submenu-item ${isActive ? "active" : ""}`
                  }
                >
                  <span className="submenu-dot"></span>
                  Create Invoice
                </NavLink>
              </div>
            )}
          </div>

          <NavLink
            to="/accounts/vendors"
            className={({ isActive }) =>
              `sidebar-item ${isActive || location.pathname.startsWith("/accounts/vendors") ? "active" : ""}`
            }
          >
            <Building2 size={20} />
            <span>Vendors</span>
          </NavLink>
        </nav>
      </aside>
    );
  }

  return (
    <aside className="sidebar">
      <nav className="sidebar-menu">
        {showDashboard && (
          <NavLink
            to="/"
            className={({ isActive }) =>
              `sidebar-item ${isActive ? "active" : ""}`
            }
          >
            <LayoutDashboard size={20} />
            <span>Dashboard</span>
          </NavLink>
        )}

        {showEmployees && (
          <NavLink
            to="/employees"
            className={({ isActive }) =>
              `sidebar-item ${isActive ? "active" : ""}`
            }
          >
            <Users size={20} />
            <span>All Employees</span>
          </NavLink>
        )}

        {showApprovals && (
          <NavLink
            to="/approvals"
            className={({ isActive }) =>
              `sidebar-item ${isActive ? "active" : ""}`
            }
          >
            <ClipboardCheck size={20} />
            <span>Approval</span>
          </NavLink>
        )}

        {showOrders && (
          <div className="sidebar-accordion">
            <div
              className={`sidebar-item ${isOrderRoute ? 'active' : ''}`}
              onClick={() => setIsOrderMenuOpen(!isOrderMenuOpen)}
              style={{ cursor: 'pointer' }}
            >
              <ShoppingCart size={20} />
              <span>Order Management</span>
            <div className="menu-toggle" style={{ marginLeft: 'auto', display: 'flex' }}>
              {isOrderMenuOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
            </div>
          </div>

          {isOrderMenuOpen && (
            <div className="sidebar-submenu">
              {/* 1. Lead */}
              {!isCoordinator && (
                <NavLink
                  to="/order/create-lead"
                  className={({ isActive }) =>
                    `sidebar-submenu-item ${(isActive && !isViewingOrder) ? "active" : ""}`
                  }
                >
                  <span className="submenu-dot"></span>
                  Lead
                </NavLink>
              )}

              {/* 2. DTF Section */}
              <div className="sidebar-nested-accordion">
                <div
                  className={`sidebar-submenu-header ${isDtfOrderRoute ? 'active' : ''}`}
                  onClick={() => toggleOrderGroup('dtf')}
                >
                  <div className="submenu-header-content">
                    <span className="submenu-dot"></span>
                    <span>DTF</span>
                  </div>
                  {openOrderGroups.dtf ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                </div>
                {openOrderGroups.dtf && (
                  <div className="sidebar-childmenu">
                    {/* All */}
                    {!isCoordinator && (
                      <NavLink
                        to="/order/all"
                        className={({ isActive }) =>
                          `sidebar-childmenu-item ${(isActive || (isOrderRoute && activePath === '/order/all')) ? "active" : ""}`
                        }
                      >
                        <span className="childmenu-dot"></span>
                        All
                      </NavLink>
                    )}

                    {/* Sample */}
                    <div className="sidebar-nested-accordion">
                      <div
                        className={`sidebar-submenu-header ${isOrderRoute && activePath.startsWith('/order/sample') ? 'active' : ''}`}
                        onClick={() => toggleSubMenu('sample')}
                      >
                        <div className="submenu-header-content">
                          <span className="submenu-dot"></span>
                          <span>Sample</span>
                        </div>
                        {openSubMenus.sample ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                      </div>
                      {openSubMenus.sample && (
                        <div className="sidebar-childmenu">
                          {displaySampleItems.map((item) => (
                            <NavLink
                              key={item.path}
                              to={item.path}
                              className={({ isActive }) =>
                                `sidebar-childmenu-item ${(isActive || (isOrderRoute && activePath === item.path)) ? "active" : ""}`
                              }
                            >
                              <span className="childmenu-dot"></span>
                              {item.name}
                            </NavLink>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Partial */}
                    <div className="sidebar-nested-accordion">
                      <div
                        className={`sidebar-submenu-header ${isOrderRoute && activePath.startsWith('/order/partial') ? 'active' : ''}`}
                        onClick={() => toggleSubMenu('partial')}
                      >
                        <div className="submenu-header-content">
                          <span className="submenu-dot"></span>
                          <span>Partial</span>
                        </div>
                        {openSubMenus.partial ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                      </div>
                      {openSubMenus.partial && (
                        <div className="sidebar-childmenu">
                          {displayPartialItems.map((item) => (
                            <NavLink
                              key={item.path}
                              to={item.path}
                              className={({ isActive }) =>
                                `sidebar-childmenu-item ${(isActive || (isOrderRoute && activePath === item.path)) ? "active" : ""}`
                              }
                            >
                              <span className="childmenu-dot"></span>
                              {item.name}
                            </NavLink>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Complete */}
                    <div className="sidebar-nested-accordion">
                      <div
                        className={`sidebar-submenu-header ${isOrderRoute && (activePath === '/order/complete' || activePath.startsWith('/order/complete/')) ? 'active' : ''}`}
                        onClick={() => toggleSubMenu('complete')}
                      >
                        <div className="submenu-header-content">
                          <span className="submenu-dot"></span>
                          <span>Complete</span>
                        </div>
                        {openSubMenus.complete ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                      </div>
                      {openSubMenus.complete && (
                        <div className="sidebar-childmenu">
                          {displayCompleteItems.map((item) => (
                            <NavLink
                              key={item.path}
                              to={item.path}
                              className={({ isActive }) =>
                                `sidebar-childmenu-item ${(isActive || (isOrderRoute && activePath === item.path)) ? "active" : ""}`
                              }
                            >
                              <span className="childmenu-dot"></span>
                              {item.name}
                            </NavLink>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Customer support */}
                    {!isCoordinator && (
                      <NavLink
                        to="/order/customer-support"
                        className={({ isActive }) =>
                          `sidebar-childmenu-item ${(isActive || (isOrderRoute && activePath === '/order/customer-support')) ? "active" : ""}`
                        }
                      >
                        <span className="childmenu-dot"></span>
                        Customer support
                      </NavLink>
                    )}

                    {/* Completed Orders */}
                    {!isCoordinator && (
                      <NavLink
                        to="/order/completed-orders"
                        className={({ isActive }) =>
                          `sidebar-childmenu-item ${(isActive || (isOrderRoute && activePath === '/order/completed-orders')) ? "active" : ""}`
                        }
                      >
                        <span className="childmenu-dot"></span>
                        Completed Orders
                      </NavLink>
                    )}
                  </div>
                )}
              </div>

              {/* 3. Embroidery Section */}
              {!isCoordinator && (
                <div className="sidebar-nested-accordion">
                  <div
                    className={`sidebar-submenu-header ${isEmbroideryOrderRoute ? 'active' : ''}`}
                    onClick={() => toggleOrderGroup('embroidery')}
                  >
                    <div className="submenu-header-content">
                      <span className="submenu-dot"></span>
                      <span>Embroidery</span>
                    </div>
                    {openOrderGroups.embroidery ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                  </div>
                  {openOrderGroups.embroidery && (
                    <div className="sidebar-childmenu">
                      {/* All */}
                      <NavLink
                        to="/order/embroidery/all"
                        className={({ isActive }) =>
                          `sidebar-childmenu-item ${(isActive || (isOrderRoute && activePath === '/order/embroidery/all')) ? "active" : ""}`
                        }
                      >
                        <span className="childmenu-dot"></span>
                        All
                      </NavLink>

                      {/* Sample */}
                      <div className="sidebar-nested-accordion">
                        <div
                          className={`sidebar-submenu-header ${isOrderRoute && activePath.startsWith('/order/embroidery/sample') ? 'active' : ''}`}
                          onClick={() => toggleSubMenu('embroiderySample')}
                        >
                          <div className="submenu-header-content">
                            <span className="submenu-dot"></span>
                            <span>Sample</span>
                          </div>
                          {openSubMenus.embroiderySample ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                        </div>
                        {openSubMenus.embroiderySample && (
                          <div className="sidebar-childmenu">
                            {embroiderySampleItems.map((item) => (
                              <NavLink
                                key={item.path}
                                to={item.path}
                                className={({ isActive }) =>
                                  `sidebar-childmenu-item ${(isActive || (isOrderRoute && activePath === item.path)) ? "active" : ""}`
                                }
                              >
                                <span className="childmenu-dot"></span>
                                {item.name}
                              </NavLink>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
        )}

        {/* Invoice Section for Sales Executive, Lead Manager & Admin */}
        {showInvoices && (
          <div className="sidebar-accordion">
            <div
              className={`sidebar-item ${isInvoiceRoute ? "active" : ""}`}
              onClick={() => setIsInvoiceMenuOpen(!isInvoiceMenuOpen)}
              style={{ cursor: "pointer" }}
            >
              <ReceiptText size={20} />
              <span>Invoice</span>
              <div className="menu-toggle" style={{ marginLeft: "auto", display: "flex" }}>
                {isInvoiceMenuOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
              </div>
            </div>

            {isInvoiceMenuOpen && (
              <div className="sidebar-submenu">
                <NavLink
                  to="/invoices"
                  end
                  className={({ isActive }) =>
                    `sidebar-submenu-item ${isActive ? "active" : ""}`
                  }
                >
                  <span className="submenu-dot"></span>
                  Invoices List
                </NavLink>

                <NavLink
                  to="/invoices/create"
                  className={({ isActive }) =>
                    `sidebar-submenu-item ${isActive ? "active" : ""}`
                  }
                >
                  <span className="submenu-dot"></span>
                  Create Invoice
                </NavLink>
              </div>
            )}
          </div>
        )}

        {/* TEMP: Demo Page Ideas — Divyanshi (sales) only. Temporary for client review; remove after idea is approved. */}
        {currentUser?.id === "sales" && (
          <NavLink
            to="/demo-ideas"
            className={({ isActive }) =>
              `sidebar-item ${isActive ? "active" : ""}`
            }
          >
            <Lightbulb size={20} />
            <span>Demo Page Ideas</span>
          </NavLink>
        )}

        {/* Task Section */}
        {showTasks && (
          <div className="sidebar-accordion">
            <div
              className={`sidebar-item ${isTaskRoute ? "active" : ""}`}
              onClick={() => setIsTaskMenuOpen(!isTaskMenuOpen)}
              style={{ cursor: "pointer" }}
            >
              <CheckSquare size={20} />
              <span>Task</span>
              <div className="menu-toggle" style={{ marginLeft: "auto", display: "flex" }}>
                {isTaskMenuOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
              </div>
            </div>

            {isTaskMenuOpen && (
              <div className="sidebar-submenu">
                {!isCoordinator && (
                  <NavLink
                    to="/tasks/all"
                    className={({ isActive }) =>
                      `sidebar-submenu-item ${
                        isActive || location.pathname === "/tasks"
                          ? "active"
                          : ""
                      }`
                    }
                  >
                    <span className="submenu-dot"></span>
                    ALL
                  </NavLink>
                )}

                {/* Stock Room & Coordinator Submenus */}
                {(isStockUser || isAdmin || isCoordinator) && (
                  <>
                    {/* DTF Section */}
                    <div className="sidebar-nested-accordion">
                      <div
                        className={`sidebar-submenu-header ${isDtfTask ? "active" : ""}`}
                        onClick={() => toggleTaskSubMenu("dtf")}
                      >
                        <div className="submenu-header-content">
                          <span className="submenu-dot"></span>
                          <span>DTF</span>
                        </div>
                        {openTaskSubMenus.dtf ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                      </div>
                      {openTaskSubMenus.dtf && (
                        <div className="sidebar-childmenu">
                          {!isCoordinator && (
                            <NavLink
                              to="/tasks/verification"
                              className={({ isActive }) =>
                                `sidebar-childmenu-item ${isActive ? "active" : ""}`
                              }
                            >
                              <span className="childmenu-dot"></span>
                              Verification
                            </NavLink>
                          )}

                          <NavLink
                            to="/tasks/ready-to-pick"
                            className={({ isActive }) =>
                              `sidebar-childmenu-item ${isActive ? "active" : ""}`
                            }
                          >
                            <span className="childmenu-dot"></span>
                            From Stock
                          </NavLink>

                          {!isCoordinator && (
                            <NavLink
                              to="/tasks/staging-room"
                              className={({ isActive }) =>
                                `sidebar-childmenu-item ${isActive ? "active" : ""}`
                              }
                            >
                              <span className="childmenu-dot"></span>
                              Staging Room
                            </NavLink>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Embroidery Section */}
                    <div className="sidebar-nested-accordion">
                      <div
                        className={`sidebar-submenu-header ${isEmbroideryTask ? "active" : ""}`}
                        onClick={() => toggleTaskSubMenu("embroidery")}
                      >
                        <div className="submenu-header-content">
                          <span className="submenu-dot"></span>
                          <span>Embroidery</span>
                        </div>
                        {openTaskSubMenus.embroidery ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                      </div>
                      {openTaskSubMenus.embroidery && (
                        <div className="sidebar-childmenu">
                          {!isCoordinator && (
                            <NavLink
                              to="/tasks/embroidery-verification"
                              className={({ isActive }) =>
                                `sidebar-childmenu-item ${isActive ? "active" : ""}`
                              }
                            >
                              <span className="childmenu-dot"></span>
                              Verification
                            </NavLink>
                          )}

                          <NavLink
                            to="/tasks/embroidery-ready-to-pick"
                            className={({ isActive }) =>
                              `sidebar-childmenu-item ${isActive ? "active" : ""}`
                            }
                          >
                            <span className="childmenu-dot"></span>
                            From Stock
                          </NavLink>

                          {!isCoordinator && (
                            <NavLink
                              to="/tasks/embroidery-staging-room"
                              className={({ isActive }) =>
                                `sidebar-childmenu-item ${isActive ? "active" : ""}`
                              }
                            >
                              <span className="childmenu-dot"></span>
                              Embroidery Staging Room
                            </NavLink>
                          )}
                        </div>
                      )}
                    </div>
                  </>
                )}

                {/* Production Lead Manager Submenus */}
                {(isProductionUser || isAdmin) && !isCoordinator && (
                  <>
                    <NavLink
                      to="/tasks/logo-printing"
                      className={({ isActive }) =>
                        `sidebar-submenu-item ${isActive ? "active" : ""}`
                      }
                    >
                      <span className="submenu-dot"></span>
                      Logo Printing
                    </NavLink>

                    <NavLink
                      to="/tasks/logo-cutting"
                      className={({ isActive }) =>
                        `sidebar-submenu-item ${isActive ? "active" : ""}`
                      }
                    >
                      <span className="submenu-dot"></span>
                      Logo Cutting
                    </NavLink>
                  </>
                )}
              </div>
            )}
          </div>
        )}

        {/* LMS (Leave Management System - available for every profile) */}
        <NavLink
          to="/lms"
          className={({ isActive }) =>
            `sidebar-item ${isActive ? "active" : ""}`
          }
        >
          <CalendarDays size={20} />
          <span>Leave Management</span>
        </NavLink>

        {/* Stock Room Section */}
        {showStockRoom && (
          <NavLink
            to="/stock-room"
            className={({ isActive }) =>
              `sidebar-item ${isActive ? "active" : ""}`
            }
          >
            <Boxes size={20} />
            <span>Stock Room</span>
          </NavLink>
        )}

        {/* Vendors Section (CEO / permitted roles) */}
        {showVendors && (
          <NavLink
            to="/accounts/vendors"
            className={({ isActive }) =>
              `sidebar-item ${isActive ? "active" : ""}`
            }
          >
            <Building2 size={20} />
            <span>Vendors</span>
          </NavLink>
        )}

        {/* Console Section with Dropdown (Role & Items) */}
        {showConsole && (
          <div className="sidebar-accordion" style={{ marginTop: '16px', borderTop: '1px solid rgba(0, 0, 0, 0.08)', paddingTop: '12px' }}>
            <div
              className={`sidebar-item ${isConsoleRoute ? "active" : ""}`}
              onClick={() => setIsConsoleMenuOpen(!isConsoleMenuOpen)}
              style={{ cursor: "pointer" }}
            >
              <SlidersHorizontal size={20} />
              <span>Console</span>
              <div className="menu-toggle" style={{ marginLeft: "auto", display: "flex" }}>
                {isConsoleMenuOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
              </div>
            </div>

            {isConsoleMenuOpen && (
              <div className="sidebar-submenu">
                <NavLink
                  to="/console/roles"
                  className={({ isActive }) =>
                    `sidebar-submenu-item ${isActive || location.pathname === "/console/role" ? "active" : ""}`
                  }
                >
                  <span className="submenu-dot"></span>
                  Role
                </NavLink>

                <NavLink
                  to="/console/items"
                  className={({ isActive }) =>
                    `sidebar-submenu-item ${isActive || location.pathname === "/console" ? "active" : ""}`
                  }
                >
                  <span className="submenu-dot"></span>
                  Items
                </NavLink>
              </div>
            )}
          </div>
        )}
      </nav>
    </aside>
  );
}

export default Sidebar;
