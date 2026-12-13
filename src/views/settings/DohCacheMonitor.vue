<template>
  <div class="doh-monitor-page">
    <!-- Top Overview Stats -->
    <div class="section-card">
      <div class="card-header">
        <div>
          <h2 class="card-title">{{ $t('dohMonitorPage.overviewTitle') }}</h2>
          <p class="card-subtitle" v-if="statusData?.clientIp">
            {{ $t('dohMonitorPage.detectedClientIp') }}: {{ statusData.clientIp }}
          </p>
        </div>
        <div class="header-actions">
          <nut-button
            size="small"
            type="primary"
            plain
            :loading="loading"
            @click="fetchStatus"
          >
            {{ $t('dohMonitorPage.refreshBtn') }}
          </nut-button>
          <nut-button
            size="small"
            type="warning"
            plain
            :loading="flushing"
            @click="handleFlushDohCache"
          >
            {{ $t('dohMonitorPage.flushDohBtn') }}
          </nut-button>
        </div>
      </div>

      <div class="stats-grid" v-if="statusData">
        <div class="stat-tile">
          <div class="stat-value">{{ statusData.doh.stats.totalQueries }}</div>
          <div class="stat-label">{{ $t('dohMonitorPage.totalQueries') }}</div>
          <div class="stat-meta">{{ $t('dohMonitorPage.hitRate') }}: {{ hitRateText }}</div>
        </div>
        <div class="stat-tile">
          <div class="stat-value">{{ statusData.doh.cacheEntries }}</div>
          <div class="stat-label">{{ $t('dohMonitorPage.dohCacheEntries') }}</div>
          <div class="stat-meta">
            {{ $t('dohMonitorPage.errorsCount') }}: {{ statusData.doh.stats.errors }}
          </div>
        </div>
        <div class="stat-tile">
          <div class="stat-value">{{ statusData.doh.domainCount }}</div>
          <div class="stat-label">{{ $t('dohMonitorPage.mappedDomains') }}</div>
          <div class="stat-meta">
            {{ $t('dohMonitorPage.privateUpstreams') }}:
            {{ statusData.doh.discoveredPrivateUpstreams.length }}
          </div>
        </div>
        <div class="stat-tile">
          <div class="stat-value">{{ statusData.fallbackCache.count }}</div>
          <div class="stat-label">{{ $t('dohMonitorPage.fallbackCacheCount') }}</div>
          <div class="stat-meta">
            {{
              statusData.fallbackCache.enabled
                ? $t('dohMonitorPage.enabled')
                : $t('dohMonitorPage.disabled')
            }}
          </div>
        </div>
      </div>
    </div>

    <!-- Live DoH Probe Tool -->
    <div class="section-card">
      <div class="card-header">
        <h2 class="card-title">{{ $t('dohMonitorPage.probeTitle') }}</h2>
      </div>
      <div class="probe-form">
        <input
          v-model="probeDomain"
          class="monitor-input"
          :placeholder="$t('dohMonitorPage.probeDomainPlaceholder')"
          @keyup.enter="handleRunProbe"
        />
        <input
          v-model="probeEcs"
          class="monitor-input ecs-input"
          :placeholder="$t('dohMonitorPage.probeEcsPlaceholder')"
          @keyup.enter="handleRunProbe"
        />
        <nut-button
          size="small"
          type="primary"
          :loading="probing"
          @click="handleRunProbe"
        >
          {{ $t('dohMonitorPage.probeBtn') }}
        </nut-button>
      </div>

      <div v-if="probeResult" class="probe-result" :class="{ 'is-error': Boolean(probeResult.error) }">
        <div class="probe-row">
          <span class="probe-key">Domain</span>
          <span class="probe-val mono">{{ probeResult.domain }}</span>
        </div>
        <div class="probe-row" v-if="probeResult.ecs">
          <span class="probe-key">ECS</span>
          <span class="probe-val mono">{{ probeResult.ecs }}</span>
        </div>
        <div class="probe-row" v-if="probeResult.upstream">
          <span class="probe-key">Upstream</span>
          <span class="probe-val mono">{{ shortenUrl(probeResult.upstream) }}</span>
        </div>
        <div class="probe-row" v-if="probeResult.aRecords">
          <span class="probe-key">A Records</span>
          <span class="probe-val mono">{{ probeResult.aRecords.join(', ') || '(empty)' }}</span>
        </div>
        <div class="probe-row">
          <span class="probe-key">Status</span>
          <span class="probe-val mono">
            {{ probeResult.error ? probeResult.error : `${probeResult.cacheStatus} · ${probeResult.latencyMs}ms · TTL ${probeResult.minTtl}s` }}
          </span>
        </div>
      </div>
    </div>

    <!-- Upstream Health -->
    <div class="section-card" v-if="upstreamHealthList.length > 0">
      <div class="card-header">
        <h2 class="card-title">{{ $t('dohMonitorPage.upstreamHealthTitle') }}</h2>
      </div>
      <div class="item-list">
        <div v-for="item in upstreamHealthList" :key="item.url" class="list-row">
          <div class="row-main">
            <div class="row-title mono">{{ shortenUrl(item.url) }}</div>
            <div class="row-sub">
              OK: {{ item.health.okCount }} · Fail: {{ item.health.failCount }}
              <span v-if="item.health.lastLatencyMs !== null">
                · {{ item.health.lastLatencyMs }}ms
              </span>
              <span v-if="item.health.lastError" class="text-danger">
                · {{ item.health.lastError }}
              </span>
            </div>
          </div>
          <span class="status-pill" :class="item.healthy ? 'pill-ok' : 'pill-bad'">
            {{ item.healthy ? 'HEALTHY' : 'DEGRADED' }}
          </span>
        </div>
      </div>
    </div>

    <!-- Per-Domain DoH Routing Map -->
    <div class="section-card">
      <div class="card-header">
        <h2 class="card-title">
          {{ $t('dohMonitorPage.domainMapTitle') }} ({{ domainMapList.length }})
        </h2>
      </div>
      <div v-if="domainMapList.length === 0" class="empty-tip">
        {{ $t('dohMonitorPage.emptyDomainMap') }}
      </div>
      <div v-else class="item-list">
        <div
          v-for="entry in domainMapList"
          :key="entry.domain"
          class="list-row clickable"
          @click="selectDomainForProbe(entry.domain)"
        >
          <div class="row-main">
            <div class="row-title mono">{{ entry.domain }}</div>
            <div class="row-sub mono">
              {{ entry.upstreams.map(shortenUrl).join(' , ') }}
            </div>
          </div>
          <span class="probe-chip">{{ $t('dohMonitorPage.quickProbe') }}</span>
        </div>
      </div>
    </div>

    <!-- Persistent Fallback Subscription Cache -->
    <div class="section-card">
      <div class="card-header">
        <h2 class="card-title">
          {{ $t('dohMonitorPage.fallbackCacheTitle') }}
          ({{ statusData?.fallbackCache.count ?? 0 }})
        </h2>
        <nut-button
          v-if="(statusData?.fallbackCache.count ?? 0) > 0"
          size="small"
          type="danger"
          plain
          :loading="clearingFallback"
          @click="handleClearAllFallback"
        >
          {{ $t('dohMonitorPage.clearAllBtn') }}
        </nut-button>
      </div>

      <div
        v-if="!statusData || statusData.fallbackCache.entries.length === 0"
        class="empty-tip"
      >
        {{ $t('dohMonitorPage.emptyFallbackCache') }}
      </div>
      <div v-else class="item-list">
        <div
          v-for="entry in statusData.fallbackCache.entries"
          :key="entry.id"
          class="list-row"
        >
          <div class="row-main">
            <div class="row-title">
              {{ entry.subName || entry.id }}
              <span class="size-tag">{{ formatSize(entry.sizeBytes) }}</span>
            </div>
            <div class="row-sub">
              {{ $t('dohMonitorPage.cachedAt') }}: {{ formatTime(entry.updatedAt) }}
              <span v-if="entry.hasFlowInfo"> · Flow Cached</span>
            </div>
            <div v-if="entry.url" class="row-sub mono">{{ entry.url }}</div>
          </div>
          <nut-button
            size="mini"
            type="danger"
            plain
            @click="handleDeleteFallback(entry.id)"
          >
            {{ $t('dohMonitorPage.deleteBtn') }}
          </nut-button>
        </div>
      </div>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { computed, onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useDohApi, DohStatusPayload, DohTestResult } from '@/api/doh';
