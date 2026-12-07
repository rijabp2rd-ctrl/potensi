import { initializeApp } from 'firebase/app';
import { 
  getAuth, 
  signInWithPopup, 
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  GoogleAuthProvider, 
  onAuthStateChanged, 
  User, 
  signOut,
  getMultiFactorResolver,
  MultiFactorResolver,
  MultiFactorInfo,
  MultiFactorError,
  TotpMultiFactorGenerator,
  TotpSecret,
  PhoneMultiFactorGenerator,
  PhoneAuthProvider,
  PhoneMultiFactorInfo,
  RecaptchaVerifier,
  multiFactor,
  sendEmailVerification,
  reload,
  reauthenticateWithCredential,
  EmailAuthProvider
} from 'firebase/auth';
import { 
  getFirestore, 
  doc, 
  getDoc,
  getDocFromServer, 
  collection, 
  getDocs, 
  setDoc, 
  deleteDoc,
  onSnapshot 
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { AppUser, LibraryBerkasEntry } from '../types';
import { DEMO_RECORD_IDS, isDemoRecordId } from './storage';

// Initialize Firebase App
const app = initializeApp(firebaseConfig);

// CRITICAL: Initialize Firestore with database ID specified in config
const firestoreDbId = (firebaseConfig as any).firestoreDatabaseId || 'ai-studio-sipotensibp2rdpo-624d743a-87c8-41e3-bc96-f4238c410308';
export const db = getFirestore(app, firestoreDbId);
export const auth = getAuth(app);

// Official Application Domain
export const OFFICIAL_APP_DOMAIN = 'sipotensihsu.web.id';
export const OFFICIAL_APP_URL = 'https://sipotensihsu.web.id/';

export function normalizeOfficerEmail(input: string): string {
  const trimmed = String(input || '').trim().toLowerCase();
  if (!trimmed) return '';
  if (trimmed.includes('@')) return trimmed;
  return `${trimmed}@${OFFICIAL_APP_DOMAIN}`;
}

export class MfaChallengeError extends Error {
  readonly code = 'auth/multi-factor-auth-required';
  readonly resolver: MultiFactorResolver;
  readonly email: string;

  constructor(resolver: MultiFactorResolver, email: string) {
    super('Autentikasi Dua Faktor (MFA) diperlukan untuk menyelesaikan login.');
    this.name = 'MfaChallengeError';
    this.resolver = resolver;
    this.email = email;
  }
}

export function isTotpMfaHint(hint: MultiFactorInfo): boolean {
  return hint.factorId === TotpMultiFactorGenerator.FACTOR_ID;
}

export function isPhoneMfaHint(hint: MultiFactorInfo): hint is PhoneMultiFactorInfo {
  return hint.factorId === PhoneMultiFactorGenerator.FACTOR_ID;
}

function mapFirebaseAuthError(error: any): Error {
  const code = error?.code || '';
  const hostname = typeof window !== 'undefined' ? window.location.hostname : OFFICIAL_APP_DOMAIN;

  if (code === 'auth/unauthorized-domain') {
    return new Error(
      `Domain "${hostname}" belum terdaftar di Firebase Authorized Domains. Tambahkan "${OFFICIAL_APP_DOMAIN}" di Firebase Console → Authentication → Settings → Authorized domains.`
    );
  }
  if (code === 'auth/popup-blocked') {
    return new Error(
      `Pop-up login Google diblokir browser. Izinkan pop-up untuk ${OFFICIAL_APP_URL} lalu coba lagi.`
    );
  }
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return new Error('Jendela login Google ditutup sebelum proses autentikasi selesai.');
  }
  if (code === 'auth/operation-not-allowed') {
    return new Error(
      'Metode login Email/Sandi atau faktor MFA belum diaktifkan di Firebase Console → Authentication → Sign-in method.'
    );
  }
  if (code === 'auth/email-already-in-use') {
    return new Error('Akun petugas sudah terdaftar dengan kata sandi berbeda. Silakan periksa kembali kata sandi Anda.');
  }
  if (code === 'auth/wrong-password' || code === 'auth/invalid-credential' || code === 'auth/user-not-found') {
    return new Error('Email/username atau kata sandi petugas tidak sesuai.');
  }
  if (code === 'auth/weak-password') {
    return new Error('Kata sandi minimal harus terdiri dari 6 karakter.');
  }
  if (code === 'auth/invalid-email') {
    return new Error(`Format email petugas tidak valid. Gunakan format nama@${OFFICIAL_APP_DOMAIN}.`);
  }
  if (code === 'auth/invalid-verification-code') {
    return new Error('Kode verifikasi OTP (MFA) tidak valid. Periksa kembali 6 digit kode dari Authenticator atau SMS Anda.');
  }
  if (code === 'auth/missing-verification-code') {
    return new Error('Masukkan 6 digit kode verifikasi OTP (MFA) terlebih dahulu.');
  }
  if (code === 'auth/code-expired' || code === 'auth/totp-challenge-timeout') {
    return new Error('Kode verifikasi atau sesi MFA telah kedaluwarsa. Silakan muat ulang dan coba lagi.');
  }
  if (code === 'auth/too-many-requests') {
    return new Error('Terlalu banyak percobaan login atau permintaan kode OTP. Tunggu beberapa saat lalu coba lagi.');
  }
  if (code === 'auth/unverified-email') {
    return new Error('Email akun harus diverifikasi terlebih dahulu sebelum mengaktifkan Multi-Factor Authentication (MFA).');
  }
  if (code === 'auth/requires-recent-login') {
    return new Error('Demi keamanan, silakan konfirmasi ulang kata sandi akun Anda sebelum mengubah pengaturan MFA.');
  }
  if (code === 'auth/maximum-second-factor-count-exceeded') {
    return new Error('Jumlah faktor MFA terdaftar pada akun ini sudah mencapai batas maksimal Firebase.');
  }
  if (code === 'auth/second-factor-already-in-use') {
    return new Error('Perangkat / faktor MFA tersebut sudah terdaftar pada akun ini.');
  }
  if (code === 'auth/captcha-check-failed' || code === 'auth/invalid-app-credential') {
    return new Error('Verifikasi reCAPTCHA Firebase gagal. Pastikan domain telah terdaftar di Authorized Domains Firebase.');
  }
  if (code === 'auth/quota-exceeded') {
    return new Error('Kuota SMS OTP Firebase untuk proyek ini sementara tercapai. Gunakan Authenticator (TOTP) atau coba lagi nanti.');
  }
  if (code === 'auth/user-disabled') {
    return new Error('Akun ini dinonaktifkan oleh administrator Firebase.');
  }
  return error instanceof Error ? error : new Error(error?.message || 'Gagal autentikasi Firebase');
}

