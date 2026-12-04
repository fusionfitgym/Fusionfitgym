"use server";

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { Invoice, InvoiceFormValues, INVOICE_STATUSES } from '@/types';
import { sendInvoiceSMS, sendSMS } from '@/lib/sms';
import { validateRole } from './auth';
import { logAudit } from './audit';
import {
  buildCorrectedInvoiceSmsMessage,
  buildInvoicePublicUrl,
  generateInvoiceToken,
} from '@/lib/invoice-links';
import { formatDate } from '@/lib/utils';

export async function getInvoices(): Promise<Invoice[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('invoices')
    .select('id, invoice_number, amount, paid_amount, balance_due, due_date, status, payment_date, payment_method, notes, created_at, member_id, member:members(id, full_name, phone, email)')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data as Invoice[];
}

export async function getInvoicesByMember(memberId: string): Promise<Invoice[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('invoices')
    .select('*')
    .eq('member_id', memberId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data as Invoice[];
}

export async function getInvoiceById(id: string): Promise<Invoice | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('invoices')
    .select('*, member:members(full_name, phone, email, address, package_name, package_duration, package_price, package_start_date, package_end_date)')
    .eq('id', id)
    .single();
  if (error) return null;
  return data as Invoice;
}

/** Ensure an invoice has a public share token (backfill for legacy rows) */
export async function ensureInvoiceToken(invoiceId: string): Promise<string> {
  const supabase = await createClient();
  const { data } = await supabase
    .from('invoices')
    .select('invoice_token')
    .eq('id', invoiceId)
    .single();

  if (data?.invoice_token) return data.invoice_token;

  const token = generateInvoiceToken();
  const { error } = await supabase
    .from('invoices')
    .update({ invoice_token: token })
    .eq('id', invoiceId);

  if (error) throw error;
  return token;
}

/** Regenerate the public invoice link (invalidates the previous URL) */
export async function regenerateInvoiceToken(invoiceId: string): Promise<string> {
  await validateRole(['Super Admin', 'Admin', 'Receptionist']);
  const supabase = await createClient();
  const token = generateInvoiceToken();
  const { error } = await supabase
    .from('invoices')
    .update({ invoice_token: token })
    .eq('id', invoiceId);

  if (error) throw error;
  revalidatePath('/sms');
  revalidatePath('/invoices');
  return token;
}

