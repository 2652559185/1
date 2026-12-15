'use strict';

/**
 * 日志用的 URL 打码。
 *
 * 为什么需要：Folia 网页端把登录态拼成 `?cookie=token%3D…%3Buserid%3D…` 放在 query 里，
 * 这些地址又被 `console.log('[OK]', …)` 原样写进 Vercel 日志，等于把账号凭证摊在日志面板里。
 * 键保留（能看出是哪个参数传了凭证），值只留前 4 个字符，够认会话、不够冒用。
 */

/** 出现即打码的查询参数（小写比较）。 */
const SECRET_PARAMS = new Set([
  'cookie',
  'token',
  't1',
  'dfid',
  'userid',
  'user_id',
  'vip_token',
  'vip_type',
  'viptype',
  'accesskey',
  'signature',
  'mid',
]);

const MASK = '***';

/** 值只留前 4 个字符；太短的一律整段盖掉。 */
const maskValue = (value) => (value && value.length > 4 ? `${value.slice(0, 4)}${MASK}` : MASK);

/**
 * `cookie=token%3D…%3Buserid%3D…` 这种打包值：拆开逐对打码，
 * 键（token/userid/dfid）留着，方便看出这次请求带了哪些凭证。
 */
const maskCookie = (value) => {
  let raw = value;
  try {
    raw = decodeURIComponent(value);
  } catch {
    // 不是合法编码就按原样拆，拆不开再整段盖掉。
  }
  const parts = raw.split(';').map((part) => part.trim()).filter(Boolean);
  if (parts.length === 0) return MASK;
  return parts
    .map((part) => {
      const eq = part.indexOf('=');
      return eq < 0 ? `${part}=${MASK}` : `${part.slice(0, eq)}=${maskValue(part.slice(eq + 1))}`;
    })
    .join(';');
};

/**
 * 把 URL 里的凭证参数打码，其余原样保留。
 * 不解析成 URL 对象：这些地址常带未编码的 `%` 或重复键，手工分段更稳。
 */
function redactUrl(url) {
  if (typeof url !== 'string' || url === '') return url;

  const hashAt = url.indexOf('#');
  const withoutHash = hashAt < 0 ? url : url.slice(0, hashAt);
  const hashPart = hashAt < 0 ? '' : url.slice(hashAt);

  const queryAt = withoutHash.indexOf('?');
  if (queryAt < 0) return url;

  const head = withoutHash.slice(0, queryAt);
  const query = withoutHash.slice(queryAt + 1);

  const redacted = query
    .split('&')
    .map((pair) => {
      if (!pair) return pair;
      const eq = pair.indexOf('=');
      if (eq < 0) {
        return SECRET_PARAMS.has(pair.toLowerCase()) ? `${pair}=${MASK}` : pair;
      }
      const key = pair.slice(0, eq);
      const value = pair.slice(eq + 1);
      if (key.toLowerCase() === 'cookie') return `${key}=${maskCookie(value)}`;
      return SECRET_PARAMS.has(key.toLowerCase()) ? `${key}=${maskValue(value)}` : pair;
    })
    .join('&');

  return `${head}?${redacted}${hashPart}`;
}

module.exports = redactUrl;
module.exports.redactUrl = redactUrl;
module.exports.SECRET_PARAMS = SECRET_PARAMS;