import { useAppNotifyStore } from '@/store/appNotify';

const { t } = useI18n();
const dohApi = useDohApi();
const { showNotify } = useAppNotifyStore();

const loading = ref(false);
const flushing = ref(false);
const probing = ref(false);
const clearingFallback = ref(false);
const statusData = ref<DohStatusPayload | null>(null);
const probeDomain = ref('');
const probeEcs = ref('');
const probeResult = ref<DohTestResult | null>(null);

const hitRateText = computed(() => {
  const stats = statusData.value?.doh.stats;
  if (!stats || stats.totalQueries === 0) return '0%';
  return `${Math.round((stats.cacheHits / stats.totalQueries) * 100)}%`;
});

const upstreamHealthList = computed(() => {
  const map = statusData.value?.doh.upstreamHealth || {};
  return Object.entries(map).map(([url, health]) => ({
    url,
    health,
    healthy: health.okCount > 0 && !health.lastError,
  }));
});

const domainMapList = computed(() => {
  const map = statusData.value?.doh.domainUpstreams || {};
  return Object.entries(map)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([domain, upstreams]) => ({ domain, upstreams }));
});

function shortenUrl(raw: string) {
  try {
    return new URL(raw).hostname;
  } catch {
    return raw;
  }
}

function formatSize(bytes: number) {
  if (!bytes) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

function formatTime(iso: string | null) {
  if (!iso) return '-';
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
}

async function fetchStatus() {
  loading.value = true;
  try {
    const res = await dohApi.getStatus();
    if (res?.data?.status === 'success') {
      statusData.value = res.data.data;
    }
  } catch (e: any) {
    showNotify({
      type: 'danger',
      title: t('dohMonitorPage.loadFailed'),
      content: e?.message || '',
    });
  } finally {
    loading.value = false;
  }
}

async function handleFlushDohCache() {
  flushing.value = true;
  try {
    const res = await dohApi.flushDohCache();
    const cleared = res?.data?.data?.cleared ?? 0;
    showNotify({
      type: 'success',
      title: t('dohMonitorPage.flushSuccess', { count: cleared }),
    });
    await fetchStatus();
  } catch (e: any) {
    showNotify({ type: 'danger', title: e?.message || 'Flush failed' });
  } finally {
    flushing.value = false;
  }
}

function selectDomainForProbe(domain: string) {
  probeDomain.value = domain;
  handleRunProbe();
}

async function handleRunProbe() {
  const domain = probeDomain.value.trim();
  if (!domain) return;
  probing.value = true;
  try {
    const res = await dohApi.testDoh({
      domain,
      ...(probeEcs.value.trim() ? { ecs: probeEcs.value.trim() } : {}),
    });
    probeResult.value = res?.data?.data || null;
    await fetchStatus();
  } catch (e: any) {
    probeResult.value = {
      domain,
      ecs: probeEcs.value.trim(),
      latencyMs: 0,
      error: e?.message || 'Probe failed',
    };
  } finally {
    probing.value = false;
  }
}

async function handleDeleteFallback(id: string) {
  try {
    await dohApi.deleteFallbackCache(id);
    showNotify({ type: 'success', title: t('dohMonitorPage.deleteSuccess') });
    await fetchStatus();
  } catch (e: any) {
    showNotify({ type: 'danger', title: e?.message || 'Delete failed' });
  }
}

async function handleClearAllFallback() {
  clearingFallback.value = true;
  try {
    const res = await dohApi.clearAllFallbackCache();
    const removed = res?.data?.data?.removed ?? 0;
    showNotify({
      type: 'success',
      title: t('dohMonitorPage.clearAllSuccess', { count: removed }),
    });
    await fetchStatus();
  } catch (e: any) {
    showNotify({ type: 'danger', title: e?.message || 'Clear failed' });
  } finally {
    clearingFallback.value = false;
  }
}

onMounted(() => {
  fetchStatus();
});
</script>

<style lang="scss" scoped>
.doh-monitor-page {
  padding: 16px var(--safe-area-side) 36px;
  display: flex;
  flex-direction: column;
  gap: 14px;
  color: var(--primary-text-color);
}

.section-card {
  background: var(--card-color);
  border-radius: var(--item-card-radios);
  padding: 14px 16px;
}

.card-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 12px;
  flex-wrap: wrap;
}