export async function createInvoice(
  values: InvoiceFormValues
): Promise<{ data?: Invoice; error?: string }> {
  try {
    // 1. Verify every required field before inserting
    if (values.amount === undefined || values.amount === null || isNaN(Number(values.amount)) || Number(values.amount) <= 0) {
      return { error: 'Amount must be a numeric value greater than 0.' };
    }
    if (!values.due_date) {
      return { error: 'Due date is required.' };
    }
    if (!values.status || !['Paid', 'Pending', 'Overdue'].includes(values.status)) {
      return { error: 'Status must be one of Paid, Pending, or Overdue.' };
    }

    // 2. Validate due_date format before submission
    const parsedDate = new Date(values.due_date);
    if (isNaN(parsedDate.getTime())) {
      return { error: 'Invalid due date format.' };
    }

    // 3. Verify user authentication and permission role
    let userResult;
    try {
      userResult = await validateRole(['Super Admin', 'Admin', 'Receptionist']);
    } catch (authErr: any) {
      console.error('Authorization failed for createInvoice action:', authErr);
      return { error: authErr.message || 'Unauthorized. You do not have permission for this action.' };
    }
    const { user } = userResult;

    const supabase = await createClient();

    let targetMemberId = values.member_id;

    // 4. If no member_id provided, locate or create generic Walk-in Guest member
    if (!targetMemberId) {
      const guestName = values.guest_name ? values.guest_name.trim() : 'Walk-in Guest';
      const guestPhone = values.guest_phone ? values.guest_phone.trim() : '0000000000';

      const { data: existingGuest } = await supabase
        .from('members')
        .select('id')
        .eq('full_name', guestName)
        .maybeSingle();

      if (existingGuest) {
        targetMemberId = existingGuest.id;
      } else {
        const { data: newGuest, error: guestCreateErr } = await supabase
          .from('members')
          .insert([{
            full_name: guestName,
            phone: guestPhone,
            gender: 'Others',
            package_name: 'Daily Pass',
            status: 'Active',
            join_date: new Date().toISOString().split('T')[0]
          }])
          .select('id')
          .maybeSingle();

        if (newGuest) {
          targetMemberId = newGuest.id;
        } else if (guestCreateErr) {
          // Fallback to any member or error gracefully
          const { data: fallbackMember } = await supabase
            .from('members')
            .select('id')
            .limit(1)
            .maybeSingle();
          targetMemberId = fallbackMember?.id || '';
        }
      }
    }

    // 5. Verify target member exists
    const { data: memberData, error: memberError } = await supabase
      .from('members')
      .select('id, membership_fee, parq_fee, admission_fee, trainer_fee, package_price, package_start_date, package_end_date')
      .eq('id', targetMemberId)
      .maybeSingle();

    if (memberError) {
      console.error('Database error verifying member details:', memberError);
      return { error: `Failed to verify member: ${memberError.message}` };
    }
    if (!memberData) {
      return { error: 'The selected member does not exist.' };
    }

    let membership_fee = Number(values.amount);
    let parq_fee = 0;
    let admission_fee = 0;
    let trainer_fee = 0;

    if (Number(values.amount) === Number(memberData.package_price)) {
      membership_fee = memberData.membership_fee;
      parq_fee = memberData.parq_fee;
      admission_fee = memberData.admission_fee || 0;
      trainer_fee = memberData.trainer_fee || 0;
    }

    // 5. Insert invoice
    const insertPayload = {
      member_id: targetMemberId,
      amount: Number(values.amount),
      due_date: values.due_date || memberData?.package_end_date,
      status: values.status,
      notes: values.notes || null,
      membership_fee,
      parq_fee,
      admission_fee,
      trainer_fee,
      membership_start_date: memberData?.package_start_date || null,
      membership_expiry_date: memberData?.package_end_date || null,
      invoice_number: '' // Trigger will auto-generate
    };

    const { data, error } = await supabase
      .from('invoices')
      .insert([insertPayload])
      .select('*, member:members(full_name, phone, package_name)')
      .maybeSingle();

    if (error) {
      console.error('Database error inserting invoice:', error);
      // RLS Policy permission code check
      if (error.code === '42501') {
        return { error: 'Permission denied: Your role does not have database write permissions for invoices.' };
      }
      return { error: `Failed to insert invoice: ${error.message}` };
    }

    if (!data) {
      return { error: 'Failed to retrieve created invoice data from database.' };
    }

    await logAudit(`Created invoice: ${data.invoice_number} (Amount: ₹${data.amount})`, 'Invoices', user.id);

    const member = data.member as { full_name?: string; phone?: string; package_name?: string } | null;
    const token = data.invoice_token || (await ensureInvoiceToken(data.id));
    const invoiceLink = buildInvoicePublicUrl(token);

    try {
      if (member?.phone) {
        await sendInvoiceSMS(
          data.member_id,
          data.invoice_number,
          formatDate(data.created_at),
          member.package_name || 'Membership',
          Number(data.amount),
          data.payment_method || 'N/A',
          formatDate(data.membership_expiry_date || data.due_date),
          member.phone,
          member.full_name || 'Member',
          invoiceLink
        );
      }
    } catch (smsErr) {
      console.error('Failed to queue invoice SMS notification:', smsErr);
    }

    revalidatePath('/');
    revalidatePath('/invoices');
    revalidatePath('/sms');

    return { data: data as Invoice };
  } catch (err: any) {
    console.error('Unexpected exception during createInvoice action execution:', err);
    return { error: err.message || 'An unexpected server error occurred.' };
  }
}

export interface UpdateInvoiceValues {
  amount: number;
  due_date: string;
  status: Invoice['status'];
  notes?: string | null;
  membership_fee?: number;
  parq_fee?: number;
  admission_fee?: number;
  trainer_fee?: number;
  locker_fee?: number;
  diet_plan_fee?: number;
  subtotal?: number;
  discount?: number;
  tax?: number;
  paid_amount?: number;
  balance_due?: number;
  payment_method?: string | null;
  transaction_id?: string | null;
  payment_date?: string | null;
  membership_start_date?: string | null;
  membership_expiry_date?: string | null;
}

