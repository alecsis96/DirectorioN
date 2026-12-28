import 'server-only';

import { randomUUID } from 'node:crypto';
import { v2 as cloudinary } from 'cloudinary';
import type { DecodedIdToken } from 'firebase-admin/auth';
import type { BusinessImage, BusinessImageKind } from '../businessMedia';
import { updateBusinessState } from '../businessStates';
import { getResourceLimit, normalizePlan } from '../planPermissions';
import { AuthorizationError, isAdminIdentity, isOwnerIdentity } from './authorization';
import { getAdminFirestore } from './firebaseAdmin';

export class BusinessMediaError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

type BusinessData = FirebaseFirestore.DocumentData;
type MediaTarget = { businessId: string; kind: BusinessImageKind };
const slots = { logo: ['logoUrl', 'logoPublicId'], cover: ['coverUrl', 'coverPublicId'] } as const;

function assertEditableBusiness(data: BusinessData | undefined, actor: DecodedIdToken): BusinessData {
  if (!data) throw new BusinessMediaError(404, 'Negocio no encontrado.');
  const isAdmin = actor.admin === true || (actor.email_verified === true && isAdminIdentity(actor));
  if (!isAdmin && !isOwnerIdentity(actor, data.ownerId)) {
    throw new AuthorizationError('No tienes permisos para editar este negocio.', 403);
  }
  if (data.businessStatus === 'deleted' || data.adminStatus === 'deleted' ||
      (!isAdmin && businessStatus(data) === 'published')) {
    throw new BusinessMediaError(409, 'Este negocio no puede editarse desde este flujo.');
  }
  return data;
}

function businessStatus(data: BusinessData) {
  return data.businessStatus ?? (data.status === 'published' ? 'published' : 'draft');
}

function gallery(data: BusinessData): BusinessImage[] {
  if (!Array.isArray(data.images)) return [];
  return data.images.flatMap((image: Partial<BusinessImage> | null) =>
    typeof image?.url === 'string' && image.url
      ? [{ url: image.url, publicId: typeof image.publicId === 'string' ? image.publicId : '' }]
      : [],
  );
}

function checkGalleryLimit(data: BusinessData) {
  if (gallery(data).length >= getResourceLimit(normalizePlan(data.plan), 'galleryPhotos')) {
    throw new BusinessMediaError(409, 'La galería alcanzó el límite de fotos.');
  }
}

function namespace(target: MediaTarget) {
  return `yajagon-media/${target.businessId}/${target.kind}/`;
}

function cloudinaryConfig() {
  const cloud = process.env.CLOUDINARY_CLOUD_NAME || process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME ||
    process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD;
  const key = process.env.CLOUDINARY_API_KEY;
  const secret = process.env.CLOUDINARY_API_SECRET;
  if (!cloud || !/^[a-zA-Z0-9_-]+$/.test(cloud) || !key || !secret) {
    throw new BusinessMediaError(503, 'El servicio de imágenes no está disponible.');
  }
  return { cloud, key, secret };
}

async function cloudinaryRequest(operation: 'upload' | 'destroy', body: FormData) {
  const { cloud, key, secret } = cloudinaryConfig();
  const timestamp = Math.floor(Date.now() / 1000);
  const params = { ...Object.fromEntries([...body.entries()].filter(([name]) => name !== 'file')), timestamp };
  body.set('timestamp', String(timestamp));
  body.set('api_key', key);
  body.set('signature', cloudinary.utils.api_sign_request(params, secret));
  try {
    const response = await fetch(`https://api.cloudinary.com/v1_1/${cloud}/image/${operation}`, {
      method: 'POST', body, redirect: 'error',
      signal: AbortSignal.timeout(8_000),
    });
    if (response.ok) return await response.json();
  } catch {
    // Provider responses can contain internal details.
  }
  throw new BusinessMediaError(502, 'El servicio de imágenes no pudo completar la operación.');
}

async function uploadImage(target: MediaTarget, file: Blob) {
  const publicId = namespace(target) + randomUUID();
  const body = new FormData();
  const format = file.type === 'image/jpeg' ? 'jpg' : file.type.slice('image/'.length);
  body.set('file', file, `image.${format}`);
  body.set('allowed_formats', format);
  body.set('public_id', publicId);
  body.set('overwrite', 'false');
  const result = await cloudinaryRequest('upload', body);
  const url = typeof result?.secure_url === 'string' ? URL.parse(result.secure_url) : null;
  if (result?.public_id !== publicId || !url || url.protocol !== 'https:' || url.hostname !== 'res.cloudinary.com') {
    throw new BusinessMediaError(502, 'El servicio de imágenes devolvió una respuesta inválida.');
  }
  return { url: url.href, publicId };
}

