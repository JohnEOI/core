import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  CalendarPlus,
  CheckCircle2,
  ClipboardPaste,
  FileText,
  GraduationCap,
  Image as ImageIcon,
  Loader2,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import {
  AcademicItem,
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
} from '../lib/apiClient';
import { addCalendarEventNativeOrIcs } from '../lib/nativeBridge';

interface AcademicOSProps {
  timetable: TimetableSlot[];
  academicItems: AcademicItem[];
  pendingShare: SharedIntentPayload | null;
  onClearPendingShare: () => void;
  onAddTimetableSlot: (slot: TimetableSlot) => void;
  onDeleteTimetableSlot: (id: string) => void;
  onAddAcademicItem: (item: AcademicItem, autoBlocks?: ScheduleBlock[]) => void;
  onUpdateAcademicItem: (item: AcademicItem) => void;
  onPushBlockToToday: (block: ScheduleBlock) => void;
}

const DAYS_OF_WEEK = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const AcademicOS: React.FC<AcademicOSProps> = ({
  timetable,
  academicItems,
  pendingShare,
  onClearPendingShare,
  onAddTimetableSlot,
  onDeleteTimetableSlot,
  onAddAcademicItem,
  onUpdateAcademicItem,
  onPushBlockToToday,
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

  // Timetable Form state
  const [slotDay, setSlotDay] = useState(1);
  const [slotStart, setSlotStart] = useState('08:00');
  const [slotEnd, setSlotEnd] = useState('10:00');
  const [slotCourse, setSlotCourse] = useState('');
  const [slotTitle, setSlotTitle] = useState('');
  const [slotDiff, setSlotDiff] = useState(3);

  // Auto-consume incoming WhatsApp / Android Share Sheet payload
  useEffect(() => {
    if (!pendingShare) return;
    if (pendingShare.kind === 'text' && pendingShare.text) {
      setSubTab('courserep');
      setRepText(pendingShare.text);
      setStatusMsg('Received shared message from WhatsApp! Review and tap Parse & Schedule.');
      onClearPendingShare();
    } else if (pendingShare.kind === 'image' && pendingShare.base64) {
      setSubTab('courserep');
      setRepImageB64(pendingShare.base64);
      setRepImageMime(pendingShare.mimeType || 'image/jpeg');
      setRepImageName(pendingShare.fileName || 'Shared screenshot');
      setStatusMsg('Received shared screenshot! Tap Parse & Schedule to extract deadlines.');
      onClearPendingShare();
    } else if (pendingShare.kind === 'pdf' && pendingShare.base64) {
      try {
        const bin = atob(pendingShare.base64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        const file = new File([bytes], pendingShare.fileName || 'lecture-handout.pdf', {
          type: 'application/pdf',
        });
        setSubTab('pdfs');
        setPdfFile(file);
        setStatusMsg(`Received shared PDF (${file.name})! Enter course code and tap Chunk & Schedule.`);
      } catch {
        setPdfError('Could not decode shared PDF payload.');
      }
      onClearPendingShare();
    }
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

      const autoTodayBlocks: ScheduleBlock[] = (parsed.prep_blocks || []).slice(0, 1).map((pb: any, i: number) => ({
        id: `blk_prep_${Date.now()}_${i}`,
        start: pb.suggested_start || '18:00',
        end: '18:45',
        title: `[${newItem.courseCode}] ${pb.title}`,
        category: 'deadline',
        locked: false,
        done: false,
        alarmRecommended: true,
        twoMinFallback: `Open notes and list the first 2 requirements for ${newItem.title}`,
      }));

      onAddAcademicItem(newItem, autoTodayBlocks);
      setRepText('');
      setRepImageB64(null);
      setRepImageName('');
      setStatusMsg(`Scheduled "${newItem.courseCode}: ${newItem.title}" and added backward-scheduled prep blocks!`);
    } catch (err: any) {
      setRepError(err?.message || 'Failed to parse course-rep broadcast. Check your backend connection.');
    } finally {
      setParsingRep(false);
    }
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
      const autoBlock: ScheduleBlock[] = firstChunk
        ? [
            {
              id: `blk_pdf_${Date.now()}`,
              start: '19:00',
              end: '19:35',
              title: `[READ] ${firstChunk.title}`,
              category: 'reading',
              locked: false,
              done: false,
              alarmRecommended: true,
              twoMinFallback: `Skim page ${firstChunk.page_range.split('-')[0]} headings and write 3 key terms.`,
            },
          ]
        : [];

      onAddAcademicItem(newItem, autoBlock);
      setPdfFile(null);
      setPdfCourseCode('');
      setStatusMsg(`Split ${res.total_pages} pages into ${res.chunks.length} reading chunks and slotted Chunk 1 into Today.`);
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
      setQuizError(err?.message || 'Could not generate Closed-Book test. Verify backend server.');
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

      // Save mastery score back onto chunk and item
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

  const handleAddTimetable = (e: React.FormEvent) => {
    e.preventDefault();
    if (!slotTitle.trim()) return;
    onAddTimetableSlot({
      id: `tt_${Date.now()}`,
      dayOfWeek: slotDay,
      startTime: slotStart,
      endTime: slotEnd,
      courseCode: slotCourse.trim().toUpperCase() || 'CLASS',
      title: slotTitle.trim(),
      difficulty: slotDiff,
      blockType: 'locked_lecture',
    });
    setSlotCourse('');
    setSlotTitle('');
  };

  const deadlineItems = academicItems.filter((i) => i.itemType !== 'lecture_note');
  const pdfItems = academicItems.filter((i) => i.itemType === 'lecture_note');

  return (
    <div className="anim-enter">
      {/* Mode Switcher */}
      <div className="surface-card">
        <span className="kicker">
          <GraduationCap size={12} /> Academic OS • WhatsApp Forward, PDFs & Timetable
        </span>
        <div className="grid-3" style={{ marginTop: '0.25rem' }}>
          <button
            type="button"
            className={`tile-btn ${subTab === 'courserep' ? 'selected' : ''}`}
            onClick={() => setSubTab('courserep')}
          >
            <strong>Course-Rep Intake</strong>
            <span>Forward WhatsApp texts or screenshots to auto-schedule deadlines.</span>
          </button>
          <button
            type="button"
            className={`tile-btn ${subTab === 'pdfs' ? 'selected' : ''}`}
            onClick={() => setSubTab('pdfs')}
          >
            <strong>PDFs & Recall Tests</strong>
            <span>Chunk lecture handouts & unlock closed-book quizzes.</span>
          </button>
          <button
            type="button"
            className={`tile-btn ${subTab === 'timetable' ? 'selected' : ''}`}
            onClick={() => setSubTab('timetable')}
          >
            <strong>Class Timetable</strong>
            <span>Lock weekly lectures so Core never double-books you.</span>
          </button>
        </div>

        {statusMsg && (
          <div className="inset-panel" style={{ marginTop: '0.9rem', borderColor: 'var(--accent-lime)', color: 'var(--accent-lime)', fontSize: '0.84rem' }}>
            <CheckCircle2 size={14} style={{ verticalAlign: 'middle', marginRight: 6 }} />
            {statusMsg}
          </div>
        )}
      </div>

      {/* SUB-TAB 1: COURSE-REP FORWARDING & DEADLINE SCHEDULER */}
      {subTab === 'courserep' && (
        <>
          <div className="surface-card accent-border">
            <h3 style={{ marginBottom: '0.35rem' }}>Forward Course-Rep Broadcast or Screenshot</h3>
            <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '0.9rem' }}>
              On the Android APK, tap <strong>Share → Core</strong> right from WhatsApp. Or paste the message / attach a screenshot below—Core extracts the deadline, syncs to your calendar, and backward-schedules prep blocks.
            </p>

            <label className="field-label" htmlFor="rep-text-input">
              Paste Course-Rep Message (Tests, Group Assignments, Shifted Classes)
            </label>
            <textarea
              id="rep-text-input"
              className="textarea-field"
              rows={3}
              value={repText}
              onChange={(e) => setRepText(e.target.value)}
              placeholder="e.g., Good evening everyone, Dr. Bala shifted MEE 314 test to Friday 10 AM in LT2 and group assignment submission is Thursday 4 PM..."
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

          {deadlineItems.map((item) => (
            <div key={item.id} className="surface-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.6rem', flexWrap: 'wrap' }}>
                <div>
                  <span className="kicker warn" style={{ marginBottom: '0.3rem' }}>
                    {item.courseCode} • {item.itemType.toUpperCase()}
                  </span>
                  <h3>{item.title}</h3>
                  {item.dueAtIso && (
                    <span className="font-mono" style={{ fontSize: '0.78rem', color: 'var(--accent-lime)' }}>
                      Due: {new Date(item.dueAtIso).toLocaleString()}
                    </span>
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
                          {pb.days_before_due}d before due • {pb.suggested_start} ({pb.duration_mins} min) — {pb.focus}
                        </p>
                      </div>
                      <button
                        type="button"
                        className="btn-ghost"
                        onClick={() =>
                          onPushBlockToToday({
                            id: `blk_pb_${Date.now()}_${idx}`,
                            start: pb.suggested_start || '18:00',
                            end: '18:45',
                            title: `[${item.courseCode}] ${pb.title}`,
                            category: 'deadline',
                            locked: false,
                            done: false,
                            alarmRecommended: true,
                          })
                        }
                      >
                        + Today
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </>
      )}

      {/* SUB-TAB 2: LECTURE PDF CHUNKER & CLOSED-BOOK ACTIVE RECALL TESTING */}
      {subTab === 'pdfs' && (
        <>
          <div className="surface-card accent-border">
            <h3 style={{ marginBottom: '0.35rem' }}>Upload or Forward Lecture PDF Handout</h3>
            <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '0.9rem' }}>
              Core uses PyMuPDF to slice 50–150 page handouts into realistic 25–45 minute reading chunks and generates Closed-Book Active Recall tests after every chunk.
            </p>

            <div className="grid-2" style={{ marginBottom: '0.75rem' }}>
              <div>
                <label className="field-label" htmlFor="pdf-course-code">
                  Course Code
                </label>
                <input
                  id="pdf-course-code"
                  className="input-field"
                  value={pdfCourseCode}
                  onChange={(e) => setPdfCourseCode(e.target.value)}
                  placeholder="e.g., MEE 312 Thermodynamics"
                />
              </div>
              <div>
                <label className="field-label" htmlFor="pdf-exam-date">
                  Test / Exam Date (Optional)
                </label>
                <input
                  id="pdf-exam-date"
                  type="date"
                  className="input-field"
                  value={pdfExamDate}
                  onChange={(e) => setPdfExamDate(e.target.value)}
                />
              </div>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem', alignItems: 'center' }}>
              <label className="btn-secondary" style={{ cursor: 'pointer' }}>
                <FileText size={15} /> {pdfFile ? pdfFile.name : 'Choose Lecture PDF'}
                <input
                  type="file"
                  accept="application/pdf"
                  onChange={(e) => setPdfFile(e.target.files?.[0] || null)}
                  style={{ display: 'none' }}
                />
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

            {pdfError && (
              <div className="error-banner">
                <span>{pdfError}</span>
              </div>
            )}
          </div>

          {quizError && (
            <div className="error-banner">
              <span>{quizError}</span>
            </div>
          )}

          {/* Active Closed-Book Quiz Panel */}
          {activeQuizCtx && (
            <div className="surface-card lime-glow anim-enter">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.6rem' }}>
                <span className="kicker" style={{ marginBottom: 0 }}>
                  CLOSED-BOOK ACTIVE RECALL TEST
                </span>
                <button type="button" className="btn-ghost" onClick={() => setActiveQuizCtx(null)}>
                  Close
                </button>
              </div>
              <h3 style={{ marginBottom: '0.9rem' }}>{activeQuizCtx.chunk.title}</h3>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                {activeQuizCtx.questions.map((q, idx) => (
                  <div key={q.id || idx} className="inset-panel">
                    <p style={{ fontWeight: 600, fontSize: '0.92rem', marginBottom: '0.6rem' }}>
                      Q{idx + 1}. {q.prompt}
                    </p>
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
                        placeholder="Write your explanation from memory (no peeking at notes)..."
                      />
                    )}
                  </div>
                ))}
              </div>

              <button
                type="button"
                className="btn-primary"
                disabled={quizGrading}
                onClick={submitClosedBookQuiz}
                style={{ marginTop: '1rem', width: '100%' }}
              >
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
                      Weak Spots Flagged (Review in {quizResult.schedule_review_in_days || 2}d):{' '}
                      {quizResult.weak_concepts.join(', ')}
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

          {/* List of Ingested Lecture PDFs */}
          {pdfItems.map((item) => (
            <div key={item.id} className="surface-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.75rem' }}>
                <div>
                  <span className="kicker" style={{ marginBottom: '0.3rem' }}>
                    {item.courseCode} • {item.totalPages || 0} PAGES
                  </span>
                  <h3>{item.title}</h3>
                </div>
                <span className="font-mono" style={{ fontSize: '0.82rem', color: 'var(--accent-lime)' }}>
                  Avg Mastery: {item.masteryScore}%
                </span>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
                {(item.chunks || []).map((chunk) => (
                  <div
                    key={chunk.id}
                    className="inset-panel"
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: '0.6rem',
                      borderColor: chunk.completed ? 'var(--border-forest)' : undefined,
                    }}
                  >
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
                        onClick={() =>
                          onPushBlockToToday({
                            id: `blk_rd_${Date.now()}_${chunk.id}`,
                            start: '19:30',
                            end: '20:10',
                            title: `[READ] ${chunk.title}`,
                            category: 'reading',
                            locked: false,
                            done: false,
                            alarmRecommended: true,
                          })
                        }
                      >
                        + Today
                      </button>
                      <button
                        type="button"
                        className="btn-primary"
                        disabled={quizLoading}
                        onClick={() => startClosedBookQuiz(item, chunk)}
                        style={{ minHeight: 38, padding: '0.4rem 0.85rem', fontSize: '0.8rem' }}
                      >
                        {quizLoading ? 'Loading...' : 'Take Closed-Book Test'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </>
      )}

      {/* SUB-TAB 3: SEMESTER LECTURE TIMETABLE */}
      {subTab === 'timetable' && (
        <>
          <div className="surface-card accent-border">
            <h3 style={{ marginBottom: '0.75rem' }}>Add Locked Lecture / Lab Slot</h3>
            <form onSubmit={handleAddTimetable}>
              <div className="grid-3" style={{ marginBottom: '0.75rem' }}>
                <div>
                  <label className="field-label" htmlFor="tt-day">
                    Day
                  </label>
                  <select
                    id="tt-day"
                    className="select-field"
                    value={slotDay}
                    onChange={(e) => setSlotDay(Number(e.target.value))}
                  >
                    {DAYS_OF_WEEK.map((d, i) => (
                      <option key={d} value={i}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="field-label" htmlFor="tt-start">
                    Start Time
                  </label>
                  <input id="tt-start" type="time" className="input-field" value={slotStart} onChange={(e) => setSlotStart(e.target.value)} />
                </div>
                <div>
                  <label className="field-label" htmlFor="tt-end">
                    End Time
                  </label>
                  <input id="tt-end" type="time" className="input-field" value={slotEnd} onChange={(e) => setSlotEnd(e.target.value)} />
                </div>
              </div>

              <div className="grid-3" style={{ marginBottom: '0.9rem' }}>
                <div>
                  <label className="field-label" htmlFor="tt-code">
                    Course Code
                  </label>
                  <input
                    id="tt-code"
                    className="input-field"
                    value={slotCourse}
                    onChange={(e) => setSlotCourse(e.target.value)}
                    placeholder="MEE 314"
                  />
                </div>
                <div>
                  <label className="field-label" htmlFor="tt-title">
                    Course Title / Venue
                  </label>
                  <input
                    id="tt-title"
                    className="input-field"
                    value={slotTitle}
                    onChange={(e) => setSlotTitle(e.target.value)}
                    placeholder="Control Systems (LT 2)"
                    required
                  />
                </div>
                <div>
                  <label className="field-label" htmlFor="tt-diff">
                    Difficulty (1–5)
                  </label>
                  <select
                    id="tt-diff"
                    className="select-field"
                    value={slotDiff}
                    onChange={(e) => setSlotDiff(Number(e.target.value))}
                  >
                    <option value={5}>5 — Killer Course</option>
                    <option value={4}>4 — Hard</option>
                    <option value={3}>3 — Moderate</option>
                    <option value={2}>2 — Manageable</option>
                    <option value={1}>1 — Easy</option>
                  </select>
                </div>
              </div>

              <button type="submit" className="btn-primary">
                <Plus size={16} /> Lock Into Weekly Timetable
              </button>
            </form>
          </div>

          <div className="surface-card">
            <h3 style={{ marginBottom: '0.75rem' }}>Weekly Locked Schedule ({timetable.length} slots)</h3>
            {timetable.length === 0 ? (
              <p style={{ fontSize: '0.86rem', color: 'var(--text-muted)' }}>
                No lectures locked yet. Add your weekly timetable above so Core weaves study blocks and 10X sprints cleanly around your classes.
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                {timetable
                  .slice()
                  .sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.startTime.localeCompare(b.startTime))
                  .map((s) => (
                    <div
                      key={s.id}
                      className="inset-panel"
                      style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.6rem' }}
                    >
                      <div>
                        <span className="font-mono" style={{ fontSize: '0.76rem', color: 'var(--accent-lime)' }}>
                          {DAYS_OF_WEEK[s.dayOfWeek]} • {s.startTime}–{s.endTime} • {s.courseCode}
                        </span>
                        <div style={{ fontSize: '0.9rem', fontWeight: 600 }}>{s.title}</div>
                      </div>
                      <button
                        type="button"
                        className="btn-ghost"
                        onClick={() => onDeleteTimetableSlot(s.id)}
                        aria-label="Delete timetable slot"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
