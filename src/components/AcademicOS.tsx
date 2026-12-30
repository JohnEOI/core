import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  CalendarPlus,
  Camera,
  Check,
  CheckCircle2,
  ClipboardPaste,
  Edit3,
  FileText,
  GraduationCap,
  Image as ImageIcon,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Trash2,
} from 'lucide-react';
import {
  AcademicItem,
  AiMemoryProfile,
  PdfReadingChunk,
  ScheduleBlock,
  SharedIntentPayload,
  TimetableSlot,
} from '../types/core';
import {
  apiGenerateStudyQuiz,
  apiGradeStudyQuiz,
  apiIngestCourseRep,
  apiIngestLecturePdf,
  apiScanTimetableFile,
} from '../lib/apiClient';
import {
  addCalendarEventNativeOrIcs,
  readSharedFileAsBase64,
  readSharedFileAsFileObject,
} from '../lib/nativeBridge';

interface AcademicOSProps {
  timetable: TimetableSlot[];
  academicItems: AcademicItem[];
  aiMemory: AiMemoryProfile | null;
  pendingShare: SharedIntentPayload | null;
  onClearPendingShare: () => void;
  onAddTimetableSlots: (slots: TimetableSlot[]) => void;
  onDeleteTimetableSlot: (id: string) => void;
  onAddAcademicItem: (item: AcademicItem, autoTasks?: Omit<ScheduleBlock, 'start' | 'end'>[]) => void;
  onUpdateAcademicItem: (item: AcademicItem) => void;
  onSlotTaskIntoToday: (task: Omit<ScheduleBlock, 'start' | 'end'>) => { slotted: boolean; timeRange?: string };
}

interface ReviewTimetableDraft {
  checked: boolean;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  courseCode: string;
  title: string;
  difficulty: number;
}