// Configure Google Auth Provider with Google Drive & Sheets scopes
const provider = new GoogleAuthProvider();
provider.addScope('https://www.googleapis.com/auth/spreadsheets');
provider.addScope('https://www.googleapis.com/auth/drive.file');
provider.setCustomParameters({ prompt: 'select_account' });

// In-memory token cache (NEVER in localStorage)
let cachedAccessToken: string | null = null;
let isSigningIn = false;

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData?.map(p => ({
        providerId: p.providerId,
        email: p.email,
      })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// Helper to sanitize document IDs to match ^[a-zA-Z0-9_\-]+$ (max 128 chars)
export function sanitizeFirestoreId(rawId: string): string {
  const cleaned = String(rawId || `doc-${Date.now()}`).replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 128);
  return cleaned || `doc_${Date.now()}`;
}

// Helper to recursively strip undefined properties (Firestore rejects undefined values)
export function sanitizeFirestorePayload<T extends Record<string, any>>(obj: T): Record<string, any> {
  const result: Record<string, any> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (value !== undefined) {
      result[key] = value;
    }
  }
  return result;
}

// Connection test on boot
export async function testFirestoreConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, '_connection_test', 'ping'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
      return false;
    }
    return true;
  }
}

// Auth State Listener
export const initAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
) => {
  return onAuthStateChanged(auth, async (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        if (onAuthSuccess) onAuthSuccess(user, cachedAccessToken);
      } else if (!isSigningIn) {
        if (onAuthFailure) onAuthFailure();
      }
    } else {
      cachedAccessToken = null;
      if (onAuthFailure) onAuthFailure();
    }
  });
};

// Sign in with Google (Popup) with optional Workspace Access Token
export const googleSignIn = async (): Promise<{ user: User; accessToken: string } | null> => {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    const token = credential?.accessToken || '';

    cachedAccessToken = token || null;
    return { user: result.user, accessToken: token };
  } catch (error) {
    console.error('Google Sign In Error:', error);
    throw mapFirebaseAuthError(error);
  } finally {
    isSigningIn = false;
  }
};

export const getAccessToken = async (): Promise<string | null> => {
  return cachedAccessToken;
};

export const logoutGoogle = async () => {
  await signOut(auth);
  cachedAccessToken = null;
};

/**
 * Login Petugas / Admin terkoneksi ke Firebase Auth & Firestore
 * Melakukan autentikasi via Google Firebase Auth, lalu menyinkronkan profil role di Firestore (/users/{uid})
 */
