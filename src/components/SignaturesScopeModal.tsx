import React, { useEffect, useState } from 'react';
import { X, PenLine, Check, RotateCcw, Layers, FileText, FileSpreadsheet } from 'lucide-react';
import {
  HospitalDocumentConfig,
  SignaturePageKey,
  SIGNATURE_PAGE_ORDER,
  SIGNATURE_PAGE_LABELS,
  getSignaturesForPage,
} from '../db/objectboxEngine';

interface SignaturesScopeModalProps {
  isOpen: boolean;
  initialPageKey: SignaturePageKey;
  config: HospitalDocumentConfig;
  onClose: () => void;
  onApplySignatures: (
    pageKeys: SignaturePageKey[],
    signatures: [string, string, string, string]
  ) => void;
  onResetPages: (pageKeys: SignaturePageKey[]) => void;
}

const PORTRAIT_KEYS: SignaturePageKey[] = ['pdf1Page1', 'pdf1Page2', 'pdf1Page3'];
const LANDSCAPE_KEYS: SignaturePageKey[] = ['pdf2Page1', 'pdf2Page2', 'pdf2Page3', 'pdf2Page5'];

export const SignaturesScopeModal: React.FC<SignaturesScopeModalProps> = ({
  isOpen,
  initialPageKey,
  config,
  onClose,
  onApplySignatures,
  onResetPages,
}) => {
  const [draft, setDraft] = useState<[string, string, string, string]>([
    '',
    '',
    '',
    '',
  ]);
  const [selectedPages, setSelectedPages] = useState<SignaturePageKey[]>([initialPageKey]);

  useEffect(() => {
    if (isOpen) {
      setDraft(getSignaturesForPage(config, initialPageKey));
      setSelectedPages([initialPageKey]);
    }
  }, [isOpen, initialPageKey, config]);

  if (!isOpen) return null;

  const togglePage = (key: SignaturePageKey) => {
    setSelectedPages((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const handleApply = () => {
    if (selectedPages.length === 0) return;
    onApplySignatures(selectedPages, draft);
    onClose();
  };

  const handleResetSelected = () => {
    if (selectedPages.length === 0) return;
    onResetPages(selectedPages);
    onClose();
  };

  const hasCustomOverride = (key: SignaturePageKey) =>
    Boolean(config.signaturesByPage && config.signaturesByPage[key]);

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-3 sm:p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl text-slate-100 overflow-hidden my-auto max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-4 sm:px-6 py-4 border-b border-slate-800 bg-slate-950/70">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-sky-500/20 border border-sky-500/40 flex items-center justify-center shrink-0">
              <PenLine className="w-4.5 h-4.5 text-sky-400" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-bold text-white truncate">
                Modifier les signatures de bas de page
              </h3>
              <p className="text-[11px] sm:text-xs text-slate-400">
                Appliquez vos modifications à une seule page ou aux pages de votre choix.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors shrink-0"
            aria-label="Fermer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-6 space-y-5 overflow-y-auto">
          {/* 4 Signature Fields */}
          <div className="space-y-2.5">
            <div className="text-xs font-semibold text-slate-300 uppercase tracking-wider">
              Textes des 4 colonnes de signature (laissez vide pour masquer)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {([0, 1, 2, 3] as const).map((idx) => (
                <label key={idx} className="block space-y-1">
                  <span className="text-[11px] font-medium text-slate-400">
                    Colonne {idx + 1}
                  </span>
                  <input
                    type="text"
                    value={draft[idx]}
                    onChange={(e) => {
                      const next: [string, string, string, string] = [...draft];
                      next[idx] = e.target.value;
                      setDraft(next);
                    }}
                    placeholder={`Signature ${idx + 1} (optionnelle)`}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </label>
              ))}
            </div>
          </div>

          {/* Target Pages Selection */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-semibold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-sky-400" />
                <span>Pages concernées ({selectedPages.length})</span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setSelectedPages([initialPageKey])}
                  className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-medium"
                >
                  Cette page
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedPages([...PORTRAIT_KEYS])}
                  className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-300 border border-slate-700 font-medium inline-flex items-center gap-1"
                >
                  <FileText className="w-3 h-3" />
                  Portrait (3)
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedPages([...LANDSCAPE_KEYS])}
                  className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-slate-700 font-medium inline-flex items-center gap-1"
                >
                  <FileSpreadsheet className="w-3 h-3" />
                  Paysage (4)
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedPages([...SIGNATURE_PAGE_ORDER])}
                  className="px-2 py-1 rounded-lg bg-sky-900/50 hover:bg-sky-800/70 text-sky-200 border border-sky-700/60 font-semibold"
                >
                  Toutes
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-1.5">
              {SIGNATURE_PAGE_ORDER.map((key) => {
                const checked = selectedPages.includes(key);
                const isCustom = hasCustomOverride(key);
                const isCurrent = key === initialPageKey;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => togglePage(key)}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-left text-xs sm:text-[13px] transition-colors ${
                      checked
                        ? 'bg-sky-500/15 border-sky-500/60 text-white'
                        : 'bg-slate-950/60 border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`w-4 h-4 rounded flex items-center justify-center shrink-0 border ${
                          checked
                            ? 'bg-sky-500 border-sky-400 text-white'
                            : 'bg-slate-900 border-slate-600'
                        }`}
                      >
                        {checked && <Check className="w-3 h-3" />}
                      </span>
                      <span className="truncate font-medium">{SIGNATURE_PAGE_LABELS[key]}</span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {isCurrent && (
                        <span className="px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 text-[10px] font-semibold">
                          Page ouverte
                        </span>
                      )}
                      {isCustom && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px] font-semibold">
                          Personnalisée
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-6 py-3.5 border-t border-slate-800 bg-slate-950/70 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleResetSelected}
            disabled={selectedPages.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-amber-300 hover:bg-amber-500/15 border border-amber-500/30 disabled:opacity-40 transition-colors"
            title="Revenir aux signatures par défaut sur les pages sélectionnées"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Réinitialiser la sélection</span>
          </button>

          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-300 hover:text-white hover:bg-slate-800 border border-slate-700 transition-colors"
            >
              Annuler
            </button>
            <button
              type="button"
              onClick={handleApply}
              disabled={selectedPages.length === 0}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-sky-600 hover:bg-sky-500 text-white disabled:opacity-40 shadow-sm transition-colors"
            >
              <Check className="w-3.5 h-3.5" />
              <span>
                Appliquer ({selectedPages.length}{' '}
                {selectedPages.length > 1 ? 'pages' : 'page'})
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
