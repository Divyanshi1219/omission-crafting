import { Paperclip, Upload, X } from "lucide-react";
import { compressAndReadFiles } from "../utils/stageAttachments";

/**
 * Displays read-only attachments from the immediate previous stage (if provided)
 * and/or an optional multi-file upload box for the current stage.
 */
export default function StageAttachmentField({
  previousAttachments,
  previousLabel = "Attachments from Previous Stage:",
  showPrevious = false,
  emptyPreviousText = "No attachments uploaded from previous stage.",
  attachments = [],
  uploadLabel = "Upload Attachments (Optional):",
  showUpload = true,
  readOnly = false,
  inputId = "stage-attachment-upload",
  onAddFiles,
  onRemoveFile,
  onPreview,
}) {
  const prevList = Array.isArray(previousAttachments) ? previousAttachments : [];
  const currList = Array.isArray(attachments) ? attachments : [];

  const handleFileChange = async (e) => {
    const selected = e.target.files;
    if (!selected || selected.length === 0 || !onAddFiles) return;
    const processed = await compressAndReadFiles(selected);
    if (processed.length > 0) {
      onAddFiles(processed);
    }
    e.target.value = "";
  };

  const renderFileChips = (files, allowRemove) => (
    <div style={{ display: "flex", flexWrap: "wrap", gap: "10px" }}>
      {files.map((file, idx) => {
        const src = file?.url || file?.data || "";
        const name = file?.name || file?.filename || `Attachment ${idx + 1}`;
        return (
          <div
            key={`${name}-${idx}`}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "8px",
              padding: "6px 12px",
              borderRadius: "6px",
              background: "#ffffff",
              border: "1px solid #cbd5e1",
              fontSize: "13px",
              color: "#1e293b",
            }}
          >
            <Paperclip size={14} color="#64748b" />
            <button
              type="button"
              onClick={() => src && onPreview && onPreview(src, name)}
              style={{
                border: "none",
                background: "transparent",
                padding: 0,
                cursor: src ? "pointer" : "default",
                color: src ? "#2563eb" : "#475569",
                textDecoration: src ? "underline" : "none",
                fontWeight: 500,
                maxWidth: "220px",
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
                fontSize: "13px",
              }}
              title={name}
            >
              {name}
            </button>
            {file?.size && (
              <span style={{ color: "#94a3b8", fontSize: "11.5px" }}>({file.size})</span>
            )}
            {allowRemove && onRemoveFile && (
              <button
                type="button"
                onClick={() => onRemoveFile(idx)}
                style={{
                  background: "none",
                  border: "none",
                  padding: "2px",
                  cursor: "pointer",
                  color: "#94a3b8",
                  display: "flex",
                  alignItems: "center",
                }}
                title="Remove file"
              >
                <X size={14} />
              </button>
            )}
          </div>
        );
      })}
    </div>
  );

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "14px", marginTop: "14px" }}>
      {showPrevious && (
        <div
          style={{
            background: "#f8fafc",
            border: "1px solid #e2e8f0",
            borderRadius: "8px",
            padding: "12px 14px",
          }}
        >
          <label
            style={{
              display: "block",
              fontSize: "13px",
              fontWeight: 600,
              color: "#475569",
              marginBottom: "8px",
            }}
          >
            {previousLabel}
          </label>
          {prevList.length > 0 ? (
            renderFileChips(prevList, false)
          ) : (
            <span style={{ fontSize: "13px", color: "#94a3b8" }}>{emptyPreviousText}</span>
          )}
        </div>
      )}

      {showUpload && (
        <div>
          <label
            style={{
              display: "block",
              fontSize: "13px",
              fontWeight: 600,
              color: "#475569",
              marginBottom: "8px",
            }}
          >
            {uploadLabel}
          </label>

          {!readOnly && (
            <div style={{ marginBottom: currList.length > 0 ? "10px" : "0px" }}>
              <input
                type="file"
                id={inputId}
                multiple
                onChange={handleFileChange}
                style={{ display: "none" }}
              />
              <label
                htmlFor={inputId}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "8px",
                  padding: "8px 16px",
                  borderRadius: "6px",
                  border: "1px solid #cbd5e1",
                  background: "#ffffff",
                  color: "#0f172a",
                  fontSize: "13.5px",
                  fontWeight: 500,
                  cursor: "pointer",
                }}
              >
                <Upload size={15} />
                Upload Files
              </label>
            </div>
          )}

          {currList.length > 0
            ? renderFileChips(currList, !readOnly)
            : readOnly && (
                <span style={{ fontSize: "13px", color: "#94a3b8" }}>No files attached.</span>
              )}
        </div>
      )}
    </div>
  );
}
