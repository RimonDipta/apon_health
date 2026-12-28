import type { CookieOptions } from 'express';
import { env } from '../config/env.js';

export const ACCESS_TOKEN_COOKIE = 'apon_access_token';
export const REFRESH_TOKEN_COOKIE = 'apon_refresh_token';
export const CSRF_TOKEN_COOKIE = 'apon_csrf_token';

function resolveSameSite(): 'lax' | 'strict' | 'none' {
  if (env.COOKIE_SAMESITE) return env.COOKIE_SAMESITE;
  return env.NODE_ENV === 'production' ? 'strict' : 'lax';
}

export function buildAuthCookieOptions(maxAgeMs: number): CookieOptions {
  const isProduction = env.NODE_ENV === 'production';
  const sameSite = resolveSameSite();
  return {
    httpOnly: true,
    secure: isProduction || env.COOKIE_SECURE || sameSite === 'none',
    sameSite,
    path: '/',
    maxAge: maxAgeMs,
    ...(env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {}),
  };
}

export function buildCsrfCookieOptions(maxAgeMs: number): CookieOptions {
  const isProduction = env.NODE_ENV === 'production';
  const sameSite = resolveSameSite();
  return {
    httpOnly: false,
    secure: isProduction || env.COOKIE_SECURE || sameSite === 'none',
    sameSite,
    path: '/',
    maxAge: maxAgeMs,
    ...(env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {}),
  };
}

export function buildClearCookieOptions(httpOnly = true): CookieOptions {
  const isProduction = env.NODE_ENV === 'production';
  const sameSite = resolveSameSite();
  return {
    httpOnly,
    secure: isProduction || env.COOKIE_SECURE || sameSite === 'none',
    sameSite,
    path: '/',
    ...(env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {}),
  };
}
