import React, { useEffect, useRef, useState } from 'react';
import {
  AlarmClock,
  AlertTriangle,
  Bell,
  CalendarPlus,
  Check,
  Clock,
  Flame,
  Loader2,
  Lock,
  Mic,
  RefreshCw,
  Save,
  Settings,
  Square,
  Trash2,
  Zap,
} from 'lucide-react';
import {
  AcademicItem,
  AiMemoryProfile,
  DailyHistoryEntry,
  DiagnosticResult,
  FocusWindowPref,
  RescheduleEntry,
  ScheduleBlock,
  TimetableSlot,
} from '../types/core';
import { apiRescheduleDay } from '../lib/apiClient';
import { formatAiMemoryForPrompt } from '../lib/aiBridge';
import {
  blockDurationMins,
  calculateStreakDays,
  hasOverlapWithAny,
  sortBlocksChronologically,
  studyMinsToTime,
  timeToStudyMins,
} from '../lib/scheduleEngine';
import {
  addCalendarEventNativeOrIcs,
  checkExactAlarmPermission,
  isNativeAndroid,
  openAndroidExactAlarmSettings,
  scheduleBlockNotificationSafe,
  scheduleNativeAlarm,
  triggerLightHaptic,
  VoiceNoteRecorder,
} from '../lib/nativeBridge';

interface TodayCockpitProps {
  blocks: ScheduleBlock[];
  overflowBlocks: ScheduleBlock[];
  dailyHistory: DailyHistoryEntry[];
  timetable: TimetableSlot[];
  academicItems: AcademicItem[];
  result: DiagnosticResult;
  aiMemory: AiMemoryProfile | null;
  sleepTime: string;
  preferredFocusWindow: FocusWindowPref;
  rescheduleLog: RescheduleEntry[];
  onToggleBlockDone: (blockId: string) => void;
  onUpdateSchedule: (blocks: ScheduleBlock[], logEntry?: RescheduleEntry) => void;
  onEditBlockTime: (blockId: string, newStart: string, newDurationMins: number) => void;
  onDeleteBlock: (blockId: string) => void;
  onMoveOverflowToToday: (blockId: string) => void;
  onDismissOverflow: (blockId: string) => void;
  onRebuildFromTimetable: () => void;
  onChangeSleepTime: (hhmm: string) => void;
  onChangePreferredWindow: (pref: FocusWindowPref) => void;
}

