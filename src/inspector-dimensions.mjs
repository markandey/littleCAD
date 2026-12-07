export const minDimensionMm = 0.001;
export const maxDimensionMm = 10000;

export function validDimension(mm) {
  return Number.isFinite(mm) && mm >= minDimensionMm && mm <= maxDimensionMm;
}

export function dimensionScale(size, axis, target, lockRatio) {
  const current = size[axis];
  if (!validDimension(target) || !Number.isFinite(current) || current <= 0) return null;
  const ratio = target / current;
  if (!Number.isFinite(ratio)) return null;
  if (lockRatio && ['x', 'y', 'z'].some(key => key !== axis && !validDimension(size[key] * ratio))) return null;
  return ratio;
}