.card-title {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
  color: var(--primary-text-color);
}

.card-subtitle {
  margin: 3px 0 0;
  font-size: 12px;
  color: var(--comment-text-color);
}

.header-actions {
  display: flex;
  gap: 8px;
}

.stats-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;

  @media (min-width: 768px) {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}

.stat-tile {
  background: var(--background-color);
  border-radius: 10px;
  padding: 10px 12px;
}

.stat-value {
  font-size: 20px;
  font-weight: 700;
  color: var(--primary-color);
}

.stat-label {
  font-size: 12px;
  margin-top: 2px;
  color: var(--primary-text-color);
}

.stat-meta {
  font-size: 11px;
  margin-top: 4px;
  color: var(--comment-text-color);
}

.probe-form {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.monitor-input {
  flex: 1 1 200px;
  min-width: 0;
  padding: 7px 10px;
  border-radius: 8px;
  border: 1px solid var(--divider-color);
  background: var(--background-color);
  color: var(--primary-text-color);
  font-size: 13px;
  outline: none;
}

.ecs-input {
  flex: 0 1 150px;
}

.probe-result {
  margin-top: 10px;
  padding: 10px 12px;
  border-radius: 8px;
  background: var(--background-color);
  border-left: 3px solid var(--primary-color);
  display: flex;
  flex-direction: column;
  gap: 4px;

  &.is-error {
    border-left-color: var(--danger-color);
  }
}

.probe-row {
  display: flex;
  justify-content: space-between;
  gap: 10px;
  font-size: 12px;
}

.probe-key {
  color: var(--comment-text-color);
  flex-shrink: 0;
}

.probe-val {
  text-align: right;
  word-break: break-all;
}

.item-list {
  display: flex;
  flex-direction: column;
}

.list-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 0;
  border-top: 1px solid var(--divider-color);

  &:first-child {
    border-top: none;
    padding-top: 2px;
  }

  &.clickable {
    cursor: pointer;
  }
}

.row-main {
  min-width: 0;
  flex: 1;
}

.row-title {
  font-size: 13px;
  font-weight: 500;
  word-break: break-all;
}

.row-sub {
  font-size: 11px;
  margin-top: 3px;
  color: var(--comment-text-color);
  word-break: break-all;
}

.size-tag {
  margin-left: 6px;
  font-size: 11px;
  font-weight: 400;
  color: var(--comment-text-color);
}

.status-pill,
.probe-chip {
  font-size: 11px;
  padding: 2px 8px;
  border-radius: 999px;
  flex-shrink: 0;
}

.pill-ok {
  background: rgba(34, 197, 94, 0.14);
  color: #16a34a;
}

.pill-bad {
  background: rgba(239, 68, 68, 0.14);
  color: #ef4444;
}

.probe-chip {
  background: var(--background-color);
  color: var(--primary-color);
}

.text-danger {
  color: var(--danger-color);
}

.empty-tip {
  font-size: 12px;
  color: var(--comment-text-color);
  padding: 8px 0;
}

.mono {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
}
</style>