export async function updateInvoice(
  id: string,
  values: UpdateInvoiceValues
): Promise<{ data?: Invoice; invoiceLink?: string; error?: string }> {
  try {
    const { user } = await validateRole(['Super Admin', 'Admin', 'Receptionist']);

    if (!values.due_date || isNaN(new Date(values.due_date).getTime())) {
      return { error: 'Please provide a valid due date.' };
    }
    if (!values.status || !INVOICE_STATUSES.includes(values.status)) {
      return { error: 'Invalid invoice status.' };
    }
    if (values.amount === undefined || values.amount === null || isNaN(Number(values.amount)) || Number(values.amount) < 0) {
      return { error: 'Amount must be 0 or greater.' };
    }

    const supabase = await createClient();

    const { data: existing, error: fetchError } = await supabase
      .from('invoices')
      .select('id, invoice_number, invoice_token')
      .eq('id', id)
      .single();

    if (fetchError || !existing) {
      return { error: 'Invoice not found.' };
    }

    const membershipFee = Math.max(0, Number(values.membership_fee || 0));
    const parqFee = Math.max(0, Number(values.parq_fee || 0));
    const admissionFee = Math.max(0, Number(values.admission_fee || 0));
    const trainerFee = Math.max(0, Number(values.trainer_fee || 0));
    const lockerFee = Math.max(0, Number(values.locker_fee || 0));
    const dietPlanFee = Math.max(0, Number(values.diet_plan_fee || 0));
    const itemizedSum = membershipFee + parqFee + admissionFee + trainerFee + lockerFee + dietPlanFee;

    const discount = Math.max(0, Number(values.discount || 0));
    const tax = Math.max(0, Number(values.tax || 0));
    const subtotal = values.subtotal !== undefined ? Math.max(0, Number(values.subtotal)) : (itemizedSum > 0 ? itemizedSum : Number(values.amount));
    const totalAmount = Math.max(0, Number(values.amount));
    const paidAmount = Math.max(0, Number(values.paid_amount || 0));
    const balanceDue =
      values.status === 'Cancelled'
        ? 0
        : values.balance_due !== undefined
          ? Math.max(0, Number(values.balance_due))
          : Math.max(0, totalAmount - paidAmount);

    // Rotate the public invoice token so the online bill link changes automatically after edits
    const newToken = generateInvoiceToken();
    const newLink = buildInvoicePublicUrl(newToken);

    const updatePayload = {
      amount: totalAmount,
      due_date: values.due_date,
      status: values.status,
      notes: values.notes?.trim() ? values.notes.trim() : null,
      membership_fee: membershipFee,
      parq_fee: parqFee,
      admission_fee: admissionFee,
      trainer_fee: trainerFee,
      locker_fee: lockerFee,
      diet_plan_fee: dietPlanFee,
      subtotal,
      discount,
      tax,
      paid_amount: paidAmount,
      balance_due: balanceDue,
      payment_method: values.payment_method?.trim() ? values.payment_method.trim() : null,
      transaction_id: values.transaction_id?.trim() ? values.transaction_id.trim() : null,
      payment_date: values.payment_date || null,
      membership_start_date: values.membership_start_date || null,
      membership_expiry_date: values.membership_expiry_date || null,
      invoice_token: newToken,
    };

    const { data, error: updateError } = await supabase
      .from('invoices')
      .update(updatePayload)
      .eq('id', id)
      .select('*, member:members(full_name, phone, email, address, package_name, package_duration, package_price, package_start_date, package_end_date)')
      .single();

    if (updateError || !data) {
      console.error('Failed to update invoice:', updateError);
      return { error: updateError?.message || 'Failed to update invoice.' };
    }

    await logAudit(
      `Edited invoice ${data.invoice_number} (Amount: ₹${data.amount}, Due: ${data.due_date}; regenerated online link)`,
      'Invoices',
      user.id
    );

    // Revalidate only the public token routes now; dashboard routes are revalidated
    // after the user responds to the post-edit SMS prompt so the dialog is not interrupted.
    revalidatePath(`/invoice/${newToken}`);
    revalidatePath(`/i/${newToken}`);
    if (existing.invoice_token) {
      revalidatePath(`/invoice/${existing.invoice_token}`);
      revalidatePath(`/i/${existing.invoice_token}`);
    }

    return { data: data as Invoice, invoiceLink: newLink };
  } catch (err: unknown) {
    console.error('Unexpected error updating invoice:', err);
    return { error: err instanceof Error ? err.message : 'An unexpected error occurred.' };
  }
}