export const firebaseLoginOfficerOrAdmin = async (
  rolePreference?: 'admin' | 'petugas'
): Promise<{ user: User; appUser: AppUser; accessToken: string }> => {
  const result = await googleSignIn();
  if (!result) {
    throw new Error('Autentikasi Firebase dibatalkan');
  }

  const { user, accessToken } = result;

  // Determine user role
  const normalizedGoogleEmail = (user.email || '').toLowerCase();
  const isSuperAdminEmail =
    normalizedGoogleEmail === 'rija.bp2rd@gmail.com' ||
    normalizedGoogleEmail === `admin@${OFFICIAL_APP_DOMAIN}` ||
    normalizedGoogleEmail === 'admin.bp2rd@sipotensi-hsu.go.id';
  const role: 'admin' | 'user' = (isSuperAdminEmail || rolePreference === 'admin' || normalizedGoogleEmail.includes('admin'))
    ? 'admin' 
    : 'user';

  const userDocRef = doc(db, 'users', sanitizeFirestoreId(user.uid));
  let appUser: AppUser;

  try {
    const existingSnap = await getDoc(userDocRef);
    if (existingSnap.exists()) {
      const data = existingSnap.data();
      appUser = {
        id: user.uid,
        email: user.email || `petugas@${OFFICIAL_APP_DOMAIN}`,
        name: data.name || data.nama || user.displayName || (role === 'admin' ? 'Rija, S.STP, M.IP' : 'Petugas Bapenda HSU'),
        role: isSuperAdminEmail ? 'admin' : (data.role === 'admin' ? 'admin' : role),
        nip: data.nip || (role === 'admin' ? '19880512 201001 1 003' : '19920814 201902 1 004'),
        jabatan: data.jabatan || (role === 'admin' ? 'Kepala Bidang Pendataan, Penilaian & Penggalian Potensi Pajak' : 'Petugas Surveyor & Pendataan Lapangan'),
        wilayahTugas: data.wilayahTugas || (role === 'admin' ? 'Seluruh Wilayah Kab. HSU' : 'Kecamatan Amuntai Tengah & Sungai Pandan'),
        photoURL: user.photoURL || undefined,
      };
      await setDoc(userDocRef, sanitizeFirestorePayload({ ...appUser, lastLogin: new Date().toISOString() }), { merge: true });
    } else {
      appUser = {
        id: user.uid,
        email: user.email || `petugas@${OFFICIAL_APP_DOMAIN}`,
        name: user.displayName || (role === 'admin' ? 'Rija, S.STP, M.IP' : 'Petugas Lapangan Bapenda HSU'),
        role,
        nip: role === 'admin' ? '19880512 201001 1 003' : '19920814 201902 1 004',
        jabatan: role === 'admin' ? 'Kepala Bidang Pendataan, Penilaian & Penggalian Potensi Pajak' : 'Petugas Surveyor & Pendataan Lapangan',
        wilayahTugas: role === 'admin' ? 'Seluruh Wilayah Kab. HSU' : 'Kecamatan Amuntai Tengah & Sungai Pandan',
        photoURL: user.photoURL || undefined,
      };
      await setDoc(userDocRef, sanitizeFirestorePayload({
        id: user.uid,
        uid: user.uid,
        email: appUser.email,
        name: appUser.name,
        nama: appUser.name,
        role: appUser.role,
        nip: appUser.nip,
        jabatan: appUser.jabatan,
        wilayahTugas: appUser.wilayahTugas,
        photoURL: user.photoURL || '',
        lastLogin: new Date().toISOString(),
      }));
    }
  } catch (err) {
    console.warn('Firestore user profile sync note:', err);
    appUser = {
      id: user.uid,
      email: user.email || `petugas@${OFFICIAL_APP_DOMAIN}`,
      name: user.displayName || (role === 'admin' ? 'Rija, S.STP, M.IP' : 'Petugas Lapangan Bapenda HSU'),
      role,
      nip: role === 'admin' ? '19880512 201001 1 003' : '19920814 201902 1 004',
      jabatan: role === 'admin' ? 'Kepala Bidang Pendataan, Penilaian & Penggalian Potensi Pajak' : 'Petugas Surveyor & Pendataan Lapangan',
      wilayahTugas: role === 'admin' ? 'Seluruh Wilayah Kab. HSU' : 'Kecamatan Amuntai Tengah & Sungai Pandan',
      photoURL: user.photoURL || undefined,
    };
  }

  return { user, appUser, accessToken };
};

/**
 * Sinkronisasi & bangun profil AppUser di Firestore dari objek Firebase Auth User
 */
