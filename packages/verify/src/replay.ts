import { randomBytes } from 'node:crypto';

/**
 * 書き込みの送り直し用。reactive-state は操作ごとに operationId を持ち、同じ id で中身が違うと
 * OPERATION_REUSED で断る。送り直しは新しい id にして、断られた理由が権限や上限になるようにする。
 */
export function freshOperation(body: string): string {
  return body.replace(/"operationId":"[0-9a-f]+"/g, () => `"operationId":"${randomBytes(16).toString('hex')}"`);
}
