import type { VideoDownloaderConfig } from '../types/models';
import { normalizeVideoDownloaderConfig } from './videoDownloaderConfig';

export const DEFAULT_VIDEO_TRANSLATE_URL =
  'https://ai.studio/apps/8880df60-53d1-412d-bd28-2699660d6e2a?fullscreenApplet=true';

export const DEFAULT_VIDEO_TRANSLATE_CONFIG: VideoDownloaderConfig = {
  enabled: true,
  isHidden: false,
  title: 'NTB Video Translate',
  subtitle: 'ឧបករណ៍បកប្រែ និងរៀបចំ Subtitle វីដេអូ · Protected Tool',
  buttonLabel: 'Translate',
  accessMode: 'public',
  pinHash: '',
  hideUrlBar: true,
  stripAssistantParams: true,
  blockContextMenu: true,
  blurOnInactive: true,
  showInHeader: true,
  showInSidebar: true,
  privacyNotice:
    'តំណប្រភព និងទិន្នន័យឯកជនភាពត្រូវបានការពារ និងលាក់បាំងដោយប្រព័ន្ធ Privacy Shield។',
  dailyUserLimitEnabled: false,
  dailyMaxUsers: 100,
  vipBypassDailyLimit: true,
};

export function normalizeVideoTranslateConfig(
  raw?: Partial<VideoDownloaderConfig> | null
): VideoDownloaderConfig {
  const base = raw || {};
  return normalizeVideoDownloaderConfig({
    ...DEFAULT_VIDEO_TRANSLATE_CONFIG,
    ...base,
    title:
      typeof base.title === 'string' && base.title.trim()
        ? base.title.trim().slice(0, 80)
        : DEFAULT_VIDEO_TRANSLATE_CONFIG.title,
    subtitle:
      typeof base.subtitle === 'string' && base.subtitle.trim()
        ? base.subtitle.trim().slice(0, 160)
        : DEFAULT_VIDEO_TRANSLATE_CONFIG.subtitle,
    buttonLabel:
      typeof base.buttonLabel === 'string' && base.buttonLabel.trim()
        ? base.buttonLabel.trim().slice(0, 40)
        : DEFAULT_VIDEO_TRANSLATE_CONFIG.buttonLabel,
    privacyNotice:
      typeof base.privacyNotice === 'string' && base.privacyNotice.trim()
        ? base.privacyNotice.trim().slice(0, 300)
        : DEFAULT_VIDEO_TRANSLATE_CONFIG.privacyNotice,
  });
}