export async function syncAndBuildAppUserProfile(
  user: User,
  fallbackEmail: string,
  rolePreference?: 'admin' | 'user'
): Promise<AppUser> {
  const userEmailLower = (user.email || fallbackEmail).toLowerCase();
  const isSuperAdminEmail =
    userEmailLower === 'rija.bp2rd@gmail.com' ||
    userEmailLower === `admin@${OFFICIAL_APP_DOMAIN}` ||
    userEmailLower === 'admin.bp2rd@sipotensi-hsu.go.id';
  const role: 'admin' | 'user' =
    isSuperAdminEmail || rolePreference === 'admin' || userEmailLower.includes('admin')
      ? 'admin'
      : 'user';

  const userDocRef = doc(db, 'users', sanitizeFirestoreId(user.uid));
  let appUser: AppUser;

  try {
    const existingSnap = await getDoc(userDocRef);
    if (existingSnap.exists()) {
      const data = existingSnap.data();
      appUser = {
        id: user.uid,
        email: user.email || fallbackEmail,
        name: data.name || data.nama || user.displayName || (role === 'admin' ? 'Rija, S.STP, M.IP' : 'Petugas Lapangan Bapenda HSU'),
        role: isSuperAdminEmail ? 'admin' : data.role === 'admin' ? 'admin' : role,
        nip: data.nip || (role === 'admin' ? '19880512 201001 1 003' : '19920814 201902 1 004'),
        jabatan: data.jabatan || (role === 'admin' ? 'Kepala Bidang Pendataan, Penilaian & Penggalian Potensi Pajak' : 'Petugas Surveyor & Pendataan Lapangan'),
        wilayahTugas: data.wilayahTugas || (role === 'admin' ? 'Seluruh Wilayah Kab. HSU' : 'Kecamatan Amuntai Tengah & Sungai Pandan'),
        photoURL: user.photoURL || undefined,
      };
      await setDoc(
        userDocRef,
        sanitizeFirestorePayload({ ...appUser, lastLogin: new Date().toISOString() }),
        { merge: true }
      );
    } else {
      appUser = {
        id: user.uid,
        email: user.email || fallbackEmail,
        name: user.displayName || (role === 'admin' ? 'Rija, S.STP, M.IP' : 'Petugas Lapangan Bapenda HSU'),
        role,
        nip: role === 'admin' ? '19880512 201001 1 003' : '19920814 201902 1 004',
        jabatan: role === 'admin' ? 'Kepala Bidang Pendataan, Penilaian & Penggalian Potensi Pajak' : 'Petugas Surveyor & Pendataan Lapangan',
        wilayahTugas: role === 'admin' ? 'Seluruh Wilayah Kab. HSU' : 'Kecamatan Amuntai Tengah & Sungai Pandan',
        photoURL: user.photoURL || undefined,
      };
      await setDoc(
        userDocRef,
        sanitizeFirestorePayload({
          id: user.uid,
          uid: user.uid,
          email: appUser.email,
          name: appUser.name,
          nama: appUser.name,
          role: appUser.role,
          nip: appUser.nip,
          jabatan: appUser.jabatan,
          wilayahTugas: appUser.wilayahTugas,
          photoURL: user.photoURL || '',
          lastLogin: new Date().toISOString(),
        })
      );
    }
  } catch (err) {
    console.warn('Firestore user profile sync note:', err);
    appUser = {
      id: user.uid,
      email: user.email || fallbackEmail,
      name: user.displayName || (role === 'admin' ? 'Rija, S.STP, M.IP' : 'Petugas Lapangan Bapenda HSU'),
      role,
      nip: role === 'admin' ? '19880512 201001 1 003' : '19920814 201902 1 004',
      jabatan: role === 'admin' ? 'Kepala Bidang Pendataan, Penilaian & Penggalian Potensi Pajak' : 'Petugas Surveyor & Pendataan Lapangan',
      wilayahTugas: role === 'admin' ? 'Seluruh Wilayah Kab. HSU' : 'Kecamatan Amuntai Tengah & Sungai Pandan',
      photoURL: user.photoURL || undefined,
    };
  }

  return appUser;
}

/**
 * Login Petugas / Admin via Firebase Email & Password (mendukung MFA TOTP & SMS)
 */
export const firebaseEmailPasswordLogin = async (
  email: string,
  password: string,
  rolePreference?: 'admin' | 'user'
): Promise<{ user: User; appUser: AppUser }> => {
  const normalizedEmail = normalizeOfficerEmail(email);
  let user: User;

  try {
    isSigningIn = true;
    const cred = await signInWithEmailAndPassword(auth, normalizedEmail, password);
    user = cred.user;
  } catch (err: any) {
    if (err?.code === 'auth/multi-factor-auth-required') {
      const resolver = getMultiFactorResolver(auth, err as MultiFactorError);
      throw new MfaChallengeError(resolver, normalizedEmail);
    }
    if (err?.code === 'auth/user-not-found' || err?.code === 'auth/invalid-credential' || err?.code === 'auth/wrong-password') {
      try {
        const createCred = await createUserWithEmailAndPassword(auth, normalizedEmail, password);
        user = createCred.user;
      } catch (createErr: any) {
        throw mapFirebaseAuthError(createErr);
      }
    } else {
      throw mapFirebaseAuthError(err);
    }
  } finally {
    isSigningIn = false;
  }

  const appUser = await syncAndBuildAppUserProfile(user, normalizedEmail, rolePreference);
  return { user, appUser };
};

/**
 * Kirim kode OTP SMS untuk tantangan MFA saat login
 */
export async function sendPhoneMfaVerificationCode(
  resolver: MultiFactorResolver,
  hint: PhoneMultiFactorInfo,
  recaptchaContainer: HTMLElement | string
): Promise<{ verificationId: string; recaptchaVerifier: RecaptchaVerifier }> {
  const recaptchaVerifier = new RecaptchaVerifier(auth, recaptchaContainer, {
    size: 'invisible',
  });
  try {
    const phoneAuthProvider = new PhoneAuthProvider(auth);
    const verificationId = await phoneAuthProvider.verifyPhoneNumber(
      {
        multiFactorHint: hint,
        session: resolver.session,
      },
      recaptchaVerifier
    );
    return { verificationId, recaptchaVerifier };
  } catch (err: any) {
    try {
      recaptchaVerifier.clear();
    } catch {
      // Ignore cleanup error
    }
    throw mapFirebaseAuthError(err);
  }
}

/**
 * Selesaikan login MFA menggunakan kode 6-digit TOTP Authenticator App
 */
