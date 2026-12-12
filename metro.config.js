const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

const proxiedHeaders = [
  'accept',
  'authorization',
  'cache-control',
  'content-type',
  'if-none-match',
  'x-api-key',
];

const skippedResponseHeaders = new Set([
  'connection',
  'content-encoding',
  'content-length',
  'keep-alive',
  'transfer-encoding',
]);

const proxyApiRequest = async (req, res, next) => {
  if (!req.url?.startsWith('/api/')) {
    next();
    return;
  }

  try {
    const baseUrl = (process.env.MOBILE_API_URL || 'https://gtlacrosse.com').replace(/\/+$/, '');
    const headers = {};
    for (const name of proxiedHeaders) {
      const value = req.headers[name];
      if (typeof value === 'string') headers[name] = value;
    }

    const upstreamResponse = await fetch(`${baseUrl}${req.url}`, {
      method: req.method,
      headers,
      redirect: 'manual',
    });

    res.statusCode = upstreamResponse.status;
    upstreamResponse.headers.forEach((value, name) => {
      if (!skippedResponseHeaders.has(name.toLowerCase())) {
        res.setHeader(name, value);
      }
    });

    if (req.method === 'HEAD') {
      res.end();
      return;
    }

    res.end(Buffer.from(await upstreamResponse.arrayBuffer()));
  } catch (error) {
    res.statusCode = 502;
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ success: false, error: 'Local API proxy unavailable' }));
  }
};

config.server.unstable_priorityMiddleware = [
  proxyApiRequest,
  ...(config.server.unstable_priorityMiddleware ?? []),
];

module.exports = config;
