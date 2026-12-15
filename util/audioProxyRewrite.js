/**
 * @fileoverview 酷狗播放地址 → 本站音频反代地址改写中间件
 *
 * 为什么需要：酷狗返回的音频地址是 `http://fs.<节点>.kugou.com/...` 明文地址。
 * HTTPS 页面会把这类子资源自动升级到 HTTPS，而该 CDN 的 443 证书与域名不匹配，
 * 播放会卡在 TLS 握手阶段。这里统一改写成自己域名下的音频反代路径，
 * 由反代以合法证书提供音频字节。
 *
 * 抽成独立文件而不是内联在 server.js，是为了减少与上游 KuGouMusicApi
 * 合并时在核心文件上的冲突面；server.js 里只保留一行挂载。
 *
 * 目标前缀可用环境变量 KUGOU_AUDIO_PROXY_BASE 覆盖。
 */

const DEFAULT_PROXY_BASE = 'https://www.265255.xyz/api/kg-audio';

// 只匹配 fs.<节点>.kugou.com 播放节点；sharefs 等原生支持 HTTPS 的节点不匹配。
const FS_HOST_PATTERN = /https?:\/\/(fs\.[a-z0-9.-]+\.kugou\.com)\//gi;

/**
 * 创建地址改写中间件。
 * @param {{ base?: string }} [options]
 * @returns {import('express').RequestHandler}
 */
function createAudioProxyRewrite(options = {}) {
  const base = (
    options.base ||
    process.env.KUGOU_AUDIO_PROXY_BASE ||
    DEFAULT_PROXY_BASE
  ).replace(/\/+$/, '');

  const rewriteAudioUrl = (text) =>
    text.replace(FS_HOST_PATTERN, `${base}/$1/`);

  const rewriteValue = (value) => {
    if (typeof value === 'string') return rewriteAudioUrl(value);
    if (Array.isArray(value)) return value.map(rewriteValue);
    if (value && typeof value === 'object' && !Buffer.isBuffer(value)) {
      for (const key of Object.keys(value)) {
        value[key] = rewriteValue(value[key]);
      }
    }
    return value;
  };

  return function audioProxyRewrite(req, res, next) {
    const send = res.send.bind(res);
    res.send = (body) => {
      if (typeof body === 'string') return send(rewriteAudioUrl(body));
      if (body && typeof body === 'object' && !Buffer.isBuffer(body)) {
        return send(rewriteValue(body));
      }
      return send(body);
    };
    next();
  };
}

module.exports = { createAudioProxyRewrite };
