'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, HeartPulse, Plus, Trash2 } from 'lucide-react';
import { EmptyState, LoadingSpinner, PageHeader } from '@/components/ui/Primitives';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { deleteHealthAssessment, getHealthAssessments } from '@/lib/actions/health';
import { HealthAssessment } from '@/types';
import { formatDate, getBMICategory } from '@/lib/utils';
import { useAuth } from '@/components/auth/AuthProvider';
import { useDemoState } from '@/components/auth/DemoStateProvider';
import { toast } from 'sonner';

export default function HealthPage() {
  const { profile } = useAuth();
  const isDemo = profile?.email === 'demo@redix.media';
  const demo = useDemoState();

  const [assessments, setAssessments] = useState<HealthAssessment[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (isDemo) {
      setAssessments(demo.healthAssessments);
      setLoading(false);
      return;
    }
    getHealthAssessments()
      .then(setAssessments)
      .finally(() => setLoading(false));
  }, [isDemo, demo.healthAssessments]);

  async function handleDelete(id: string) {
    try {
      if (isDemo) {
        demo.deleteHealthAssessment(id);
        setAssessments((prev) => prev.filter((a) => a.id !== id));
        toast.success('Health assessment deleted successfully (Demo Mode)');
        return;
      }
      await deleteHealthAssessment(id);
      setAssessments((prev) => prev.filter((a) => a.id !== id));
      toast.success('Health assessment deleted successfully');
    } catch (err: any) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete health assessment.');
    }
  }

  return (
    <div className="page page-enter">
      <PageHeader
        title="Health assessments"
        subtitle="Track body measurements, subcutaneous fat, resting metabolism (RM), skeletal muscle, and fitness progress."
        action={
          <Link href="/health/new" className="btn btn-primary">
            <Plus className="h-4 w-4" /> New assessment
          </Link>
        }
      />

      {loading ? (
        <LoadingSpinner />
      ) : assessments.length === 0 ? (
        <EmptyState
          icon={<HeartPulse className="h-5 w-5" />}
          title="No assessments yet"
          description="Record the first health assessment to begin tracking member metrics."
          action={
            <Link href="/health/new" className="btn btn-primary">
              <Plus className="h-4 w-4" /> New assessment
            </Link>
          }
        />
      ) : (
        <section className="card overflow-hidden">
          <div className="data-table">
            <table>
              <thead>
                <tr>
                  <th>Member</th>
                  <th className="hidden sm:table-cell">Height / Weight</th>
                  <th>BMI</th>
                  <th className="hidden md:table-cell">Subcutaneous Fat</th>
                  <th className="hidden lg:table-cell">Skeletal Muscle</th>
                  <th className="hidden lg:table-cell">RM (kcal)</th>
                  <th className="hidden xl:table-cell">Date</th>
                  <th className="text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {assessments.map((assessment) => {
                  const bmiInfo = assessment.bmi ? getBMICategory(assessment.bmi) : null;
                  const member = assessment.member as { full_name: string } | undefined;
                  return (
                    <tr key={assessment.id}>
                      <td><p className="table-primary">{member?.full_name ?? 'Unknown member'}</p></td>
                      <td className="hidden sm:table-cell">
                        {assessment.height || assessment.weight ? `${assessment.height ?? '-'} cm / ${assessment.weight ?? '-'} kg` : '-'}
                      </td>
                      <td>
                        {assessment.bmi && bmiInfo ? (
                          <span
                            className="badge"
                            style={{ background: `${bmiInfo.color}18`, color: bmiInfo.color }}
                          >
                            {assessment.bmi} {bmiInfo.label}
                          </span>
                        ) : '-'}
                      </td>
                      <td className="hidden md:table-cell">
                        {assessment.subcutaneous_fat_whole_body ? `${assessment.subcutaneous_fat_whole_body}%` : (assessment.body_fat ? `${assessment.body_fat}% (Body)` : '-')}
                      </td>
                      <td className="hidden lg:table-cell">
                        {assessment.skeletal_muscle_whole_body ? `${assessment.skeletal_muscle_whole_body}%` : '-'}
                      </td>
                      <td className="hidden lg:table-cell">
                        {assessment.resting_metabolism ? `${assessment.resting_metabolism} kcal` : '-'}
                      </td>
                      <td className="hidden xl:table-cell">{formatDate(assessment.created_at)}</td>
                      <td className="text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <Link href={`/health/${assessment.id}`} className="btn btn-ghost btn-sm">
                            View <ArrowRight className="h-3.5 w-3.5" />
                          </Link>
                          <ConfirmDialog
                            title="Delete health assessment?"
                            description="Are you sure you want to delete this health assessment record? This action cannot be undone."
                            onConfirm={() => void handleDelete(assessment.id)}
                            trigger={
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm text-red-600 hover:bg-red-50 hover:text-red-700 dark:hover:bg-red-950/30"
                                title="Delete assessment"
                                aria-label="Delete assessment"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            }
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="data-cards">
            {assessments.map((assessment) => {
              const bmiInfo = assessment.bmi ? getBMICategory(assessment.bmi) : null;
              const member = assessment.member as { full_name: string } | undefined;
              return (
                <article key={assessment.id} className="mobile-record">
                  <div className="mobile-record-header">
                    <div>
                      <p className="text-sm font-semibold text-slate-950">{member?.full_name ?? 'Unknown member'}</p>
                      <p className="mt-1 text-xs text-slate-500">{formatDate(assessment.created_at)}</p>
                    </div>
                    {assessment.bmi && bmiInfo && (
                      <span className="badge" style={{ background: `${bmiInfo.color}18`, color: bmiInfo.color }}>
                        BMI {assessment.bmi}
                      </span>
                    )}
                  </div>
                  <div className="mobile-record-meta">
                    <div>
                      <p className="metric-label">Subcutaneous Fat</p>
                      <p className="mt-1 text-sm font-semibold text-slate-900">{assessment.subcutaneous_fat_whole_body ? `${assessment.subcutaneous_fat_whole_body}%` : '-'}</p>
                    </div>
                    <div className="text-right">
                      <p className="metric-label">Skeletal Muscle</p>
                      <p className="mt-1 text-sm font-semibold text-slate-900">{assessment.skeletal_muscle_whole_body ? `${assessment.skeletal_muscle_whole_body}%` : '-'}</p>
                    </div>
                  </div>
                  <div className="mobile-record-actions flex items-center justify-between gap-2">
                    <Link href={`/health/${assessment.id}`} className="btn btn-secondary btn-sm flex-1 justify-center">
                      View details
                    </Link>
                    <ConfirmDialog
                      title="Delete health assessment?"
                      description="Are you sure you want to delete this health assessment record? This action cannot be undone."
                      onConfirm={() => void handleDelete(assessment.id)}
                      trigger={
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          title="Delete assessment"
                          aria-label="Delete assessment"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      }
                    />
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
