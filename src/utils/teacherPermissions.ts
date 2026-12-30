import type { AuthUser } from '../types/grades';

/**
 * Mengembalikan himpunan kode mapel yang diizinkan untuk diedit pengguna.
 * Nilai null berarti pengguna berhak mengubah seluruh mata pelajaran.
 */
export function getAllowedSubjectSet(user: AuthUser | null | undefined): Set<string> | null {
  if (!user || user.role === 'admin') return null;
  const raw = (user.mapelAjar || '*').trim().toUpperCase();
  if (!raw || raw === '*') return null;
  const codes = raw
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  if (codes.length === 0 || codes.includes('*')) return null;
  return new Set(codes);
}

export function canEditSubject(user: AuthUser | null | undefined, kode: string): boolean {
  const allowed = getAllowedSubjectSet(user);
  if (!allowed) return true;
  return allowed.has(kode.trim().toUpperCase());
}

export function canEditStudentClass(user: AuthUser | null | undefined, kelas: string): boolean {
  if (!user || user.role === 'admin') return true;
  const assigned = (user.kelasAjar || '*').trim();
  if (!assigned || assigned === '*') return true;
  return assigned.toLowerCase() === (kelas || '').trim().toLowerCase();
}