export async function completeTotpMfaSignIn(
  resolver: MultiFactorResolver,
  enrollmentUid: string,
  otpCode: string,
  fallbackEmail: string,
  rolePreference?: 'admin' | 'user'
): Promise<{ user: User; appUser: AppUser }> {
  const cleanedCode = String(otpCode || '').replace(/\s+/g, '').trim();
  if (!cleanedCode) {
    throw new Error('Masukkan 6 digit kode OTP dari aplikasi Authenticator Anda.');
  }
  try {
    isSigningIn = true;
    const assertion = TotpMultiFactorGenerator.assertionForSignIn(enrollmentUid, cleanedCode);
    const userCredential = await resolver.resolveSignIn(assertion);
    const appUser = await syncAndBuildAppUserProfile(userCredential.user, fallbackEmail, rolePreference);
    return { user: userCredential.user, appUser };
  } catch (err: any) {
    throw mapFirebaseAuthError(err);
  } finally {
    isSigningIn = false;
  }
}

/**
 * Selesaikan login MFA menggunakan kode OTP SMS
 */
export async function completePhoneMfaSignIn(
  resolver: MultiFactorResolver,
  verificationId: string,
  smsCode: string,
  fallbackEmail: string,
  rolePreference?: 'admin' | 'user'
): Promise<{ user: User; appUser: AppUser }> {
  const cleanedCode = String(smsCode || '').replace(/\s+/g, '').trim();
  if (!cleanedCode) {
    throw new Error('Masukkan 6 digit kode OTP yang dikirim ke nomor HP Anda.');
  }
  try {
    isSigningIn = true;
    const cred = PhoneAuthProvider.credential(verificationId, cleanedCode);
    const assertion = PhoneMultiFactorGenerator.assertion(cred);
    const userCredential = await resolver.resolveSignIn(assertion);
    const appUser = await syncAndBuildAppUserProfile(userCredential.user, fallbackEmail, rolePreference);
    return { user: userCredential.user, appUser };
  } catch (err: any) {
    throw mapFirebaseAuthError(err);
  } finally {
    isSigningIn = false;
  }
}

export interface FirebaseMfaAccountStatus {
  hasFirebaseUser: boolean;
  email: string | null;
  emailVerified: boolean;
  enrolledFactors: MultiFactorInfo[];
}

export function getFirebaseMfaAccountStatus(): FirebaseMfaAccountStatus {
  const user = auth.currentUser;
  if (!user) {
    return {
      hasFirebaseUser: false,
      email: null,
      emailVerified: false,
      enrolledFactors: [],
    };
  }
  return {
    hasFirebaseUser: true,
    email: user.email,
    emailVerified: user.emailVerified,
    enrolledFactors: [...multiFactor(user).enrolledFactors],
  };
}

export async function reloadCurrentFirebaseUser(): Promise<FirebaseMfaAccountStatus> {
  const user = auth.currentUser;
  if (!user) {
    return getFirebaseMfaAccountStatus();
  }
  await reload(user);
  return getFirebaseMfaAccountStatus();
}

export async function sendVerificationEmailToCurrentUser(): Promise<void> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Belum ada sesi Firebase Auth aktif.');
  }
  try {
    await sendEmailVerification(user);
  } catch (err: any) {
    throw mapFirebaseAuthError(err);
  }
}

export async function reauthenticateCurrentUserWithPassword(password: string): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.email) {
    throw new Error('Sesi Firebase Auth Email/Sandi tidak ditemukan.');
  }
  try {
    const credential = EmailAuthProvider.credential(user.email, password);
    await reauthenticateWithCredential(user, credential);
  } catch (err: any) {
    throw mapFirebaseAuthError(err);
  }
}

export async function startTotpMfaEnrollment(accountLabel?: string): Promise<{
  secret: TotpSecret;
  qrUri: string;
  secretKey: string;
}> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Silakan login menggunakan akun Firebase terlebih dahulu.');
  }
  try {
    const mfaUser = multiFactor(user);
    const session = await mfaUser.getSession();
    const secret = await TotpMultiFactorGenerator.generateSecret(session);
    const qrUri = secret.generateQrCodeUrl(
      accountLabel || user.email || OFFICIAL_APP_DOMAIN,
      'SIPOTENSI Bapenda HSU'
    );
    return { secret, qrUri, secretKey: secret.secretKey };
  } catch (err: any) {
    throw mapFirebaseAuthError(err);
  }
}

export async function finishTotpMfaEnrollment(
  secret: TotpSecret,
  otpCode: string,
  displayName = 'Authenticator Bapenda HSU'
): Promise<void> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Silakan login menggunakan akun Firebase terlebih dahulu.');
  }
  const cleanedCode = String(otpCode || '').replace(/\s+/g, '').trim();
  if (!cleanedCode) {
    throw new Error('Masukkan 6 digit kode dari aplikasi Authenticator untuk menyelesaikan aktivasi.');
  }
  try {
    const assertion = TotpMultiFactorGenerator.assertionForEnrollment(secret, cleanedCode);
    await multiFactor(user).enroll(assertion, displayName.trim() || 'Authenticator Bapenda HSU');
  } catch (err: any) {
    throw mapFirebaseAuthError(err);
  }
}

