/**
 * 서버 숫자 칸 읽기 — Hub 가 Prisma Decimal 을 숫자로 바꾸지 못하고 { s, e, d } 객체(decimal.js 내부 모양)로
 * 보내는 경우가 있다(2026-12-09 운영 확인: 비회원 검색의 min_cut·max_cut). 그 모양도 숫자로 읽는다.
 *   d: 7자리 단위 숫자 조각(첫 조각만 7자리보다 짧을 수 있음), e: 가장 큰 자리의 10진 지수, s: 부호
 *   예) { s: 1, e: 2, d: [719, 4113700] } -> 719.41137
 */
export function numberFrom(value: unknown): number | null {
  if (value == null || value === '') return null;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'string') {
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }
  if (typeof value === 'object') {
    const v = value as { s?: unknown; e?: unknown; d?: unknown };
    if (!Array.isArray(v.d) || typeof v.e !== 'number' || v.d.length === 0) return null;
    if (!v.d.every((x) => typeof x === 'number' && Number.isInteger(x) && x >= 0)) return null;
    const digits = String(v.d[0]) + v.d.slice(1).map((x) => String(x).padStart(7, '0')).join('');
    const point = v.e + 1;
    const text =
      point <= 0
        ? `0.${'0'.repeat(-point)}${digits}`
        : point >= digits.length
          ? digits + '0'.repeat(point - digits.length)
          : `${digits.slice(0, point)}.${digits.slice(point)}`;
    const n = Number(text) * (v.s === -1 ? -1 : 1);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}
