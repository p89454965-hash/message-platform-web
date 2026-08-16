export type SiteStatus = 'active' | 'inactive' | 'maintenance';

export interface Site {
  id: string;
  merchantId?: number | null;
  merchantUid?: string | null;
  name: string;
  appId: string;
  domain?: string | null;
  status: SiteStatus;
  published?: boolean;
  defaultLanguage: string;
  defaultCurrency: string;
  defaultTimezone: string;
  supportedLanguages?: string;
  supportedCurrencies?: string;
  templateId?: string | null;
  lineIds?: string | null;
  gameTemplateId?: number | null;
  agentType?: string | null;
  primaryColor?: string | null;
  logoUrl?: string | null;
  appLaunchLogo?: string | null;
  appLaunchAnimation?: string | null;
  faviconUrl?: string | null;
  config?: string | null;
  createdTime?: string;
  updatedTime?: string;
}

export type SmsEmailChannel = 'SMS' | 'EMAIL';

export type SmsEmailProviderChannelType = SmsEmailChannel | 'BOTH';

export type SmsEmailRecordStatus = 'active' | 'disabled';

export type SmsEmailVendorCode = string;

export type SmsEmailAccountKind = 'DOMESTIC_SMS' | 'INTL_SMS' | 'EMAIL';

export interface SmsEmailSendRecord {
  id: string;
  memberAccount: string;
  memberId: string;
  phoneMask: string;
  emailMask: string;
  sendSite: string;
  scenarioName: string;
  accountName: string;
  providerDisplay: string;
  vendor: SmsEmailVendorCode;
  channel: SmsEmailChannel;
  sendTypeLabel: string;
  content: string;
  status: 'success' | 'failed' | 'pending';
  sentAt: string;
}

export interface SmsEmailAccount {
  id: string;
  kind: SmsEmailAccountKind;
  accountName: string;
  vendor: SmsEmailVendorCode;
  providerId?: number;
  providerCode?: string;
  providerName?: string;
  providerConfig?: Record<string, unknown>;
  configuredSecretKeys?: string[];
  sceneBindings?: Array<{
    sceneId: number;
    sceneCode?: string;
    sceneName?: string;
    sortNo?: number;
    templateCode?: string;
    templateContent?: string;
    sendConfig: Record<string, unknown>;
  }>;
  healthStatus?: string;
  forwardProxy?: string;
  signature: string;
  accessKeyIdMask: string;
  secretMask: string;
  appId?: string;
  templateCode?: string;
  templateContent?: string;
  remark?: string;
  scenarioId: string;
  status: SmsEmailRecordStatus;
  updatedAt: string;
  operatorDisplay: string;
}

export interface SmsEmailScenario {
  id: string;
  name: string;
  code: string;
  channel: SmsEmailChannel;
  businessTemplateCode: string;
  description?: string;
  status: SmsEmailRecordStatus;
  updatedAt: string;
  createdTime?: string;
  updatedBy?: string;
  createdBy?: string;
}