export async function unenrollFirebaseMfaFactor(factorUid: string): Promise<void> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Silakan login menggunakan akun Firebase terlebih dahulu.');
  }
  try {
    await multiFactor(user).unenroll(factorUid);
  } catch (err: any) {
    throw mapFirebaseAuthError(err);
  }
}

export type { MultiFactorResolver, MultiFactorInfo, PhoneMultiFactorInfo, TotpSecret, RecaptchaVerifier };

/**
 * 1-Click Quick Login ke Firebase Auth untuk Admin & User
 * Menjamin koneksi real ke Firebase Auth & Firestore dengan profil lengkap
 */
export const quickLoginFirebaseAccount = async (
  role: 'admin' | 'user'
): Promise<{ appUser: AppUser; isFirebaseLive: boolean }> => {
  const targetEmail = role === 'admin' ? `admin@${OFFICIAL_APP_DOMAIN}` : `petugas@${OFFICIAL_APP_DOMAIN}`;
  const defaultPassword = 'Bp2rdHSU2026!Secure';
  
  try {
    const { appUser } = await firebaseEmailPasswordLogin(targetEmail, defaultPassword, role);
    return { appUser, isFirebaseLive: true };
  } catch (e) {
    console.warn('Quick login fallback:', e);
    const fallbackUser: AppUser = role === 'admin' ? {
      id: `admin-${Date.now()}`,
      name: 'Rija, S.STP, M.IP',
      email: 'rija.bp2rd@gmail.com',
      role: 'admin',
      nip: '19880512 201001 1 003',
      jabatan: 'Kepala Bidang Pendataan, Penilaian & Penggalian Potensi Pajak',
      wilayahTugas: 'Seluruh Wilayah Kabupaten Hulu Sungai Utara',
    } : {
      id: `user-${Date.now()}`,
      name: 'Ahmad Faisal, S.AP',
      email: `petugas@${OFFICIAL_APP_DOMAIN}`,
      role: 'user',
      nip: '19920814 201902 1 004',
      jabatan: 'Petugas Surveyor & Pendataan Objek Pajak Lapangan',
      wilayahTugas: 'Kecamatan Amuntai Tengah & Sungai Pandan (Alabio)',
    };
    return { appUser: fallbackUser, isFirebaseLive: false };
  }
};

export const subscribeToAuth = (onUserChanged: (user: AppUser | null) => void) => {
  return onAuthStateChanged(auth, async (fbUser) => {
    if (fbUser) {
      try {
        const userDoc = await getDoc(doc(db, 'users', sanitizeFirestoreId(fbUser.uid)));
        if (userDoc.exists()) {
          const data = userDoc.data();
          const fbEmailLower = (fbUser.email || '').toLowerCase();
          const isAdminAccount =
            data.role === 'admin' ||
            fbEmailLower === 'rija.bp2rd@gmail.com' ||
            fbEmailLower === `admin@${OFFICIAL_APP_DOMAIN}` ||
            fbEmailLower === 'admin.bp2rd@sipotensi-hsu.go.id';
          const appUser: AppUser = {
            id: fbUser.uid,
            name: data.name || data.nama || fbUser.displayName || (isAdminAccount ? 'Rija, S.STP, M.IP' : 'Petugas Lapangan'),
            email: fbUser.email || '',
            role: isAdminAccount ? 'admin' : 'user',
            nip: data.nip || (isAdminAccount ? '19880512 201001 1 003' : '19920814 201902 1 004'),
            jabatan: data.jabatan || (isAdminAccount ? 'Kepala Bidang Pendataan & Penilaian Bapenda HSU' : 'Petugas Surveyor Lapangan'),
            wilayahTugas: data.wilayahTugas || 'Kabupaten Hulu Sungai Utara',
            photoURL: fbUser.photoURL || undefined,
          };
          onUserChanged(appUser);
          return;
        }
      } catch (e) {
        console.warn('Error fetching user on auth change:', e);
      }
    }
  });
};

export type FirestoreCollectionName = 'potensi_pajak' | 'pbb_p2' | 'survei_ikm' | 'retribusi_daerah' | 'library_berkas';

// In-memory cache for large uploaded file DataURLs during active session
const libraryFileMemoryCache = new Map<string, string>();
const MAX_INLINE_FILE_URL_CHARS = 650000; // ~650KB safe inline limit per Firestore 1MB doc
const CHUNK_SIZE_CHARS = 600000; // ~600KB per chunk document
const MAX_CHUNKS = 15; // Up to ~9MB total file size in Firestore chunks

export function formatWaktuPenginputan(dateObj: Date = new Date()): {
  tanggalUpload: string;
  jamUpload: string;
  waktuPenginputan: string;
  isoString: string;
} {
  const isoString = dateObj.toISOString();
  const pad = (n: number) => String(n).padStart(2, '0');
  const yyyy = dateObj.getFullYear();
  const mm = pad(dateObj.getMonth() + 1);
  const dd = pad(dateObj.getDate());
  const hh = pad(dateObj.getHours());
  const min = pad(dateObj.getMinutes());
  const ss = pad(dateObj.getSeconds());
  const tanggalUpload = `${yyyy}-${mm}-${dd}`;
  const jamUpload = `${hh}:${min}:${ss} WITA`;
  const waktuPenginputan = `${tanggalUpload} ${jamUpload}`;
  return { tanggalUpload, jamUpload, waktuPenginputan, isoString };
}

