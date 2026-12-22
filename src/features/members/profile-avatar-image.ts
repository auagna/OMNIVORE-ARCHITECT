export const PROFILE_AVATAR_MAX_SOURCE_BYTES = 12 * 1024 * 1024;
export const PROFILE_AVATAR_MAX_OUTPUT_BYTES = 192 * 1024;
export const PROFILE_AVATAR_ACCEPT = "image/jpeg,image/png,image/webp";
export const PROFILE_AVATAR_CONTENT_TYPE = "image/jpeg";
export const PROFILE_AVATAR_SIZE = 256;

const MAX_SOURCE_SIDE = 10_000;
const MAX_SOURCE_PIXELS = 32_000_000;
const JPEG_QUALITY = 0.84;

const unsupportedImage = "JPG, PNG 또는 WebP 이미지를 선택해 주세요.";
const unreadableImage = "이미지를 열 수 없습니다. 다른 사진을 선택해 주세요.";
const processingFailed = "사진을 변환할 수 없습니다. 다른 사진으로 다시 시도해 주세요.";

interface DecodedImage {
  source: CanvasImageSource;
  width: number;
  height: number;
  release: () => void;
}

async function validateImageFile(file: File): Promise<void> {
  if (file.size === 0) throw new Error(unreadableImage);
  if (file.size > PROFILE_AVATAR_MAX_SOURCE_BYTES) {
    throw new Error("12MB 이하의 사진을 선택해 주세요.");
  }
  if (!PROFILE_AVATAR_ACCEPT.split(",").includes(file.type)) {
    throw new Error(unsupportedImage);
  }

  let header: Uint8Array;
  try {
    header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  } catch {
    throw new Error(unreadableImage);
  }

  const startsWith = (bytes: readonly number[], offset = 0) =>
    bytes.every((byte, index) => header[offset + index] === byte);

  const matchesFileType =
    (file.type === "image/jpeg" && startsWith([0xff, 0xd8, 0xff])) ||
    (file.type === "image/png" && startsWith([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) ||
    (file.type === "image/webp" &&
      startsWith([0x52, 0x49, 0x46, 0x46]) &&
      startsWith([0x57, 0x45, 0x42, 0x50], 8));

  if (!matchesFileType) throw new Error(unreadableImage);
}

async function decodeImage(file: File): Promise<DecodedImage> {
  if (typeof createImageBitmap === "function") {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    return {
      source: bitmap,
      width: bitmap.width,
      height: bitmap.height,
      release: () => bitmap.close(),
    };
  }

  const image = new Image();
  const url = URL.createObjectURL(file);
  try {
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error(unreadableImage));
      image.src = url;
    });
    return {
      source: image,
      width: image.naturalWidth,
      height: image.naturalHeight,
      release: () => URL.revokeObjectURL(url),
    };
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
}

export async function optimizeProfileAvatar(file: File): Promise<Blob> {
  await validateImageFile(file);

  let decoded: DecodedImage;
  try {
    decoded = await decodeImage(file);
  } catch {
    throw new Error(unreadableImage);
  }

  const { source, width, height, release } = decoded;
  try {
    if (width < 1 || height < 1) throw new Error(unreadableImage);
    if (width > MAX_SOURCE_SIDE || height > MAX_SOURCE_SIDE || width * height > MAX_SOURCE_PIXELS) {
      throw new Error("해상도가 너무 높습니다. 크기를 줄인 사진을 선택해 주세요.");
    }

    const crop = Math.min(width, height);
    const size = Math.min(crop, PROFILE_AVATAR_SIZE);
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const context = canvas.getContext("2d", { alpha: false });
    if (!context) throw new Error(processingFailed);

    context.fillStyle = "#fff";
    context.fillRect(0, 0, size, size);
    context.imageSmoothingQuality = "high";
    context.drawImage(source, (width - crop) / 2, (height - crop) / 2, crop, crop, 0, 0, size, size);

    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (
          !blob ||
          blob.type !== PROFILE_AVATAR_CONTENT_TYPE ||
          blob.size === 0 ||
          blob.size > PROFILE_AVATAR_MAX_OUTPUT_BYTES
        ) {
          reject(new Error(processingFailed));
          return;
        }
        resolve(blob);
      }, PROFILE_AVATAR_CONTENT_TYPE, JPEG_QUALITY);
    });
  } catch (error) {
    if (!(error instanceof DOMException)) throw error;
    throw new Error(processingFailed);
  } finally {
    release();
  }
}
