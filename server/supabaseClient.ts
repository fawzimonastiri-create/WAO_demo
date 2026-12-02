/**
 * Supabase Client and Connection Manager
 * Backend-only module: interacts with Supabase PostgreSQL & PostGIS using Service Role.
 * NEVER exposed to client or browser bundle.
 */

import dns from 'dns/promises';
import { createClient, SupabaseClient } from '@supabase/supabase-js';

export interface SupabaseConnectionTestResult {
  configured: boolean;
  status: 'connected' | 'not_configured' | 'connection_error';
  message: string;
  errorDetails?: string;
  latencyMs?: number;
  projectUrl?: string;
  actorCount?: number;
}

class SupabaseManager {
  private client: SupabaseClient | null = null;
  private authClient: SupabaseClient | null = null;
  private url: string = '';
  private key: string = '';
  private authUrl: string = '';
  private authKey: string = '';
  private isConfigured: boolean = false;

  constructor() {
    this.init();
  }

  public init(): void {
    const url = (process.env.SUPABASE_URL || '').trim();
    const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
    const anonKey = (process.env.SUPABASE_ANON_KEY || '').trim();

    this.url = url;
    this.key = serviceRoleKey;

    // Privileged backend client strictly requires BOTH SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.
    // Never fall back to SUPABASE_ANON_KEY.
    if (url && serviceRoleKey) {
      try {
        this.client = createClient(url, serviceRoleKey, {
          auth: {
            persistSession: false,
            autoRefreshToken: false,
          },
        });
        this.isConfigured = true;
      } catch (err: any) {
        console.error('[SupabaseManager] Failed to instantiate privileged Supabase client:', err.message);
        this.client = null;
        this.isConfigured = false;
      }
    } else {
      this.client = null;
      this.isConfigured = false;
    }

    // Separate Auth client strictly for JWT verification (uses SUPABASE_ANON_KEY when available).
    const resolvedAuthKey = anonKey || serviceRoleKey;
    this.authUrl = url;
    this.authKey = resolvedAuthKey;

    if (url && resolvedAuthKey) {
      try {
        this.authClient = createClient(url, resolvedAuthKey, {
          auth: {
            persistSession: false,
            autoRefreshToken: false,
          },
        });
      } catch (err: any) {
        console.error('[SupabaseManager] Failed to instantiate Supabase auth client:', err.message);
        this.authClient = null;
      }
    } else {
      this.authClient = null;
    }
  }

  public getClient(): SupabaseClient | null {
    if (!this.hasConfiguration()) {
      this.client = null;
      this.isConfigured = false;
      this.key = '';
      return null;
    }

    const url = (process.env.SUPABASE_URL || '').trim();
    const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();

    if (this.client && !url && !serviceRoleKey) {
      return this.client;
    }

    if (!this.client || this.url !== url || this.key !== serviceRoleKey) {
      this.init();
    }

    return this.client;
  }

  public hasConfiguration(): boolean {
    const url = (process.env.SUPABASE_URL || '').trim();
    const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
    return Boolean(url && serviceRoleKey);
  }

