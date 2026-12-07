import zlib from 'node:zlib';

const COMPRESSIBLE_RE = /^text\/|application\/(?:json|javascript|xml|x-javascript)|image\/svg\+xml|\+(?:json|xml)/i;
const MIN_BYTES = 1024;

function pickEncoding(req) {
  if (req.method === 'HEAD') return null;
  const accept = req.headers['accept-encoding'];
  if (typeof accept !== 'string') return null;
  if (/\bbr\b/i.test(accept)) return 'br';
  if (/\bgzip\b/i.test(accept)) return 'gzip';
  return null;
}

function isCompressible(res) {
  if (res.statusCode < 200 || res.statusCode === 204 || res.statusCode === 304) return false;
  if (res.getHeader('Content-Encoding')) return false;
  const cacheControl = String(res.getHeader('Cache-Control') || '');
  if (/\bno-transform\b/i.test(cacheControl)) return false;
  const contentType = String(res.getHeader('Content-Type') || '');
  if (!COMPRESSIBLE_RE.test(contentType)) return false;
  const len = Number(res.getHeader('Content-Length'));
  if (Number.isFinite(len) && len < MIN_BYTES) return false;
  return true;
}

export default function compress() {
  return function compressMiddleware(req, res, next) {
    const encoding = pickEncoding(req);
    if (!encoding) return next();

    res.vary('Accept-Encoding');

    const origWrite = res.write;
    const origEnd = res.end;
    const origWriteHead = res.writeHead;

    let stream = null;
    let decided = false;

    function initCompression(chunk) {
      if (decided) return;
      decided = true;

      // For single-buffer res.end() without Content-Length header, check actual chunk size
      if (!res.getHeader('Content-Length') && chunk !== undefined && chunk !== null) {
        const byteLen = Buffer.isBuffer(chunk) ? chunk.length : Buffer.byteLength(String(chunk));
        if (byteLen < MIN_BYTES && !res.headersSent) {
          return;
        }
      }

      if (!isCompressible(res)) return;

      res.setHeader('Content-Encoding', encoding);
      res.removeHeader('Content-Length');

      stream = encoding === 'br'
        ? zlib.createBrotliCompress({ params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 } })
        : zlib.createGzip({ level: 6 });

      stream.on('data', (compressedChunk) => {
        if (!origWrite.call(res, compressedChunk)) {
          stream.pause();
        }
      });
      res.on('drain', () => {
        if (stream) stream.resume();
      });
      stream.on('end', () => {
        origEnd.call(res);
      });
      stream.on('error', () => {
        stream = null;
        if (!res.writableEnded) origEnd.call(res);
      });
      res.on('close', () => {
        if (stream) stream.destroy();
      });
    }

    res.writeHead = function writeHead(statusCode, statusMessage, headers) {
      res.statusCode = statusCode;
      if (typeof statusMessage === 'object' && statusMessage !== null) {
        headers = statusMessage;
        statusMessage = undefined;
      }
      if (headers) {
        for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
      }
      initCompression();
      return statusMessage !== undefined
        ? origWriteHead.call(this, statusCode, statusMessage)
        : origWriteHead.call(this, statusCode);
    };

    res.write = function write(chunk, enc, cb) {
      if (typeof enc === 'function') {
        cb = enc;
        enc = undefined;
      }
      initCompression();
      if (stream) return stream.write(chunk, enc, cb);
      return origWrite.call(this, chunk, enc, cb);
    };

    res.end = function end(chunk, enc, cb) {
      if (typeof chunk === 'function') {
        cb = chunk;
        chunk = undefined;
        enc = undefined;
      } else if (typeof enc === 'function') {
        cb = enc;
        enc = undefined;
      }
      initCompression(chunk !== undefined && !stream ? chunk : undefined);
      if (stream) {
        if (cb) res.once('finish', cb);
        if (chunk !== undefined) stream.write(chunk, enc);
        stream.end();
        return this;
      }
      return origEnd.call(this, chunk, enc, cb);
    };

    next();
  };
}
