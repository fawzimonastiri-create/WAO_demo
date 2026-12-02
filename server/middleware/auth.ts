/**
 * Backend Authentication & Authorization Middleware
 * Action 09 / SYNC-OP01: Security Hardening & API Route Protection
 * 
 * Protects routes against unauthorized use of the privileged SUPABASE_SERVICE_ROLE_KEY.
 * Verifies either:
 * 1. Supabase Auth JWT cryptographically via authClient.auth.getUser(token)
 *    and enforces app_metadata.role IN ('admin', 'icc_admin').
 * 2. Explicitly configured server-side Administrative Secret Key (ICC_ADMIN_KEY or ADMIN_API_KEY).
 */

import crypto from 'crypto';
import { Request, Response, NextFunction } from 'express';
import { supabaseManager } from '../supabaseClient';

export interface AuthenticatedUser {
  id: string;
  email?: string;
  role: string;
  authMethod: 'supabase_jwt' | 'admin_api_key';
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
      isAdmin?: boolean;
    }
  }
}

function timingSafeEqualString(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Core validation routine for administration credentials
 */
export async function authenticateAdmin(req: Request): Promise<{
  authenticated: boolean;
  authorized: boolean;
  user?: AuthenticatedUser;
  error?: string;
  statusCode?: number;
}> {
  const authHeader = req.headers['authorization'];
  const adminKeyHeader = req.headers['x-admin-key'] as string | undefined;

  const serverAdminKey = (process.env.ICC_ADMIN_KEY || process.env.ADMIN_API_KEY || '').trim();

  // 1. Check for Administrative API Key in x-admin-key header (only if explicitly configured on server)
  if (adminKeyHeader) {
    const providedKey = String(adminKeyHeader).trim();
    const isValidKey = Boolean(
      serverAdminKey && providedKey && timingSafeEqualString(providedKey, serverAdminKey)
    );

    if (isValidKey) {
      return {
        authenticated: true,
        authorized: true,
        user: {
          id: 'admin-key-holder',
          role: 'admin',
          authMethod: 'admin_api_key',
        },
      };
    }

    return {
      authenticated: false,
      authorized: false,
      statusCode: 401,
      error: serverAdminKey
        ? 'Clé d\'administration invalide ou non autorisée.'
        : 'Aucune clé d\'administration serveur configurée. Authentification par jeton JWT Supabase requise.',
    };
  }

  // 2. Check for Authorization header (Bearer token)
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.substring(7).trim();
    if (!token) {
      return {
        authenticated: false,
        authorized: false,
        statusCode: 401,
        error: 'Jeton d\'authentification manquant.',
      };
    }

    // Check if Bearer token matches an explicitly configured administrative secret key
    const isDirectAdminKey = Boolean(
      serverAdminKey && timingSafeEqualString(token, serverAdminKey)
    );

    if (isDirectAdminKey) {
      return {
        authenticated: true,
        authorized: true,
        user: {
          id: 'admin-key-holder',
          role: 'admin',
          authMethod: 'admin_api_key',
        },
      };
    }

    // Otherwise, cryptographically verify as Supabase Auth JWT via dedicated Auth client
    const authClient = supabaseManager.getAuthClient();
    if (!authClient) {
      return {
        authenticated: false,
        authorized: false,
        statusCode: 503,
        error: 'Service Supabase Auth non initialisé pour la vérification du jeton.',
      };
    }

    try {
      // Cryptographic verification against Supabase Auth service
      const { data, error } = await authClient.auth.getUser(token);

      if (error || !data.user) {
        return {
          authenticated: false,
          authorized: false,
          statusCode: 401,
          error: `Jeton d'authentification invalide ou expiré (${error?.message || 'Utilisateur introuvable'}).`,
        };
      }

      const user = data.user;
      // Inviolable check: inspect app_metadata.role (never trust user_metadata which is client-modifiable)
      const appRole = (user.app_metadata && user.app_metadata.role) || '';
      const isAdmin = appRole === 'admin' || appRole === 'icc_admin';

      if (!isAdmin) {
        return {
          authenticated: true,
          authorized: false,
          statusCode: 403,
          user: {
            id: user.id,
            email: user.email,
            role: String(appRole || 'authenticated'),
            authMethod: 'supabase_jwt',
          },
          error: 'Accès refusé : privilèges administrateur requis dans app_metadata.role.',
        };
      }

      return {
        authenticated: true,
        authorized: true,
        user: {
          id: user.id,
          email: user.email,
          role: appRole,
          authMethod: 'supabase_jwt',
        },
      };
    } catch (jwtErr: any) {
      return {
        authenticated: false,
        authorized: false,
        statusCode: 401,
        error: `Échec de vérification cryptographique du jeton : ${jwtErr.message}`,
      };
    }
  }

  // 3. No credentials provided
  return {
    authenticated: false,
    authorized: false,
    statusCode: 401,
    error: 'Authentification administrateur requise. Fournissez un jeton Bearer JWT Supabase valide.',
  };
}

