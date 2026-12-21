import { File, Paths } from 'expo-file-system';
import type { SessionRestoreGuard } from './session';

const markerName = 'session-restore-blocked';

function hasMarker() {
  // A failed directory read must stop restoration rather than look like an absent marker.
  return Paths.document.list().some(entry => entry.name === markerName);
}

export const sessionRestoreGuard: SessionRestoreGuard = {
  isBlocked: hasMarker,
  block() {
    if (!hasMarker()) new File(Paths.document, markerName).create();
  },
  unblock() {
    if (hasMarker()) new File(Paths.document, markerName).delete();
  },
};