async function removeProviderImage(publicId: string | undefined) {
  if (!publicId) return false;
  const body = new FormData();
  body.set('public_id', publicId);
  body.set('invalidate', 'true');
  try {
    const result = await cloudinaryRequest('destroy', body);
    if (result?.result === 'ok' || result?.result === 'not found') return false;
  } catch {
    // The Firestore change is already committed. Keep the public profile consistent.
  }
  console.warn('[business-media] provider cleanup pending');
  return true;
}

function changeMedia(data: BusinessData, target: MediaTarget, next: BusinessImage | null, expected?: BusinessImage) {
  if (target.kind === 'gallery') {
    const images = gallery(data);
    if (next) {
      checkGalleryLimit(data);
      return { patch: { images: [...images, next] }, previousId: undefined };
    }
    const index = images.findIndex((image) => image.url === expected?.url && image.publicId === expected.publicId);
    if (index === -1) throw new BusinessMediaError(409, 'La imagen cambió. Recarga el panel y vuelve a intentar.');
    const [removed] = images.splice(index, 1);
    return { patch: { images }, previousId: removed.publicId };
  }

  const [urlField, idField] = slots[target.kind];
  const currentUrl = typeof data[urlField] === 'string' ? data[urlField] : '';
  const previousId = typeof data[idField] === 'string' ? data[idField] : undefined;
  if (!next && (expected?.url !== currentUrl || expected.publicId !== (previousId ?? ''))) {
    throw new BusinessMediaError(409, 'La imagen cambió. Recarga el panel y vuelve a intentar.');
  }
  return { patch: { [urlField]: next?.url ?? null, [idField]: next?.publicId ?? null }, previousId };
}

async function commitMedia(target: MediaTarget, actor: DecodedIdToken, next: BusinessImage | null, expected?: BusinessImage) {
  const db = getAdminFirestore();
  const ref = db.collection('businesses').doc(target.businessId);
  return db.runTransaction(async (transaction) => {
    const data = assertEditableBusiness((await transaction.get(ref)).data(), actor);
    const { patch, previousId } = changeMedia(data, target, next, expected);
    const merged: BusinessData = { ...data, ...patch };
    const stillReferenced = previousId && (merged.logoPublicId === previousId || merged.coverPublicId === previousId ||
      gallery(merged).some((image) => image.publicId === previousId));
    const managedIds: string[] = Array.isArray(data.managedImageIds)
      ? data.managedImageIds.filter((id: unknown): id is string => typeof id === 'string')
      : [];
    const previousManaged = previousId && !stillReferenced && previousId.startsWith(namespace(target)) &&
      managedIds.includes(previousId) ? previousId : undefined;
    const invalidatesReview = businessStatus(data) === 'in_review';
    const now = new Date();
    transaction.set(ref, {
      ...patch,
      ...updateBusinessState({ ...merged, businessStatus: invalidatesReview ? 'draft' : businessStatus(data) }),
      ...(invalidatesReview ? { businessStatus: 'draft', reviewInvalidatedAt: now, reviewInvalidatedBy: actor.uid } : {}),
      managedImageIds: [...managedIds.filter((id) => id !== previousManaged), ...(next ? [next.publicId] : [])],
      updatedAt: now,
    }, { merge: true });
    return { previousManaged, images: target.kind === 'gallery' ? gallery(merged) : undefined };
  });
}

export async function saveBusinessImage(target: MediaTarget, actor: DecodedIdToken, file: Blob) {
  const snapshot = await getAdminFirestore().collection('businesses').doc(target.businessId).get();
  const data = assertEditableBusiness(snapshot.data(), actor);
  if (target.kind === 'gallery') checkGalleryLimit(data);
  const image = await uploadImage(target, file);
  try {
    const result = await commitMedia(target, actor, image);
    return { image, images: result.images, cleanupPending: await removeProviderImage(result.previousManaged) };
  } catch (error) {
    // A failed transaction with an unknown outcome could already have saved the image.
    if (error instanceof BusinessMediaError || error instanceof AuthorizationError) {
      await removeProviderImage(image.publicId);
    }
    throw error;
  }
}

export async function detachBusinessImage(target: MediaTarget, actor: DecodedIdToken, expected: BusinessImage) {
  const result = await commitMedia(target, actor, null, expected);
  return { image: null, images: result.images, cleanupPending: await removeProviderImage(result.previousManaged) };
}
