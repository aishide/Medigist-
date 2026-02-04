import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { redactText, RedactionResult } from '../utils/redaction';
import {
  extractMedicalInfo,
  generateDoctorSummary,
  generatePatientSummary,
  PatientHistoryEntry
} from '../utils/summarization';
import { saveSummary, loadSummaries } from '../services/summaryService';

const Dashboard: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  // Medical record state
  const [rawText, setRawText] = useState('');
  const [redactedPreview, setRedactedPreview] = useState<RedactionResult | null>(null);
  const [showRedacted, setShowRedacted] = useState(false);
  const [patientEmail, setPatientEmail] = useState('');

  // Summary state
  const [summary, setSummary] = useState<string | null>(null);
  const [summaryType, setSummaryType] = useState<'doctor' | 'patient'>('doctor');
  const [generatedAt, setGeneratedAt] = useState<string | null>(null);

  // History state (from Supabase)
  const [history, setHistory] = useState<any[]>([]);
  const [selectedHistoryIndex, setSelectedHistoryIndex] = useState<number | null>(null);

  // UI state
  const [uploadError, setUploadError] = useState('');
  const [isTabVisible, setIsTabVisible] = useState(true);

  // Load history from Supabase
  useEffect(() => {
    if (!user) return;

    if (user.role === 'patient') {
      setPatientEmail(user.email);
    }

    loadSummaries()
      .then((data) => setHistory(data || []))
      .catch(console.error);
  }, [user]);

  // Tab visibility (privacy)
  useEffect(() => {
    const handleVisibilityChange = () => setIsTabVisible(!document.hidden);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, []);

  // Prevent right click
  const preventContextMenu = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    return false;
  }, []);

  // Logout
  const handleLogout = () => {
    setRawText('');
    setRedactedPreview(null);
    setSummary(null);
    setPatientEmail('');
    setHistory([]);
    logout();
    navigate('/');
  };

  // File upload
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    setUploadError('');
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.name.endsWith('.txt') && !file.name.endsWith('.pdf')) {
      setUploadError('Only TXT and PDF files are supported.');
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      if (content) {
        setRawText(content);
        setRedactedPreview(null);
        setSummary(null);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  // Preview redaction
  const handlePreviewRedaction = () => {
    if (!rawText.trim()) return;
    const result = redactText(rawText);
    setRedactedPreview(result);
    setShowRedacted(true);
  };

  // Generate summary
  const handleGenerateSummary = async () => {
    if (!rawText.trim()) {
      setUploadError('Please enter or upload medical record text first.');
      return;
    }

    if (user?.role === 'doctor' && !patientEmail.trim()) {
      setUploadError('Please enter the patient email.');
      return;
    }

    setUploadError('');

    const { redactedText } = redactText(rawText);
    const extraction = extractMedicalInfo(redactedText);

    const doctorSummary = generateDoctorSummary(extraction, []);
    const patientSummary = generatePatientSummary(extraction, []);

    const displaySummary =
      user?.role === 'doctor' ? doctorSummary : patientSummary;

    setSummary(displaySummary);
    setSummaryType(user?.role === 'doctor' ? 'doctor' : 'patient');

    const timestamp = new Date().toISOString();
    setGeneratedAt(timestamp);

    // Save to Supabase
    await saveSummary(redactedText, displaySummary);

    // Reload history
    const updated = await loadSummaries();
    setHistory(updated || []);

    // Clear sensitive input
    setRawText('');
    setRedactedPreview(null);
    setShowRedacted(false);
  };

  // Load history entry
  const handleLoadHistory = (index: number) => {
    const entry = history[index];
    if (!entry) return;

    setSelectedHistoryIndex(index);
    setSummary(entry.summary);
    setGeneratedAt(entry.created_at);
    setSummaryType(user?.role === 'doctor' ? 'doctor' : 'patient');
  };

  const formatTimestamp = (iso: string) =>
    new Date(iso).toLocaleString();

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* TOP BAR */}
      <header className="bg-white border-b border-slate-200 px-4 py-3">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <h1 className="text-xl font-bold text-slate-800">
            Medi<span className="text-teal-600">Gist</span>
          </h1>
          <div className="flex items-center gap-4">
            <div className="text-right">
              <p className="text-sm font-medium text-slate-700">{user?.name}</p>
              <p className="text-xs text-slate-500 capitalize">{user?.role}</p>
            </div>
            <button
              onClick={handleLogout}
              className="px-4 py-2 text-sm bg-slate-100 text-slate-700 rounded-lg hover:bg-slate-200"
            >
              Logout
            </button>
          </div>
        </div>
      </header>

      {/* MAIN CONTENT */}
      <main className="flex-1 p-4">
        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-5 gap-6">
          {/* LEFT */}
          <div className="lg:col-span-2 space-y-6">
            {/* INPUT */}
            <div className="bg-white rounded-xl border p-6">
              <h2 className="text-lg font-semibold mb-4">Medical Record Input</h2>

              {user?.role === 'doctor' && (
                <input
                  type="email"
                  value={patientEmail}
                  onChange={(e) => setPatientEmail(e.target.value)}
                  placeholder="patient@example.com"
                  className="w-full mb-3 px-3 py-2 border rounded-lg"
                />
              )}

              <input
                type="file"
                accept=".txt,.pdf"
                onChange={handleFileUpload}
                className="mb-3 w-full"
              />

              <textarea
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                rows={8}
                className="w-full border rounded-lg p-2"
                placeholder="Paste medical record text..."
              />

              <div className="flex gap-2 mt-4">
                <button
                  onClick={handlePreviewRedaction}
                  className="flex-1 bg-slate-100 py-2 rounded-lg"
                >
                  Preview Redaction
                </button>
                <button
                  onClick={handleGenerateSummary}
                  className="flex-1 bg-teal-600 text-white py-2 rounded-lg"
                >
                  Generate Summary
                </button>
              </div>
            </div>

            {/* HISTORY */}
            <div className="bg-white rounded-xl border p-6">
              <h2 className="text-lg font-semibold mb-4">Patient History</h2>

              {history.length === 0 ? (
                <p className="text-sm text-slate-500">No history found.</p>
              ) : (
                history.map((entry, i) => (
                  <button
                    key={entry.id}
                    onClick={() => handleLoadHistory(i)}
                    className="w-full text-left p-3 mb-2 border rounded-lg"
                  >
                    <p className="text-xs text-slate-500">
                      {formatTimestamp(entry.created_at)}
                    </p>
                    <p className="text-sm text-slate-700">
                      {entry.summary.slice(0, 60)}...
                    </p>
                  </button>
                ))
              )}
            </div>
          </div>

          {/* RIGHT */}
          <div className="lg:col-span-3 bg-white rounded-xl border p-6">
            {summary ? (
              <pre
                className="whitespace-pre-wrap"
                onContextMenu={preventContextMenu}
                style={{ userSelect: 'none' }}
              >
                {summary}
              </pre>
            ) : (
              <p className="text-slate-400 text-center mt-20">
                Generate a summary to view it here
              </p>
            )}
          </div>
        </div>
      </main>

      {/* FOOTER */}
      <footer className="py-4 text-center text-xs text-slate-500 bg-white border-t">
        MediGist © 2026
      </footer>
    </div>
  );
};

export default Dashboard;
