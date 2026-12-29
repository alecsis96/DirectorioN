import 'server-only';

import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';

import {
  assertAdminSessionOrIdToken,
  AuthorizationError,
  extractBearerToken,
} from './authorization';
import { adminFailureDestination, safeInternalNext } from '../authRedirect';

export async function requireAdminPage(nextPath = '/admin') {
  const [cookieStore, headerStore] = await Promise.all([cookies(), headers()]);
  const token =
    extractBearerToken(headerStore) ||
    headerStore.get('x-firebase-token') ||
    cookieStore.get('__session')?.value ||
    cookieStore.get('token')?.value ||
    cookieStore.get('authToken')?.value ||
    '';

  try {
    return await assertAdminSessionOrIdToken(token);
  } catch (error) {
    if (!(error instanceof AuthorizationError)) throw error;
    const requestedPath = safeInternalNext(headerStore.get('x-yajagon-admin-return'), '');
    const pathname = requestedPath.split(/[?#]/, 1)[0];
    const returnPath = pathname === '/admin' || pathname.startsWith('/admin/') ? requestedPath : nextPath;
    redirect(adminFailureDestination(error.status, returnPath));
  }
}
