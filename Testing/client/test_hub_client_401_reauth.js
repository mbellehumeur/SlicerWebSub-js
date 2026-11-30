/**
 * Offline: publish/request retry after 401 invalidates the stale Bearer JWT
 * and re-authenticates (mock login), instead of reusing oidcSession+token.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { HubClient } from '../../packages/client/dist/hub-client.js';

function jsonResponse(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function makeClient() {
  return new HubClient(
    { hub_endpoint: 'http://127.0.0.1:2018/api/hub' },
    {
      subscriberName: 'DEMO-ABC',
      productName: 'DEMO',
      topic: 'USER-1',
      userName: 'USER-1',
      events: ['*'],
    },
    { autoReconnect: false }
  );
}

describe('HubClient 401 reauth', () => {
  it('publish retries once after 401 with a fresh mock token', async () => {
    const client = makeClient();
    // Simulate a stored session that would short-circuit authenticate() without invalidate.
    client.setToken('stale-token');
    client._hub.oidcSession = true;

    const calls = [];
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async (url, init) => {
      const u = String(url);
      const auth =
        (init?.headers && init.headers.Authorization) ||
        (init?.headers && init.headers.get && init.headers.get('Authorization')) ||
        '';
      calls.push({ url: u, auth: String(auth) });
      if (u.includes('/api/hub/auth/config')) {
        return jsonResponse(200, {
          mode: 'mock',
          login_url: 'http://127.0.0.1:2018/oauth/login',
        });
      }
      if (u.includes('/oauth/login')) {
        return jsonResponse(200, {
          access_token: 'fresh-token',
          id_token: 'id',
          user_name: 'USER-1',
          topic: 'USER-1',
          expires_in: 3600,
        });
      }
      if (u.includes('/api/hub')) {
        if (String(auth).includes('stale-token')) {
          return jsonResponse(401, {
            error: 'invalid_token',
            error_description: 'Token expired',
          });
        }
        if (String(auth).includes('fresh-token')) {
          return new Response(null, { status: 202 });
        }
      }
      return jsonResponse(500, { error: 'unexpected', url: u });
    };

    try {
      const res = await client.publish({
        event: { 'hub.event': 'ImagingStudy-close', 'hub.topic': 'USER-1' },
      });
      assert.ok(res);
      assert.equal(res.status, 202);
      assert.equal(client.getConnectionState().token, 'fresh-token');
      const hubPosts = calls.filter(
        (c) => c.url.includes('/api/hub') && !c.url.includes('auth/config')
      );
      assert.equal(hubPosts.length, 2);
      assert.match(hubPosts[0].auth, /stale-token/);
      assert.match(hubPosts[1].auth, /fresh-token/);
    } finally {
      globalThis.fetch = originalFetch;
      void client.close({ hubUnsubscribe: false });
    }
  });

  it('request retries once after 401 with a fresh mock token', async () => {
    const client = makeClient();
    client.setToken('stale-token');
    client._hub.oidcSession = true;

    const originalFetch = globalThis.fetch;
    globalThis.fetch = async (url, init) => {
      const u = String(url);
      const auth = (init?.headers && init.headers.Authorization) || '';
      if (u.includes('/api/hub/auth/config')) {
        return jsonResponse(200, {
          mode: 'mock',
          login_url: 'http://127.0.0.1:2018/oauth/login',
        });
      }
      if (u.includes('/oauth/login')) {
        return jsonResponse(200, {
          access_token: 'fresh-token',
          id_token: 'id',
          user_name: 'USER-1',
          topic: 'USER-1',
        });
      }
      if (u.includes('/api/hub')) {
        if (String(auth).includes('stale-token')) {
          return jsonResponse(401, {
            error: 'invalid_token',
            error_description: 'Token expired',
          });
        }
        if (String(auth).includes('fresh-token')) {
          return jsonResponse(200, { ok: true });
        }
      }
      return jsonResponse(500, { error: 'unexpected' });
    };

    try {
      const result = await client.request({
        'subscriber.name': 'DEMO-ABC',
        event: { 'hub.event': 'status-request', 'hub.topic': 'USER-1' },
      });
      assert.equal(result.status, 200);
      assert.equal(result.ok, true);
      assert.equal(client.getConnectionState().token, 'fresh-token');
    } finally {
      globalThis.fetch = originalFetch;
      void client.close({ hubUnsubscribe: false });
    }
  });

  it('authenticate short-circuit is bypassed after invalidate', async () => {
    const client = makeClient();
    client.setToken('stale');
    client._hub.oidcSession = true;

    const short = await client.authenticate();
    assert.equal(short.tokensReady, true);
    assert.equal(client.getConnectionState().token, 'stale');

    client._invalidateSessionTokens();
    assert.equal(client.getConnectionState().token, '');
    assert.equal(client._hub.oidcSession, false);

    const originalFetch = globalThis.fetch;
    globalThis.fetch = async (url) => {
      const u = String(url);
      if (u.includes('auth/config')) {
        return jsonResponse(200, {
          mode: 'mock',
          login_url: 'http://127.0.0.1:2018/oauth/login',
        });
      }
      if (u.includes('/oauth/login')) {
        return jsonResponse(200, {
          access_token: 'new',
          id_token: '',
          user_name: 'USER-1',
          topic: 'USER-1',
        });
      }
      return jsonResponse(404, {});
    };
    try {
      const result = await client.authenticate();
      assert.equal(result.tokensReady, true);
      assert.equal(client.getConnectionState().token, 'new');
    } finally {
      globalThis.fetch = originalFetch;
      void client.close({ hubUnsubscribe: false });
    }
  });
});
