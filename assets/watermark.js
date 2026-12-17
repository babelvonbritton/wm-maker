import { embedMetadata } from "./metadata.js";

const MAX_EDGE = 3600;
const MAX_PIXELS = 12000000;
const JPEG_QUALITY = 0.92;
const canvas = document.createElement("canvas");

// Decode a photo file into something canvas can draw, honouring photo orientation.
async function loadPhoto(file) {
  if (window.createImageBitmap) {
    try {
      return await createImageBitmap(file, { imageOrientation: "from-image" });
    } catch {
      try {
        return await createImageBitmap(file);
      } catch {
        return loadPhotoWithImage(file);
      }
    }
  }
  return loadPhotoWithImage(file);
}

// Decode a photo through an img element for browsers without createImageBitmap.
function loadPhotoWithImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("decode"));
    };
    img.src = url;
  });
}

// Scatter the watermark text diagonally across the whole photo.
function drawWatermark(ctx, width, height, text) {
  let fontSize = Math.round(Math.min(190, Math.max(26, Math.min(width, height) * 0.062)));
  const font = (size) =>
    `700 ${size}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif`;
  ctx.font = font(fontSize);
  let textWidth = ctx.measureText(text).width;
  const maxTextWidth = Math.max(width, height) * 0.52;
  if (textWidth > maxTextWidth) {
    fontSize = Math.max(18, Math.floor(fontSize * (maxTextWidth / textWidth)));
    ctx.font = font(fontSize);
    textWidth = ctx.measureText(text).width;
  }
  const stepX = textWidth + fontSize * 2.4;
  const stepY = fontSize * 3.1;
  const extent = Math.sqrt(width * width + height * height) / 2 + stepX;

  ctx.save();
  ctx.translate(width / 2, height / 2);
  ctx.rotate(-Math.PI / 6);
  ctx.font = font(fontSize);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.shadowColor = "rgba(8, 32, 40, 0.45)";
  ctx.shadowBlur = Math.max(2, fontSize * 0.08);
  ctx.shadowOffsetY = Math.max(1, fontSize * 0.03);
  ctx.fillStyle = "rgba(255, 252, 246, 0.34)";
  let row = 0;
  for (let y = -extent; y <= extent; y += stepY, row++) {
    const offset = row % 2 === 0 ? 0 : stepX / 2;
    for (let x = -extent + offset; x <= extent; x += stepX) {
      ctx.fillText(text, x, y);
    }
  }
  ctx.restore();
}

// Turn the finished canvas into a JPEG blob.
function canvasToBlob() {
  return new Promise((resolve, reject) => {
    if (canvas.toBlob) {
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("encode"))), "image/jpeg", JPEG_QUALITY);
      return;
    }
    try {
      const bytes = atob(canvas.toDataURL("image/jpeg", JPEG_QUALITY).split(",")[1]);
      const buffer = new Uint8Array(bytes.length);
      for (let i = 0; i < bytes.length; i++) buffer[i] = bytes.charCodeAt(i);
      resolve(new Blob([buffer], { type: "image/jpeg" }));
    } catch (err) {
      reject(err);
    }
  });
}

// Process one photo end to end and return its watermarked JPEG with traceable metadata.
export async function processPhoto(file, text, outputName) {
  const photo = await loadPhoto(file);
  const sourceWidth = photo.naturalWidth || photo.width;
  const sourceHeight = photo.naturalHeight || photo.height;
  if (!sourceWidth || !sourceHeight) throw new Error("decode");
  const scale = Math.min(
    1,
    MAX_EDGE / Math.max(sourceWidth, sourceHeight),
    Math.sqrt(MAX_PIXELS / (sourceWidth * sourceHeight))
  );
  const width = Math.max(1, Math.round(sourceWidth * scale));
  const height = Math.max(1, Math.round(sourceHeight * scale));
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(photo, 0, 0, width, height);
  if (photo.close) photo.close();
  drawWatermark(ctx, width, height, text);
  const rawBlob = await canvasToBlob();
  const blob = await embedMetadata(rawBlob, {
    text,
    sourceName: file.name || "foto",
    outputName: outputName || "wm-maker.jpg",
  });
  canvas.width = 1;
  canvas.height = 1;
  return { blob, width, height };
}
