import api from "../api";
import { PROFILES, SALES_EMPLOYEE_NAMES } from "../context/AuthContext";

/**
 * Returns a sorted, deduplicated list of all employee names in the system:
 * - Core leadership & profile presets (Adam, Marcus Vance, Elena Rostova, Sarah Jenkins, Alex Rivera, Divyanshi, Karan)
 * - All sales team roster employees
 * - Dynamic employees created in Employee Management (/api/employees)
 */
export const getAllEmployeeNames = async (contextProfiles = null) => {
  const nameSet = new Set();

  // Fetch employees strictly from the MongoDB database (/api/employees)
  try {
    const res = await api.get("/api/employees");
    if (res.data?.success && Array.isArray(res.data.data)) {
      res.data.data.forEach((emp) => {
        const dName = emp.displayName || `${emp.firstName || ""} ${emp.lastName || ""}`.trim() || emp.name;
        if (dName && typeof dName === "string" && dName.trim()) {
          nameSet.add(dName.trim());
        }
      });
      return Array.from(nameSet).sort((a, b) => a.localeCompare(b));
    }
  } catch (err) {
    console.warn("Could not fetch /api/employees in getAllEmployeeNames:", err.message);
  }

  // Fallback only if API is unreachable
  return getStaticEmployeeNames(contextProfiles);
};

/**
 * Synchronous fallback that extracts names immediately from context profiles & SALES_EMPLOYEE_NAMES
 */
export const getStaticEmployeeNames = (contextProfiles = null) => {
  const nameSet = new Set();
  const sourceProfiles = contextProfiles || PROFILES;
  Object.values(sourceProfiles || {}).forEach((p) => {
    if (p?.name && typeof p.name === "string" && p.name.trim()) {
      nameSet.add(p.name.trim());
    }
  });
  if (Array.isArray(SALES_EMPLOYEE_NAMES)) {
    SALES_EMPLOYEE_NAMES.forEach((name) => {
      if (name && typeof name === "string" && name.trim()) {
        nameSet.add(name.trim());
      }
    });
  }
  return Array.from(nameSet).sort((a, b) => a.localeCompare(b));
};
