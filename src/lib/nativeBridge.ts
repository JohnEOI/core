import { Capacitor, registerPlugin } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { LocalNotifications } from '@capacitor/local-notifications';
import { Share } from '@capacitor/share';
import { SharedIntentPayload } from '../types/core';

interface CoreNativePluginInterface {
  getPendingShare(): Promise<{ share: SharedIntentPayload | null }>;
  copyText(opts: { text: string }): Promise<{ ok: boolean }>;
  readClipboard(): Promise<{ text: string }>;
  canScheduleExactAlarms(): Promise<{ allowed: boolean }>;
  openExactAlarmSettings(): Promise<{ ok: boolean }>;
  saveImageToGallery(opts: { base64: string; fileName: string }): Promise<{ ok: boolean; uri?: string }>;
  setAlarm(opts: { hour: number; minute: number; label: string }): Promise<{ ok: boolean }>;
  insertCalendarEvent(opts: {
    title: string;
    description: string;
    startMs: number;
    endMs: number;
  }): Promise<{ ok: boolean }>;
  addListener(
    eventName: 'shareReceived',
    listenerFunc: (payload: SharedIntentPayload) => void
  ): Promise<{ remove: () => void }>;
}

const CoreNative = registerPlugin<CoreNativePluginInterface>('CoreNative');

export const isNativeAndroid = (): boolean =>
  Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';

export async function triggerLightHaptic(): Promise<void> {
  try {
    if (Capacitor.isNativePlatform()) {
      await Haptics.impact({ style: ImpactStyle.Light });
      return;
    }
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate(15);
    }
  } catch {
    // Non-critical
  }
}