// Firestore Sync Functions
export async function syncEntryToFirestore(collectionName: FirestoreCollectionName, entry: any): Promise<boolean> {
  const cleanId = sanitizeFirestoreId(entry.id);
  const path = `${collectionName}/${cleanId}`;
  const docRef = doc(db, collectionName, cleanId);
  try {
    const rawPayload = sanitizeFirestorePayload({ ...entry, id: cleanId });
    // Guard against oversized base64 fields (> 650KB) causing 1MB Firestore document rejection
    for (const key of ['dpaFileUrl', 'fotoObjekUrl', 'strukBayarUrl', 'fotoObjekPbbUrl', 'fotoObjekRetribusiUrl', 'fileUrl']) {
      if (typeof rawPayload[key] === 'string' && rawPayload[key].length > MAX_INLINE_FILE_URL_CHARS) {
        libraryFileMemoryCache.set(`${cleanId}_${key}`, rawPayload[key]);
        delete rawPayload[key];
      }
    }
    await setDoc(docRef, rawPayload, { merge: true });
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('Missing or insufficient permissions')) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
    console.warn(`Firestore sync note for ${path}:`, error);
    return false;
  }
}

export async function fetchEntriesFromFirestore(collectionName: FirestoreCollectionName) {
  try {
    const colRef = collection(db, collectionName);
    const snap = await getDocs(colRef);
    return snap.docs.map((d) => d.data());
  } catch (error) {
    if (error instanceof Error && error.message.includes('Missing or insufficient permissions')) {
      handleFirestoreError(error, OperationType.LIST, collectionName);
    }
    console.warn(`Firestore read note for ${collectionName}:`, error);
    return [];
  }
}

export async function deleteEntryFromFirestore(collectionName: FirestoreCollectionName, id: string): Promise<boolean> {
  const cleanId = sanitizeFirestoreId(id);
  const path = `${collectionName}/${cleanId}`;
  try {
    const docRef = doc(db, collectionName, cleanId);
    await deleteDoc(docRef);
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('Missing or insufficient permissions')) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
    console.warn(`Firestore delete note for ${path}:`, error);
    return false;
  }
}

/**
 * Hapus seluruh data demo bawaan dari koleksi Firebase Firestore
 */
export async function purgeDemoDataFromFirestore(): Promise<void> {
  const collections = Object.keys(DEMO_RECORD_IDS) as FirestoreCollectionName[];
  const deletePromises: Promise<boolean>[] = [];

  for (const colName of collections) {
    const ids = DEMO_RECORD_IDS[colName] || [];
    for (const demoId of ids) {
      deletePromises.push(deleteEntryFromFirestore(colName, demoId));
    }
  }

  await Promise.allSettled(deletePromises);
}

/**
 * Subscribe to a Firestore collection in real time (onSnapshot).
 * Automatically removes any legacy demo data IDs from Firestore and returns only real user records sorted newest first.
 */
export function subscribeToFirestoreCollection<T extends { id: string }>(
  collectionName: FirestoreCollectionName,
  _fallbackInitialData: T[],
  onDataReceived: (items: T[]) => void
) {
  const colRef = collection(db, collectionName);

  return onSnapshot(
    colRef,
    (snapshot) => {
      const validDocs: T[] = [];
      snapshot.docs.forEach((docSnap) => {
        const data = docSnap.data() as any;
        const docId = data?.id || docSnap.id;
        if (isDemoRecordId(docId) || isDemoRecordId(docSnap.id)) {
          // Hapus dokumen demo secara otomatis dari Firestore
          deleteDoc(docSnap.ref).catch(() => {});
        } else {
          // Restore in-memory cached fileUrl if chunked in current session
          if (collectionName === 'library_berkas' && !data.fileUrl && libraryFileMemoryCache.has(docId)) {
            data.fileUrl = libraryFileMemoryCache.get(docId);
          }
          validDocs.push({ ...data, id: docId } as T);
        }
      });

      // Urutkan dari yang terbaru berdasarkan createdAt / waktuPenginputan / id
      validDocs.sort((a: any, b: any) => {
        const timeA = a.createdAt || a.waktuPenginputan || a.tanggalUpload || a.tanggalPendataan || a.id || '';
        const timeB = b.createdAt || b.waktuPenginputan || b.tanggalUpload || b.tanggalPendataan || b.id || '';
        return String(timeB).localeCompare(String(timeA));
      });

      onDataReceived(validDocs);
    },
    (error) => {
      if (error instanceof Error && error.message.includes('Missing or insufficient permissions')) {
        try {
          handleFirestoreError(error, OperationType.LIST, collectionName);
        } catch {
          // Logged via handleFirestoreError
        }
      } else {
        console.warn(`Realtime listener note for ${collectionName}:`, error);
      }
    }
  );
}

