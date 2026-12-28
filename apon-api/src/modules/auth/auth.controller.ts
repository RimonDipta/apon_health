import type { Request, Response } from 'express';
import { env } from '../../config/env.js';
import { generateCsrfToken } from '../../middleware/csrf.js';
import {
  ACCESS_TOKEN_COOKIE,
  CSRF_TOKEN_COOKIE,
  REFRESH_TOKEN_COOKIE,
  buildAuthCookieOptions,
  buildClearCookieOptions,
  buildCsrfCookieOptions,
} from '../../utils/cookies.js';
import { parseDurationToMs } from '../../utils/jwt.js';
import type { LoginInput } from './auth.schema.js';
import {
  getAuthenticatedProfile,
  loginWithEmail,
  logoutSession,
  refreshAuthSession,
  revokeOwnSessions,
  type RequestContext,
} from './auth.service.js';

function getRequestContext(req: Request): RequestContext {
  return {
    ipAddress: req.ip,
    userAgent: req.header('user-agent'),
    requestId: req.requestId,
  };
}

function setSessionCookies(
  res: Response,
  accessToken: string,
  refreshToken: string,
): string {
  const accessMaxAgeMs = parseDurationToMs(
    env.JWT_ACCESS_EXPIRES_IN,
    15 * 60 * 1000,
  );
  const refreshMaxAgeMs = parseDurationToMs(
    env.JWT_REFRESH_EXPIRES_IN,
    7 * 24 * 60 * 60 * 1000,
  );
  const csrfToken = generateCsrfToken();

  res.cookie(
    ACCESS_TOKEN_COOKIE,
    accessToken,
    buildAuthCookieOptions(accessMaxAgeMs),
  );
  res.cookie(
    REFRESH_TOKEN_COOKIE,
    refreshToken,
    buildAuthCookieOptions(refreshMaxAgeMs),
  );
  res.cookie(
    CSRF_TOKEN_COOKIE,
    csrfToken,
    buildCsrfCookieOptions(refreshMaxAgeMs),
  );

  return csrfToken;
}

function clearSessionCookies(res: Response): void {
  res.clearCookie(ACCESS_TOKEN_COOKIE, buildClearCookieOptions(true));
  res.clearCookie(REFRESH_TOKEN_COOKIE, buildClearCookieOptions(true));
  res.clearCookie(CSRF_TOKEN_COOKIE, buildClearCookieOptions(false));
}

export async function loginController(
  req: Request,
  res: Response,
): Promise<void> {
  const { email, password } = req.body as LoginInput;
  const result = await loginWithEmail(email, password, getRequestContext(req));

  const csrfToken = setSessionCookies(
    res,
    result.accessToken,
    result.refreshToken,
  );

  res.status(200).json({
    success: true,
    data: {
      user: result.user,
      csrfToken,
    },
  });
}

export async function refreshController(
  req: Request,
  res: Response,
): Promise<void> {
  const rawRefreshToken = req.cookies?.[REFRESH_TOKEN_COOKIE] as
    | string
    | undefined;

  try {
    const result = await refreshAuthSession(
      rawRefreshToken,
      getRequestContext(req),
    );
    const csrfToken = setSessionCookies(
      res,
      result.accessToken,
      result.refreshToken,
    );

    res.status(200).json({
      success: true,
      data: {
        user: result.user,
        csrfToken,
      },
    });
  } catch (error) {
    clearSessionCookies(res);
    throw error;
  }
}

export async function logoutController(
  req: Request,
  res: Response,
): Promise<void> {
  const rawRefreshToken = req.cookies?.[REFRESH_TOKEN_COOKIE] as
    | string
    | undefined;

  await logoutSession(rawRefreshToken, req.user, getRequestContext(req));
  clearSessionCookies(res);

  res.status(200).json({
    success: true,
    data: { message: 'Signed out successfully' },
  });
}

export async function revokeSessionsController(
  req: Request,
  res: Response,
): Promise<void> {
  if (!req.user) {
    res.status(401).json({
      success: false,
      error: { code: 'UNAUTHORIZED', message: 'Authentication required' },
    });
    return;
  }

  const revokedCount = await revokeOwnSessions(req.user, getRequestContext(req));
  clearSessionCookies(res);

  res.status(200).json({
    success: true,
    data: { revokedCount },
  });
}

export async function meController(
  req: Request,
  res: Response,
): Promise<void> {
  if (!req.user) {
    res.status(401).json({
      success: false,
      error: { code: 'UNAUTHORIZED', message: 'Authentication required' },
    });
    return;
  }

  const user = await getAuthenticatedProfile(req.user.userId);
  res.status(200).json({
    success: true,
    data: { user },
  });
}

export function csrfController(req: Request, res: Response): void {
  const existing = req.cookies?.[CSRF_TOKEN_COOKIE] as string | undefined;
  const csrfToken = existing || generateCsrfToken();
  const refreshMaxAgeMs = parseDurationToMs(
    env.JWT_REFRESH_EXPIRES_IN,
    7 * 24 * 60 * 60 * 1000,
  );

  if (!existing) {
    res.cookie(
      CSRF_TOKEN_COOKIE,
      csrfToken,
      buildCsrfCookieOptions(refreshMaxAgeMs),
    );
  }

  res.status(200).json({
    success: true,
    data: { csrfToken },
  });
}
