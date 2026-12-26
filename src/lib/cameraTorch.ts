interface TorchCapabilities extends MediaTrackCapabilities {
  torch?: boolean;
}

interface TorchConstraintSet extends MediaTrackConstraintSet {
  torch?: boolean;
}

/**
 * Checks whether the active video track advertises flashlight/torch support.
 */
export function supportsTorch(stream: MediaStream | null): boolean {
  const track = stream?.getVideoTracks()[0];
  if (!track || typeof track.getCapabilities !== 'function') return false;
  try {
    const caps = track.getCapabilities() as TorchCapabilities;
    return caps.torch === true;
  } catch {
    return false;
  }
}

/**
 * Safely toggles torch on the active video track. Returns true if applied.
 */
export async function setTorchEnabled(
  stream: MediaStream | null,
  enabled: boolean,
): Promise<boolean> {
  const track = stream?.getVideoTracks()[0];
  if (!track || typeof track.applyConstraints !== 'function') return false;
  try {
    const constraint: TorchConstraintSet = { torch: enabled };
    await track.applyConstraints({ advanced: [constraint] });
    return true;
  } catch {
    return false;
  }
}
