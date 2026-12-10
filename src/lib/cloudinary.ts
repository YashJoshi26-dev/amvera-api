import { v2 as cloudinary } from "cloudinary";
import { env } from "../config/env";

export const MAX_IMAGE_BYTES = 3 * 1024 * 1024;

const FOLDER = "amvera/products";
const CLOUD = env.CLOUDINARY_CLOUD_NAME;

const configured = Boolean(CLOUD && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET);

if (configured) {
  cloudinary.config({
    cloud_name: CLOUD,
    api_key: env.CLOUDINARY_API_KEY,
    api_secret: env.CLOUDINARY_API_SECRET,
    secure: true,
  });
}

export const isImageStorageConfigured = (): boolean => configured;

type ImageExt = "jpg" | "png" | "webp";

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

// Client ka bheja mimetype/extension par bharosa nahi; file ke asli bytes dekhte hain
export function detectImageExt(buf: Buffer): ImageExt | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return "jpg";
  }
  if (buf.length >= 8 && buf.subarray(0, 8).equals(PNG_SIGNATURE)) {
    return "png";
  }
  if (
    buf.length >= 12 &&
    buf.toString("ascii", 0, 4) === "RIFF" &&
    buf.toString("ascii", 8, 12) === "WEBP"
  ) {
    return "webp";
  }
  return null;
}

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Sirf hamare apne Cloudinary account + amvera/products folder ke URLs valid maane jate hain
const URL_PATTERN = configured
  ? new RegExp(
      `^https://res\\.cloudinary\\.com/${escapeRegex(CLOUD!)}/image/upload/(?:v\\d+/)?(${FOLDER}/[A-Za-z0-9_-]+)\\.(?:jpg|png|webp)$`
    )
  : null;

export function publicIdFromUrl(url: string): string | null {
  return URL_PATTERN?.exec(url)?.[1] ?? null;
}

export function uploadImage(buf: Buffer): Promise<string> {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: FOLDER,
        resource_type: "image",
        allowed_formats: ["jpg", "png", "webp"],
        transformation: [{ width: 1600, height: 1600, crop: "limit" }],
      },
      (err, result) => {
        if (err || !result) {
          reject(err ?? new Error("Cloudinary upload failed"));
          return;
        }
        resolve(result.secure_url);
      }
    );
    stream.end(buf);
  });
}

// Best-effort: Cloudinary fail ho to bhi product ka kaam nahi rukta
export async function deleteImages(urls: string[]): Promise<void> {
  const ids = urls
    .map(publicIdFromUrl)
    .filter((id): id is string => id !== null);
  if (ids.length === 0) return;

  try {
    await cloudinary.api.delete_resources(ids);
  } catch (err) {
    console.error("[cloudinary] delete failed:", err);
  }
}