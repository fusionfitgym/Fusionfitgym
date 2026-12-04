'use client';

import { useState } from 'react';
import { AlertTriangle, Link2, Loader2, MessageSquare, Send, X } from 'lucide-react';
import { Invoice } from '@/types';
import {
  DEFAULT_CORRECTION_NOTE,
  buildCorrectedInvoiceSmsMessage,
  buildInvoiceSmsMessage,
} from '@/lib/invoice-links';
import { formatDate } from '@/lib/utils';

interface InvoiceSmsModalProps {
  invoice: Invoice;
  invoiceLink: string;
  gymName?: string;
  /** True when opened automatically right after editing an invoice */
  afterEdit: boolean;
  /** Default value for including the "old SMS had a mistake" note */
  defaultIncludeCorrectionNote: boolean;
  sending: boolean;
  onClose: () => void;
  onConfirmSend: (params: {
    includeCorrectionNote: boolean;
    correctionNote: string;
    message: string;
  }) => Promise<void>;
}

function buildSmsPreview(params: {
  withNote: boolean;
  noteText: string;
  memberName: string;
  gymName: string;
  invoice: Invoice;
  invoiceLink: string;
}) {
  if (params.withNote) {
    return buildCorrectedInvoiceSmsMessage({
      memberName: params.memberName,
      gymName: params.gymName,
      invoiceNumber: params.invoice.invoice_number,
      amount: Number(params.invoice.amount),
      dueDate: formatDate(params.invoice.due_date),
      invoiceLink: params.invoiceLink,
      correctionNote: params.noteText,
    });
  }
  return buildInvoiceSmsMessage({
    memberName: params.memberName,
    invoiceNumber: params.invoice.invoice_number,
    amount: Number(params.invoice.amount),
    invoiceLink: params.invoiceLink,
  });
}

export function InvoiceSmsModal({
  invoice,
  invoiceLink,
  gymName = 'FusionFit Gym',
  afterEdit,
  defaultIncludeCorrectionNote,
  sending,
  onClose,
  onConfirmSend,
}: InvoiceSmsModalProps) {
  const memberName = invoice.member?.full_name || 'Member';
  const memberPhone = invoice.member?.phone || '';

  const [includeCorrectionNote, setIncludeCorrectionNote] = useState(defaultIncludeCorrectionNote);
  const [correctionNote, setCorrectionNote] = useState(DEFAULT_CORRECTION_NOTE);
  const [message, setMessage] = useState(() =>
    buildSmsPreview({
      withNote: defaultIncludeCorrectionNote,
      noteText: DEFAULT_CORRECTION_NOTE,
      memberName,
      gymName,
      invoice,
      invoiceLink,
    })
  );

  const handleToggleCorrectionNote = (checked: boolean) => {
    setIncludeCorrectionNote(checked);
    setMessage(
      buildSmsPreview({
        withNote: checked,
        noteText: correctionNote,
        memberName,
        gymName,
        invoice,
        invoiceLink,
      })
    );
  };

  const handleCorrectionNoteChange = (nextNote: string) => {
    setCorrectionNote(nextNote);
    if (includeCorrectionNote) {
      setMessage(
        buildSmsPreview({
          withNote: true,
          noteText: nextNote,
          memberName,
          gymName,
          invoice,
          invoiceLink,
        })
      );
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onConfirmSend({
      includeCorrectionNote,
      correctionNote,
      message,
    });
  };

  return (
    <div className="alert-dialog-overlay flex items-center justify-center p-4 z-50">
      <div className="card relative z-10 w-full max-w-xl overflow-hidden border border-slate-200 bg-white p-6 shadow-2xl animate-dialog-in max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4 mb-4">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600">
              <MessageSquare className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                {afterEdit ? 'Send Updated Bill SMS?' : 'Send Invoice SMS?'}
              </h2>
              <p className="text-xs text-slate-500">
                {afterEdit
                  ? 'Invoice details & online bill link updated. Do you want to send the corrected bill SMS now?'
                  : `Confirm if you want to send an SMS for ${invoice.invoice_number} to ${memberName}.`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={sending}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors"
            aria-label="Close SMS confirmation dialog"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500">Recipient:</span>
              <span className="font-bold text-slate-900">
                {memberName} ({memberPhone || 'No phone number'})
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 flex items-center gap-1">
                <Link2 className="h-3.5 w-3.5" />
                {afterEdit ? 'New Online Bill Link:' : 'Online Bill Link:'}
              </span>
              <span className="font-mono text-[11px] text-indigo-700 truncate max-w-[300px]">
                {invoiceLink}
              </span>
            </div>
          </div>

          <label className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/70 p-3 cursor-pointer">
            <input
              type="checkbox"
              checked={includeCorrectionNote}
              onChange={(e) => handleToggleCorrectionNote(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-amber-400 text-amber-600 focus:ring-amber-500"
            />
            <div className="text-xs">
              <p className="font-bold text-amber-950 flex items-center gap-1.5">
                <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                Add correction note (previous SMS had a mistake)
              </p>
              <p className="text-amber-800 mt-0.5">
                Includes a note letting the member know the earlier bill/SMS had a mistake and to use the new link.
              </p>
            </div>
          </label>

          {includeCorrectionNote && (
            <div>
              <label htmlFor="sms_correction_note" className="field-label">
                Correction Note
              </label>
              <input
                id="sms_correction_note"
                type="text"
                value={correctionNote}
                onChange={(e) => handleCorrectionNoteChange(e.target.value)}
                className="input-field text-xs"
              />
            </div>
          )}

          <div>
            <label htmlFor="sms_message_preview" className="field-label">
              SMS Message
            </label>
            <textarea
              id="sms_message_preview"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              rows={8}
              className="input-field font-mono text-xs leading-relaxed resize-y"
              required
            />
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={sending}
              className="btn btn-secondary"
            >
              {afterEdit ? 'No, Skip' : 'Cancel'}
            </button>
            <button
              type="submit"
              disabled={sending || !memberPhone}
              className="btn btn-primary"
            >
              {sending ? (
                <>
                  <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                  Sending SMS...
                </>
              ) : (
                <>
                  <Send className="mr-1.5 h-4 w-4" />
                  {includeCorrectionNote ? 'Send Corrected SMS' : 'Send SMS'}
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
