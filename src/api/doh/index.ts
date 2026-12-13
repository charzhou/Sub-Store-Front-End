import request from '@/api';
import { AxiosPromise } from 'axios';

export interface DohUpstreamHealth {
  okCount: number;
  failCount: number;
  lastOkAt: string | null;
  lastFailAt: string | null;
  lastLatencyMs: number | null;
  lastError: string;
}

export interface FallbackCacheItem {
  id: string;
  url: string;
  sizeBytes: number;
  hasFlowInfo: boolean;
  flowInfo: string;
  updatedAt: string | null;
  subName: string;
  subKey: string;
}

export interface DohStatusPayload {
  clientIp: string;
  doh: {
    defaultUpstreams: string[];
    discoveredPrivateUpstreams: string[];
    domainCount: number;
    domainUpstreams: Record<string, string[]>;
    preferredByPool: Record<string, string>;
    cacheEntries: number;
    stats: {
      totalQueries: number;
      cacheHits: number;
      cacheMisses: number;
      errors: number;
      lastQueryAt: string | null;
    };
    upstreamHealth: Record<string, DohUpstreamHealth>;
  };
  fallbackCache: {
    enabled: boolean;
    count: number;
    entries: FallbackCacheItem[];
  };
}

export interface DohTestResult {
  domain: string;
  ecs: string;
  upstream?: string;
  cacheStatus?: string;
  aRecords?: string[];
  minTtl?: number;
  latencyMs: number;
  error?: string;
}

export function useDohApi() {
  return {
    getStatus: (): AxiosPromise<{ status: string; data: DohStatusPayload }> =>
      request({
        url: '/api/utils/doh-status',
        method: 'get',
      }),
    flushDohCache: (): AxiosPromise<{ status: string; data: { cleared: number } }> =>
      request({
        url: '/api/utils/doh-cache/flush',
        method: 'post',
      }),
    testDoh: (data: {
      domain: string;
      ecs?: string;
    }): AxiosPromise<{ status: string; data: DohTestResult }> =>
      request({
        url: '/api/utils/doh-test',
        method: 'post',
        data,
      }),
    deleteFallbackCache: (
      id: string
    ): AxiosPromise<{ status: string; data: { id: string; deleted: boolean } }> =>
      request({
        url: `/api/utils/fallback-cache/${encodeURIComponent(id)}`,
        method: 'delete',
      }),
    clearAllFallbackCache: (): AxiosPromise<{ status: string; data: { removed: number } }> =>
      request({
        url: '/api/utils/fallback-cache',
        method: 'delete',
      }),
  };
}