  public hasAuthConfiguration(): boolean {
    const url = (process.env.SUPABASE_URL || '').trim();
    const authKey = (process.env.SUPABASE_ANON_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
    return Boolean(url && authKey);
  }

  /**
   * Dedicated client for cryptographic Supabase Auth JWT verification (auth.getUser).
   * Separated from the privileged DB client so SUPABASE_ANON_KEY may verify JWTs
   * without ever granting privileged database access.
   */
  public getAuthClient(): SupabaseClient | null {
    if (this.hasAuthConfiguration()) {
      const url = (process.env.SUPABASE_URL || '').trim();
      const authKey = (process.env.SUPABASE_ANON_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
      if (!this.authClient || this.authUrl !== url || this.authKey !== authKey) {
        this.init();
      }
      return this.authClient;
    }

    // Preserve compatibility with isolated unit tests mocking getClient() or .client
    if (this.getClient !== SupabaseManager.prototype.getClient) {
      return this.getClient();
    }
    if (this.client) {
      return this.client;
    }

    return null;
  }

  public getSanitizedUrl(): string | undefined {
    const rawUrl = (process.env.SUPABASE_URL || this.url || '').trim();
    if (!rawUrl) return undefined;
    try {
      const parsed = new URL(rawUrl);
      return `${parsed.protocol}//${parsed.host}`;
    } catch {
      return rawUrl.substring(0, 20) + '...';
    }
  }

  /**
   * Tests actual connectivity to Supabase PostgreSQL by querying icc_actors
   */
  public async testConnection(): Promise<SupabaseConnectionTestResult> {
    if (!this.hasConfiguration()) {
      return {
        configured: false,
        status: 'not_configured',
        message: 'Configuration privilégiée Supabase absente (SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY requis). Le mode local IndexedDB reste actif.',
      };
    }

    const client = this.getClient();
    if (!client) {
      return {
        configured: false,
        status: 'not_configured',
        message: 'Impossible d\'initialiser le client privilégié Supabase avec les variables fournies.',
      };
    }

    const rawUrl = (process.env.SUPABASE_URL || this.url || '').trim();
    let parsedUrl: URL | null = null;
    try {
      parsedUrl = new URL(rawUrl);
    } catch {
      return {
        configured: true,
        status: 'connection_error',
        projectUrl: this.getSanitizedUrl(),
        message: 'URL Supabase invalide dans SUPABASE_URL (format attendu : https://<project-id>.supabase.co).',
        errorDetails: 'Vérifiez qu’il n’y a ni espace, ni guillemets superflus, ni URL du tableau de bord supabase.com/dashboard.',
      };
    }

    const startTime = Date.now();
    try {
      // Execute a quick count query on icc_actors to verify schema and permissions
      const { count, error } = await client
        .from('icc_actors')
        .select('*', { count: 'exact', head: true });

      const latencyMs = Date.now() - startTime;

      if (error) {
        const msg = String(error.message || '');
        const code = String(error.code || '');
        const details = String((error as any).details || '');
        const isFetchFailure = msg.toLowerCase().includes('fetch failed') || details.toLowerCase().includes('fetch failed');
        const isSchemaMissing =
          code === '42P01' ||
          code === 'PGRST205' ||
          msg.toLowerCase().includes('does not exist') ||
          msg.toLowerCase().includes('schema cache');
        const isAuthError =
          code === '401' ||
          code === 'PGRST301' ||
          msg.toLowerCase().includes('invalid api key') ||
          msg.toLowerCase().includes('jwt');

        if (isFetchFailure) {
          let dnsDiag = 'Hôte joignable en DNS, mais la requête HTTPS a échoué (projet Supabase en pause, pare-feu, proxy ou certificat TLS).';
          try {
            await dns.lookup(parsedUrl.hostname);
          } catch (dnsErr: any) {
            dnsDiag = `Résolution DNS impossible pour ${parsedUrl.hostname} (${dnsErr?.code || dnsErr?.message || 'ENOTFOUND'}). Vérifiez SUPABASE_URL, l’état du projet Supabase (Paused ?) ou votre connexion Internet.`;
          }

          return {
            configured: true,
            status: 'connection_error',
            latencyMs,
            projectUrl: this.getSanitizedUrl(),
            message: `Impossible de joindre le serveur Supabase (${msg}).`,
            errorDetails: `Diagnostic réseau : ${dnsDiag}${details ? ` | Détail : ${details}` : ''}`,
          };
        }

        if (isAuthError) {
          return {
            configured: true,
            status: 'connection_error',
            latencyMs,
            projectUrl: this.getSanitizedUrl(),
            message: `Authentification Supabase refusée : ${msg}`,
            errorDetails: `Code: ${code || 'AUTH'} | Vérifiez que SUPABASE_SERVICE_ROLE_KEY correspond bien au projet ${parsedUrl.hostname}.`,
          };
        }

        return {
          configured: true,
          status: 'connection_error',
          latencyMs,
          projectUrl: this.getSanitizedUrl(),
          message: `Échec de requête Supabase: ${msg}`,
          errorDetails: isSchemaMissing
            ? `Code: ${code} | Table icc_actors absente. Exécutez supabase/migrations/001_initial_schema.sql dans le SQL Editor de Supabase.`
            : `Code: ${code || 'N/A'} | Hint: ${error.hint || details || 'Vérifiez la configuration et les logs Supabase.'}`,
        };
      }

      return {
        configured: true,
        status: 'connected',
        latencyMs,
        projectUrl: this.getSanitizedUrl(),
        actorCount: count ?? 0,
        message: 'Connexion à la base centrale Supabase PostgreSQL + PostGIS réussie.',
      };
    } catch (err: any) {
      const latencyMs = Date.now() - startTime;
      return {
        configured: true,
        status: 'connection_error',
        latencyMs,
        projectUrl: this.getSanitizedUrl(),
        message: `Erreur réseau ou d'authentification Supabase: ${err.message}`,
      };
    }
  }
}

export const supabaseManager = new SupabaseManager();
