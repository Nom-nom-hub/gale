/**
 * Screen image sizing for model requests. Pure helpers, so they can be tested.
 *
 * Gale sends exactly one screen image per request. It is scaled down to at
 * most 1280 pixels wide, so a 4K screen does not turn into a huge request.
 */

export type ShotSize = { width: number; height: number };
export type ShotInfo = { width: number; height: number; kb: number };

export const MAX_SHOT_WIDTH = 1280;

/** Scales (width, height) down so width is at most maxWidth. Small images stay as they are. */
export function fitShotSize(width: number, height: number, maxWidth = MAX_SHOT_WIDTH): ShotSize {
  const w = Math.max(1, Math.round(Number.isFinite(width) ? width : 1));
  const h = Math.max(1, Math.round(Number.isFinite(height) ? height : 1));
  const limit = Math.max(1, Math.round(maxWidth));
  if (w <= limit) return { width: w, height: h };
  const scale = limit / w;
  return { width: limit, height: Math.max(1, Math.round(h * scale)) };
}

/** Size of a screenshot data URL (JPEG or PNG) in whole kilobytes, rounded up. */
export function describeShot(shot: { dataUrl: string; width: number; height: number }): ShotInfo {
  const comma = shot.dataUrl.indexOf(',');
  const body = comma >= 0 ? shot.dataUrl.slice(comma + 1) : shot.dataUrl;
  const padding = body.endsWith('==') ? 2 : body.endsWith('=') ? 1 : 0;
  const bytes = Math.max(0, Math.floor((body.length * 3) / 4) - padding);
  const kb = bytes === 0 ? 0 : Math.max(1, Math.ceil(bytes / 1024));
  return { width: shot.width, height: shot.height, kb };
}
