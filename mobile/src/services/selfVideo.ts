import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Directory, File as ExpoFile, Paths } from 'expo-file-system';

const SESSION_VIDEOS_KEY = '@clario/session_videos_v1';

type SessionVideoMap = Record<string, string>;

async function readVideoMap(): Promise<SessionVideoMap> {
  try {
    const raw = await AsyncStorage.getItem(SESSION_VIDEOS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as SessionVideoMap) : {};
  } catch {
    return {};
  }
}

async function writeVideoMap(map: SessionVideoMap): Promise<void> {
  try {
    await AsyncStorage.setItem(SESSION_VIDEOS_KEY, JSON.stringify(map));
  } catch (err) {
    console.warn('Failed to persist session video map:', err);
  }
}

function getVideosDirectory(): Directory {
  return new Directory(Paths.document, 'self-videos');
}

export async function saveSessionVideo(sessionId: string, tempUri: string): Promise<string> {
  if (Platform.OS === 'web') {
    const map = await readVideoMap();
    map[sessionId] = tempUri;
    await writeVideoMap(map);
    return tempUri;
  }

  const dir = getVideosDirectory();
  if (!dir.exists) {
    dir.create({ intermediates: true, idempotent: true });
  }

  const extMatch = tempUri.split('?')[0].match(/\.[a-z0-9]+$/i);
  const ext = extMatch ? extMatch[0].toLowerCase() : '.mp4';
  const destFile = new ExpoFile(dir, `${sessionId}${ext}`);

  const srcFile = new ExpoFile(tempUri);
  if (destFile.exists) {
    destFile.delete();
  }
  // Copy first, then clean up cache file so failed copy never loses the recording.
  srcFile.copy(destFile);
  try {
    if (srcFile.exists && srcFile.uri !== destFile.uri) {
      srcFile.delete();
    }
  } catch {
    // Cache cleanup is best-effort.
  }

  const map = await readVideoMap();
  map[sessionId] = destFile.uri;
  await writeVideoMap(map);
  return destFile.uri;
}

export async function getSessionVideoUri(sessionId: string): Promise<string | null> {
  const map = await readVideoMap();
  const uri = map[sessionId];
  if (!uri) return null;

  if (Platform.OS === 'web') return uri;

  try {
    const file = new ExpoFile(uri);
    if (file.exists) return uri;
  } catch {
    // Fall through to prune stale mapping.
  }

  delete map[sessionId];
  await writeVideoMap(map);
  return null;
}

export async function deleteSessionVideo(sessionId: string): Promise<void> {
  const map = await readVideoMap();
  const uri = map[sessionId];
  delete map[sessionId];
  await writeVideoMap(map);

  if (!uri || Platform.OS === 'web') return;
  try {
    const file = new ExpoFile(uri);
    if (file.exists) {
      file.delete();
    }
  } catch {
    // Ignore already-deleted files.
  }
}

export function deleteTempVideo(uri: string | null): void {
  if (!uri || Platform.OS === 'web') return;
  try {
    const file = new ExpoFile(uri);
    if (file.exists) {
      file.delete();
    }
  } catch {
    // Ignore cache cleanup errors.
  }
}