export async function revalidateInvoiceAfterEdit(id: string): Promise<void> {
  revalidatePath('/');
  revalidatePath('/invoices');
  revalidatePath(`/invoices/${id}`);
  revalidatePath('/sms');
}

export async function updateInvoiceStatus(id: string, status: Invoice['status']): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase.from('invoices').update({ status }).eq('id', id);
  if (error) throw error;
  revalidatePath('/');
  revalidatePath('/invoices');
}

export async function updateInvoicePdfUrl(id: string, pdf_url: string): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase.from('invoices').update({ pdf_url }).eq('id', id);
  if (error) throw error;
}

export async function duplicateInvoice(id: string): Promise<{ data?: Invoice; error?: string }> {
  try {
    const { user } = await validateRole(['Super Admin', 'Admin', 'Receptionist']);
    const supabase = await createClient();

    // 1. Fetch original invoice
    const { data: original, error: fetchError } = await supabase
      .from('invoices')
      .select('*')
      .eq('id', id)
      .single();

    if (fetchError || !original) {
      return { error: 'Invoice not found.' };
    }

    // Fetch current member details
    const { data: memberData } = await supabase
      .from('members')
      .select('package_start_date, package_end_date')
      .eq('id', original.member_id)
      .maybeSingle();

    // 2. Insert new invoice cloning most values
    const insertPayload = {
      member_id: original.member_id,
      amount: original.amount,
      due_date: memberData?.package_end_date || original.due_date, // Next Due Date = Membership Expiry Date
      status: 'Pending',
      notes: original.notes ? `Cloned from ${original.invoice_number}. ${original.notes}` : `Cloned from ${original.invoice_number}`,
      membership_fee: original.membership_fee || 0,
      parq_fee: original.parq_fee || 0,
      admission_fee: original.admission_fee || 0,
      trainer_fee: original.trainer_fee || 0,
      locker_fee: original.locker_fee || 0,
      diet_plan_fee: original.diet_plan_fee || 0,
      subtotal: original.subtotal || 0,
      discount: original.discount || 0,
      tax: original.tax || 0,
      paid_amount: 0,
      balance_due: original.amount,
      payment_method: null,
      transaction_id: null,
      payment_date: null,
      membership_start_date: memberData?.package_start_date || original.membership_start_date || null,
      membership_expiry_date: memberData?.package_end_date || original.membership_expiry_date || null,
      invoice_number: '' // Trigger will auto-generate
    };

    const { data, error: insertError } = await supabase
      .from('invoices')
      .insert([insertPayload])
      .select('*, member:members(full_name, phone, package_name)')
      .single();

    if (insertError) {
      console.error('Failed to duplicate invoice:', insertError);
      return { error: insertError.message };
    }

    await logAudit(`Duplicated invoice ${original.invoice_number} as ${data.invoice_number}`, 'Invoices', user.id);

    revalidatePath('/invoices');
    return { data: data as Invoice };
  } catch (err: any) {
    return { error: err.message || 'An unexpected error occurred.' };
  }
}

