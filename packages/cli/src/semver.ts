/** プレリリースを含む版の比較。範囲指定の解釈はしない。 */
export interface Version {
  readonly major: number;
  readonly minor: number;
  readonly patch: number;
  readonly pre: string;
}

const PATTERN = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+.*)?$/;

export function parseVersion(text: string): Version | null {
  const match = PATTERN.exec(text.trim());
  if (match === null) return null;
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    pre: match[4] ?? '',
  };
}

export function compareVersions(a: Version, b: Version): number {
  if (a.major !== b.major) return a.major - b.major;
  if (a.minor !== b.minor) return a.minor - b.minor;
  if (a.patch !== b.patch) return a.patch - b.patch;
  if (a.pre === b.pre) return 0;
  if (a.pre === '') return 1;
  if (b.pre === '') return -1;
  return a.pre < b.pre ? -1 : 1;
}

export function atLeast(text: string, minimum: string): boolean {
  const a = parseVersion(text);
  const b = parseVersion(minimum);
  if (a === null || b === null) return false;
  return compareVersions(a, b) >= 0;
}

export function sameMinor(text: string, other: string): boolean {
  const a = parseVersion(text);
  const b = parseVersion(other);
  return a !== null && b !== null && a.major === b.major && a.minor === b.minor;
}
