import express from 'express';
const app = express();

const TARGET_BASE = (process.env.TARGET_DOMAIN || "").replace(/\/$/, "");

if (!TARGET_BASE) {
  console.error("ERROR: TARGET_DOMAIN environment variable is not set!");
  process.exit(1);
}

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use('/*', async (req, res) => {
  try {
    const targetUrl = TARGET_BASE + req.originalUrl;

    const headers = new Headers();
    let clientIp = req.headers['x-forwarded-for'] || req.socket.remoteAddress;

    for (const [key, value] of Object.entries(req.headers)) {
      const k = key.toLowerCase();
      if (["host", "connection", "keep-alive", "te", "trailer", "transfer-encoding", "upgrade"].includes(k)) continue;
      headers.set(k, value);
    }

    if (clientIp) headers.set("x-forwarded-for", clientIp);

    const fetchOptions = {
      method: req.method,
      headers: headers,
    };

    if (req.method !== 'GET' && req.method !== 'HEAD') {
      fetchOptions.body = JSON.stringify(req.body);
    }

    const upstream = await fetch(targetUrl, fetchOptions);

    res.status(upstream.status);
    upstream.headers.forEach((value, key) => {
      if (key.toLowerCase() !== 'transfer-encoding') {
        res.setHeader(key, value);
      }
    });

    const responseBody = await upstream.text();
    res.send(responseBody);

  } catch (error) {
    console.error("Proxy error:", error);
    res.status(502).send("Bad Gateway: Relay Failed");
  }
});

const port = process.env.PORT || 3000;
app.listen(port, () => {
  console.log(`Relay server running on port ${port}`);
  console.log(`Forwarding to: ${TARGET_BASE}`);
});