"use server";

import { createClient } from '@/lib/supabase/server';
import { HealthAssessment, HealthFormValues } from '@/types';
import { calculateBMI } from '@/lib/utils';

export async function getHealthAssessments(): Promise<HealthAssessment[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('health_assessments')
    .select('*, member:members(full_name, gender, dob)')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data as HealthAssessment[];
}

export async function getHealthByMember(memberId: string): Promise<HealthAssessment[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('health_assessments')
    .select('*')
    .eq('member_id', memberId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data as HealthAssessment[];
}

export async function getHealthById(id: string): Promise<HealthAssessment | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('health_assessments')
    .select('*, member:members(full_name, gender, dob)')
    .eq('id', id)
    .single();
  if (error) return null;
  return data as HealthAssessment;
}

export async function createHealthAssessment(values: HealthFormValues): Promise<HealthAssessment> {
  const supabase = await createClient();
  let bmi: number | undefined;
  if (values.height && values.weight) {
    bmi = calculateBMI(values.weight, values.height);
  }

  const { data, error } = await supabase
    .from('health_assessments')
    .insert([{ ...values, bmi }])
    .select()
    .single();
  if (error) throw error;
  return data as HealthAssessment;
}

export type UpdateHealthAssessmentInput = Partial<
  Omit<HealthAssessment, 'id' | 'created_at' | 'member'>
>;

export async function updateHealthAssessment(
  id: string,
  values: UpdateHealthAssessmentInput
): Promise<HealthAssessment> {
  const supabase = await createClient();
  let bmi: number | null | undefined = undefined;
  if (values.height && values.weight) {
    bmi = calculateBMI(Number(values.weight), Number(values.height));
  } else if (values.height === null || values.weight === null) {
    bmi = null;
  }

  const payload: Record<string, any> = { ...values };
  if (bmi !== undefined) {
    payload.bmi = bmi;
  }

  const { data, error } = await supabase
    .from('health_assessments')
    .update(payload)
    .eq('id', id)
    .select('*, member:members(full_name, gender, dob)')
    .single();

  if (error) throw error;
  return data as HealthAssessment;
}

export async function deleteHealthAssessment(id: string): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase
    .from('health_assessments')
    .delete()
    .eq('id', id);

  if (error) throw error;
}