export async function cancelInvoice(id: string): Promise<{ success: boolean; error?: string }> {
  try {
    const { user } = await validateRole(['Super Admin', 'Admin', 'Receptionist']);
    const supabase = await createClient();

    const { data: invoice } = await supabase.from('invoices').select('invoice_number, paid_amount, balance_due, amount').eq('id', id).single();
    if (!invoice) return { success: false, error: 'Invoice not found' };

    const { error } = await supabase
      .from('invoices')
      .update({ status: 'Cancelled', balance_due: 0 })
      .eq('id', id);

    if (error) throw error;

    await logAudit(`Cancelled invoice ${invoice.invoice_number}`, 'Invoices', user.id);
    revalidatePath('/invoices');
    revalidatePath(`/invoices/${id}`);
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}

export async function recordAdditionalPayment(
  id: string,
  amount: number,
  paymentMethod: string,
  transactionId?: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const { user } = await validateRole(['Super Admin', 'Admin', 'Receptionist']);
    const supabase = await createClient();

    // Fetch current invoice details
    const { data: invoice, error: fetchError } = await supabase
      .from('invoices')
      .select('*')
      .eq('id', id)
      .single();

    if (fetchError || !invoice) {
      return { success: false, error: 'Invoice not found.' };
    }

    const currentPaid = Number(invoice.paid_amount || 0);
    const newPaid = currentPaid + amount;
    const totalAmount = Number(invoice.amount);
    const newBalance = Math.max(0, totalAmount - newPaid);

    let status: Invoice['status'] = 'Partially Paid';
    if (newPaid >= totalAmount) {
      status = 'Paid';
    } else if (newPaid <= 0) {
      status = 'Unpaid';
    }

    const updatePayload = {
      paid_amount: newPaid,
      balance_due: newBalance,
      status,
      payment_method: paymentMethod,
      transaction_id: transactionId || invoice.transaction_id || null,
      payment_date: new Date().toISOString()
    };

    const { error: updateError } = await supabase
      .from('invoices')
      .update(updatePayload)
      .eq('id', id);

    if (updateError) throw updateError;

    // Log the transaction
    await logAudit(`Recorded payment of ₹${amount} for invoice ${invoice.invoice_number}`, 'Invoices', user.id);

    revalidatePath('/invoices');
    revalidatePath(`/invoices/${id}`);
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}

export async function sendManualInvoiceSMS(
  invoiceId: string,
  options?: { customMessage?: string; isCorrection?: boolean; correctionNote?: string }
): Promise<{ success: boolean; error?: string }> {
  try {
    const { user } = await validateRole(['Super Admin', 'Admin', 'Receptionist']);
    const supabase = await createClient();
    const { data: invoice, error } = await supabase
      .from('invoices')
      .select('*, member:members(*)')
      .eq('id', invoiceId)
      .single();

    if (error || !invoice) {
      return { success: false, error: 'Invoice not found.' };
    }

    const member = invoice.member as { full_name?: string; phone?: string; package_name?: string } | null;
    if (!member?.phone) {
      return { success: false, error: 'Member phone number is missing.' };
    }

    const token = invoice.invoice_token || (await ensureInvoiceToken(invoice.id));
    const invoiceLink = buildInvoicePublicUrl(token);

    if (options?.customMessage?.trim() || options?.isCorrection) {
      const { getSettings } = await import('./settings');
      let gymName = 'FusionFit Gym';
      try {
        const settings = await getSettings();
        if (settings?.gym_name) gymName = settings.gym_name;
      } catch {}

      const message =
        options?.customMessage?.trim() ||
        buildCorrectedInvoiceSmsMessage({
          memberName: member.full_name || 'Member',
          gymName,
          invoiceNumber: invoice.invoice_number,
          amount: Number(invoice.amount),
          dueDate: formatDate(invoice.due_date),
          invoiceLink,
          correctionNote: options?.correctionNote,
        });

      const res = await sendSMS(
        invoice.member_id,
        member.phone,
        message,
        'Invoice',
        true,
        member.full_name || 'Member',
        invoice.id
      );

      if (res.success) {
        await logAudit(
          `Sent ${options?.isCorrection ? 'corrected ' : ''}invoice SMS for ${invoice.invoice_number}`,
          'SMS',
          user.id
        );
        revalidatePath('/sms');
      }
      return res;
    }

    const res = await sendInvoiceSMS(
      invoice.member_id,
      invoice.invoice_number,
      formatDate(invoice.created_at),
      member.package_name || 'Membership',
      Number(invoice.amount),
      invoice.payment_method || 'N/A',
      formatDate(invoice.membership_expiry_date || invoice.due_date),
      member.phone,
      member.full_name || 'Member',
      invoiceLink,
      invoice.id
    );

    if (res.success) {
      revalidatePath('/sms');
    }
    return res;
  } catch (err: unknown) {
    console.error('Failed to send manual invoice SMS:', err);
    return { success: false, error: err instanceof Error ? err.message : 'An unexpected error occurred.' };
  }
}