export async function nativeCopyText(text: string): Promise<boolean> {
  if (isNativeAndroid()) {
    try {
      await CoreNative.copyText({ text });
      return true;
    } catch {
      // Fallback below
    }
  }
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {}
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export async function nativeReadClipboard(): Promise<string> {
  if (isNativeAndroid()) {
    try {
      const res = await CoreNative.readClipboard();
      return res?.text || '';
    } catch {
      // Fallback below
    }
  }
  if (navigator.clipboard && navigator.clipboard.readText) {
    return await navigator.clipboard.readText();
  }
  throw new Error('Clipboard read is blocked here — long-press inside the box and tap Paste.');
}

export async function checkExactAlarmPermission(): Promise<boolean> {
  if (!isNativeAndroid()) return true;
  try {
    const res = await CoreNative.canScheduleExactAlarms();
    return Boolean(res?.allowed);
  } catch {
    return true;
  }
}

export async function openAndroidExactAlarmSettings(): Promise<void> {
  if (!isNativeAndroid()) return;
  await CoreNative.openExactAlarmSettings();
}

export async function initShareSheetListener(
  onShare: (payload: SharedIntentPayload) => void
): Promise<() => void> {
  if (!isNativeAndroid()) return () => {};
  try {
    const pending = await CoreNative.getPendingShare();
    if (pending?.share) {
      onShare(pending.share);
    }
    const handle = await CoreNative.addListener('shareReceived', onShare);
    return () => handle.remove();
  } catch {
    return () => {};
  }
}

/**
 * Safely reads a shared PDF or image written to Android's cache directory by CoreNativePlugin,
 * keeping huge Base64 strings out of the Capacitor event bridge.
 */
export async function readSharedFileAsBase64(payload: SharedIntentPayload): Promise<string> {
  if (payload.base64) return payload.base64;
  if (!payload.cacheFileName) {
    throw new Error('Shared file reference missing.');
  }
  const result = await Filesystem.readFile({
    path: payload.cacheFileName,
    directory: Directory.Cache,
  });
  return typeof result.data === 'string' ? result.data : '';
}

export async function readSharedFileAsFileObject(
  payload: SharedIntentPayload,
  defaultName = 'shared-file.pdf',
  defaultMime = 'application/pdf'
): Promise<File> {
  const b64 = await readSharedFileAsBase64(payload);
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new File([bytes], payload.fileName || defaultName, {
    type: payload.mimeType || defaultMime,
  });
}

export async function savePngToDevice(dataUrl: string, fileName: string): Promise<string> {
  const cleanBase64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;

  if (isNativeAndroid()) {
    await CoreNative.saveImageToGallery({ base64: cleanBase64, fileName });
    return 'Saved to Gallery (Pictures/Core).';
  }

  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  return '1080×1920 PNG downloaded to your device.';
}

export async function sharePngNative(
  dataUrl: string,
  fileName: string,
  shareText: string
): Promise<string> {
  const cleanBase64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;

  if (Capacitor.isNativePlatform()) {
    const written = await Filesystem.writeFile({
      path: fileName,
      data: cleanBase64,
      directory: Directory.Cache,
    });
    await Share.share({
      title: 'My Core Result Card',
      text: shareText,
      files: [written.uri],
      dialogTitle: 'Share your Core Card',
    });
    return 'Opened native share sheet.';
  }

  return await savePngToDevice(dataUrl, fileName);
}

export async function exportBackupFileNativeOrWeb(jsonContent: string): Promise<string> {
  const fileName = `core-backup-${new Date().toISOString().slice(0, 10)}.json`;

  if (Capacitor.isNativePlatform()) {
    const b64 = btoa(unescape(encodeURIComponent(jsonContent)));
    const written = await Filesystem.writeFile({
      path: fileName,
      data: b64,
      directory: Directory.Cache,
    });
    await Share.share({
      title: 'Core Student OS Backup',
      text: 'Save this backup file to Google Drive, Downloads, or WhatsApp Saved Messages.',
      files: [written.uri],
      dialogTitle: 'Save Core Backup File',
    });
    return 'Opened Share Sheet — save the JSON backup to Drive or Files.';
  }

  const blob = new Blob([jsonContent], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return `Downloaded ${fileName}.`;
}

export async function scheduleNativeAlarm(hour: number, minute: number, label: string): Promise<string> {
  if (isNativeAndroid()) {
    try {
      await CoreNative.setAlarm({ hour, minute, label });
      return 'Opened Android Clock app with your alarm prefilled.';
    } catch (err: any) {
      throw new Error(err?.message || 'Failed to invoke Android Alarm app.');
    }
  }

  downloadIcsReminder(label, hour, minute, 'Core 10X Execution Alarm');
  return 'Browser mode: downloaded a calendar alarm (.ics) file.';
}

export async function addCalendarEventNativeOrIcs(params: {
  title: string;
  description: string;
  startDate: Date;
  durationMins: number;
}): Promise<string> {
  const startMs = params.startDate.getTime();
  const endMs = startMs + params.durationMins * 60_000;

  if (isNativeAndroid()) {
    try {
      await CoreNative.insertCalendarEvent({
        title: params.title,
        description: params.description,
        startMs,
        endMs,
      });
      return 'Synced to Android Calendar.';
    } catch (err: any) {
      throw new Error(err?.message || 'Failed to open Android Calendar.');
    }
  }

  downloadIcsReminder(
    params.title,
    params.startDate.getHours(),
    params.startDate.getMinutes(),
    params.description,
    params.startDate,
    params.durationMins
  );
  return 'Downloaded .ics calendar file for your phone calendar.';
}

export async function scheduleBlockNotificationSafe(
  id: number,
  title: string,
  body: string,
  triggerAt: Date
): Promise<string> {
  if (!Capacitor.isNativePlatform()) {
    return 'Browser mode: tap Calendar or Alarm to save reminders.';
  }
  const perms = await LocalNotifications.requestPermissions();
  if (perms.display !== 'granted') {
    throw new Error('Notification permission denied. Enable notifications for Core in Android Settings.');
  }
  const exactAllowed = await checkExactAlarmPermission();
  await LocalNotifications.schedule({
    notifications: [
      {
        id,
        title,
        body,
        schedule: { at: triggerAt, allowWhileIdle: exactAllowed },
      },
    ],
  });
  return exactAllowed
    ? `Scheduled reminder notification for ${triggerAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.`
    : 'Scheduled reminder (enable "Alarms & reminders" in Android Settings for exact-minute timing).';
}

export function downloadIcsReminder(
  summary: string,
  hour: number,
  minute: number,
  description: string,
  baseDate?: Date,
  durationMins = 30
): void {
  const start = baseDate ? new Date(baseDate.getTime()) : new Date();
  start.setHours(hour, minute, 0, 0);
  if (!baseDate && start.getTime() < Date.now()) {
    start.setDate(start.getDate() + 1);
  }
  const end = new Date(start.getTime() + durationMins * 60_000);

  const fmt = (d: Date) => {
    const p = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}T${p(d.getHours())}${p(d.getMinutes())}00`;
  };

  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Core Student OS//Schedule//EN',
    'BEGIN:VEVENT',
    `UID:core-${Date.now()}@studentos`,
    `DTSTAMP:${fmt(new Date())}`,
    `DTSTART:${fmt(start)}`,
    `DTEND:${fmt(end)}`,
    `SUMMARY:${summary.replace(/\r?\n/g, ' ')}`,
    `DESCRIPTION:${description.replace(/\r?\n/g, ' ')}`,
    'BEGIN:VALARM',
    'TRIGGER:-PT10M',
    'ACTION:DISPLAY',
    `DESCRIPTION:${summary.replace(/\r?\n/g, ' ')}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'core-schedule-reminder.ics';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export class VoiceNoteRecorder {
  private recorder: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private stream: MediaStream | null = null;

  async start(): Promise<void> {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error('Microphone recording is not supported on this device/browser.');
    }
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    this.chunks = [];
    const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
      ? 'audio/webm;codecs=opus'
      : MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : '';
    this.recorder = mimeType ? new MediaRecorder(this.stream, { mimeType }) : new MediaRecorder(this.stream);
    this.recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) this.chunks.push(ev.data);
    };
    this.recorder.start();
  }

  async stop(): Promise<Blob> {
    return new Promise((resolve, reject) => {
      if (!this.recorder) {
        reject(new Error('Recorder is not active.'));
        return;
      }
      this.recorder.onstop = () => {
        const blob = new Blob(this.chunks, { type: this.recorder?.mimeType || 'audio/webm' });
        this.stream?.getTracks().forEach((t) => t.stop());
        this.stream = null;
        this.recorder = null;
        resolve(blob);
      };
      this.recorder.onerror = () => reject(new Error('Audio recording failed.'));
      this.recorder.stop();
    });
  }
}
