import type { Business, BusinessPreview } from "../types/business";
import { isPlaceholderUrl } from "./placeholderGenerator";

type BusinessPhotoSource = Pick<Business | BusinessPreview, "logoUrl">;

/** Directory cards show only the profile image selected by the business. */
export function getPublicBusinessPhoto(business: BusinessPhotoSource): string | null {
  const url = business.logoUrl?.trim();
  return url && /^https?:\/\//i.test(url) && !isPlaceholderUrl(url) ? url : null;
}
