/**
 * shared/online/account.js — 平台通用账户客户端（Supabase RPC）
 * 依赖：shared/online/transport.js 提供的 OnlineSDK 与 transport.client
 * 表与 RPC 定义见仓库根目录 accounts-supabase.sql
 */
(function (root) {
  'use strict';

  const SDK = root.OnlineSDK = root.OnlineSDK || {};

  const USERNAME_RE = /^[a-z0-9_.+-]{6,20}$/;
  const PASSWORD_RE = /^[!-~]{6,20}$/;
  const DEFAULT_STORAGE_KEY = 'platform-account';

  function getStorage() {
    try { return root.localStorage || null; } catch (e) { return null; }
  }

  function readJson(key) {
    const ls = getStorage();
    if (!ls) return null;
    try {
      const raw = ls.getItem(key);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch (e) { return null; }
  }

  function writeJson(key, value) {
    const ls = getStorage();
    if (!ls) return;
    try { ls.setItem(key, JSON.stringify(value)); } catch (e) {}
  }

  function removeKey(key) {
    const ls = getStorage();
    if (!ls) return;
    try { ls.removeItem(key); } catch (e) {}
  }

  function normalizeUsername(v) {
    return String(v == null ? '' : v).trim().toLowerCase();
  }

  function createAccountClient(options) {
    const o = options || {};
    const transport = o.transport;
    if (!transport || !transport.client) {
      throw new Error('OnlineSDK.createAccountClient: transport with client is required');
    }
    const client = transport.client;
    const game = o.game || '';
    const storageKey = o.storageKey || DEFAULT_STORAGE_KEY;
    const pendingKey = storageKey + '-pending';
    const logTag = o.logTag || '[account]';
    const isMissingRpc = transport.isMissingRpc || function () { return false; };
    const isNetworkError = transport.isNetworkError || function () { return false; };

    let state = (function () {
      const saved = readJson(storageKey);
      if (saved && typeof saved.username === 'string' && typeof saved.token === 'string' && saved.token) {
        return { username: saved.username, token: saved.token };
      }
      return { username: '', token: '' };
    })();
    let available = true;
    let restorePromise = null;
    const profileCache = {};

    function isMissing(err) {
      try { return !!isMissingRpc(err); } catch (e) { return false; }
    }

    function isNetwork(err) {
      try { return !!isNetworkError(err); } catch (e) { return false; }
    }

    function errText(err, fallback) {
      if (isMissing(err)) return '账户服务尚未启用，请选择游客进入';
      const raw = String((err && (err.message || err.details || err.hint)) || '');
      if (raw && /[\u4e00-\u9fa5]/.test(raw) && /密码|账户|登录|注册|次数|格式|昵称/.test(raw)) {
        return raw;
      }
      return fallback;
    }

    function persist() {
      if (state.token) writeJson(storageKey, { username: state.username, token: state.token });
      else removeKey(storageKey);
    }

    function clearState() {
      state = { username: '', token: '' };
      removeKey(storageKey);
    }

    function setState(username, token) {
      state = { username: username, token: token };
      persist();
    }

    function validateUsername(v) {
      return USERNAME_RE.test(normalizeUsername(v));
    }

    function validatePassword(v) {
      return PASSWORD_RE.test(String(v == null ? '' : v));
    }

    function getUser() {
      return state.token && state.username ? { username: state.username } : null;
    }

    function isLoggedIn() {
      return !!(state.token && state.username);
    }

    function getToken() {
      return state.token || '';
    }

    function getCachedProfile(username) {
      const u = normalizeUsername(username);
      if (!u || !profileCache[u]) return null;
      return { games: profileCache[u].games, wins: profileCache[u].wins };
    }

    function rememberProfile(username, games, wins) {
      const u = normalizeUsername(username);
      if (!u) return;
      profileCache[u] = {
        games: Math.max(0, Number(games) || 0),
        wins: Math.max(0, Number(wins) || 0),
      };
    }

    function readPending() {
      const list = readJson(pendingKey);
      return Array.isArray(list) ? list : [];
    }

    function writePending(list) {
      const arr = (Array.isArray(list) ? list : []).filter(function (x) {
        return x && x.game && x.roundId && (x.result === 'win' || x.result === 'lose');
      }).slice(-20);
      if (arr.length) writeJson(pendingKey, arr);
      else removeKey(pendingKey);
    }

    function queuePending(roundId, result) {
      const list = readPending().filter(function (x) {
        return !(x.game === game && x.roundId === roundId);
      });
      list.push({ game: game, roundId: roundId, result: result });
      writePending(list);
    }

    function flushPending() {
      if (!state.token || !available) return;
      const list = readPending();
      if (!list.length) return;
      const remaining = list.slice();
      remaining.forEach(function (item) {
        if (!item || item.game !== game) return;
        Promise.resolve()
          .then(function () {
            return client.rpc('platform_record_result', {
              p_token: state.token,
              p_game: item.game,
              p_round_id: item.roundId,
              p_result: item.result,
            });
          })
          .then(function (res) {
            if (!res) return;
            if (res.error) {
              if (isMissing(res.error)) available = false;
              return;
            }
            const now = readPending().filter(function (x) {
              return !(x.game === item.game && x.roundId === item.roundId);
            });
            writePending(now);
          })
          .catch(function () {});
      });
    }

    async function login(username, password, opts) {
      const u = normalizeUsername(username);
      const p = String(password == null ? '' : password);
      if (!USERNAME_RE.test(u)) {
        throw new Error('账户名需为 6~20 位英文、数字或 . _ + - 符号');
      }
      if (!PASSWORD_RE.test(p)) {
        throw new Error('密码需为 6~20 位字母、数字或符号（不含空格）');
      }
      const opt = opts || {};
      try {
        const res = await client.rpc('platform_login', {
          p_username: u,
          p_password: p,
          p_auto_register: !!opt.autoRegister,
        });
        if (res.error) throw res.error;
        const data = res.data;
        if (!data || data.exists === false) return { exists: false };
        if (!data.username || !data.token) throw new Error('登录返回异常，请重试');
        available = true;
        setState(data.username, data.token);
        restorePromise = Promise.resolve({ ok: true, username: data.username });
        flushPending();
        return {
          exists: true,
          created: !!data.created,
          username: data.username,
        };
      } catch (err) {
        if (isMissing(err)) available = false;
        throw new Error(errText(err, '登录失败，请稍后重试'));
      }
    }

    function restore() {
      if (restorePromise) return restorePromise;
      restorePromise = (async function () {
        if (!state.token) return { ok: false, username: '' };
        try {
          const res = await client.rpc('platform_session', { p_token: state.token });
          if (res.error) {
            if (isMissing(res.error)) {
              available = false;
              clearState();
              return { ok: false, username: '', unavailable: true };
            }
            if (isNetwork(res.error)) {
              return { ok: true, username: state.username, offline: true };
            }
            throw res.error;
          }
          const data = res.data;
          if (!data || !data.ok || !data.username) {
            clearState();
            return { ok: false, username: '' };
          }
          state.username = data.username;
          persist();
          flushPending();
          return { ok: true, username: data.username };
        } catch (err) {
          if (isNetwork(err)) {
            return { ok: true, username: state.username, offline: true };
          }
          if (isMissing(err)) {
            available = false;
            clearState();
            return { ok: false, username: '', unavailable: true };
          }
          console.warn(logTag, 'restore failed:', (err && err.message) || err);
          return { ok: false, username: '' };
        }
      })();
      return restorePromise;
    }

    function ensureRestored() {
      return restore();
    }

    async function logout() {
      const token = state.token;
      clearState();
      restorePromise = Promise.resolve({ ok: false, username: '' });
      if (!token || !available) return;
      try {
        await client.rpc('platform_logout', { p_token: token });
      } catch (e) {}
    }

    async function fetchProfiles(usernames) {
      const names = [];
      const seen = {};
      (Array.isArray(usernames) ? usernames : []).forEach(function (x) {
        const u = normalizeUsername(x);
        if (!u || seen[u] || !USERNAME_RE.test(u)) return;
        seen[u] = true;
        names.push(u);
      });
      if (!names.length || !available) return {};
      try {
        const res = await client.rpc('platform_profiles', {
          p_game: game,
          p_usernames: names.slice(0, 50),
        });
        if (res.error) {
          if (isMissing(res.error)) available = false;
          else console.warn(logTag, 'profiles failed:', (res.error && res.error.message) || res.error);
          return {};
        }
        const out = {};
        (Array.isArray(res.data) ? res.data : []).forEach(function (row) {
          if (!row || !row.username) return;
          const u = normalizeUsername(row.username);
          rememberProfile(u, row.games, row.wins);
          out[u] = { games: profileCache[u].games, wins: profileCache[u].wins };
        });
        return out;
      } catch (err) {
        if (isMissing(err)) available = false;
        else console.warn(logTag, 'profiles error:', (err && err.message) || err);
        return {};
      }
    }

    async function recordResult(roundId, result) {
      if (!state.token) return { ok: false };
      const rid = String(roundId == null ? '' : roundId).trim().slice(0, 120);
      const res = result === 'win' ? 'win' : 'lose';
      if (!rid) return { ok: false };
      try {
        const r = await client.rpc('platform_record_result', {
          p_token: state.token,
          p_game: game,
          p_round_id: rid,
          p_result: res,
        });
        if (r.error) {
          if (isMissing(r.error)) {
            available = false;
            return { ok: false };
          }
          const msg = String((r.error && r.error.message) || '');
          if (!/登录已失效/.test(msg)) queuePending(rid, res);
          return { ok: false, queued: !/登录已失效/.test(msg) };
        }
        const data = r.data || {};
        let stats = null;
        if (data.stats && data.username) {
          rememberProfile(data.username, data.stats.games, data.stats.wins);
          stats = { games: profileCache[normalizeUsername(data.username)].games, wins: profileCache[normalizeUsername(data.username)].wins };
        }
        return { ok: true, recorded: !!data.recorded, stats: stats };
      } catch (err) {
        if (!isMissing(err)) queuePending(rid, res);
        else available = false;
        return { ok: false, queued: true };
      }
    }

    return {
      game: game,
      validateUsername: validateUsername,
      validatePassword: validatePassword,
      normalizeUsername: normalizeUsername,
      getUser: getUser,
      isLoggedIn: isLoggedIn,
      getToken: getToken,
      getCachedProfile: getCachedProfile,
      login: login,
      restore: restore,
      ensureRestored: ensureRestored,
      logout: logout,
      fetchProfiles: fetchProfiles,
      recordResult: recordResult,
    };
  }

  SDK.createAccountClient = createAccountClient;
})(window);
