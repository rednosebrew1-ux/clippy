export const MAX_IMAGES_PER_MESSAGE = 4;
const MAX_DIMENSION = 1024;

export function isImageFile(file: File): boolean {
  return file.type.startsWith("image/");
}

/**
 * Read an image file and return it as a JPEG data URL, downscaled so that its
 * longest side is at most 1024px. Keeps requests fast and saved chats small.
 */
export async function fileToDataUrl(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(
    1,
    MAX_DIMENSION / Math.max(bitmap.width, bitmap.height),
  );
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;

  const context = canvas.getContext("2d");
  if (!context) {
    bitmap.close();
    throw new Error("Couldn't process the image.");
  }

  // JPEG has no alpha channel: paint white underneath transparent PNGs
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, width, height);
  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  return canvas.toDataURL("image/jpeg", 0.85);
}