export const TodayCockpit: React.FC<TodayCockpitProps> = ({
  blocks,
  overflowBlocks,
  dailyHistory,
  academicItems,
  result,
  aiMemory,
  sleepTime,
  preferredFocusWindow,
  rescheduleLog,
  onToggleBlockDone,
  onUpdateSchedule,
  onEditBlockTime,
  onDeleteBlock,
  onMoveOverflowToToday,
  onDismissOverflow,
  onRebuildFromTimetable,
  onChangeSleepTime,
  onChangePreferredWindow,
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
  const [exactAlarmAllowed, setExactAlarmAllowed] = useState(true);

  // 1-Tap Inline Block Time Editor
  const [editingBlockId, setEditingBlockId] = useState<string | null>(null);
  const [editStart, setEditStart] = useState('17:00');
  const [editDur, setEditDur] = useState(40);
  const [timeCollisionWarn, setTimeCollisionWarn] = useState('');

  const recorderRef = useRef<VoiceNoteRecorder | null>(null);

  useEffect(() => {
    if (isNativeAndroid()) {
      checkExactAlarmPermission().then(setExactAlarmAllowed).catch(() => {});
    }
  }, []);

  const completedCount = blocks.filter((b) => b.done).length;
  const completionPct = blocks.length > 0 ? Math.round((completedCount / blocks.length) * 100) : 0;
  const streakDays = calculateStreakDays(dailyHistory, blocks);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3800);
  };

  const handleToggleDone = async (block: ScheduleBlock) => {
    await triggerLightHaptic();
    if (!block.done) {
      setFlashedId(block.id);
      setTimeout(() => setFlashedId(null), 700);
    }
    onToggleBlockDone(block.id);
  };

  const startInlineTimeEdit = (block: ScheduleBlock) => {
    setEditingBlockId(block.id);
    setEditStart(block.start);
    setEditDur(blockDurationMins(block));
    setTimeCollisionWarn('');
  };

  const handleSaveInlineTime = (block: ScheduleBlock) => {
    const startMin = timeToStudyMins(editStart, true);
    const endMin = startMin + Math.max(15, Math.min(180, editDur));
    const lockedBlocks = blocks.filter((b) => b.locked);
    if (hasOverlapWithAny(startMin, endMin, lockedBlocks, block.id)) {
      setTimeCollisionWarn('That time collides with a locked lecture! Pick an open slot.');
      return;
    }
    onEditBlockTime(block.id, editStart, editDur);
    setEditingBlockId(null);
    setTimeCollisionWarn('');
    showToast(`Moved block to ${editStart}–${studyMinsToTime(endMin)}.`);
  };

  const handleNotifyBlock = async (block: ScheduleBlock) => {
    try {
      const [hStr, mStr] = (block.start || '09:00').split(':');
      const target = new Date();
      target.setHours(Number(hStr) || 9, Number(mStr) || 0, 0, 0);
      if (target.getTime() <= Date.now()) {
        target.setTime(Date.now() + 60_000);
      }
      const msg = await scheduleBlockNotificationSafe(
        Math.floor(Math.random() * 900000) + 1000,
        `Core Block: ${block.start}`,
        block.title,
        target
      );
      showToast(msg);
    } catch (err: any) {
      setRescheduleError(err?.message || 'Could not schedule reminder.');
    }
  };

  const handleSetBlockAlarm = async (block: ScheduleBlock) => {
    try {
      const [hStr, mStr] = (block.start || '08:00').split(':');
      const msg = await scheduleNativeAlarm(Number(hStr) || 8, Number(mStr) || 0, block.title);
      showToast(msg);
    } catch (err: any) {
      setRescheduleError(err?.message || 'Could not open Clock Alarm.');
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
        durationMins: blockDurationMins(block),
      });
      showToast(msg);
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
      showToast('Voice note captured! Tap Recalculate Remaining Hours below.');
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
        aiMemoryContext: formatAiMemoryForPrompt(aiMemory),
        currentBlocks: blocks,
        upcomingDeadlines,
      });

      const entry: RescheduleEntry = {
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        disruption: res.understood_disruption || disruptionText.trim() || 'Voice disruption',
        recoveryStrategy: res.recovery_strategy,
        rolledToTomorrow: res.rolled_to_tomorrow || [],
      };

      onUpdateSchedule(sortBlocksChronologically(res.updated_blocks || blocks), entry);
      setDisruptionText('');
      setAudioBlob(null);
      setDisruptionOpen(false);
      showToast('Day recalculated cleanly without overlapping blocks.');
    } catch (err: any) {
      setRescheduleError(err?.message || 'Rescheduler could not reach backend server.');
    } finally {
      setRescheduling(false);
    }
  };

  return (
    <div className="anim-enter">
      {/* Android 14+ Exact Alarm Permission Helper */}
      {isNativeAndroid() && !exactAlarmAllowed && (
        <div className="surface-card" style={{ borderColor: 'var(--warn-amber)', padding: '0.9rem 1.1rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.6rem' }}>
            <span style={{ fontSize: '0.82rem', color: 'var(--warn-amber)' }}>
              Android 14+ paused exact-minute reminders for new apps.
            </span>
            <button
              type="button"
              className="btn-secondary"
              onClick={async () => {
                await openAndroidExactAlarmSettings();
                setTimeout(() => checkExactAlarmPermission().then(setExactAlarmAllowed), 1500);
              }}
              style={{ minHeight: 34, fontSize: '0.76rem' }}
            >
              <Settings size={13} /> Allow Exact Alarms
            </button>
          </div>
        </div>
      )}

      {/* Header Telemetry & Prominent "Something Came Up" Trigger */}
      <div className="surface-card accent-border">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.75rem' }}>
          <div>
            <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap', marginBottom: '0.45rem' }}>
              <span className="kicker" style={{ marginBottom: 0 }}>
                <Zap size={12} /> Today&apos;s Conflict-Free Timeline
              </span>
              <span className="font-mono" style={{ fontSize: '0.74rem', color: 'var(--accent-lime)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <Flame size={13} /> {streakDays}d Streak
              </span>
            </div>
            <h2>
              {completedCount} of {blocks.length} blocks done <em>({completionPct}%)</em>
            </h2>
          </div>

          <button
            type="button"
            className="btn-secondary"
            onClick={() => setDisruptionOpen((v) => !v)}
            style={{ borderColor: 'var(--warn-amber)', color: 'var(--warn-amber)' }}
          >
            <AlertTriangle size={15} /> Something Came Up
          </button>
        </div>

        <div className="progress-track" style={{ marginTop: '0.85rem', marginBottom: '0.75rem' }}>
          <div className="progress-fill" style={{ width: `${Math.max(4, completionPct)}%` }} />
        </div>

        {/* Preferred Focus Window + Sleep Cutoff + Rebuild */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.55rem' }}>
          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', alignItems: 'center' }}>
            <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>Auto-slot window:</span>
            {(['morning', 'afternoon', 'evening', 'balanced'] as FocusWindowPref[]).map((w) => (
              <button
                key={w}
                type="button"
                className={preferredFocusWindow === w ? 'btn-primary' : 'btn-ghost'}
                onClick={() => onChangePreferredWindow(w)}
                style={{ minHeight: 30, padding: '0.15rem 0.55rem', fontSize: '0.72rem', textTransform: 'capitalize' }}
              >
                {w}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.76rem', color: 'var(--text-muted)' }}>
              Sleep:
              <input
                type="time"
                value={sleepTime}
                onChange={(e) => onChangeSleepTime(e.target.value)}
                className="input-field"
                style={{ width: 'auto', minHeight: 32, padding: '0.2rem 0.45rem', fontSize: '0.76rem' }}
              />
            </label>
            <button type="button" className="btn-ghost" onClick={onRebuildFromTimetable} style={{ minHeight: 32, fontSize: '0.74rem' }}>
              <RefreshCw size={12} /> Auto-Build Today
            </button>
          </div>
        </div>

        {/* Dynamic "Something Came Up" Rescheduler Drawer */}
        {disruptionOpen && (
          <div className="inset-panel anim-enter" style={{ marginTop: '1rem', borderColor: 'var(--warn-amber)' }}>
            <span className="font-mono" style={{ fontSize: '0.72rem', color: 'var(--warn-amber)', display: 'block', marginBottom: '0.35rem' }}>
              DYNAMIC RESCHEDULER — PROTECT YOUR DAY WITHOUT GUILT
            </span>
            <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', marginBottom: '0.65rem' }}>
              Speak or type what disrupted your schedule. Core protects 48h deadlines + active 10X tasks and rolls low-priority items cleanly to tomorrow.
            </p>
            <textarea
              className="textarea-field"
              rows={2}
              value={disruptionText}
              onChange={(e) => setDisruptionText(e.target.value)}
              placeholder="e.g., MEE 414 lecturer extended class till 4 PM and NEPA took light..."
            />
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.55rem', marginTop: '0.65rem' }}>
              <button type="button" className={recording ? 'btn-danger' : 'btn-secondary'} onClick={handleToggleDisruptionMic}>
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

        {rescheduleError && <div className="error-banner">{rescheduleError}</div>}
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

      {/* Time-Blocked Conflict-Free Execution List */}
      {blocks.length === 0 ? (
        <div className="surface-card" style={{ textAlign: 'center', padding: '2rem 1.25rem' }}>
          <p style={{ color: 'var(--text-secondary)', marginBottom: '0.9rem' }}>
            Your Today timeline is empty. Scan your timetable in <strong>Academics</strong> and build a 12-month roadmap in <strong>Goals</strong>, then tap Auto-Build Today.
          </p>
          <button type="button" className="btn-primary" onClick={onRebuildFromTimetable}>
            Auto-Build Today&apos;s Conflict-Free Schedule
          </button>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginBottom: '1rem' }}>
          {blocks.map((block) => {
            const useMin = Boolean(minModeIds[block.id]);
            const isFlashing = flashedId === block.id;
            const isEditingTime = editingBlockId === block.id;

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
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem' }}>
                    {!block.locked ? (
                      <button
                        type="button"
                        className="btn-ghost font-mono"
                        onClick={() => startInlineTimeEdit(block)}
                        style={{
                          minHeight: 30,
                          padding: '0.15rem 0.55rem',
                          fontSize: '0.74rem',
                          color: 'var(--accent-lime)',
                          borderColor: 'var(--border-forest)',
                        }}
                      >
                        <Clock size={12} /> {block.start}–{block.end} (Edit)
                      </button>
                    ) : (
                      <span className="font-mono" style={{ fontSize: '0.76rem', color: 'var(--accent-lime)' }}>
                        {block.start}–{block.end}
                      </span>
                    )}
                    <span className="font-mono" style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                      {block.category.replace('_', ' ').toUpperCase()}
                    </span>
                  </div>

                  {block.locked ? (
                    <span className="font-mono" style={{ fontSize: '0.7rem', color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <Lock size={11} /> LOCKED
                    </span>
                  ) : (
                    <button
                      type="button"
                      className="btn-ghost"
                      onClick={() => onDeleteBlock(block.id)}
                      aria-label="Remove block"
                      style={{ minHeight: 28, padding: '0.15rem 0.45rem' }}
                    >
                      <Trash2 size={12} />
                    </button>
                  )}
                </div>

                {/* 1-Tap Inline Time Editor */}
                {isEditingTime && (
                  <div className="inset-panel anim-enter" style={{ marginBottom: '0.7rem', borderColor: 'var(--accent-lime)' }}>
                    <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
                      <label style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                        Start:
                        <input
                          type="time"
                          className="input-field"
                          value={editStart}
                          onChange={(e) => setEditStart(e.target.value)}
                          style={{ width: 'auto', minHeight: 34, marginLeft: 6, padding: '0.2rem 0.45rem', fontSize: '0.8rem' }}
                        />
                      </label>
                      <label style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                        Mins:
                        <input
                          type="number"
                          min={15}
                          max={180}
                          step={5}
                          className="input-field"
                          value={editDur}
                          onChange={(e) => setEditDur(Number(e.target.value) || 35)}
                          style={{ width: 74, minHeight: 34, marginLeft: 6, padding: '0.2rem 0.45rem', fontSize: '0.8rem' }}
                        />
                      </label>
                      <button type="button" className="btn-primary" onClick={() => handleSaveInlineTime(block)} style={{ minHeight: 34, fontSize: '0.78rem' }}>
                        <Save size={13} /> Move
                      </button>
                      <button type="button" className="btn-ghost" onClick={() => setEditingBlockId(null)} style={{ minHeight: 34 }}>
                        Cancel
                      </button>
                    </div>
                    {timeCollisionWarn && (
                      <p style={{ fontSize: '0.76rem', color: '#ff8a86', marginTop: '0.45rem' }}>{timeCollisionWarn}</p>
                    )}
                  </div>
                )}

                <div
                  style={{
                    fontSize: '1.04rem',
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
                    style={{ minHeight: 36, padding: '0.35rem 0.85rem', fontSize: '0.8rem' }}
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

                  <button type="button" className="btn-ghost" onClick={() => handleNotifyBlock(block)}>
                    <Bell size={13} /> Nudge
                  </button>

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

      {/* "FITS TOMORROW / UNSCHEDULED" OVERFLOW TRAY (Never stacks duplicate times!) */}
      {overflowBlocks.length > 0 && (
        <div className="surface-card" style={{ borderColor: 'rgba(229, 169, 60, 0.4)' }}>
          <span className="kicker warn" style={{ marginBottom: '0.4rem' }}>
            FITS TOMORROW / OVERFLOW TRAY ({overflowBlocks.length})
          </span>
          <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginBottom: '0.75rem' }}>
            Your day is packed around locked lectures and your sleep cutoff. Instead of stacking duplicate times, Core parked these cleanly here:
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            {overflowBlocks.map((ob) => (
              <div key={ob.id} className="inset-panel" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                <div>
                  <strong style={{ fontSize: '0.86rem' }}>{ob.title}</strong>
                  <span className="font-mono" style={{ display: 'block', fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                    ~{ob.durationMins || 35} min • {ob.category.replace('_', ' ')}
                  </span>
                </div>
                <div style={{ display: 'flex', gap: '0.4rem' }}>
                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={() => onMoveOverflowToToday(ob.id)}
                    style={{ minHeight: 32, fontSize: '0.74rem', color: 'var(--accent-lime)' }}
                  >
                    Try Slot Today
                  </button>
                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={() => onDismissOverflow(ob.id)}
                    style={{ minHeight: 32, fontSize: '0.74rem' }}
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
