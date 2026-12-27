import React, { useRef, useState } from 'react';
import {
  AlarmClock,
  AlertTriangle,
  CalendarPlus,
  Check,
  Loader2,
  Lock,
  Mic,
  RefreshCw,
  Square,
  Zap,
} from 'lucide-react';
import {
  AcademicItem,
  DiagnosticResult,
  RescheduleEntry,
  ScheduleBlock,
  TimetableSlot,
} from '../types/core';
import { apiRescheduleDay } from '../lib/apiClient';
import {
  addCalendarEventNativeOrIcs,
  scheduleNativeAlarm,
  triggerLightHaptic,
  VoiceNoteRecorder,
} from '../lib/nativeBridge';

interface TodayCockpitProps {
  blocks: ScheduleBlock[];
  timetable: TimetableSlot[];
  academicItems: AcademicItem[];
  result: DiagnosticResult;
  sleepTime: string;
  rescheduleLog: RescheduleEntry[];
  onToggleBlockDone: (blockId: string) => void;
  onUpdateSchedule: (blocks: ScheduleBlock[], logEntry?: RescheduleEntry) => void;
  onRebuildFromTimetable: () => void;
  onChangeSleepTime: (hhmm: string) => void;
}

export const TodayCockpit: React.FC<TodayCockpitProps> = ({
  blocks,
  academicItems,
  result,
  sleepTime,
  rescheduleLog,
  onToggleBlockDone,
  onUpdateSchedule,
  onRebuildFromTimetable,
  onChangeSleepTime,
}) => {
  const [disruptionOpen, setDisruptionOpen] = useState(false);
  const [disruptionText, setDisruptionText] = useState('');
  const [recording, setRecording] = useState(false);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [rescheduling, setRescheduling] = useState(false);
  const [rescheduleError, setRescheduleError] = useState('');
  const [toastMsg, setToastMsg] = useState('');
  const [flashedId, setFlashedId] = useState<string | null>(null);
  const [minModeIds, setMinModeIds] = useState<Record<string, boolean>>({});
  const recorderRef = useRef<VoiceNoteRecorder | null>(null);

  const completedCount = blocks.filter((b) => b.done).length;
  const completionPct = blocks.length > 0 ? Math.round((completedCount / blocks.length) * 100) : 0;

  const handleToggleDone = async (block: ScheduleBlock) => {
    await triggerLightHaptic();
    if (!block.done) {
      setFlashedId(block.id);
      setTimeout(() => setFlashedId(null), 700);
    }
    onToggleBlockDone(block.id);
  };

  const handleSetBlockAlarm = async (block: ScheduleBlock) => {
    try {
      const [hStr, mStr] = (block.start || '08:00').split(':');
      const msg = await scheduleNativeAlarm(Number(hStr) || 8, Number(mStr) || 0, block.title);
      setToastMsg(msg);
      setTimeout(() => setToastMsg(''), 3500);
    } catch (err: any) {
      setRescheduleError(err?.message || 'Could not set alarm.');
    }
  };

  const handleSyncBlockCalendar = async (block: ScheduleBlock) => {
    try {
      const [hStr, mStr] = (block.start || '09:00').split(':');
      const startDate = new Date();
      startDate.setHours(Number(hStr) || 9, Number(mStr) || 0, 0, 0);
      const msg = await addCalendarEventNativeOrIcs({
        title: block.title,
        description: `Core Student OS (${block.category})`,
        startDate,
        durationMins: 45,
      });
      setToastMsg(msg);
      setTimeout(() => setToastMsg(''), 3500);
    } catch (err: any) {
      setRescheduleError(err?.message || 'Could not sync calendar.');
    }
  };

  const handleToggleDisruptionMic = async () => {
    setRescheduleError('');
    if (!recording) {
      try {
        await triggerLightHaptic();
        recorderRef.current = new VoiceNoteRecorder();
        await recorderRef.current.start();
        setRecording(true);
      } catch (err: any) {
        setRescheduleError(err?.message || 'Microphone access denied.');
      }
      return;
    }
    setRecording(false);
    try {
      const blob = await recorderRef.current!.stop();
      setAudioBlob(blob);
      setToastMsg('Voice note captured! Tap Recalculate My Day below.');
    } catch (err: any) {
      setRescheduleError(err?.message || 'Failed to save audio.');
    }
  };

  const handleRunReschedule = async () => {
    if (!disruptionText.trim() && !audioBlob) return;
    setRescheduling(true);
    setRescheduleError('');
    const now = new Date();
    const currentTimeHhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

    try {
      const upcomingDeadlines = academicItems
        .filter((i) => i.dueAtIso)
        .map((i) => ({ course: i.courseCode, title: i.title, due: i.dueAtIso }));

      const res = await apiRescheduleDay({
        disruptionText: disruptionText.trim(),
        audioBlob,
        currentTimeHhmm,
        sleepTimeHhmm: sleepTime,
        coreColors: result.coreLabel,
        armorType: result.armorLabel,
        currentBlocks: blocks,
        upcomingDeadlines,
      });

      const entry: RescheduleEntry = {
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        disruption: res.understood_disruption || disruptionText.trim() || 'Voice disruption',
        recoveryStrategy: res.recovery_strategy,
        rolledToTomorrow: res.rolled_to_tomorrow || [],
      };

      onUpdateSchedule(res.updated_blocks || blocks, entry);
      setDisruptionText('');
      setAudioBlob(null);
      setDisruptionOpen(false);
      setToastMsg('Day recalculated cleanly. Critical deadlines and 10X priorities protected.');
    } catch (err: any) {
      setRescheduleError(err?.message || 'Rescheduler could not reach backend server.');
    } finally {
      setRescheduling(false);
    }
  };

  return (
    <div className="anim-enter">
      {/* Header Telemetry & Prominent "Something Came Up" Trigger */}
      <div className="surface-card accent-border">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.75rem' }}>
          <div>
            <span className="kicker">
              <Zap size={12} /> Today&apos;s Execution Timeline
            </span>
            <h2>
              {completedCount} of {blocks.length} blocks finished <em>({completionPct}%)</em>
            </h2>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setDisruptionOpen((v) => !v)}
              style={{ borderColor: 'var(--warn-amber)', color: 'var(--warn-amber)' }}
            >
              <AlertTriangle size={15} /> Something Came Up
            </button>
          </div>
        </div>

        <div className="progress-track" style={{ marginTop: '0.9rem', marginBottom: '0.6rem' }}>
          <div className="progress-fill" style={{ width: `${Math.max(5, completionPct)}%` }} />
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
          <button type="button" className="btn-ghost" onClick={onRebuildFromTimetable}>
            <RefreshCw size={13} /> Sync Today&apos;s Lectures & 10X Tasks
          </button>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
            Sleep cutoff:
            <input
              type="time"
              value={sleepTime}
              onChange={(e) => onChangeSleepTime(e.target.value)}
              className="input-field"
              style={{ width: 'auto', minHeight: 34, padding: '0.25rem 0.5rem', fontSize: '0.78rem' }}
            />
          </label>
        </div>

        {/* Dynamic "Something Came Up" Rescheduler Drawer */}
        {disruptionOpen && (
          <div className="inset-panel anim-enter" style={{ marginTop: '1rem', borderColor: 'var(--warn-amber)' }}>
            <span className="font-mono" style={{ fontSize: '0.72rem', color: 'var(--warn-amber)', display: 'block', marginBottom: '0.35rem' }}>
              DYNAMIC RESCHEDULER — PROTECT YOUR DAY WITHOUT GUILT
            </span>
            <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', marginBottom: '0.65rem' }}>
              Speak or type what disrupted your schedule (e.g., &ldquo;MEE 314 lecturer extended class till 4 PM and NEPA took light&rdquo;). Core protects imminent deadlines + your 10X focus and rolls low-priority items cleanly to tomorrow.
            </p>
            <textarea
              className="textarea-field"
              rows={2}
              value={disruptionText}
              onChange={(e) => setDisruptionText(e.target.value)}
              placeholder="What came up right now?"
            />
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.55rem', marginTop: '0.65rem' }}>
              <button
                type="button"
                className={recording ? 'btn-danger' : 'btn-secondary'}
                onClick={handleToggleDisruptionMic}
              >
                {recording ? (
                  <>
                    <Square size={14} /> Stop Voice Note
                  </>
                ) : (
                  <>
                    <Mic size={14} /> {audioBlob ? 'Re-record Voice Note' : 'Speak What Happened'}
                  </>
                )}
              </button>
              <button
                type="button"
                className="btn-primary"
                disabled={rescheduling || (!disruptionText.trim() && !audioBlob)}
                onClick={handleRunReschedule}
              >
                {rescheduling ? (
                  <>
                    <Loader2 size={15} /> Recalculating Day...
                  </>
                ) : (
                  'Recalculate Remaining Hours'
                )}
              </button>
            </div>
          </div>
        )}

        {toastMsg && (
          <div className="inset-panel" style={{ marginTop: '0.85rem', borderColor: 'var(--accent-lime)', color: 'var(--accent-lime)', fontSize: '0.84rem' }}>
            {toastMsg}
          </div>
        )}

        {rescheduleError && (
          <div className="error-banner">
            <span>{rescheduleError}</span>
          </div>
        )}
      </div>

      {/* Latest Reschedule Summary */}
      {rescheduleLog.length > 0 && (
        <div className="surface-card" style={{ borderColor: 'var(--border-forest)' }}>
          <span className="kicker subtle" style={{ marginBottom: '0.35rem' }}>
            LATEST RECOVERY ({rescheduleLog[0].timestamp})
          </span>
          <p style={{ fontSize: '0.86rem', color: 'var(--text-primary)', marginBottom: '0.35rem' }}>
            <strong>Adjusted for:</strong> {rescheduleLog[0].disruption}
          </p>
          <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>{rescheduleLog[0].recoveryStrategy}</p>
          {rescheduleLog[0].rolledToTomorrow.length > 0 && (
            <p className="font-mono" style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: '0.45rem' }}>
              Rolled cleanly to tomorrow: {rescheduleLog[0].rolledToTomorrow.join(' • ')}
            </p>
          )}
        </div>
      )}

      {/* Time-Blocked Execution List */}
      {blocks.length === 0 ? (
        <div className="surface-card" style={{ textAlign: 'center', padding: '2rem 1.25rem' }}>
          <p style={{ color: 'var(--text-secondary)', marginBottom: '0.9rem' }}>
            Your Today timeline is empty. Add your weekly lectures in <strong>Academics</strong> and build your first 10X goal in <strong>4 Pillars</strong>, then tap Sync.
          </p>
          <button type="button" className="btn-primary" onClick={onRebuildFromTimetable}>
            Populate Today&apos;s Schedule
          </button>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {blocks.map((block) => {
            const useMin = Boolean(minModeIds[block.id]);
            const isFlashing = flashedId === block.id;
            return (
              <div
                key={block.id}
                className={`surface-card ${isFlashing ? 'anim-lime-flash' : ''}`}
                style={{
                  marginBottom: 0,
                  borderColor: block.done
                    ? 'var(--accent-lime)'
                    : block.category === 'deadline'
                      ? 'var(--warn-amber)'
                      : block.category === '10x_focus'
                        ? 'var(--border-forest)'
                        : 'var(--border-subtle)',
                  opacity: block.done ? 0.68 : 1,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.45rem' }}>
                  <span className="font-mono" style={{ fontSize: '0.76rem', color: 'var(--accent-lime)' }}>
                    {block.start}–{block.end} • {block.category.replace('_', ' ').toUpperCase()}
                  </span>
                  {block.locked && (
                    <span className="font-mono" style={{ fontSize: '0.7rem', color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <Lock size={11} /> LOCKED
                    </span>
                  )}
                </div>

                <div
                  style={{
                    fontSize: '1.08rem',
                    fontWeight: 600,
                    textDecoration: block.done ? 'line-through' : 'none',
                    marginBottom: '0.75rem',
                  }}
                >
                  {useMin && block.twoMinFallback ? `[2-MIN] ${block.twoMinFallback}` : block.title}
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
                  <button
                    type="button"
                    className={block.done ? 'btn-ghost' : 'btn-primary'}
                    onClick={() => handleToggleDone(block)}
                    style={{ minHeight: 38, padding: '0.4rem 0.9rem', fontSize: '0.82rem' }}
                  >
                    <Check size={14} /> {block.done ? 'Completed' : 'Done'}
                  </button>

                  {block.twoMinFallback && !block.done && (
                    <button
                      type="button"
                      className="btn-ghost"
                      onClick={() => setMinModeIds((p) => ({ ...p, [block.id]: !p[block.id] }))}
                    >
                      {useMin ? 'Full Task' : '2-Min Version'}
                    </button>
                  )}

                  <button type="button" className="btn-ghost" onClick={() => handleSetBlockAlarm(block)}>
                    <AlarmClock size={13} /> Alarm
                  </button>

                  <button type="button" className="btn-ghost" onClick={() => handleSyncBlockCalendar(block)}>
                    <CalendarPlus size={13} /> Calendar
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
