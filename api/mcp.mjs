import {
  createMcpHandler,
  hostHeaderValidationResponse,
  localhostAllowedHostnames,
} from '@modelcontextprotocol/server';
import { createMcpServer } from '../mcp/server.mjs';

const allowedHostnames = [...new Set([
  ...localhostAllowedHostnames(),
  'juegos-woad.vercel.app',
  process.env.VERCEL_URL,
  process.env.VERCEL_PROJECT_PRODUCTION_URL,
  ...(process.env.MCP_ALLOWED_HOSTS || '').split(','),
].map(host => host?.trim().toLowerCase()).filter(Boolean))];

const handler = createMcpHandler(createMcpServer, {
  legacy: 'stateless',
  responseMode: 'json',
  maxSubscriptions: 0,
});

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type, Last-Event-ID, Mcp-Protocol-Version, Mcp-Session-Id',
  'Access-Control-Expose-Headers': 'Mcp-Protocol-Version, Mcp-Session-Id',
  'Access-Control-Max-Age': '86400',
};

export default {
  async fetch(request) {
    const rejected = hostHeaderValidationResponse(request, allowedHostnames);
    if (rejected) return rejected;

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    const response = await handler.fetch(request);
    const headers = new Headers(response.headers);
    for (const [name, value] of Object.entries(corsHeaders)) headers.set(name, value);

    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  },
};