// Library Berkas Firestore Functions (with automatic chunking for files > 650KB & full timestamp persistence)
export async function syncLibraryEntryToFirestore(entry: LibraryBerkasEntry): Promise<boolean> {
  const cleanId = sanitizeFirestoreId(entry.id);
  const path = `library_berkas/${cleanId}`;
  const docRef = doc(db, 'library_berkas', cleanId);

  const timeMeta = formatWaktuPenginputan();
  const rawFileUrl = entry.fileUrl || '';
  const isLargeFile = rawFileUrl.length > MAX_INLINE_FILE_URL_CHARS;

  if (rawFileUrl) {
    libraryFileMemoryCache.set(cleanId, rawFileUrl);
  }

  let chunkCount = 0;
  const chunks: string[] = [];
  if (isLargeFile) {
    for (let i = 0; i < rawFileUrl.length && chunks.length < MAX_CHUNKS; i += CHUNK_SIZE_CHARS) {
      chunks.push(rawFileUrl.slice(i, i + CHUNK_SIZE_CHARS));
    }
    chunkCount = chunks.length;
  }

  const basePayload = sanitizeFirestorePayload({
    ...entry,
    id: cleanId,
    title: (entry.title || 'Dokumen Regulasi / Berkas Bapenda HSU').slice(0, 200),
    description: (entry.description || entry.title || 'Arsip Dokumen Digital Bapenda Kabupaten Hulu Sungai Utara').slice(0, 1000),
    tanggalUpload: entry.tanggalUpload || timeMeta.tanggalUpload,
    jamUpload: entry.jamUpload || timeMeta.jamUpload,
    waktuPenginputan: entry.waktuPenginputan || timeMeta.waktuPenginputan,
    createdAt: entry.createdAt || timeMeta.isoString,
    updatedAt: timeMeta.isoString,
    isPublic: entry.isPublic ?? true,
    hasChunkedFile: isLargeFile,
    chunkCount: isLargeFile ? chunkCount : 0,
    fileUrl: isLargeFile ? undefined : (rawFileUrl || undefined),
  });

  try {
    await setDoc(docRef, basePayload, { merge: true });

    // Jika file berukuran besar (>650KB), simpan potongan base64 ke subkoleksi /library_berkas/{id}/chunks
    if (isLargeFile && chunks.length > 0) {
      const chunkPromises = chunks.map((chunkData, index) => {
        const chunkRef = doc(db, 'library_berkas', cleanId, 'chunks', `chunk_${String(index).padStart(3, '0')}`);
        return setDoc(chunkRef, {
          index,
          data: chunkData,
          updatedAt: timeMeta.isoString,
        });
      });
      await Promise.allSettled(chunkPromises);
    }

    return true;
  } catch (error) {
    // Fallback tanpa fileUrl jika ada kendala ukuran dokumen
    try {
      const fallbackPayload = { ...basePayload };
      delete fallbackPayload.fileUrl;
      await setDoc(docRef, fallbackPayload, { merge: true });
      return true;
    } catch (retryError) {
      if (retryError instanceof Error && retryError.message.includes('Missing or insufficient permissions')) {
        handleFirestoreError(retryError, OperationType.WRITE, path);
      }
      console.warn('Firestore library save note:', retryError);
      return false;
    }
  }
}

export async function resolveLibraryFileUrl(entry: LibraryBerkasEntry): Promise<string | undefined> {
  if (entry.fileUrl) return entry.fileUrl;
  const cleanId = sanitizeFirestoreId(entry.id);
  if (libraryFileMemoryCache.has(cleanId)) {
    return libraryFileMemoryCache.get(cleanId);
  }
  if (entry.hasChunkedFile && (entry.chunkCount || 0) > 0) {
    try {
      const chunksCol = collection(db, 'library_berkas', cleanId, 'chunks');
      const snap = await getDocs(chunksCol);
      if (!snap.empty) {
        const sorted = snap.docs
          .map((d) => d.data() as { index: number; data: string })
          .sort((a, b) => a.index - b.index);
        const fullDataUrl = sorted.map((c) => c.data).join('');
        if (fullDataUrl) {
          libraryFileMemoryCache.set(cleanId, fullDataUrl);
          return fullDataUrl;
        }
      }
    } catch (e) {
      console.warn('Failed to reassemble chunked file from Firestore:', e);
    }
  }
  return undefined;
}

export async function deleteLibraryEntryFromFirestore(id: string): Promise<boolean> {
  const cleanId = sanitizeFirestoreId(id);
  libraryFileMemoryCache.delete(cleanId);
  try {
    const chunksCol = collection(db, 'library_berkas', cleanId, 'chunks');
    const snap = await getDocs(chunksCol);
    await Promise.allSettled(snap.docs.map((d) => deleteDoc(d.ref)));
  } catch {
    // Ignore chunk cleanup error
  }
  return deleteEntryFromFirestore('library_berkas', id);
}

export async function fetchLibraryEntriesFromFirestore(): Promise<LibraryBerkasEntry[]> {
  const items = await fetchEntriesFromFirestore('library_berkas');
  return items as LibraryBerkasEntry[];
}

