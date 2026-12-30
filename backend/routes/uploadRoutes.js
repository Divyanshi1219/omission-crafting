const express = require("express");
const multer = require("multer");
const router = express.Router();
const { saveBufferToStorage, parseDataUri } = require("../utils/storage");

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 25 * 1024 * 1024, // 25 MB per file
    files: 10,
  },
});

// POST /api/uploads - Multipart file upload (single `file` or multiple `files`)
router.post("/", upload.any(), async (req, res) => {
  try {
    const incoming = Array.isArray(req.files) ? req.files : [];
    if (incoming.length === 0) {
      return res.status(400).json({
        success: false,
        message: "No files uploaded.",
      });
    }

    const uploaded = [];
    for (const f of incoming) {
      const saved = await saveBufferToStorage({
        buffer: f.buffer,
        mimeType: f.mimetype || "application/octet-stream",
        originalName: f.originalname || "file",
        req,
      });
      uploaded.push({
        name: f.originalname || saved.fileName,
        url: saved.url,
        size: saved.sizeLabel,
        type: f.mimetype || "application/octet-stream",
      });
    }

    return res.status(201).json({
      success: true,
      file: uploaded[0],
      files: uploaded,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
});

// POST /api/uploads/base64 - Upload one or multiple compressed data-URI files and get clean URLs
router.post("/base64", async (req, res) => {
  try {
    const items = Array.isArray(req.body?.files)
      ? req.body.files
      : req.body?.data || req.body?.url
      ? [req.body]
      : [];

    if (items.length === 0) {
      return res.status(400).json({
        success: false,
        message: "No base64 file items provided.",
      });
    }

    const uploaded = [];
    for (const item of items) {
      const rawData = item?.url || item?.data || "";
      const parsed = parseDataUri(rawData);
      if (!parsed) {
        // Already an HTTP URL or tiny string — pass through untouched
        uploaded.push({
          name: item?.name || "attachment",
          url: rawData,
          size: item?.size || "0 KB",
          type: item?.type || "application/octet-stream",
        });
        continue;
      }

      const saved = await saveBufferToStorage({
        buffer: parsed.buffer,
        mimeType: item?.type || parsed.mimeType,
        originalName: item?.name || "attachment",
        req,
      });

      uploaded.push({
        name: item?.name || saved.fileName,
        url: saved.url,
        size: item?.size || saved.sizeLabel,
        type: item?.type || parsed.mimeType,
      });
    }

    return res.status(201).json({
      success: true,
      file: uploaded[0],
      files: uploaded,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
});

module.exports = router;
