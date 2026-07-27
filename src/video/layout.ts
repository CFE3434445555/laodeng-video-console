export const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

export function responsiveSize(
  width: number,
  height: number,
  landscapeValue: number,
  portraitValue: number
) {
  return width >= height ? landscapeValue : portraitValue;
}

export function safeArea(width: number, height: number) {
  const portrait = height > width;
  return {
    horizontal: Math.round(width * (portrait ? 0.06 : 0.04)),
    top: Math.round(height * 0.05),
    bottom: Math.round(height * (portrait ? 0.08 : 0.05)),
  };
}
