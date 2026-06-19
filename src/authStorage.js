import * as SecureStore from "expo-secure-store";

export const SECURE_SESSION_KEY = "farmaciaVida:secureSession:v1";

async function isSecureStoreAvailable() {
  try {
    return await SecureStore.isAvailableAsync();
  } catch (_error) {
    return false;
  }
}

export async function readSecureSession() {
  if (!(await isSecureStoreAvailable())) {
    return null;
  }
  const rawSession = await SecureStore.getItemAsync(SECURE_SESSION_KEY);
  return rawSession ? JSON.parse(rawSession) : null;
}

export async function writeSecureSession(session) {
  if (!(await isSecureStoreAvailable())) {
    return;
  }
  await SecureStore.setItemAsync(SECURE_SESSION_KEY, JSON.stringify(session));
}

export async function clearSecureSession() {
  if (!(await isSecureStoreAvailable())) {
    return;
  }
  await SecureStore.deleteItemAsync(SECURE_SESSION_KEY);
}
