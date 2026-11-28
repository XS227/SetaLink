jest.mock('../services/vpnBridge', () => ({
  getLastConnectProbeOk: jest.fn(() => true),
  getLastConnectFailureCategory: jest.fn(() => ''),
}));
jest.mock('../services/successHistory', () => ({
  recordSuccess: jest.fn(), recordFailure: jest.fn(),
  sortByHistory: jest.fn((ids: string[]) => ids), getTopProfiles: jest.fn(() => []),
}));
jest.mock('../services/remoteConfigService', () => ({
  getRemoteConfig: jest.fn(async () => ({ telemetry_enabled: false })),
  isKillSwitched: jest.fn(() => false),
  invalidateRemoteConfig: jest.fn(),
}));
jest.mock('../services/profileBundleService', () => ({ prefetchBundle: jest.fn() }));
jest.mock('../services/iranBypassRules', () => ({ getSelectedAppBypassDomains: jest.fn(() => []) }));
jest.mock('../services/api/telemetry.api', () => ({ uploadConnectTelemetry: jest.fn() }));
jest.mock('../services/xrayConfigBuilder', () => ({
  buildXrayConfigJson: jest.fn(() => '{}'),
  buildEmergencyXrayConfigJson: jest.fn(() => '{}'),
}));

import { runAutoConnectLoop } from '../services/autoConnector';
import type { VpnServer } from '../stores/vpnStore';
import type { ServerCredentials } from '../services/serverConfigService';
import type { VpnAdapter } from '../services/vpnBridge';

const server = { id: 'dk-cph' } as VpnServer;
const creds = {
  uuid: 'u', address: '5.249.255.116', port: 443, publicKey: 'pk', shortId: 'sid',
  sni: 'www.cloudflare.com', flow: 'xtls-rprx-vision', fingerprint: 'chrome',
} as unknown as ServerCredentials;

global.fetch = jest.fn(async () => ({ ok: true })) as unknown as typeof fetch;

describe('runAutoConnectLoop cancel', () => {
  it('does not report success, and tears the tunnel down, when cancelled mid-connect', async () => {
    let finishConnect: () => void = () => {};
    const adapter = {
      connect: jest.fn(() => new Promise<void>(r => { finishConnect = r; })),
      connectEmergency: jest.fn(async () => {}),
      disconnect: jest.fn(async () => {}),
    } as unknown as VpnAdapter;

    const { promise, cancel } = runAutoConnectLoop(server, creds, adapter, 'auto', () => {});
    await new Promise(r => setTimeout(r, 0));
    expect(adapter.connect).toHaveBeenCalledTimes(1);

    cancel();
    finishConnect(); // the native connect completes after the user pressed stop

    const result = await promise;
    expect(result.success).toBe(false);
    expect(result.winnerConfig).toBeNull();
    expect(adapter.disconnect).toHaveBeenCalled();
    expect(adapter.connect).toHaveBeenCalledTimes(1); // no further profiles tried
  });
});
