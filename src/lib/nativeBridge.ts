import { Capacitor, registerPlugin } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { LocalNotifications } from '@capacitor/local-notifications';
import { Share } from '@capacitor/share';
import { SharedIntentPayload } from '../types/core';

interface CoreNativePluginInterface {
  getPendingShare(): Promise<{ share: SharedIntentPayload | null }>;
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

export async function savePngToDevice(dataUrl: string, fileName: string): Promise<string> {
  const cleanBase64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;

  if (isNativeAndroid()) {
    await CoreNative.saveImageToGallery({ base64: cleanBase64, fileName });
    return 'Saved to Gallery (Pictures/Core).';
  }

  // Standard desktop/mobile browser download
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

export async function scheduleNativeAlarm(hour: number, minute: number, label: string): Promise<string> {
  if (isNativeAndroid()) {
    try {
      await CoreNative.setAlarm({ hour, minute, label });
      return 'Opened Android Alarm app with your execution block prefilled.';
    } catch (err: any) {
      throw new Error(err?.message || 'Failed to invoke Android Alarm app.');
    }
  }

  downloadIcsReminder(label, hour, minute, 'Core 10X Execution Alarm');
  return 'Browser mode: downloaded a calendar alarm (.ics) file. Install the Android APK for direct Clock Alarm control.';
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

export async function scheduleLocalReminderNotification(
  id: number,
  title: string,
  body: string,
  triggerAt: Date
): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    const perms = await LocalNotifications.requestPermissions();
    if (perms.display !== 'granted') return;
    await LocalNotifications.schedule({
      notifications: [
        {
          id,
          title,
          body,
          schedule: { at: triggerAt, allowWhileIdle: true },
        },
      ],
    });
  } catch {
    // Permission declined or unsupported
  }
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
