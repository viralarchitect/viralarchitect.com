// Both phases use the same centered scan line in their own SVG coordinates.
export const QR_VIEWBOX = 320;
export const QR_SIZE = 200;
export const QR_OFFSET = (QR_VIEWBOX - QR_SIZE) / 2;
const inset = (100 * QR_OFFSET) / QR_VIEWBOX;
export const HERO_VERTICAL_LINE = `M 50 ${inset} L 50 ${100 - inset} Z`;
