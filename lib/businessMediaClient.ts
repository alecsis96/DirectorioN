import { auth } from '../firebaseConfig';
import { validateBusinessImage, type BusinessImage, type BusinessImageKind, type BusinessImageResult } from './businessMedia';

export async function updateBusinessImage(
  businessId: string,
  kind: BusinessImageKind,
  image: File | BusinessImage,
): Promise<BusinessImageResult> {
  const token = await auth.currentUser?.getIdToken();
  if (!token) throw new Error('Debes iniciar sesión.');

  const upload = image instanceof File;
  if (upload) {
    const error = validateBusinessImage(image, kind);
    if (error) throw new Error(error);
  }
  const query = new URLSearchParams({ businessId, kind });
  const response = await fetch(`/api/businesses/media?${query}`, {
    method: upload ? 'POST' : 'DELETE',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': upload ? image.type : 'application/json',
    },
    body: upload ? image : JSON.stringify(image),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) throw new Error(result?.error || 'No se pudo actualizar la imagen.');
  return result;
}
