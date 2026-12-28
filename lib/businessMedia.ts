export const BUSINESS_IMAGE_LIMIT = 4 * 1024 * 1024;
export const BUSINESS_IMAGE_KINDS = ['logo', 'cover', 'gallery'] as const;
export type BusinessImageKind = typeof BUSINESS_IMAGE_KINDS[number];
export type BusinessImage = { url: string; publicId: string };
export type BusinessImageResult = {
  image?: BusinessImage | null;
  images?: BusinessImage[];
  cleanupPending?: boolean;
};

export const BUSINESS_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export function validateBusinessImage(file: { type: string; size: number }, kind: BusinessImageKind) {
  if (!file.size) return 'El archivo está vacío.';
  if (file.size > BUSINESS_IMAGE_LIMIT) return 'La imagen no debe superar 4 MB.';
  if (!BUSINESS_IMAGE_TYPES.includes(file.type) && !(kind === 'gallery' && file.type === 'image/gif')) {
    return kind === 'gallery' ? 'Usa una imagen JPG, PNG, WebP o GIF.' : 'Usa una imagen JPG, PNG o WebP.';
  }
  return null;
}
