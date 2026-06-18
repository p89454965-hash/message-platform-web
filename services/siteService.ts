import { Site, SiteStatus } from '../types';
import { API_CONFIG } from '../config';
import { httpClient } from './httpClient';

const BASE_URL = `${API_CONFIG.SITE_BASE}/api/sites`;

export interface CreateSiteRequest {
  name: string;
  appId: string;
  domain?: string;
  status?: SiteStatus;
  // copyFromMainSite=true 时由后端从主站点复制，前端可省略
  defaultLanguage?: string;
  defaultCurrency: string;
  defaultTimezone?: string;
  supportedLanguages?: string;
  supportedCurrencies?: string;
  templateId?: string;
  lineIds?: string;
  gameTemplateId?: number;
  agentType?: string;
  primaryColor?: string;
  logoUrl?: string;
  appLaunchLogo?: string;
  appLaunchAnimation?: string;
  faviconUrl?: string;
  config?: string;
  copyFromMainSite?: boolean;
  sourceAppId?: string;
  /** 支付/提现模板 id（payment-server 会据此初始化站点支付/提现配置并记录绑定） */
  paymentTemplateId?: number;
  /** 商户号池记录 id（payment-server 会把池记录的凭证复制到 payment_site_credential） */
  credentialPoolId?: number;
}

export interface UpdateSiteRequest {
  name?: string;
  domain?: string;
  status?: SiteStatus;
  defaultLanguage?: string;
  defaultCurrency?: string;
  defaultTimezone?: string;
  supportedLanguages?: string;
  supportedCurrencies?: string;
  templateId?: string;
  lineIds?: string;
  gameTemplateId?: number;
  agentType?: string;
  primaryColor?: string;
  logoUrl?: string;
  appLaunchLogo?: string;
  appLaunchAnimation?: string;
  faviconUrl?: string;
  config?: string;
}

export const siteService = {
  getAllSites: async (): Promise<Site[]> => {
    const response = await httpClient(BASE_URL);
    if (!response.ok) throw new Error('Failed to fetch sites');
    return response.json();
  },

  getSiteById: async (id: string): Promise<Site> => {
    const response = await httpClient(`${BASE_URL}/${id}`);
    if (!response.ok) throw new Error('Failed to fetch site');
    return response.json();
  },

  getSiteByAppId: async (appId: string): Promise<Site> => {
    const response = await httpClient(`${BASE_URL}/app-id/${appId}`);
    if (!response.ok) throw new Error('Failed to fetch site');
    return response.json();
  },

  getSitesByMerchantId: async (merchantId: number): Promise<Site[]> => {
    const response = await httpClient(`${BASE_URL}/merchant/${merchantId}`);
    if (!response.ok) throw new Error('Failed to fetch sites');
    return response.json();
  },

  getSiteCountByMerchantId: async (merchantId: number): Promise<number> => {
    const response = await httpClient(`${BASE_URL}/merchant/${merchantId}/count`);
    if (!response.ok) throw new Error('Failed to fetch site count');
    const data = await response.json();
    return data.count;
  },

  getPlatformSites: async (): Promise<Site[]> => {
    const response = await httpClient(`${BASE_URL}/platform`);
    if (!response.ok) throw new Error('Failed to fetch platform sites');
    return response.json();
  },

  createSite: async (site: CreateSiteRequest, merchantId?: number): Promise<Site> => {
    const url = merchantId ? `${BASE_URL}?merchantId=${merchantId}` : BASE_URL;
    const response = await httpClient(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...site, status: site.status || 'active' }),
    });
    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(errorText || 'Failed to create site');
    }
    return response.json();
  },

  updateSite: async (id: string, site: UpdateSiteRequest): Promise<Site> => {
    const response = await httpClient(`${BASE_URL}/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(site),
    });
    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(errorText || 'Failed to update site');
    }
    return response.json();
  },

  updateSiteStatus: async (id: string, status: SiteStatus): Promise<Site> => {
    const response = await httpClient(`${BASE_URL}/${id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(errorText || 'Failed to update site status');
    }
    return response.json();
  },

  assignMerchant: async (siteId: string, merchantId: number | null): Promise<Site> => {
    const response = await httpClient(`${BASE_URL}/${siteId}/merchant`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ merchantId }),
    });
    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(errorText || 'Failed to assign merchant');
    }
    return response.json();
  },

  deleteSite: async (id: string): Promise<void> => {
    const response = await httpClient(`${BASE_URL}/${id}`, {
      method: 'DELETE',
    });
    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(errorText || '删除失败');
    }
  },

  resendPublishMessage: async (id: string): Promise<void> => {
    const response = await httpClient(`${BASE_URL}/${id}/resend-publish`, {
      method: 'POST',
    });
    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(errorText || '重发消息失败');
    }
  },

  sendChangeLineMessage: async (id: string, lineIds: string): Promise<void> => {
    const response = await httpClient(`${BASE_URL}/${id}/send-change-line`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lineIds }),
    });
    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(errorText || '发送线路变更消息失败');
    }
  },
};
