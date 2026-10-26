'use client';

import { useState, useEffect } from 'react';
import {
  Activity,
  AlertCircle,
  Dumbbell,
  FileText,
  Flame,
  Loader2,
  Save,
  X,
  Zap,
} from 'lucide-react';
import { FormField } from '@/components/ui/Primitives';
import { updateHealthAssessment } from '@/lib/actions/health';
import { HealthAssessment } from '@/types';
import {
  calculateAge,
  calculateBMI,
  calculateBMR,
  cn,
  formatDate,
  getBMICategory,
  getBodyFatCategory,
  getSkeletalMuscleCategory,
  getSubcutaneousFatCategory,
} from '@/lib/utils';
import { useAuth } from '@/components/auth/AuthProvider';
import { useDemoState } from '@/components/auth/DemoStateProvider';
import { toast } from 'sonner';

interface EditHealthModalProps {
  isOpen: boolean;
  assessment: HealthAssessment;
  onClose: () => void;
  onSuccess: (updated: HealthAssessment) => void;
  defaultSection?: 'metrics' | 'segmental' | 'metabolism' | 'notes';
}

export function EditHealthModal({
  isOpen,
  assessment,
  onClose,
  onSuccess,
  defaultSection = 'metrics',
}: EditHealthModalProps) {
  const { profile } = useAuth();
  const isDemo = profile?.email === 'demo@redix.media';
  const demo = useDemoState();

  const [activeTab, setActiveTab] = useState<'metrics' | 'segmental' | 'metabolism' | 'notes'>('metrics');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Form states
  const [formData, setFormData] = useState({
    height: assessment.height ? String(assessment.height) : '',
    weight: assessment.weight ? String(assessment.weight) : '',
    body_fat: assessment.body_fat ? String(assessment.body_fat) : '',
    subcutaneous_fat_whole_body: assessment.subcutaneous_fat_whole_body ? String(assessment.subcutaneous_fat_whole_body) : '',
    subcutaneous_fat_trunk: assessment.subcutaneous_fat_trunk ? String(assessment.subcutaneous_fat_trunk) : '',
    subcutaneous_fat_arms: assessment.subcutaneous_fat_arms ? String(assessment.subcutaneous_fat_arms) : '',
    subcutaneous_fat_legs: assessment.subcutaneous_fat_legs ? String(assessment.subcutaneous_fat_legs) : '',
    resting_metabolism: assessment.resting_metabolism ? String(assessment.resting_metabolism) : '',
    skeletal_muscle_whole_body: assessment.skeletal_muscle_whole_body ? String(assessment.skeletal_muscle_whole_body) : '',
    skeletal_muscle_trunk: assessment.skeletal_muscle_trunk ? String(assessment.skeletal_muscle_trunk) : '',
    skeletal_muscle_arms: assessment.skeletal_muscle_arms ? String(assessment.skeletal_muscle_arms) : '',
    skeletal_muscle_legs: assessment.skeletal_muscle_legs ? String(assessment.skeletal_muscle_legs) : '',
    injuries: assessment.injuries || '',
    medical_conditions: assessment.medical_conditions || '',
    notes: assessment.notes || '',
  });

  // Re-sync when assessment or modal opening changes
  useEffect(() => {
    if (isOpen) {
      setFormData({
        height: assessment.height ? String(assessment.height) : '',
        weight: assessment.weight ? String(assessment.weight) : '',
        body_fat: assessment.body_fat ? String(assessment.body_fat) : '',
        subcutaneous_fat_whole_body: assessment.subcutaneous_fat_whole_body ? String(assessment.subcutaneous_fat_whole_body) : '',
        subcutaneous_fat_trunk: assessment.subcutaneous_fat_trunk ? String(assessment.subcutaneous_fat_trunk) : '',
        subcutaneous_fat_arms: assessment.subcutaneous_fat_arms ? String(assessment.subcutaneous_fat_arms) : '',
        subcutaneous_fat_legs: assessment.subcutaneous_fat_legs ? String(assessment.subcutaneous_fat_legs) : '',
        resting_metabolism: assessment.resting_metabolism ? String(assessment.resting_metabolism) : '',
        skeletal_muscle_whole_body: assessment.skeletal_muscle_whole_body ? String(assessment.skeletal_muscle_whole_body) : '',
        skeletal_muscle_trunk: assessment.skeletal_muscle_trunk ? String(assessment.skeletal_muscle_trunk) : '',
        skeletal_muscle_arms: assessment.skeletal_muscle_arms ? String(assessment.skeletal_muscle_arms) : '',
        skeletal_muscle_legs: assessment.skeletal_muscle_legs ? String(assessment.skeletal_muscle_legs) : '',
        injuries: assessment.injuries || '',
        medical_conditions: assessment.medical_conditions || '',
        notes: assessment.notes || '',
      });
      setActiveTab(defaultSection);
      setError(null);
    }
  }, [isOpen, assessment, defaultSection]);

  if (!isOpen) return null;

  const member = assessment.member as { full_name: string; gender?: 'Gents' | 'Ladies'; dob?: string } | undefined;
  const gender = member?.gender ?? 'Gents';
  const age = calculateAge(member?.dob) ?? 30;

  // Live computed values
  const currentHeight = parseFloat(formData.height);
  const currentWeight = parseFloat(formData.weight);
  const currentBodyFat = parseFloat(formData.body_fat);

  const liveBMI = !isNaN(currentHeight) && !isNaN(currentWeight) && currentHeight > 0
    ? calculateBMI(currentWeight, currentHeight)
    : null;

  const bmiCategory = liveBMI ? getBMICategory(liveBMI) : null;
  const bodyFatCategory = !isNaN(currentBodyFat) ? getBodyFatCategory(currentBodyFat, gender) : null;

  const estimatedFatMass = !isNaN(currentWeight) && !isNaN(currentBodyFat)
    ? ((currentWeight * currentBodyFat) / 100).toFixed(1)
    : null;

  const skeletalMuscleWhole = parseFloat(formData.skeletal_muscle_whole_body);
  const estimatedMuscleMass = !isNaN(currentWeight) && !isNaN(skeletalMuscleWhole)
    ? ((currentWeight * skeletalMuscleWhole) / 100).toFixed(1)
    : null;

  const estimatedBMR = !isNaN(currentHeight) && !isNaN(currentWeight)
    ? calculateBMR(currentWeight, currentHeight, age, gender)
    : null;

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const parseOptionalNumber = (val: string) => {
    const trimmed = val.trim();
    if (trimmed === '' || isNaN(Number(trimmed))) return null;
    return Number(trimmed);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    const payload = {
      height: parseOptionalNumber(formData.height),
      weight: parseOptionalNumber(formData.weight),
      body_fat: parseOptionalNumber(formData.body_fat),
      subcutaneous_fat_whole_body: parseOptionalNumber(formData.subcutaneous_fat_whole_body),
      subcutaneous_fat_trunk: parseOptionalNumber(formData.subcutaneous_fat_trunk),
      subcutaneous_fat_arms: parseOptionalNumber(formData.subcutaneous_fat_arms),
      subcutaneous_fat_legs: parseOptionalNumber(formData.subcutaneous_fat_legs),
      resting_metabolism: parseOptionalNumber(formData.resting_metabolism),
      skeletal_muscle_whole_body: parseOptionalNumber(formData.skeletal_muscle_whole_body),
      skeletal_muscle_trunk: parseOptionalNumber(formData.skeletal_muscle_trunk),
      skeletal_muscle_arms: parseOptionalNumber(formData.skeletal_muscle_arms),
      skeletal_muscle_legs: parseOptionalNumber(formData.skeletal_muscle_legs),
      injuries: formData.injuries.trim() || null,
      medical_conditions: formData.medical_conditions.trim() || null,
      notes: formData.notes.trim() || null,
    };

    try {
      if (isDemo) {
        const updated = demo.updateHealthAssessment(assessment.id, payload);
        toast.success('Health assessment updated successfully (Demo Mode)');
        onSuccess(updated);
        onClose();
        return;
      }

      const updated = await updateHealthAssessment(assessment.id, payload);
      toast.success('Health assessment updated successfully');
      onSuccess(updated);
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to update assessment';
      setError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/60 p-4 backdrop-blur-sm animate-enter sm:items-center sm:p-6">
      <div className="relative flex max-h-[calc(100dvh-2rem)] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-zinc-950 sm:max-h-[calc(100dvh-3rem)]">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-4 dark:border-zinc-900/70 sm:px-6">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600 dark:bg-amber-400/10 dark:text-amber-400">
                <Activity className="h-4 w-4" />
              </span>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                Edit Health Assessment
              </h3>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">
              {member?.full_name ?? 'Member'} • Recorded {formatDate(assessment.created_at)}
            </p>
          </div>
          <button
            onClick={onClose}
            className="table-action shrink-0 text-zinc-400 hover:text-zinc-700 dark:hover:text-white"
            type="button"
            disabled={submitting}
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="flex border-b border-slate-200 bg-slate-50/70 px-5 dark:border-zinc-800 dark:bg-zinc-900/40 sm:px-6">
          {[
            { id: 'metrics' as const, label: 'Body Metrics & Fat', icon: Activity },
            { id: 'segmental' as const, label: 'Segmental Breakdown', icon: Flame },
            { id: 'metabolism' as const, label: 'RM & Metabolism', icon: Zap },
            { id: 'notes' as const, label: 'Medical & Notes', icon: FileText },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  'flex items-center gap-2 border-b-2 px-3 py-3 text-xs font-semibold transition-colors',
                  isActive
                    ? 'border-amber-500 text-amber-600 dark:border-amber-400 dark:text-amber-400'
                    : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-zinc-200'
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{tab.label}</span>
                <span className="sm:hidden">{tab.label.split(' ')[0]}</span>
              </button>
            );
          })}
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-6">
            {error && (
              <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-600 dark:border-red-900/40 dark:bg-red-950/40 dark:text-red-400">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {/* TAB 1: BODY METRICS & FAT */}
            {activeTab === 'metrics' && (
              <div className="space-y-4">
                <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 dark:border-zinc-800 dark:bg-zinc-900/30">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                    Basic Body Measurements
                  </h4>
                  <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <FormField label="Height (cm)" htmlFor="height">
                      <input
                        id="height"
                        name="height"
                        type="number"
                        step="0.1"
                        placeholder="e.g. 175"
                        value={formData.height}
                        onChange={handleChange}
                        className="input-field"
                      />
                    </FormField>

                    <FormField label="Weight (kg)" htmlFor="weight">
                      <input
                        id="weight"
                        name="weight"
                        type="number"
                        step="0.1"
                        placeholder="e.g. 70"
                        value={formData.weight}
                        onChange={handleChange}
                        className="input-field"
                      />
                    </FormField>

                    <FormField label="Body Fat (%)" htmlFor="body_fat">
                      <input
                        id="body_fat"
                        name="body_fat"
                        type="number"
                        step="0.1"
                        placeholder="e.g. 20"
                        value={formData.body_fat}
                        onChange={handleChange}
                        className="input-field"
                      />
                    </FormField>
                  </div>
                </div>

                {/* Live Preview Cards */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {/* BMI Calculation Card */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-900/40">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-500 dark:text-zinc-400">Auto-calculated BMI</span>
                      {bmiCategory && (
                        <span
                          className="badge text-xs font-bold px-2.5 py-0.5 rounded-full"
                          style={{ background: `${bmiCategory.color}20`, color: bmiCategory.color }}
                        >
                          {bmiCategory.label}
                        </span>
                      )}
                    </div>
                    <p className="mt-2 text-2xl font-black text-slate-900 dark:text-white">
                      {liveBMI !== null ? liveBMI : '-'}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-400">
                      Calculated automatically from height and weight.
                    </p>
                  </div>

                  {/* Body Fat Classification Card */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-900/40">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-500 dark:text-zinc-400">Body Fat Category</span>
                      {bodyFatCategory && (
                        <span
                          className="badge text-xs font-bold px-2.5 py-0.5 rounded-full"
                          style={{ background: `${bodyFatCategory.color}20`, color: bodyFatCategory.color }}
                        >
                          {bodyFatCategory.label} Fat Level
                        </span>
                      )}
                    </div>
                    <p className="mt-2 text-2xl font-black text-slate-900 dark:text-white">
                      {formData.body_fat ? `${formData.body_fat}%` : '-'}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-400">
                      Evaluated for {gender}.
                    </p>
                  </div>
                </div>

                {/* Estimated Mass Quick Stats */}
                {(estimatedFatMass || estimatedMuscleMass) && (
                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-xl border border-slate-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900/60">
                      <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">Fat Mass (Est.)</span>
                      <p className="mt-1 text-lg font-bold text-slate-900 dark:text-white">{estimatedFatMass ? `${estimatedFatMass} kg` : '-'}</p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900/60">
                      <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">Muscle Mass (Est.)</span>
                      <p className="mt-1 text-lg font-bold text-slate-900 dark:text-white">{estimatedMuscleMass ? `${estimatedMuscleMass} kg` : '-'}</p>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: SEGMENTAL BREAKDOWN */}
            {activeTab === 'segmental' && (
              <div className="space-y-5">
                {/* Subcutaneous Fat Breakdown */}
                <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 dark:border-zinc-800 dark:bg-zinc-900/30">
                  <div className="flex items-center gap-2">
                    <Flame className="h-4 w-4 text-amber-500" />
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-zinc-300">
                      Subcutaneous Fat Breakdown (%)
                    </h4>
                  </div>
                  <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    {[
                      { name: 'subcutaneous_fat_whole_body' as const, label: 'Whole Body', region: 'whole_body' as const },
                      { name: 'subcutaneous_fat_trunk' as const, label: 'Trunk', region: 'trunk' as const },
                      { name: 'subcutaneous_fat_arms' as const, label: 'Arms', region: 'arms' as const },
                      { name: 'subcutaneous_fat_legs' as const, label: 'Leg', region: 'legs' as const },
                    ].map((item) => {
                      const val = formData[item.name];
                      const numVal = parseFloat(val);
                      const cat = !isNaN(numVal) ? getSubcutaneousFatCategory(numVal, item.region, gender) : null;
                      return (
                        <div key={item.name} className="space-y-1.5 rounded-lg border border-slate-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900/60">
                          <div className="flex items-center justify-between">
                            <label htmlFor={item.name} className="text-xs font-semibold text-slate-700 dark:text-zinc-300">
                              {item.label}
                            </label>
                            {cat && (
                              <span className="badge text-[10px] font-bold px-1.5 py-0.5" style={{ background: `${cat.color}20`, color: cat.color }}>
                                {cat.label}
                              </span>
                            )}
                          </div>
                          <input
                            id={item.name}
                            name={item.name}
                            type="number"
                            step="0.1"
                            placeholder="e.g. 15.2"
                            value={val}
                            onChange={handleChange}
                            className="input-field"
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* RM Skeletal Muscle Breakdown */}
                <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 dark:border-zinc-800 dark:bg-zinc-900/30">
                  <div className="flex items-center gap-2">
                    <Dumbbell className="h-4 w-4 text-indigo-500" />
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-zinc-300">
                      RM Skeletal Muscle Breakdown (%)
                    </h4>
                  </div>
                  <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    {[
                      { name: 'skeletal_muscle_whole_body' as const, label: 'Whole Body', region: 'whole_body' as const },
                      { name: 'skeletal_muscle_trunk' as const, label: 'Trunk', region: 'trunk' as const },
                      { name: 'skeletal_muscle_arms' as const, label: 'Arms', region: 'arms' as const },
                      { name: 'skeletal_muscle_legs' as const, label: 'Leg', region: 'legs' as const },
                    ].map((item) => {
                      const val = formData[item.name];
                      const numVal = parseFloat(val);
                      const cat = !isNaN(numVal) ? getSkeletalMuscleCategory(numVal, item.region, gender) : null;
                      return (
                        <div key={item.name} className="space-y-1.5 rounded-lg border border-slate-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900/60">
                          <div className="flex items-center justify-between">
                            <label htmlFor={item.name} className="text-xs font-semibold text-slate-700 dark:text-zinc-300">
                              {item.label}
                            </label>
                            {cat && (
                              <span className="badge text-[10px] font-bold px-1.5 py-0.5" style={{ background: `${cat.color}20`, color: cat.color }}>
                                {cat.label}
                              </span>
                            )}
                          </div>
                          <input
                            id={item.name}
                            name={item.name}
                            type="number"
                            step="0.1"
                            placeholder="e.g. 36.5"
                            value={val}
                            onChange={handleChange}
                            className="input-field"
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 3: RESTING METABOLISM */}
            {activeTab === 'metabolism' && (
              <div className="space-y-4">
                <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 dark:border-zinc-800 dark:bg-zinc-900/30">
                  <div className="flex items-center gap-2 mb-3">
                    <Zap className="h-4 w-4 text-orange-500" />
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-zinc-300">
                      Resting Metabolism (RM)
                    </h4>
                  </div>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <FormField label="Resting Metabolism (kcal/day)" htmlFor="resting_metabolism">
                      <input
                        id="resting_metabolism"
                        name="resting_metabolism"
                        type="number"
                        step="1"
                        placeholder={estimatedBMR ? `e.g. ${estimatedBMR}` : 'e.g. 1650'}
                        value={formData.resting_metabolism}
                        onChange={handleChange}
                        className="input-field"
                      />
                    </FormField>

                    <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900/60">
                      <span className="text-xs font-semibold text-slate-500 dark:text-zinc-400">Mifflin-St Jeor BMR Benchmark</span>
                      <p className="mt-1 text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                        {estimatedBMR ? `${estimatedBMR} kcal` : '-'}
                      </p>
                      <p className="mt-1 text-[11px] text-slate-400">
                        Calculated benchmark for {gender}, {age} yrs.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 4: MEDICAL & NOTES */}
            {activeTab === 'notes' && (
              <div className="space-y-4">
                <FormField label="Injury History" htmlFor="injuries">
                  <textarea
                    id="injuries"
                    name="injuries"
                    rows={2}
                    placeholder="Describe previous or current injuries..."
                    value={formData.injuries}
                    onChange={handleChange}
                    className="textarea-field"
                  />
                </FormField>

                <FormField label="Medical Conditions" htmlFor="medical_conditions">
                  <textarea
                    id="medical_conditions"
                    name="medical_conditions"
                    rows={2}
                    placeholder="Describe any known medical conditions..."
                    value={formData.medical_conditions}
                    onChange={handleChange}
                    className="textarea-field"
                  />
                </FormField>

                <FormField label="Additional Notes" htmlFor="notes">
                  <textarea
                    id="notes"
                    name="notes"
                    rows={3}
                    placeholder="Add coaching recommendations, training focus, or notes..."
                    value={formData.notes}
                    onChange={handleChange}
                    className="textarea-field"
                  />
                </FormField>
              </div>
            )}
          </div>

          {/* Modal Footer */}
          <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/50 px-5 py-4 dark:border-zinc-900/70 dark:bg-zinc-900/20 sm:px-6">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="btn btn-secondary btn-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="btn btn-primary btn-sm flex items-center gap-1.5"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Saving changes...</span>
                </>
              ) : (
                <>
                  <Save className="h-4 w-4" />
                  <span>Save changes</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
