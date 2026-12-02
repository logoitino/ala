/**
 * Native stub for `react-native-svg/css`.
 *
 * `react-native-qrcode-svg` always imports LogoSVG → `react-native-svg/css` → css-tree →
 * source-map → Node's `url`, which Metro cannot bundle into Android/iOS. We never pass
 * `logoSVG` (asset LocalSvg), so a no-op LocalSvg keeps QR generation working without the
 * Node-only CSS pipeline. Web keeps the real package via Metro's default resolution.
 */
import React from 'react';

/**
 * @purpose Satisfy `react-native-qrcode-svg` LogoSVG on native without pulling css-tree.
 * @returns null — Tapua'i QR flyers use raster logos / no logoSVG.
 */
export function LocalSvg() {
  return null;
}

export default { LocalSvg };
