export interface ExpectedOutputDimensions {
  width: number;
  height: number;
}

export function isExpectedOutputDimensions(value: unknown): value is ExpectedOutputDimensions {
  return (
    typeof value === "object" &&
    value !== null &&
    "width" in value &&
    "height" in value &&
    typeof value.width === "number" &&
    typeof value.height === "number" &&
    Number.isSafeInteger(value.width) &&
    Number.isSafeInteger(value.height) &&
    value.width > 0 &&
    value.height > 0
  );
}

/** Why a requested output scale is unusable whatever the composition's size, or null when it is usable. */
export function outputScaleProblem(scale: unknown, outputResolution: unknown): string | null {
  if (typeof scale !== "number" || !Number.isFinite(scale) || scale <= 0) {
    return `must be a positive number; got ${String(scale)}`;
  }
  if (outputResolution !== undefined) return "is mutually exclusive with outputResolution";
  return null;
}

class OutputDimensionsMismatchError extends Error {
  readonly code = "OUTPUT_DIMENSIONS_MISMATCH";

  constructor() {
    super("Compiled output dimensions do not match the requested render dimensions.");
  }
}

export function requireOutputDimensions(
  expected: ExpectedOutputDimensions | undefined,
  width: number,
  height: number,
): void {
  if (
    expected !== undefined &&
    (!isExpectedOutputDimensions(expected) ||
      expected.width !== width ||
      expected.height !== height)
  ) {
    throw new OutputDimensionsMismatchError();
  }
}
