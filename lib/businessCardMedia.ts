import type { Business, BusinessPreview } from "../types/business";
import { isPlaceholderUrl } from "./placeholderGenerator";

type BusinessPhotoSource = Pick<Business | BusinessPreview, "coverUrl" | "image1" | "image2" | "image3" | "images">;

/** Returns an explicitly uploaded public photo, never a logo or generated placeholder. */
export function getPublicBusinessPhoto(business: BusinessPhotoSource): string | null {
  const candidates = [
    business.coverUrl,
    business.image1,
    ...(business.images ?? []).map((image) => image?.url),
    business.image2,
    business.image3,
  ];

  return candidates.find((candidate): candidate is string => {
    const url = candidate?.trim();
    return Boolean(url && !isPlaceholderUrl(url));
  }) ?? null;
}
