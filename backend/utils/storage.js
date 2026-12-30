const fs = require("fs");
const fsp = fs.promises;
const path = require("path");
const crypto = require("crypto");

const MIME_TO_EXT = {
  "image/jpeg": ".jpg",
  "image/jpg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/gif": ".gif",
  "image/svg+xml": ".svg",
  "application/pdf": ".pdf",
  "text/plain": ".txt",
  "text/csv": ".csv",
  "application/msword": ".doc",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ".docx",
  "application/vnd.ms-excel": ".xls",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": ".xlsx",
};

function getUploadRootDir() {
  const configured = process.env.UPLOAD_DIR;
  if (configured) {
    return path.isAbsolute(configured)
      ? configured
      : path.resolve(__dirname, "..", configured);
  }
  return path.resolve(__dirname, "..", "uploads");
}

function getPublicBaseUrl(req) {
  if (process.env.PUBLIC_BASE_URL) {
    return process.env.PUBLIC_BASE_URL.replace(/\/+$/, "");
  }
  if (!req) return `http://localhost:${process.env.PORT || 5001}`;
  const forwardedProto = (req.headers["x-forwarded-proto"] || "").split(",")[0].trim();
  const proto = forwardedProto || req.protocol || "http";
  const host = req.headers["x-forwarded-host"] || req.get("host") || `localhost:${process.env.PORT || 5001}`;
  return `${proto}://${host}`;
}

const BLOCKED_EXTENSIONS = new Set([
  ".exe",
  ".dll",
  ".bat",
  ".cmd",
  ".sh",
  ".ps1",
  ".php",
  ".jsp",
  ".js",
  ".mjs",
  ".cjs",
  ".html",
  ".htm",
  ".vbs",
  ".msi",
  ".scr",
]);

function resolveExtension(mimeType = "", originalName = "") {
  const cleanMime = String(mimeType || "").toLowerCase().split(";")[0].trim();
  if (
    cleanMime.includes("javascript") ||
    cleanMime === "text/html" ||
    cleanMime === "application/x-msdownload" ||
    cleanMime === "application/x-executable"
  ) {
    throw new Error("Executable or active script file uploads are not permitted.");
  }
  if (MIME_TO_EXT[cleanMime]) return MIME_TO_EXT[cleanMime];
  const extFromName = path.extname(String(originalName || "")).toLowerCase();
  if (BLOCKED_EXTENSIONS.has(extFromName)) {
    throw new Error(`Uploading ${extFromName} files is blocked for security.`);
  }
  if (extFromName && /^[.][a-z0-9]{2,5}$/.test(extFromName)) {
    return extFromName;
  }
  return ".bin";
}

function sanitizeBaseName(originalName = "file") {
  const raw = path.basename(String(originalName || "file"), path.extname(String(originalName || "")));
  const safe = raw.replace(/[^a-zA-Z0-9_-]/g, "_").replace(/_+/g, "_").slice(0, 40);
  return safe || "attachment";
}