const DAYS_OF_WEEK = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const AcademicOS: React.FC<AcademicOSProps> = ({
  timetable,
  academicItems,
  aiMemory,
  pendingShare,
  onClearPendingShare,
  onAddTimetableSlots,
  onDeleteTimetableSlot,
  onAddAcademicItem,
  onUpdateAcademicItem,
  onSlotTaskIntoToday,
}) => {
  const [subTab, setSubTab] = useState<'courserep' | 'pdfs' | 'timetable'>('courserep');

  // Course-rep parser state
  const [repText, setRepText] = useState('');
  const [repImageB64, setRepImageB64] = useState<string | null>(null);
  const [repImageMime, setRepImageMime] = useState('image/jpeg');
  const [repImageName, setRepImageName] = useState('');
  const [parsingRep, setParsingRep] = useState(false);
  const [repError, setRepError] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [editingDueId, setEditingDueId] = useState<string | null>(null);
  const [editDueValue, setEditDueValue] = useState('');

  // PDF upload state
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [pdfCourseCode, setPdfCourseCode] = useState('');
  const [pdfExamDate, setPdfExamDate] = useState('');
  const [parsingPdf, setParsingPdf] = useState(false);
  const [pdfError, setPdfError] = useState('');

  // Closed-Book Active Recall Quiz state
  const [activeQuizCtx, setActiveQuizCtx] = useState<{
    item: AcademicItem;
    chunk: PdfReadingChunk;
    questions: any[];
  } | null>(null);
  const [quizAnswers, setQuizAnswers] = useState<Record<string, any>>({});
  const [quizLoading, setQuizLoading] = useState(false);
  const [quizGrading, setQuizGrading] = useState(false);
  const [quizResult, setQuizResult] = useState<any>(null);
  const [quizError, setQuizError] = useState('');

  // Timetable Scanner + Review Checkboxes State
  const defaultFilter = [aiMemory?.academicLevel, aiMemory?.universityAndDept, ...(aiMemory?.coursesOrMajor || []).slice(0, 5)]
    .filter(Boolean)
    .join(', ');
  const [ttFilter, setTtFilter] = useState(defaultFilter);
  const [ttFile, setTtFile] = useState<File | null>(null);
  const [ttTextFallback, setTtTextFallback] = useState('');
  const [scanningTt, setScanningTt] = useState(false);
  const [ttError, setTtError] = useState('');
  const [ttReviewDrafts, setTtReviewDrafts] = useState<ReviewTimetableDraft[]>([]);
  const [manualTtOpen, setManualTtOpen] = useState(false);

  // Manual single timetable slot state
  const [slotDay, setSlotDay] = useState(1);
  const [slotStart, setSlotStart] = useState('08:00');
  const [slotEnd, setSlotEnd] = useState('10:00');
  const [slotCourse, setSlotCourse] = useState('');
  const [slotTitle, setSlotTitle] = useState('');
  const [slotDiff, setSlotDiff] = useState(3);

  // Safely consume incoming WhatsApp / Android Share Sheet payload (cache-file aware!)
  useEffect(() => {
    if (!pendingShare) return;
    let cancelled = false;

    const processShare = async () => {
      if (pendingShare.kind === 'text' && pendingShare.text) {
        setSubTab('courserep');
        setRepText(pendingShare.text);
        setStatusMsg('Received shared message from WhatsApp! Tap Parse & Auto-Schedule below.');
      } else if (pendingShare.kind === 'image') {
        try {
          const b64 = await readSharedFileAsBase64(pendingShare);
          if (cancelled) return;
          setSubTab('courserep');
          setRepImageB64(b64);
          setRepImageMime(pendingShare.mimeType || 'image/jpeg');
          setRepImageName(pendingShare.fileName || 'Shared screenshot');
          setStatusMsg('Received shared screenshot! Tap Parse & Auto-Schedule (or switch to Timetable Scan).');
        } catch (err: any) {
          setRepError(err?.message || 'Could not load shared screenshot from cache.');
        }
      } else if (pendingShare.kind === 'pdf') {
        try {
          const file = await readSharedFileAsFileObject(pendingShare, 'lecture-handout.pdf', 'application/pdf');
          if (cancelled) return;
          setSubTab('pdfs');
          setPdfFile(file);
          setStatusMsg(`Received shared PDF (${file.name})! Enter course code and tap Chunk & Schedule.`);
        } catch (err: any) {
          setPdfError(err?.message || 'Could not read shared PDF from cache.');
        }
      } else if (pendingShare.kind === 'error') {
        setRepError(pendingShare.error || 'Could not read shared file.');
      }
      if (!cancelled) onClearPendingShare();
    };

    processShare();
    return () => {
      cancelled = true;
    };
  }, [pendingShare, onClearPendingShare]);

  const handleImageFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setRepImageName(file.name);
    setRepImageMime(file.type || 'image/jpeg');
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const base64Part = result.includes(',') ? result.split(',')[1] : result;
      setRepImageB64(base64Part);
    };
    reader.readAsDataURL(file);
  };

  const handleParseCourseRep = async () => {
    if (!repText.trim() && !repImageB64) return;
    setParsingRep(true);
    setRepError('');
    setStatusMsg('');
    try {
      const parsed = await apiIngestCourseRep({
        text: repText.trim(),
        image_base64: repImageB64 || undefined,
        image_mime_type: repImageMime,
        timetable,
      });

      const newItem: AcademicItem = {
        id: `acad_${Date.now()}`,
        sourceType: repImageB64 ? 'screenshot' : 'course_rep_text',
        courseCode: parsed.course_code || 'COURSE',
        itemType: parsed.item_type || 'assignment',
        title: parsed.title || 'Parsed Course-Rep Deadline',
        dueAtIso: parsed.due_at_iso || null,
        deliverableSummary: parsed.deliverable_summary || '',
        prepBlocks: parsed.prep_blocks || [],
        masteryScore: 0,
        createdAt: new Date().toISOString(),
      };

      const autoTasks: Omit<ScheduleBlock, 'start' | 'end'>[] = (parsed.prep_blocks || [])
        .slice(0, 1)
        .map((pb: any, i: number) => ({
          id: `blk_prep_${Date.now()}_${i}`,
          title: `[${newItem.courseCode}] ${pb.title}`,
          category: 'deadline',
          locked: false,
          done: false,
          durationMins: pb.duration_mins || 45,
          alarmRecommended: true,
          dueAtIso: newItem.dueAtIso || undefined,
          twoMinFallback: `Open notes and list the first 2 requirements for ${newItem.title}`,
        }));

      onAddAcademicItem(newItem, autoTasks);
      setRepText('');
      setRepImageB64(null);
      setRepImageName('');
      setStatusMsg(
        `Scheduled "${newItem.courseCode}: ${newItem.title}" using your local timezone and auto-slotted prep into an open gap on Today!`
      );
    } catch (err: any) {
      setRepError(err?.message || 'Failed to parse course-rep broadcast. Check your internet connection.');
    } finally {
      setParsingRep(false);
    }
  };

  const handleSaveEditedDue = (item: AcademicItem) => {
    if (!editDueValue) return;
    onUpdateAcademicItem({
      ...item,
      dueAtIso: editDueValue.length === 16 ? `${editDueValue}:00` : editDueValue,
    });
    setEditingDueId(null);
    setStatusMsg(`Updated deadline for ${item.courseCode}.`);
  };

  const handleScanTimetable = async () => {
    if (!ttFile && !ttTextFallback.trim()) return;
    setScanningTt(true);
    setTtError('');
    setStatusMsg('');
    try {
      const res = await apiScanTimetableFile({
        file: ttFile,
        levelAndCoursesFilter: ttFilter.trim(),
        textFallback: ttTextFallback.trim(),
      });
      const drafts: ReviewTimetableDraft[] = (res.slots || []).map((s) => ({
        checked: true,
        dayOfWeek: Math.max(0, Math.min(6, Number(s.day_of_week) || 1)),
        startTime: s.start_time || '08:00',
        endTime: s.end_time || '10:00',
        courseCode: (s.course_code || 'CLASS').toUpperCase(),
        title: s.title || s.course_code || 'Lecture',
        difficulty: Math.max(1, Math.min(5, Number(s.difficulty) || 3)),
      }));

      if (drafts.length === 0) {
        setTtError('No matching classes found for that filter. Try loosening your level/course filter or upload a sharper image.');
      } else {
        setTtReviewDrafts(drafts);
        setStatusMsg(`Found ${drafts.length} classes! Uncheck any wrong ones or edit times below, then tap Lock Selected.`);
      }
    } catch (err: any) {
      setTtError(err?.message || 'Timetable scan failed. Wait a moment and retry.');
    } finally {
      setScanningTt(false);
    }
  };

  const handleCommitReviewedTimetable = () => {
    const selected: TimetableSlot[] = ttReviewDrafts
      .filter((d) => d.checked)
      .map((d, i) => ({
        id: `tt_scan_${Date.now()}_${i}`,
        dayOfWeek: d.dayOfWeek,
        startTime: d.startTime,
        endTime: d.endTime,
        courseCode: d.courseCode.trim().toUpperCase() || 'CLASS',
        title: d.title.trim() || d.courseCode,
        difficulty: d.difficulty,
        blockType: 'locked_lecture',
      }));

    if (selected.length === 0) {
      setTtError('Check at least one class slot before locking.');
      return;
    }

    onAddTimetableSlots(selected);
    setTtReviewDrafts([]);
    setTtFile(null);
    setTtTextFallback('');
    setStatusMsg(`Locked ${selected.length} classes into your weekly timetable! Core will never schedule tasks over them.`);
  };

  const handleUploadPdf = async () => {
    if (!pdfFile) return;
    setParsingPdf(true);
    setPdfError('');
    setStatusMsg('');
    try {
      const res = await apiIngestLecturePdf(pdfFile, pdfCourseCode.trim(), pdfExamDate);
      const newItem: AcademicItem = {
        id: `pdf_${Date.now()}`,
        sourceType: 'pdf',
        courseCode: res.course_code || pdfCourseCode || 'NOTE',
        itemType: 'lecture_note',
        title: res.file_name || pdfFile.name,
        dueAtIso: pdfExamDate ? `${pdfExamDate}T09:00:00` : null,
        totalPages: res.total_pages,
        chunks: res.chunks || [],
        masteryScore: 0,
        createdAt: new Date().toISOString(),
      };

      const firstChunk = newItem.chunks?.[0];
      const autoTasks: Omit<ScheduleBlock, 'start' | 'end'>[] = firstChunk
        ? [
            {
              id: `blk_pdf_${Date.now()}`,
              title: `[READ] ${firstChunk.title}`,
              category: 'reading',
              locked: false,
              done: false,
              durationMins: firstChunk.duration_mins || 35,
              alarmRecommended: true,
              twoMinFallback: `Skim page ${firstChunk.page_range.split('-')[0]} headings and write 3 key terms.`,
            },
          ]
        : [];

      onAddAcademicItem(newItem, autoTasks);
      setPdfFile(null);
      setPdfCourseCode('');
      setStatusMsg(`Split ${res.total_pages} pages into ${res.chunks.length} reading chunks and auto-slotted Chunk 1 into Today.`);
    } catch (err: any) {
      setPdfError(err?.message || 'Failed to ingest PDF handout.');
    } finally {
      setParsingPdf(false);
    }
  };

  const startClosedBookQuiz = async (item: AcademicItem, chunk: PdfReadingChunk) => {
    setQuizLoading(true);
    setQuizError('');
    setQuizResult(null);
    setQuizAnswers({});
    try {
      const res = await apiGenerateStudyQuiz({
        course_code: item.courseCode,
        chunk_title: chunk.title,
        chunk_text: chunk.excerpt,
      });
      setActiveQuizCtx({ item, chunk, questions: res.questions || [] });
    } catch (err: any) {
      setQuizError(err?.message || 'Could not generate Closed-Book test.');
    } finally {
      setQuizLoading(false);
    }
  };

  const submitClosedBookQuiz = async () => {
    if (!activeQuizCtx) return;
    setQuizGrading(true);
    setQuizError('');
    try {
      const formattedAnswers = activeQuizCtx.questions.map((q) => ({
        id: q.id,
        answer: quizAnswers[q.id] ?? '',
      }));
      const graded = await apiGradeStudyQuiz({
        course_code: activeQuizCtx.item.courseCode,
        chunk_title: activeQuizCtx.chunk.title,
        chunk_text: activeQuizCtx.chunk.excerpt,
        questions: activeQuizCtx.questions,
        user_answers: formattedAnswers,
      });
      setQuizResult(graded);

      const updatedChunks = (activeQuizCtx.item.chunks || []).map((c) =>
        c.id === activeQuizCtx.chunk.id
          ? { ...c, completed: true, mastery_score: graded.score_pct || 0 }
          : c
      );
      const avg = Math.round(
        updatedChunks.reduce((acc, c) => acc + (c.mastery_score || 0), 0) / Math.max(1, updatedChunks.length)
      );
      onUpdateAcademicItem({ ...activeQuizCtx.item, chunks: updatedChunks, masteryScore: avg });
    } catch (err: any) {
      setQuizError(err?.message || 'Failed to grade active recall test.');
    } finally {
      setQuizGrading(false);
    }
  };

  const handleSyncDeadlineToCalendar = async (item: AcademicItem) => {
    try {
      const dt = item.dueAtIso ? new Date(item.dueAtIso) : new Date(Date.now() + 86400_000);
      const msg = await addCalendarEventNativeOrIcs({
        title: `[${item.courseCode}] ${item.title}`,
        description: item.deliverableSummary || 'Core Academic Deadline',
        startDate: dt,
        durationMins: 60,
      });
      setStatusMsg(msg);
    } catch (err: any) {
      setRepError(err?.message || 'Calendar sync failed.');
    }
  };

  const handleAddManualTimetable = (e: React.FormEvent) => {
    e.preventDefault();
    if (!slotTitle.trim()) return;
    onAddTimetableSlots([
      {
        id: `tt_${Date.now()}`,
        dayOfWeek: slotDay,
        startTime: slotStart,
        endTime: slotEnd,
        courseCode: slotCourse.trim().toUpperCase() || 'CLASS',
        title: slotTitle.trim(),
        difficulty: slotDiff,
        blockType: 'locked_lecture',
      },
    ]);
    setSlotCourse('');
    setSlotTitle('');
    setStatusMsg('Added class slot to weekly timetable.');
  };

  const deadlineItems = academicItems.filter((i) => i.itemType !== 'lecture_note');
  const pdfItems = academicItems.filter((i) => i.itemType === 'lecture_note');

  return (
    <div className="anim-enter">
      {/* Mode Switcher */}
      <div className="surface-card">
        <span className="kicker">
          <GraduationCap size={12} /> Academic OS • Course-Rep Forward, Timetable Scan & PDFs
        </span>
        <div className="grid-3" style={{ marginTop: '0.25rem' }}>
          <button
            type="button"
            className={`tile-btn ${subTab === 'courserep' ? 'selected' : ''}`}
            onClick={() => setSubTab('courserep')}
          >
            <strong>Course-Rep Inbox</strong>
            <span>Forward WhatsApp texts or screenshots to auto-schedule deadlines.</span>
          </button>
          <button
            type="button"
            className={`tile-btn ${subTab === 'timetable' ? 'selected' : ''}`}
            onClick={() => setSubTab('timetable')}
          >
            <strong>Timetable Scan ({timetable.length})</strong>
            <span>Upload one photo or PDF of your department timetable to auto-lock classes.</span>
          </button>
          <button
            type="button"
            className={`tile-btn ${subTab === 'pdfs' ? 'selected' : ''}`}
            onClick={() => setSubTab('pdfs')}
          >
            <strong>PDFs & Recall Tests</strong>
            <span>Chunk lecture handouts & unlock closed-book quizzes.</span>
          </button>
        </div>

        {statusMsg && (
          <div className="inset-panel" style={{ marginTop: '0.9rem', borderColor: 'var(--accent-lime)', color: 'var(--accent-lime)', fontSize: '0.84rem' }}>
            <CheckCircle2 size={14} style={{ verticalAlign: 'middle', marginRight: 6 }} />
            {statusMsg}
          </div>
        )}
      </div>

      {/* SUB-TAB 1: COURSE-REP FORWARDING & EDITABLE DEADLINES */}
      {subTab === 'courserep' && (
        <>
          <div className="surface-card accent-border">
            <h3 style={{ marginBottom: '0.35rem' }}>Forward Course-Rep Broadcast or Screenshot</h3>
            <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '0.9rem' }}>
              Tap <strong>Share → Core</strong> straight from WhatsApp, or paste/attach below. Core uses your exact local timezone so late-night broadcasts never land on the wrong day.
            </p>

            <label className="field-label" htmlFor="rep-text-input">
              Course-Rep Message (Tests, Assignments, Shifted Classes)
            </label>
            <textarea
              id="rep-text-input"
              className="textarea-field"
              rows={3}
              value={repText}
              onChange={(e) => setRepText(e.target.value)}
              placeholder="e.g., Good evening, Dr. Bala shifted MEE 414 test to Friday 10 AM in LT2 and group assignment submission is Thursday 4 PM..."
            />

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem', alignItems: 'center', marginTop: '0.75rem' }}>
              <label className="btn-secondary" style={{ cursor: 'pointer' }}>
                <ImageIcon size={15} /> {repImageName || 'Attach Screenshot'}
                <input type="file" accept="image/*" onChange={handleImageFilePick} style={{ display: 'none' }} />
              </label>

              <button
                type="button"
                className="btn-primary"
                disabled={parsingRep || (!repText.trim() && !repImageB64)}
                onClick={handleParseCourseRep}
              >
                {parsingRep ? (
                  <>
                    <Loader2 size={16} /> Extracting Deadlines...
                  </>
                ) : (
                  <>
                    <ClipboardPaste size={16} /> Parse & Auto-Schedule
                  </>
                )}
              </button>
            </div>

            {repError && (
              <div className="error-banner">
                <span>{repError}</span>
                <button type="button" className="btn-ghost" onClick={handleParseCourseRep} style={{ alignSelf: 'flex-start' }}>
                  <RefreshCw size={13} /> Retry
                </button>
              </div>
            )}
          </div>

          {deadlineItems.map((item) => {
            const isEditingDue = editingDueId === item.id;
            return (
              <div key={item.id} className="surface-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.6rem', flexWrap: 'wrap' }}>
                  <div>
                    <span className="kicker warn" style={{ marginBottom: '0.3rem' }}>
                      {item.courseCode} • {item.itemType.toUpperCase()}
                    </span>
                    <h3>{item.title}</h3>
                    {!isEditingDue ? (
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', marginTop: '0.2rem' }}>
                        <span className="font-mono" style={{ fontSize: '0.78rem', color: 'var(--accent-lime)' }}>
                          Due: {item.dueAtIso ? new Date(item.dueAtIso).toLocaleString() : 'No date set'}
                        </span>
                        <button
                          type="button"
                          className="btn-ghost"
                          onClick={() => {
                            setEditingDueId(item.id);
                            setEditDueValue(item.dueAtIso ? item.dueAtIso.slice(0, 16) : '');
                          }}
                          style={{ minHeight: 28, padding: '0.1rem 0.45rem', fontSize: '0.7rem' }}
                        >
                          <Edit3 size={11} /> Edit Time
                        </button>
                      </div>
                    ) : (
                      <div style={{ display: 'flex', gap: '0.45rem', alignItems: 'center', flexWrap: 'wrap', marginTop: '0.4rem' }}>
                        <input
                          type="datetime-local"
                          className="input-field"
                          value={editDueValue}
                          onChange={(e) => setEditDueValue(e.target.value)}
                          style={{ width: 'auto', minHeight: 36, fontSize: '0.8rem' }}
                        />
                        <button type="button" className="btn-primary" onClick={() => handleSaveEditedDue(item)} style={{ minHeight: 36, fontSize: '0.78rem' }}>
                          <Save size={13} /> Save
                        </button>
                        <button type="button" className="btn-ghost" onClick={() => setEditingDueId(null)}>
                          Cancel
                        </button>
                      </div>
                    )}
                  </div>
                  <button type="button" className="btn-secondary" onClick={() => handleSyncDeadlineToCalendar(item)}>
                    <CalendarPlus size={15} /> Add to Calendar
                  </button>
                </div>

                {item.deliverableSummary && (
                  <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)', marginTop: '0.55rem' }}>
                    {item.deliverableSummary}
                  </p>
                )}

                {item.prepBlocks && item.prepBlocks.length > 0 && (
                  <div style={{ marginTop: '0.8rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                    <span className="font-mono" style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                      BACKWARD-SCHEDULED PREP BLOCKS
                    </span>
                    {item.prepBlocks.map((pb, idx) => (
                      <div key={idx} className="inset-panel" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                        <div>
                          <strong style={{ fontSize: '0.85rem', color: 'var(--text-primary)' }}>{pb.title}</strong>
                          <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                            {pb.days_before_due}d before due ({pb.duration_mins} min) — {pb.focus}
                          </p>
                        </div>
                        <button
                          type="button"
                          className="btn-ghost"
                          onClick={() => {
                            const res = onSlotTaskIntoToday({
                              id: `blk_pb_${Date.now()}_${idx}`,
                              title: `[${item.courseCode}] ${pb.title}`,
                              category: 'deadline',
                              locked: false,
                              done: false,
                              durationMins: pb.duration_mins || 45,
                              alarmRecommended: true,
                              dueAtIso: item.dueAtIso || undefined,
                            });
                            setStatusMsg(
                              res.slotted
                                ? `Slotted into open gap (${res.timeRange}) on Today!`
                                : 'Today is full — placed in your "Fits Tomorrow" overflow tray.'
                            );
                          }}
                        >
                          + Slot Today
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </>
      )}

      {/* SUB-TAB 2: TIMETABLE PHOTO / PDF SCANNER + REVIEW CHECKBOXES */}
      {subTab === 'timetable' && (
        <>
          <div className="surface-card accent-border">
            <h3 style={{ marginBottom: '0.35rem' }}>Scan Department Timetable Photo or PDF</h3>
            <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', marginBottom: '0.85rem' }}>
              No tedious manual typing. Enter your level & course codes so Core ignores other departments/levels on the timetable sheet, upload one screenshot or PDF, and review the extracted checkboxes.
            </p>

            <div style={{ marginBottom: '0.75rem' }}>
              <label className="field-label" htmlFor="tt-filter-input">
                Your Level & Course Codes Filter (Prevents Importing Other Levels)
              </label>
              <input
                id="tt-filter-input"
                className="input-field"
                value={ttFilter}
                onChange={(e) => setTtFilter(e.target.value)}
                placeholder="e.g., 400L Mechatronics: MEE 411, MEE 414, MCE 412, MCE 416"
              />
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem', alignItems: 'center', marginBottom: '0.75rem' }}>
              <label className="btn-secondary" style={{ cursor: 'pointer' }}>
                <Camera size={15} /> {ttFile ? ttFile.name : 'Upload Timetable Photo / PDF'}
                <input
                  type="file"
                  accept="image/*,application/pdf"
                  onChange={(e) => setTtFile(e.target.files?.[0] || null)}
                  style={{ display: 'none' }}
                />
              </label>

              <button
                type="button"
                className="btn-primary"
                disabled={scanningTt || (!ttFile && !ttTextFallback.trim())}
                onClick={handleScanTimetable}
              >
                {scanningTt ? (
                  <>
                    <Loader2 size={15} /> Scanning Timetable...
                  </>
                ) : (
                  'Extract My Classes'
                )}
              </button>

              <button type="button" className="btn-ghost" onClick={() => setManualTtOpen((v) => !v)}>
                <Plus size={14} /> Add 1 Manually
              </button>
            </div>

            <details style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
              <summary style={{ cursor: 'pointer', marginBottom: '0.4rem' }}>
                Or paste timetable text instead of an image
              </summary>
              <textarea
                className="textarea-field"
                rows={2}
                value={ttTextFallback}
                onChange={(e) => setTtTextFallback(e.target.value)}
                placeholder="Mon 8-10 MEE 411, Tue 12-2 MCE 414..."
              />
            </details>

            {ttError && <div className="error-banner">{ttError}</div>}

            {/* REVIEW & CHECKBOXES BEFORE LOCKING SCANNED CLASSES */}
            {ttReviewDrafts.length > 0 && (
              <div className="inset-panel anim-enter" style={{ marginTop: '1rem', borderColor: 'var(--accent-lime)' }}>
                <span className="font-mono" style={{ fontSize: '0.72rem', color: 'var(--accent-lime)', display: 'block', marginBottom: '0.5rem' }}>
                  REVIEW EXTRACTED CLASSES — UNCHECK WRONG ONES OR FIX TIMES
                </span>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem', marginBottom: '0.85rem' }}>
                  {ttReviewDrafts.map((d, idx) => (
                    <div key={idx} className="inset-panel" style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          onClick={() =>
                            setTtReviewDrafts((prev) =>
                              prev.map((x, i) => (i === idx ? { ...x, checked: !x.checked } : x))
                            )
                          }
                          style={{
                            width: 24,
                            height: 24,
                            minHeight: 24,
                            borderRadius: 6,
                            border: `1px solid ${d.checked ? 'var(--accent-lime)' : 'var(--border-subtle)'}`,
                            background: d.checked ? 'var(--accent-lime)' : 'var(--bg-base)',
                            color: '#0F0F0F',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          {d.checked && <Check size={14} />}
                        </button>

                        <select
                          className="select-field"
                          value={d.dayOfWeek}
                          onChange={(e) =>
                            setTtReviewDrafts((prev) =>
                              prev.map((x, i) => (i === idx ? { ...x, dayOfWeek: Number(e.target.value) } : x))
                            )
                          }
                          style={{ width: 'auto', minHeight: 34, padding: '0.2rem 0.5rem', fontSize: '0.8rem' }}
                        >
                          {DAYS_OF_WEEK.map((day, di) => (
                            <option key={day} value={di}>{day}</option>
                          ))}
                        </select>

                        <input
                          type="time"
                          className="input-field"
                          value={d.startTime}
                          onChange={(e) =>
                            setTtReviewDrafts((prev) =>
                              prev.map((x, i) => (i === idx ? { ...x, startTime: e.target.value } : x))
                            )
                          }
                          style={{ width: 'auto', minHeight: 34, padding: '0.2rem 0.45rem', fontSize: '0.8rem' }}
                        />
                        <span style={{ color: 'var(--text-muted)' }}>–</span>
                        <input
                          type="time"
                          className="input-field"
                          value={d.endTime}
                          onChange={(e) =>
                            setTtReviewDrafts((prev) =>
                              prev.map((x, i) => (i === idx ? { ...x, endTime: e.target.value } : x))
                            )
                          }
                          style={{ width: 'auto', minHeight: 34, padding: '0.2rem 0.45rem', fontSize: '0.8rem' }}
                        />
                      </div>

                      <div className="grid-2">
                        <input
                          className="input-field"
                          value={d.courseCode}
                          onChange={(e) =>
                            setTtReviewDrafts((prev) =>
                              prev.map((x, i) => (i === idx ? { ...x, courseCode: e.target.value } : x))
                            )
                          }
                          style={{ minHeight: 36, fontSize: '0.82rem' }}
                        />
                        <input
                          className="input-field"
                          value={d.title}
                          onChange={(e) =>
                            setTtReviewDrafts((prev) =>
                              prev.map((x, i) => (i === idx ? { ...x, title: e.target.value } : x))
                            )
                          }
                          style={{ minHeight: 36, fontSize: '0.82rem' }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <button type="button" className="btn-primary" onClick={handleCommitReviewedTimetable} style={{ flex: 1 }}>
                    Lock {ttReviewDrafts.filter((d) => d.checked).length} Selected Classes Into Timetable
                  </button>
                  <button type="button" className="btn-ghost" onClick={() => setTtReviewDrafts([])}>
                    Discard
                  </button>
                </div>
              </div>
            )}

            {/* Collapsible Manual Fallback */}
            {manualTtOpen && (
              <form onSubmit={handleAddManualTimetable} className="inset-panel anim-enter" style={{ marginTop: '0.9rem' }}>
                <div className="grid-3" style={{ marginBottom: '0.65rem' }}>
                  <div>
                    <label className="field-label" htmlFor="tt-day">Day</label>
                    <select id="tt-day" className="select-field" value={slotDay} onChange={(e) => setSlotDay(Number(e.target.value))}>
                      {DAYS_OF_WEEK.map((d, i) => (
                        <option key={d} value={i}>{d}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="field-label" htmlFor="tt-start">Start</label>
                    <input id="tt-start" type="time" className="input-field" value={slotStart} onChange={(e) => setSlotStart(e.target.value)} />
                  </div>
                  <div>
                    <label className="field-label" htmlFor="tt-end">End</label>
                    <input id="tt-end" type="time" className="input-field" value={slotEnd} onChange={(e) => setSlotEnd(e.target.value)} />
                  </div>
                </div>
                <div className="grid-3" style={{ marginBottom: '0.75rem' }}>
                  <input className="input-field" value={slotCourse} onChange={(e) => setSlotCourse(e.target.value)} placeholder="MEE 414" />
                  <input className="input-field" value={slotTitle} onChange={(e) => setSlotTitle(e.target.value)} placeholder="Control Systems (LT 2)" required />
                  <select className="select-field" value={slotDiff} onChange={(e) => setSlotDiff(Number(e.target.value))}>
                    <option value={5}>5 — Killer</option>
                    <option value={4}>4 — Hard</option>
                    <option value={3}>3 — Moderate</option>
                    <option value={2}>2 — Easy</option>
                  </select>
                </div>
                <button type="submit" className="btn-primary">Add Lecture Slot</button>
              </form>
            )}
          </div>

          <div className="surface-card">
            <h3 style={{ marginBottom: '0.75rem' }}>Locked Weekly Lectures ({timetable.length} slots)</h3>
            {timetable.length === 0 ? (
              <p style={{ fontSize: '0.86rem', color: 'var(--text-muted)' }}>
                No classes locked yet. Upload a screenshot or PDF of your department timetable above.
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                {timetable
                  .slice()
                  .sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.startTime.localeCompare(b.startTime))
                  .map((s) => (
                    <div key={s.id} className="inset-panel" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.6rem' }}>
                      <div>
                        <span className="font-mono" style={{ fontSize: '0.76rem', color: 'var(--accent-lime)' }}>
                          {DAYS_OF_WEEK[s.dayOfWeek]} • {s.startTime}–{s.endTime} • {s.courseCode}
                        </span>
                        <div style={{ fontSize: '0.9rem', fontWeight: 600 }}>{s.title}</div>
                      </div>
                      <button type="button" className="btn-ghost" onClick={() => onDeleteTimetableSlot(s.id)} aria-label="Delete timetable slot">
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))}
              </div>
            )}
          </div>
        </>
      )}

      {/* SUB-TAB 3: LECTURE PDF CHUNKER & CLOSED-BOOK ACTIVE RECALL TESTING */}
      {subTab === 'pdfs' && (
        <>
          <div className="surface-card accent-border">
            <h3 style={{ marginBottom: '0.35rem' }}>Upload or Forward Lecture PDF Handout</h3>
            <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '0.9rem' }}>
              Share any PDF straight from WhatsApp into Core—Core slices handouts into realistic 25–45 minute reading chunks and unlocks Closed-Book Active Recall tests.
            </p>

            <div className="grid-2" style={{ marginBottom: '0.75rem' }}>
              <div>
                <label className="field-label" htmlFor="pdf-course-code">Course Code</label>
                <input
                  id="pdf-course-code"
                  className="input-field"
                  value={pdfCourseCode}
                  onChange={(e) => setPdfCourseCode(e.target.value)}
                  placeholder="e.g., MEE 412 Robotics"
                />
              </div>
              <div>
                <label className="field-label" htmlFor="pdf-exam-date">Test / Exam Date (Optional)</label>
                <input id="pdf-exam-date" type="date" className="input-field" value={pdfExamDate} onChange={(e) => setPdfExamDate(e.target.value)} />
              </div>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem', alignItems: 'center' }}>
              <label className="btn-secondary" style={{ cursor: 'pointer' }}>
                <FileText size={15} /> {pdfFile ? pdfFile.name : 'Choose Lecture PDF'}
                <input type="file" accept="application/pdf" onChange={(e) => setPdfFile(e.target.files?.[0] || null)} style={{ display: 'none' }} />
              </label>

              <button type="button" className="btn-primary" disabled={parsingPdf || !pdfFile} onClick={handleUploadPdf}>
                {parsingPdf ? (
                  <>
                    <Loader2 size={16} /> Slicing PDF Handout...
                  </>
                ) : (
                  <>
                    <BookOpen size={16} /> Chunk & Build Study Schedule
                  </>
                )}
              </button>
            </div>

            {pdfError && <div className="error-banner">{pdfError}</div>}
          </div>

          {quizError && <div className="error-banner">{quizError}</div>}

          {activeQuizCtx && (
            <div className="surface-card lime-glow anim-enter">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.6rem' }}>
                <span className="kicker" style={{ marginBottom: 0 }}>CLOSED-BOOK ACTIVE RECALL TEST</span>
                <button type="button" className="btn-ghost" onClick={() => setActiveQuizCtx(null)}>Close</button>
              </div>
              <h3 style={{ marginBottom: '0.9rem' }}>{activeQuizCtx.chunk.title}</h3>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                {activeQuizCtx.questions.map((q, idx) => (
                  <div key={q.id || idx} className="inset-panel">
                    <p style={{ fontWeight: 600, fontSize: '0.92rem', marginBottom: '0.6rem' }}>Q{idx + 1}. {q.prompt}</p>
                    {q.type === 'mcq' && Array.isArray(q.options) ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                        {q.options.map((opt: string, oIdx: number) => (
                          <button
                            key={oIdx}
                            type="button"
                            className={`tile-btn ${quizAnswers[q.id] === oIdx ? 'selected' : ''}`}
                            onClick={() => setQuizAnswers((prev) => ({ ...prev, [q.id]: oIdx }))}
                            style={{ padding: '0.65rem 0.85rem' }}
                          >
                            <span style={{ color: 'var(--text-primary)', fontSize: '0.86rem' }}>{opt}</span>
                          </button>
                        ))}
                      </div>
                    ) : (
                      <textarea
                        className="textarea-field"
                        rows={2}
                        value={quizAnswers[q.id] || ''}
                        onChange={(e) => setQuizAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
                        placeholder="Write your explanation from memory..."
                      />
                    )}
                  </div>
                ))}
              </div>

              <button type="button" className="btn-primary" disabled={quizGrading} onClick={submitClosedBookQuiz} style={{ marginTop: '1rem', width: '100%' }}>
                {quizGrading ? (
                  <>
                    <Loader2 size={16} /> Grading Against Handout...
                  </>
                ) : (
                  'Submit Closed-Book Answers'
                )}
              </button>

              {quizResult && (
                <div className="inset-panel" style={{ marginTop: '1rem', borderColor: 'var(--accent-lime)' }}>
                  <div className="font-mono" style={{ fontSize: '1.25rem', color: 'var(--accent-lime)', fontWeight: 700 }}>
                    Mastery Score: {quizResult.score_pct}%
                  </div>
                  {quizResult.weak_concepts?.length > 0 && (
                    <p style={{ fontSize: '0.84rem', color: 'var(--warn-amber)', marginTop: '0.4rem' }}>
                      Weak Spots Flagged (Review in {quizResult.schedule_review_in_days || 2}d): {quizResult.weak_concepts.join(', ')}
                    </p>
                  )}
                  <div style={{ marginTop: '0.6rem', display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                    {(quizResult.feedback_items || []).map((f: any, i: number) => (
                      <p key={i} style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                        <strong>{f.id}:</strong> {f.correct ? 'Correct — ' : 'Missed — '}
                        {f.comment}
                      </p>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {pdfItems.map((item) => (
            <div key={item.id} className="surface-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.75rem' }}>
                <div>
                  <span className="kicker" style={{ marginBottom: '0.3rem' }}>{item.courseCode} • {item.totalPages || 0} PAGES</span>
                  <h3>{item.title}</h3>
                </div>
                <span className="font-mono" style={{ fontSize: '0.82rem', color: 'var(--accent-lime)' }}>
                  Avg Mastery: {item.masteryScore}%
                </span>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
                {(item.chunks || []).map((chunk) => (
                  <div key={chunk.id} className="inset-panel" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.6rem', borderColor: chunk.completed ? 'var(--border-forest)' : undefined }}>
                    <div>
                      <strong style={{ fontSize: '0.88rem', color: 'var(--text-primary)' }}>{chunk.title}</strong>
                      <p className="font-mono" style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                        ~{chunk.duration_mins} min read • Mastery: {chunk.mastery_score}%
                      </p>
                    </div>
                    <div style={{ display: 'flex', gap: '0.45rem' }}>
                      <button
                        type="button"
                        className="btn-ghost"
                        onClick={() => {
                          const res = onSlotTaskIntoToday({
                            id: `blk_rd_${Date.now()}_${chunk.id}`,
                            title: `[READ] ${chunk.title}`,
                            category: 'reading',
                            locked: false,
                            done: false,
                            durationMins: chunk.duration_mins || 35,
                            alarmRecommended: true,
                          });
                          setStatusMsg(
                            res.slotted
                              ? `Slotted reading chunk into open gap (${res.timeRange}) on Today!`
                              : 'Today is full — placed in your "Fits Tomorrow" overflow tray.'
                          );
                        }}
                      >
                        + Slot Today
                      </button>
                      <button
                        type="button"
                        className="btn-primary"
                        disabled={quizLoading}
                        onClick={() => startClosedBookQuiz(item, chunk)}
                        style={{ minHeight: 38, padding: '0.4rem 0.85rem', fontSize: '0.8rem' }}
                      >
                        {quizLoading ? 'Loading...' : 'Closed-Book Test'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </>
      )}
    </div>
  );
};
