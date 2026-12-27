import React, { useEffect, useState } from 'react';
import { ArrowRight, Zap } from 'lucide-react';
import { BandwidthMood, StudentTrackType } from '../types/core';
import { LivingRadar } from './LivingRadar';

interface LandingViewProps {
  studentType: StudentTrackType;
  mood: BandwidthMood;
  onChangeStudentType: (t: StudentTrackType) => void;
  onChangeMood: (m: BandwidthMood) => void;
  onStartQuiz: () => void;
  onOpenAuth: () => void;
}

const TENSION_TICKER = [
  "2:00 PM: You showed craze so they wouldn't take you for a fool...",
  "10:00 PM: Lying on your bed with a pounding headache wondering why you're drained.",
  "3:50 PM: Faculty clearance closes in 10 mins and your client is blowing up WhatsApp.",
  "Separate the survival Armor campus forced on you from your true Core.",
];

export const LandingView: React.FC<LandingViewProps> = ({
  studentType,
  mood,
  onChangeStudentType,
  onChangeMood,
  onStartQuiz,
  onOpenAuth,
}) => {
  const [tickerIdx, setTickerIdx] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => {
      setTickerIdx((prev) => (prev + 1) % TENSION_TICKER.length);
    }, 3600);
    return () => window.clearInterval(id);
  }, []);

  return (
    <div className="anim-enter">
      <div className="surface-card accent-border">
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', marginBottom: '1.4rem' }}>
          <LivingRadar size={185} label="Move cursor or tap to test Armor tension" />
        </div>

        <span className="kicker">
          <Zap size={12} /> Student Execution OS
        </span>

        <h1 style={{ marginBottom: '0.85rem' }}>
          Every test measured your <em>survival armor</em>—never your true Core.
        </h1>

        <p style={{ color: 'var(--text-secondary)', fontSize: '0.96rem', marginBottom: '1.15rem' }}>
          Built strictly for students and student-entrepreneurs. Unmask how campus pressure changes you, turn your 4 yearly goal pillars into a deep-researched 10X daily plan, and auto-schedule lectures, course-rep deadlines, and PDF reading tests around your real day.
        </p>

        {/* Visceral Campus / Hustle Tension Ticker */}
        <div
          className="inset-panel font-mono"
          style={{
            marginBottom: '1.35rem',
            borderStyle: 'dashed',
            borderColor: 'var(--border-forest)',
            color: 'var(--accent-lime)',
            fontSize: '0.8rem',
            minHeight: '54px',
            display: 'flex',
            alignItems: 'center',
          }}
        >
          {TENSION_TICKER[tickerIdx]}
        </div>

        {/* Step 1: Student Track Calibration */}
        <div className="inset-panel" style={{ marginBottom: '1rem' }}>
          <span className="field-label">1. Which student reality fits your semester?</span>
          <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: '0.75rem' }}>
            Tailors all 8 diagnostic situations and your daily 10X scheduling priorities.
          </p>
          <div className="grid-2">
            <button
              type="button"
              className={`tile-btn ${studentType === 'campus' ? 'selected' : ''}`}
              onClick={() => onChangeStudentType('campus')}
            >
              <strong>Campus Student</strong>
              <span>Lectures, CGPA targets, wicked lecturers, group defenses, clearance queues, and lodge life.</span>
            </button>
            <button
              type="button"
              className={`tile-btn ${studentType === 'student_entrepreneur' ? 'selected' : ''}`}
              onClick={() => onChangeStudentType('student_entrepreneur')}
            >
              <strong>Student-Entrepreneur</strong>
              <span>Balancing exams & CGPA alongside clients, overdue invoices, freelance work, or a business.</span>
            </button>
          </div>
        </div>

        {/* Step 2: Mental Bandwidth Calibration */}
        <div className="inset-panel" style={{ marginBottom: '1.4rem' }}>
          <span className="field-label">2. What is your mental bandwidth today?</span>
          <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: '0.75rem' }}>
            Calibrates your Friction Tax—exhausted days make your Armor snap out faster.
          </p>
          <div className="grid-3">
            <button
              type="button"
              className={`tile-btn ${mood === 'chilled' ? 'selected' : ''}`}
              onClick={() => onChangeMood('chilled')}
            >
              <strong>Soft / Chilled</strong>
              <span>Rested mind, zero urgent fire right now.</span>
            </button>
            <button
              type="button"
              className={`tile-btn ${mood === 'normal' ? 'selected' : ''}`}
              onClick={() => onChangeMood('normal')}
            >
              <strong>Normal Hustle</strong>
              <span>Standard semester pace.</span>
            </button>
            <button
              type="button"
              className={`tile-btn ${mood === 'stressed' ? 'selected' : ''}`}
              onClick={() => onChangeMood('stressed')}
            >
              <strong>Red Eye / Stressed</strong>
              <span>Tired, low battery, or already provoked today.</span>
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center' }}>
          <button type="button" className="btn-primary" onClick={onStartQuiz} style={{ flex: '1 1 240px' }}>
            Start 8-Situation Diagnostic <ArrowRight size={17} />
          </button>
          <button type="button" className="btn-ghost" onClick={onOpenAuth}>
            Already have a Core account? Log in
          </button>
        </div>
      </div>
    </div>
  );
};
