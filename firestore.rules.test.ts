/**
 * Structural validation parity suite matching firebase-blueprint.json and firestore.rules
 * for the Dirty Dozen security payloads against /users/{userId}.
 */

export interface DirtyDozenCase {
  id: string;
  description: string;
  expected: 'PERMISSION_DENIED';
  authUid: string | null;
  authEmailVerified: boolean;
  authEmail?: string;
  targetPath: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  payload?: Record<string, unknown>;
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 'DD-01',
    description: 'Unauthenticated get on /users/u1',
    expected: 'PERMISSION_DENIED',
    authUid: null,
    authEmailVerified: false,
    targetPath: '/users/u1',
    operation: 'get',
  },
  {
    id: 'DD-02',
    description: 'Cross-user PII read on /users/u2 by u1',
    expected: 'PERMISSION_DENIED',
    authUid: 'u1',
    authEmailVerified: true,
    authEmail: 'u1@example.com',
    targetPath: '/users/u2',
    operation: 'get',
  },
  {
    id: 'DD-03',
    description: 'Listing /users collection',
    expected: 'PERMISSION_DENIED',
    authUid: 'u1',
    authEmailVerified: true,
    authEmail: 'u1@example.com',
    targetPath: '/users',
    operation: 'list',
  },
  {
    id: 'DD-04',
    description: 'Unverified user attempts profile create',
    expected: 'PERMISSION_DENIED',
    authUid: 'u1',
    authEmailVerified: false,
    authEmail: 'u1@example.com',
    targetPath: '/users/u1',
    operation: 'create',
    payload: { uid: 'u1', name: 'Test User', email: 'u1@example.com', emailVerified: true, plan: 'free' },
  },
  {
    id: 'DD-05',
    description: 'UID spoofing on create',
    expected: 'PERMISSION_DENIED',
    authUid: 'u1',
    authEmailVerified: true,
    authEmail: 'u1@example.com',
    targetPath: '/users/u1',
    operation: 'create',
    payload: { uid: 'u2', name: 'Test User', email: 'u1@example.com', emailVerified: true, plan: 'free' },
  },
  {
    id: 'DD-06',
    description: 'Email spoofing on create',
    expected: 'PERMISSION_DENIED',
    authUid: 'u1',
    authEmailVerified: true,
    authEmail: 'u1@example.com',
    targetPath: '/users/u1',
    operation: 'create',
    payload: { uid: 'u1', name: 'Test User', email: 'victim@example.com', emailVerified: true, plan: 'free' },
  },
  {
    id: 'DD-07',
    description: 'Shadow field isAdmin injection',
    expected: 'PERMISSION_DENIED',
    authUid: 'u1',
    authEmailVerified: true,
    authEmail: 'u1@example.com',
    targetPath: '/users/u1',
    operation: 'create',
    payload: { uid: 'u1', name: 'Test User', email: 'u1@example.com', emailVerified: true, plan: 'free', isAdmin: true },
  },
  {
    id: 'DD-08',
    description: 'Client-forged createdAt timestamp',
    expected: 'PERMISSION_DENIED',
    authUid: 'u1',
    authEmailVerified: true,
    authEmail: 'u1@example.com',
    targetPath: '/users/u1',
    operation: 'create',
    payload: { uid: 'u1', name: 'Test User', email: 'u1@example.com', emailVerified: true, plan: 'free', createdAt: '1999-01-01' },
  },
  {
    id: 'DD-09',
    description: 'Immutable createdAt/uid mutation on update',
    expected: 'PERMISSION_DENIED',
    authUid: 'u1',
    authEmailVerified: true,
    authEmail: 'u1@example.com',
    targetPath: '/users/u1',
    operation: 'update',
    payload: { uid: 'u2' },
  },
  {
    id: 'DD-10',
    description: 'Oversized display name (>80 chars)',
    expected: 'PERMISSION_DENIED',
    authUid: 'u1',
    authEmailVerified: true,
    authEmail: 'u1@example.com',
    targetPath: '/users/u1',
    operation: 'update',
    payload: { name: 'A'.repeat(120) },
  },
  {
    id: 'DD-11',
    description: 'Invalid subscription plan enum',
    expected: 'PERMISSION_DENIED',
    authUid: 'u1',
    authEmailVerified: true,
    authEmail: 'u1@example.com',
    targetPath: '/users/u1',
    operation: 'update',
    payload: { plan: 'enterprise' },
  },
  {
    id: 'DD-12',
    description: 'Unauthorized write to /admins/u1',
    expected: 'PERMISSION_DENIED',
    authUid: 'u1',
    authEmailVerified: true,
    authEmail: 'u1@example.com',
    targetPath: '/admins/u1',
    operation: 'create',
    payload: { role: 'superadmin' },
  },
];
