'use client';

import { useEffect, useState } from 'react';
import { Calendar, DollarSign, FileText, Loader2, Pencil, RefreshCw, X } from 'lucide-react';
import { INVOICE_STATUSES, Invoice } from '@/types';
import type { UpdateInvoiceValues } from '@/lib/actions/invoices';
import { toLocalDateString } from '@/lib/utils';

interface EditInvoiceModalProps {
  invoice: Invoice;
  isOpen: boolean;
  saving: boolean;
  currencySymbol?: string;
  onClose: () => void;
  onSave: (values: UpdateInvoiceValues) => Promise<void>;
}

const PAYMENT_METHODS = ['', 'Cash', 'UPI', 'Card', 'Bank Transfer', 'Online Payment'];

export function EditInvoiceModal({
  invoice,
  isOpen,
  saving,
  currencySymbol = '₹',
  onClose,
  onSave,
}: EditInvoiceModalProps) {
  const [dueDate, setDueDate] = useState('');
  const [membershipStartDate, setMembershipStartDate] = useState('');
  const [membershipExpiryDate, setMembershipExpiryDate] = useState('');
  const [status, setStatus] = useState<Invoice['status']>('Pending');
  const [paymentDate, setPaymentDate] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('');
  const [transactionId, setTransactionId] = useState('');

  const [membershipFee, setMembershipFee] = useState(0);
  const [trainerFee, setTrainerFee] = useState(0);
  const [parqFee, setParqFee] = useState(0);
  const [admissionFee, setAdmissionFee] = useState(0);
  const [lockerFee, setLockerFee] = useState(0);
  const [dietPlanFee, setDietPlanFee] = useState(0);

  const [discount, setDiscount] = useState(0);
  const [tax, setTax] = useState(0);
  const [manualAmount, setManualAmount] = useState(0);
  const [paidAmount, setPaidAmount] = useState(0);
  const [notes, setNotes] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setDueDate(toLocalDateString(invoice.due_date));
    setMembershipStartDate(
      toLocalDateString(invoice.membership_start_date || invoice.member?.package_start_date || '')
    );
    setMembershipExpiryDate(
      toLocalDateString(invoice.membership_expiry_date || invoice.member?.package_end_date || '')
    );
    setStatus(invoice.status);
    setPaymentDate(invoice.payment_date ? toLocalDateString(invoice.payment_date) : '');
    setPaymentMethod(invoice.payment_method || '');
    setTransactionId(invoice.transaction_id || '');

    setMembershipFee(Number(invoice.membership_fee || 0));
    setTrainerFee(Number(invoice.trainer_fee || 0));
    setParqFee(Number(invoice.parq_fee || 0));
    setAdmissionFee(Number(invoice.admission_fee || 0));
    setLockerFee(Number(invoice.locker_fee || 0));
    setDietPlanFee(Number(invoice.diet_plan_fee || 0));

    setDiscount(Number(invoice.discount || 0));
    setTax(Number(invoice.tax || 0));
    setManualAmount(Number(invoice.amount || 0));
    setPaidAmount(Number(invoice.paid_amount || 0));
    setNotes(invoice.notes || '');
    setErrorMsg(null);
  }, [isOpen, invoice]);

  if (!isOpen) return null;

  const itemizedSubtotal =
    membershipFee + trainerFee + parqFee + admissionFee + lockerFee + dietPlanFee;
  const hasItemizedFees = itemizedSubtotal > 0;
  const subtotal = hasItemizedFees ? itemizedSubtotal : manualAmount;
  const grandTotal = hasItemizedFees
    ? Math.max(0, subtotal + tax - discount)
    : Math.max(0, manualAmount + tax - discount);
  const balanceDue = status === 'Cancelled' ? 0 : Math.max(0, grandTotal - paidAmount);

  const handleStatusChange = (nextStatus: Invoice['status']) => {
    setStatus(nextStatus);
    if (nextStatus === 'Paid') {
      setPaidAmount(grandTotal);
      if (!paymentDate) {
        setPaymentDate(toLocalDateString());
      }
    } else if (nextStatus === 'Pending' || nextStatus === 'Unpaid') {
      setPaidAmount(0);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!dueDate) {
      setErrorMsg('Next Due Date is required.');
      return;
    }

    await onSave({
      amount: grandTotal,
      due_date: dueDate,
      status,
      notes: notes.trim() || null,
      membership_fee: membershipFee,
      trainer_fee: trainerFee,
      parq_fee: parqFee,
      admission_fee: admissionFee,
      locker_fee: lockerFee,
      diet_plan_fee: dietPlanFee,
      subtotal,
      discount,
      tax,
      paid_amount: paidAmount,
      balance_due: balanceDue,
      payment_method: paymentMethod || null,
      transaction_id: transactionId.trim() || null,
      payment_date: paymentDate ? new Date(`${paymentDate}T00:00:00`).toISOString() : null,
      membership_start_date: membershipStartDate || null,
      membership_expiry_date: membershipExpiryDate || null,
    });
  };

  return (
    <div className="alert-dialog-overlay flex items-center justify-center p-4 z-50">
      <div className="card relative z-10 w-full max-w-3xl overflow-hidden border border-slate-200 bg-white p-6 shadow-2xl animate-dialog-in max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4 mb-5">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600">
              <Pencil className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-lg font-bold text-slate-900">Edit Invoice {invoice.invoice_number}</h2>
              <p className="text-xs text-slate-500">
                Fix any invoice mistakes. Saving updates the online bill link automatically.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors"
            aria-label="Close edit invoice dialog"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-900">
          <RefreshCw className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <span>
            When you save changes, the online bill link will automatically regenerate (replacing the old link),
            and you will be asked if you want to send a corrected SMS with a mistake notice.
          </span>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Dates & Status */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5" />
              Dates & Payment Status
            </h3>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="edit_due_date" className="field-label required-mark">
                  Next Due Date
                </label>
                <input
                  id="edit_due_date"
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="input-field"
                  required
                />
              </div>

              <div>
                <label htmlFor="edit_start_date" className="field-label">
                  Membership Start
                </label>
                <input
                  id="edit_start_date"
                  type="date"
                  value={membershipStartDate}
                  onChange={(e) => setMembershipStartDate(e.target.value)}
                  className="input-field"
                />
              </div>

              <div>
                <label htmlFor="edit_expiry_date" className="field-label">
                  Membership Expiry
                </label>
                <input
                  id="edit_expiry_date"
                  type="date"
                  value={membershipExpiryDate}
                  onChange={(e) => setMembershipExpiryDate(e.target.value)}
                  className="input-field"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
              <div>
                <label htmlFor="edit_status" className="field-label required-mark">
                  Status
                </label>
                <select
                  id="edit_status"
                  value={status}
                  onChange={(e) => handleStatusChange(e.target.value as Invoice['status'])}
                  className="select-field"
                >
                  {INVOICE_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="edit_payment_date" className="field-label">
                  Payment Date
                </label>
                <input
                  id="edit_payment_date"
                  type="date"
                  value={paymentDate}
                  onChange={(e) => setPaymentDate(e.target.value)}
                  className="input-field"
                />
              </div>

              <div>
                <label htmlFor="edit_payment_method" className="field-label">
                  Payment Method
                </label>
                <select
                  id="edit_payment_method"
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                  className="select-field"
                >
                  {PAYMENT_METHODS.map((m) => (
                    <option key={m || 'none'} value={m}>
                      {m || '— None —'}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="edit_transaction_id" className="field-label">
                  Transaction ID
                </label>
                <input
                  id="edit_transaction_id"
                  type="text"
                  value={transactionId}
                  onChange={(e) => setTransactionId(e.target.value)}
                  placeholder="Optional"
                  className="input-field font-mono text-xs"
                />
              </div>
            </div>
          </div>

          {/* Fee Items */}
          <div className="space-y-3 border-t border-slate-100 pt-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <DollarSign className="h-3.5 w-3.5" />
              Fee Breakdown & Totals ({currencySymbol})
            </h3>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div>
                <label htmlFor="edit_membership_fee" className="field-label">Membership Fee</label>
                <input
                  id="edit_membership_fee"
                  type="number"
                  min="0"
                  step="0.01"
                  value={membershipFee}
                  onChange={(e) => setMembershipFee(Math.max(0, Number(e.target.value) || 0))}
                  className="input-field"
                />
              </div>
              <div>
                <label htmlFor="edit_trainer_fee" className="field-label">PT / Trainer Fee</label>
                <input
                  id="edit_trainer_fee"
                  type="number"
                  min="0"
                  step="0.01"
                  value={trainerFee}
                  onChange={(e) => setTrainerFee(Math.max(0, Number(e.target.value) || 0))}
                  className="input-field"
                />
              </div>
              <div>
                <label htmlFor="edit_parq_fee" className="field-label">PAR-Q Fee</label>
                <input
                  id="edit_parq_fee"
                  type="number"
                  min="0"
                  step="0.01"
                  value={parqFee}
                  onChange={(e) => setParqFee(Math.max(0, Number(e.target.value) || 0))}
                  className="input-field"
                />
              </div>
              <div>
                <label htmlFor="edit_admission_fee" className="field-label">Admission Fee</label>
                <input
                  id="edit_admission_fee"
                  type="number"
                  min="0"
                  step="0.01"
                  value={admissionFee}
                  onChange={(e) => setAdmissionFee(Math.max(0, Number(e.target.value) || 0))}
                  className="input-field"
                />
              </div>
              <div>
                <label htmlFor="edit_locker_fee" className="field-label">Locker Fee</label>
                <input
                  id="edit_locker_fee"
                  type="number"
                  min="0"
                  step="0.01"
                  value={lockerFee}
                  onChange={(e) => setLockerFee(Math.max(0, Number(e.target.value) || 0))}
                  className="input-field"
                />
              </div>
              <div>
                <label htmlFor="edit_diet_fee" className="field-label">Diet Plan Fee</label>
                <input
                  id="edit_diet_fee"
                  type="number"
                  min="0"
                  step="0.01"
                  value={dietPlanFee}
                  onChange={(e) => setDietPlanFee(Math.max(0, Number(e.target.value) || 0))}
                  className="input-field"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {!hasItemizedFees && (
                <div>
                  <label htmlFor="edit_manual_amount" className="field-label">Base Amount</label>
                  <input
                    id="edit_manual_amount"
                    type="number"
                    min="0"
                    step="0.01"
                    value={manualAmount}
                    onChange={(e) => setManualAmount(Math.max(0, Number(e.target.value) || 0))}
                    className="input-field"
                  />
                </div>
              )}
              <div>
                <label htmlFor="edit_discount" className="field-label">Discount</label>
                <input
                  id="edit_discount"
                  type="number"
                  min="0"
                  step="0.01"
                  value={discount}
                  onChange={(e) => setDiscount(Math.max(0, Number(e.target.value) || 0))}
                  className="input-field"
                />
              </div>
              <div>
                <label htmlFor="edit_tax" className="field-label">Tax / GST</label>
                <input
                  id="edit_tax"
                  type="number"
                  min="0"
                  step="0.01"
                  value={tax}
                  onChange={(e) => setTax(Math.max(0, Number(e.target.value) || 0))}
                  className="input-field"
                />
              </div>
              <div>
                <label htmlFor="edit_paid_amount" className="field-label">Paid Amount</label>
                <input
                  id="edit_paid_amount"
                  type="number"
                  min="0"
                  step="0.01"
                  value={paidAmount}
                  onChange={(e) => setPaidAmount(Math.max(0, Number(e.target.value) || 0))}
                  className="input-field"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs">
              <div>
                <span className="text-slate-500">Subtotal: </span>
                <span className="font-bold text-slate-900">
                  {currencySymbol}{subtotal.toLocaleString('en-IN')}
                </span>
              </div>
              <div>
                <span className="text-slate-500">Grand Total: </span>
                <span className="font-extrabold text-slate-950">
                  {currencySymbol}{grandTotal.toLocaleString('en-IN')}
                </span>
              </div>
              <div>
                <span className="text-slate-500">Balance Due: </span>
                <span className="font-bold text-red-700">
                  {currencySymbol}{balanceDue.toLocaleString('en-IN')}
                </span>
              </div>
            </div>
          </div>

          {/* Notes */}
          <div className="space-y-2 border-t border-slate-100 pt-4">
            <label htmlFor="edit_notes" className="field-label flex items-center gap-1.5">
              <FileText className="h-3.5 w-3.5 text-slate-400" />
              Invoice Notes / Memo
            </label>
            <textarea
              id="edit_notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Membership Fee - 1 Month..."
              className="input-field min-h-20 resize-y"
            />
          </div>

          {errorMsg && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
              {errorMsg}
            </div>
          )}

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="btn btn-secondary"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="btn btn-primary"
            >
              {saving ? (
                <>
                  <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                  Saving & Updating Link...
                </>
              ) : (
                <>
                  <Pencil className="mr-1.5 h-4 w-4" />
                  Save Changes
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
