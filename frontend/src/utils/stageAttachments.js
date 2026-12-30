import api from "../api";

export const getBatchKey = (order) => {
  if (!order) return "sample";
  const stage = String(order.orderStage || "").toLowerCase().trim();
  if (stage === "partial") return "partial";
  if (stage === "complete") return "complete";
  const stageId = String(order.currentStageId || order.stageId || "").toUpperCase();
  if (stageId.startsWith("PRT")) return "partial";
  if (stageId.startsWith("CMP")) return "complete";
  return "sample";
};

export const getStageAttachmentList = (container, batchKey, stageKey) => {
  const list = container?.stageAttachments?.[batchKey]?.[stageKey];
  return Array.isArray(list) ? list : [];
};

export const buildStageAttachmentPatch = (existingContainer, batchKey, stageKey, files) => ({
  stageAttachments: {
    ...(existingContainer?.stageAttachments || {}),
    [batchKey]: {
      ...(existingContainer?.stageAttachments?.[batchKey] || {}),
      [stageKey]: Array.isArray(files) ? files : [],
    },
  },
});

export const compressAndReadFiles = (fileList) => {
  const files = Array.from(fileList || []);
  if (files.length === 0) return Promise.resolve([]);

  return Promise.all(
    files.map(
      (file) =>
        new Promise((resolve) => {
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

                resolve({
                  name: file.name.replace(/\.[^/.]+$/, "") + ".jpg",
                  url: compressedUrl,
                  size: (approxKb > 0 ? approxKb : (file.size / 1024).toFixed(1)) + " KB",
                  type: "image/jpeg",
                });
              };
              img.onerror = () => {
                resolve({
                  name: file.name,
                  url: evt.target.result,
                  size: (file.size / 1024).toFixed(1) + " KB",
                  type: file.type,
                });
              };
              img.src = evt.target.result;
            };
            reader.readAsDataURL(file);
          } else {
            const reader = new FileReader();
            reader.onload = () => {
              resolve({
                name: file.name,
                url: reader.result,
                size: (file.size / 1024).toFixed(1) + " KB",
                type: file.type,
              });
            };
            reader.readAsDataURL(file);
          }
        })
    )
  ).then(async (localPrepared) => {
    try {
      const res = await api.post("/api/uploads/base64", { files: localPrepared });
      if (res?.data?.success && Array.isArray(res.data.files) && res.data.files.length === localPrepared.length) {
        return res.data.files;
      }
    } catch (_) {
      // Fallback seamlessly to local compressed items; backend middleware will still offload on submit
    }
    return localPrepared;
  });
};