/**
 * Strict Middleware: Blocks any request that is not authenticated as administrator.
 * Produces HTTP 401 (unauthenticated) or HTTP 403 (authenticated non-admin).
 */
export async function requireAdminAuth(req: Request, res: Response, next: NextFunction) {
  const result = await authenticateAdmin(req);

  if (!result.authorized) {
    const status = result.statusCode || (result.authenticated ? 403 : 401);
    return res.status(status).json({
      error: status === 403 ? 'FORBIDDEN' : 'UNAUTHORIZED',
      message: result.error || 'Accès non autorisé',
    });
  }

  req.user = result.user;
  req.isAdmin = true;
  next();
}

/**
 * Optional Admin Middleware: Detects admin credentials without blocking.
 * Used for public read endpoints to determine if non-validated records can be seen.
 */
export async function optionalAdminAuth(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers['authorization'];
  const adminKeyHeader = req.headers['x-admin-key'];

  if (authHeader || adminKeyHeader) {
    const result = await authenticateAdmin(req);
    if (result.authorized) {
      req.user = result.user;
      req.isAdmin = true;
    } else {
      req.isAdmin = false;
    }
  } else {
    req.isAdmin = false;
  }

  next();
}

/**
 * Strict Financial Admin Middleware:
 * Specifically rejects shared administrative keys (x-admin-key) and enforces a nominative
 * cryptographic Supabase Auth JWT with admin role.
 * Essential for financial ledger operations to guarantee verifiable audit accountability.
 */
export async function requireNominativeAdminAuth(req: Request, res: Response, next: NextFunction) {
  // Categorical rejection of shared x-admin-key headers on nominative endpoints
  if (req.headers['x-admin-key'] && !req.headers['authorization']) {
    return res.status(403).json({
      error: 'SHARED_KEY_AUTH_NOT_ALLOWED',
      message: 'Les opérations financières exigent une authentification par jeton JWT Supabase nominatif. L\'utilisation d\'une clé partagée (x-admin-key) est strictement interdite.',
    });
  }

  const result = await authenticateAdmin(req);

  if (!result.authorized || !result.user) {
    const status = result.statusCode || (result.authenticated ? 403 : 401);
    return res.status(status).json({
      error: status === 403 ? 'FORBIDDEN' : 'UNAUTHORIZED',
      message: result.error || 'Accès non autorisé',
    });
  }

  // Strict check: reject shared institutional keys
  if (result.user.authMethod !== 'supabase_jwt' || result.user.id === 'admin-key-holder') {
    return res.status(403).json({
      error: 'SHARED_KEY_AUTH_NOT_ALLOWED',
      message: 'Les opérations financières exigent une authentification par jeton JWT Supabase nominatif. L\'utilisation d\'une clé partagée (x-admin-key) est strictement interdite.',
    });
  }

  req.user = result.user;
  req.isAdmin = true;
  next();
}
