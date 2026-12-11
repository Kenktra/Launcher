import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  signInWithPopup,
  GoogleAuthProvider,
  onAuthStateChanged,
  User,
} from 'firebase/auth';
import firebaseConfig from '../../../../firebase-applet-config.json';

export const SCOPES = ['https://www.googleapis.com/auth/drive.readonly'];

const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();
const auth = getAuth(app);

const provider = new GoogleAuthProvider();
for (const scope of SCOPES) {
  provider.addScope(scope);
}

// Flag to indicate if we are in the middle of a sign-in flow.
let isSigningIn = false;
// Cache the access token strictly in memory.
let cachedAccessToken: string | null = null;

export const initAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void,
) => {
  return onAuthStateChanged(auth, async (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        if (onAuthSuccess) onAuthSuccess(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        if (onAuthFailure) onAuthFailure();
      }
    } else {
      cachedAccessToken = null;
      if (onAuthFailure) onAuthFailure();
    }
  });
};

export const googleSignIn = async (): Promise<{ user: User; accessToken: string } | null> => {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Failed to get access token from Firebase Auth');
    }

    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } catch (error: unknown) {
    console.error('Sign in error:', error);
    throw error;
  } finally {
    isSigningIn = false;
  }
};

export const getAccessToken = async (): Promise<string | null> => {
  return cachedAccessToken;
};

export const logoutGoogleDrive = async () => {
  await auth.signOut();
  cachedAccessToken = null;
};

export interface DriveFileItem {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
  size?: string;
  webViewLink?: string;
}

export interface DriveIaScanResult {
  folder: DriveFileItem | null;
  files: DriveFileItem[];
}

/**
 * Searches the user's Google Drive for the "IA" folder and lists all skill files inside it.
 */
export async function fetchDriveIaFolderSkills(): Promise<DriveIaScanResult> {
  const accessToken = await getAccessToken();
  if (!accessToken) {
    throw new Error('Jeton OAuth Google Drive indisponible. Veuillez vous connecter.');
  }

  // 1. Find folder named 'IA' (case-insensitive search via name contains 'IA' & folder mimeType)
  const folderQuery = encodeURIComponent(
    "mimeType = 'application/vnd.google-apps.folder' and trashed = false and (name = 'IA' or name = 'ia' or name contains 'IA')",
  );
  const folderRes = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${folderQuery}&fields=files(id,name,mimeType,modifiedTime,webViewLink)&pageSize=10`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    },
  );

  if (!folderRes.ok) {
    throw new Error(`Erreur API Google Drive (${folderRes.status})`);
  }

  const folderData = (await folderRes.json()) as { files?: DriveFileItem[] };
  const exactFolder =
    folderData.files?.find((f) => f.name.trim().toLowerCase() === 'ia') ??
    folderData.files?.[0] ??
    null;

  if (!exactFolder) {
    // Fallback: list recent markdown / skill files across Drive if no folder named IA is found
    const fallbackQuery = encodeURIComponent(
      "trashed = false and (name contains 'SKILL' or name contains 'skill' or name contains '.md')",
    );
    const filesRes = await fetch(
      `https://www.googleapis.com/drive/v3/files?q=${fallbackQuery}&fields=files(id,name,mimeType,modifiedTime,size,webViewLink)&pageSize=25`,
      {
        headers: { Authorization: `Bearer ${accessToken}` },
      },
    );
    const filesData = (await filesRes.json()) as { files?: DriveFileItem[] };
    return {
      folder: null,
      files: filesData.files ?? [],
    };
  }

  // 2. List children inside the 'IA' folder
  const childrenQuery = encodeURIComponent(`'${exactFolder.id}' in parents and trashed = false`);
  const childrenRes = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${childrenQuery}&fields=files(id,name,mimeType,modifiedTime,size,webViewLink)&pageSize=50&orderBy=folder,name`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    },
  );

  if (!childrenRes.ok) {
    throw new Error(`Erreur lors de la lecture du dossier IA (${childrenRes.status})`);
  }

  const childrenData = (await childrenRes.json()) as { files?: DriveFileItem[] };
  return {
    folder: exactFolder,
    files: childrenData.files ?? [],
  };
}

/**
 * Reads text/markdown content of a skill file from Google Drive.
 */
export async function readDriveSkillFileContent(file: DriveFileItem): Promise<string> {
  const accessToken = await getAccessToken();
  if (!accessToken) {
    throw new Error('Non authentifié à Google Drive.');
  }

  const url =
    file.mimeType === 'application/vnd.google-apps.document'
      ? `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}/export?mimeType=text/plain`
      : `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}?alt=media`;

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!res.ok) {
    throw new Error(`Impossible de lire le contenu du fichier (${res.status})`);
  }

  return await res.text();
}
