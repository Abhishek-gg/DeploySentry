import express from 'express';

const app = express();
app.use(express.json());

app.get('/api/health', (_req, res) => {
  res.status(200).json({ status: 'ok', message: 'API is running' });
});

app.use((_req, res) => {
  res.status(404).json({ error: 'Not Found' });
});

app.use((error, _req, res, _next) => {
  console.error('Unhandled request error:', error);
  res.status(error.status ?? 500).json({
    error: error.status && error.status < 500 ? error.message : 'Internal Server Error'
  });
});

export default app;
