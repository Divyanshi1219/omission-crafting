import { useEffect, useRef } from "react";
import { io } from "socket.io-client";
import { getBaseURL } from "../api";

let sharedSocket = null;
const listeners = new Set();

export function getRealtimeSocket() {
  if (typeof window === "undefined") return null;
  if (sharedSocket) return sharedSocket;

  sharedSocket = io(getBaseURL(), {
    transports: ["websocket", "polling"],
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1500,
    reconnectionDelayMax: 8000,
    timeout: 10000,
  });

  sharedSocket.on("data:updated", (payload = {}) => {
    listeners.forEach((fn) => {
      try {
        fn(payload);
      } catch (_) {}
    });
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("omission:data-updated", { detail: payload }));
    }
  });

  return sharedSocket;
}

/**
 * Subscribes a website page/component to live Socket.IO `data:updated` events
 * with jittered debouncing so 200+ concurrent users refresh smoothly without UI flicker.
 */
export function useLiveSync(syncFn, { resources = null, enabled = true, syncOnFocus = true } = {}) {
  const syncRef = useRef(syncFn);
  const inFlightRef = useRef(false);
  const timerRef = useRef(null);
  syncRef.current = syncFn;

  useEffect(() => {
    if (!enabled || typeof window === "undefined") return;

    getRealtimeSocket();

    const runSilentSync = () => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      if (inFlightRef.current || typeof syncRef.current !== "function") return;
      inFlightRef.current = true;
      Promise.resolve(syncRef.current()).finally(() => {
        inFlightRef.current = false;
      });
    };

    const handleRealtimeEvent = (payload = {}) => {
      if (Array.isArray(resources) && resources.length > 0 && payload.resource) {
        if (!resources.includes(payload.resource)) return;
      }
      if (timerRef.current) clearTimeout(timerRef.current);
      const jitterMs = 250 + Math.floor(Math.random() * 500);
      timerRef.current = setTimeout(runSilentSync, jitterMs);
    };

    listeners.add(handleRealtimeEvent);

    const handleVisibility = () => {
      if (document.visibilityState === "visible") runSilentSync();
    };

    if (syncOnFocus) {
      window.addEventListener("focus", runSilentSync);
      document.addEventListener("visibilitychange", handleVisibility);
    }

    return () => {
      listeners.delete(handleRealtimeEvent);
      if (timerRef.current) clearTimeout(timerRef.current);
      if (syncOnFocus) {
        window.removeEventListener("focus", runSilentSync);
        document.removeEventListener("visibilitychange", handleVisibility);
      }
    };
  }, [enabled, syncOnFocus]);
}