async function uploadToCloudinary(buffer, mimeType, safeName, ext) {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;
  if (!cloudName || !apiKey || !apiSecret || typeof fetch !== "function") {
    return null;
  }

  const timestamp = Math.floor(Date.now() / 1000);
  const folder = "omission_uploads";
  const publicId = `${Date.now()}_${crypto.randomBytes(4).toString("hex")}_${safeName}`;
  const paramsToSign = `folder=${folder}&public_id=${publicId}&timestamp=${timestamp}${apiSecret}`;
  const signature = crypto.createHash("sha1").update(paramsToSign).digest("hex");

  const resourceType = ext === ".pdf" ? "raw" : mimeType.startsWith("image/") ? "image" : "auto";
  const dataUri = `data:${mimeType || "application/octet-stream"};base64,${buffer.toString("base64")}`;

  const body = new URLSearchParams({
    file: dataUri,
    api_key: apiKey,
    timestamp: String(timestamp),
    folder,
    public_id: resourceType === "raw" ? `${publicId}${ext}` : publicId,
    signature,
  });

  const resp = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/${resourceType}/upload`, {
    method: "POST",
    body,
  });
  if (!resp.ok) {
    throw new Error(`Cloudinary upload failed with HTTP ${resp.status}`);
  }
  const json = await resp.json();
  return json.secure_url || json.url || null;
}

/**
 * Stores a binary buffer in Cloudinary (if configured) or persistent local disk
 * (`UPLOAD_DIR/<YYYY-MM>/<filename>`) and returns its public HTTP(S) URL.
 */
async function saveBufferToStorage({ buffer, mimeType = "application/octet-stream", originalName = "file", req }) {
  const ext = resolveExtension(mimeType, originalName);
  const safeName = sanitizeBaseName(originalName);

  // 1. Optional Cloudinary CDN offload when credentials are set
  if (process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET) {
    try {
      const cloudUrl = await uploadToCloudinary(buffer, mimeType, safeName, ext);
      if (cloudUrl) {
        return {
          url: cloudUrl,
          sizeBytes: buffer.length,
          sizeLabel: `${Math.max(0.1, buffer.length / 1024).toFixed(1)} KB`,
          mimeType,
          fileName: `${safeName}${ext}`,
        };
      }
    } catch (err) {
      console.warn("[Storage] Cloudinary fallback to local disk:", err.message);
    }
  }

  // 2. Persistent disk storage
  const now = new Date();
  const monthFolder = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const targetDir = path.join(getUploadRootDir(), monthFolder);
  await fsp.mkdir(targetDir, { recursive: true });

  const uniqueName = `${Date.now()}_${crypto.randomBytes(4).toString("hex")}_${safeName}${ext}`;
  const fullPath = path.join(targetDir, uniqueName);
  await fsp.writeFile(fullPath, buffer);

  const publicBase = getPublicBaseUrl(req);
  const url = `${publicBase}/uploads/${monthFolder}/${uniqueName}`;

  return {
    url,
    sizeBytes: buffer.length,
    sizeLabel: `${Math.max(0.1, buffer.length / 1024).toFixed(1)} KB`,
    mimeType,
    fileName: `${safeName}${ext}`,
  };
}

const DATA_URI_REGEX = /^data:([a-zA-Z0-9.+/-]+);base64,([A-Za-z0-9+/=\r\n]+)$/;

function parseDataUri(str) {
  if (typeof str !== "string" || str.length < 2048 || !str.startsWith("data:")) {
    return null;
  }
  const match = str.match(DATA_URI_REGEX);
  if (!match) return null;
  return {
    mimeType: match[1],
    buffer: Buffer.from(match[2], "base64"),
  };
}

/**
 * Recursively traverses incoming request bodies and converts embedded base64 data URIs
 * (> 2 KB) into lightweight uploaded file URLs before MongoDB writes occur.
 * Preserves 100% compatibility with every existing web & mobile screen.
 */
async function offloadBase64Deep(node, req, seenCache = new Map(), parentHintName = "attachment", depth = 0) {
  if (!node || depth > 12) return node;

  if (typeof node === "string") {
    const parsed = parseDataUri(node);
    if (!parsed) return node;

    const hash = crypto.createHash("sha1").update(parsed.buffer).digest("hex");
    if (seenCache.has(hash)) {
      return seenCache.get(hash);
    }

    try {
      const saved = await saveBufferToStorage({
        buffer: parsed.buffer,
        mimeType: parsed.mimeType,
        originalName: parentHintName,
        req,
      });
      seenCache.set(hash, saved.url);
      return saved.url;
    } catch (err) {
      console.warn("[Storage] Failed to offload inline base64, keeping original:", err.message);
      return node;
    }
  }

  if (Array.isArray(node)) {
    for (let i = 0; i < node.length; i++) {
      const itemHint = (node[i] && typeof node[i] === "object" && node[i].name) || `${parentHintName}_${i + 1}`;
      node[i] = await offloadBase64Deep(node[i], req, seenCache, itemHint, depth + 1);
    }
    return node;
  }

  if (typeof node === "object") {
    const objHint = typeof node.name === "string" && node.name.trim() ? node.name.trim() : parentHintName;
    for (const key of Object.keys(node)) {
      const val = node[key];
      if (typeof val === "string" && val.startsWith("data:") && val.length >= 2048) {
        node[key] = await offloadBase64Deep(val, req, seenCache, objHint || key, depth + 1);
      } else if (val && typeof val === "object") {
        node[key] = await offloadBase64Deep(val, req, seenCache, objHint || key, depth + 1);
      }
    }
  }

  return node;
}

/**
 * Express middleware that transparently offloads inline base64 attachments
 * on POST/PUT/PATCH mutations so MongoDB documents stay tiny and fast.
 */
async function offloadBase64Middleware(req, res, next) {
  if (
    !req.body ||
    typeof req.body !== "object" ||
    !["POST", "PUT", "PATCH"].includes(req.method) ||
    req.path.startsWith("/uploads") ||
    req.path.startsWith("/auth")
  ) {
    return next();
  }

  try {
    await offloadBase64Deep(req.body, req);
  } catch (err) {
    console.warn("[Storage] Base64 offload middleware warning:", err.message);
  }
  return next();
}

module.exports = {
  getUploadRootDir,
  saveBufferToStorage,
  parseDataUri,
  offloadBase64Middleware,
};
