import type { Request, Response } from 'express';
import app from '../server.js';

export default function handler(req: Request, res: Response) {
  const forwardedPath = req.query.path;
  if (typeof forwardedPath === 'string' && forwardedPath) {
    const url = new URL(req.url || '/api/index', 'https://vercel.internal');
    url.searchParams.delete('path');
    req.url = `/api/${forwardedPath}${url.search}`;
  }
  app(req, res);
}
