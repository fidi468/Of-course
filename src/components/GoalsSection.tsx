/**
 * GoalsSection — profil üçün şəxsi təlim məqsədləri bölməsi.
 * Progress real dərs qeydlərindən (get_my_goals RPC) gəlir.
 * CRUD yalnız öz məqsədləri üçün (RLS). Vaxtı keçən məqsədlər vurğulanır.
 */

import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useGoals, type GoalDraft, type GoalItem } from '../hooks/useGoals'

const EMPTY_DRAFT: GoalDraft = {
  title: '',
  description: '',
  target_date: '',
  target_lessons: 3,
}

function isoToday() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export default function GoalsSection() {
  const { t } = useTranslation()
  const { goals, loading, error, createGoal, updateGoal, deleteGoal, setDone } =
    useGoals()

  const [modal, setModal] = useState<'none' | 'create' | number>('none')
  const [draft, setDraft] = useState<GoalDraft>(EMPTY_DRAFT)
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (modal !== 'none') return
    let cancelled = false
    async function reset() {
      await Promise.resolve()
      if (cancelled) return
      setDraft(EMPTY_DRAFT)
      setFormError('')
    }
    void reset()
    return () => {
      cancelled = true
    }
  }, [modal])

  const active = goals.filter(g => !g.completed_at)
  const done = goals.filter(g => g.completed_at)
  const today = isoToday()

  function openCreate() {
    setDraft(EMPTY_DRAFT)
    setFormError('')
    setModal('create')
  }

  function openEdit(goal: GoalItem) {
    setDraft({
      title: goal.title,
      description: goal.description ?? '',
      target_date: goal.target_date ?? '',
      target_lessons: goal.target_lessons,
    })
    setFormError('')
    setModal(goal.id)
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()

    if (draft.title.trim().length < 3) {
      setFormError(t('goals.titleTooShort'))
      return
    }

    setSaving(true)
    const err =
      modal === 'create'
        ? await createGoal(draft)
        : await updateGoal(modal as number, draft)
    setSaving(false)

    if (err) {
      setFormError(err)
    } else {
      setModal('none')
    }
  }

  async function handleDelete(goalId: number) {
    if (!window.confirm(t('goals.confirmDelete'))) return
    await deleteGoal(goalId)
  }

  return (
    <section className="mt-10">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-lg font-bold text-[#281078] dark:text-[#ece5fb]">
          {t('goals.title')}
        </h2>
        <button
          onClick={openCreate}
          className="rounded-full bg-[#861bd2] px-4 py-1.5 text-[11px] font-semibold text-white transition hover:bg-[#7015b5] dark:bg-[#8b5cf6] dark:hover:bg-[#7c4aec]"
        >
          + {t('goals.add')}
        </button>
      </div>

      {loading && (
        <p className="text-sm text-[#8065a8] dark:text-[#a795cd]">{t('common.loading')}</p>
      )}
      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-600 dark:border-red-200/40 dark:bg-red-500/10 dark:text-red-300">
          {error}
        </div>
      )}

      {!loading && goals.length === 0 && !error && (
        <div className="rounded-2xl border border-dashed border-[#e6c8f2] bg-[#fcf8fe] px-5 py-8 text-center dark:border-[#3d2f66] dark:bg-[#221840]">
          <p className="text-sm text-[#8065a8] dark:text-[#a795cd]">{t('goals.empty')}</p>
        </div>
      )}

      <div className="space-y-3">
        {[...active, ...done].map(goal => {
          const pct = Math.min(
            100,
            Math.round((goal.lessons_done / goal.target_lessons) * 100)
          )
          const isOverdue =
            !goal.completed_at &&
            !!goal.target_date &&
            goal.target_date < today
          const isDone = !!goal.completed_at

          return (
            <article
              key={goal.id}
              className={`rounded-2xl border p-4 shadow-sm transition dark:shadow-none ${
                isOverdue
                  ? 'border-red-200 bg-red-50 dark:border-red-200/40 dark:bg-red-500/10'
                  : isDone
                  ? 'border-green-200 bg-green-50 dark:border-green-200/40 dark:bg-green-500/10'
                  : 'border-[#ead0f6] bg-white dark:border-[#3d2f66] dark:bg-[#221840]'
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3
                    className={`text-sm font-bold ${
                      isDone
                        ? 'text-green-700 line-through dark:text-green-300'
                        : 'text-[#281078] dark:text-[#ece5fb]'
                    }`}
                  >
                    {goal.title}
                  </h3>
                  {goal.description && (
                    <p className="mt-1 text-xs text-[#604c85] dark:text-[#c4b5e4]">
                      {goal.description}
                    </p>
                  )}
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-[10px]">
                    {goal.target_date && (
                      <span
                        className={`rounded-full px-2.5 py-0.5 font-semibold ${
                          isOverdue
                            ? 'bg-red-100 text-red-700 dark:bg-red-500/20 dark:text-red-300'
                            : 'bg-[#f4e1fb] text-[#8b20d5] dark:bg-[#3b2b63] dark:text-[#d3aefc]'
                        }`}
                      >
                        {isOverdue ? '⚠ ' : '🗓 '}
                        {t('goals.deadline')}: {goal.target_date}
                        {isOverdue && ` · ${t('goals.overdue')}`}
                      </span>
                    )}
                    <span className="text-[#a18bb8] dark:text-[#8d7cb4]">
                      {t('goals.progressLabel')}: {goal.lessons_done} / {goal.target_lessons}{' '}
                      {t('goals.lessonsUnit')}
                    </span>
                  </div>
                </div>

                <div className="flex shrink-0 gap-1.5">
                  <button
                    onClick={() => void setDone(goal.id, !isDone)}
                    className={`rounded-lg px-2.5 py-1 text-[10px] font-semibold transition ${
                      isDone
                        ? 'border border-gray-200 text-gray-600 hover:bg-gray-50 dark:border-[#3d2f66] dark:text-[#9c8fc0] dark:hover:bg-[#2a2048]'
                        : 'bg-green-600 text-white hover:bg-green-700 dark:bg-green-500 dark:hover:bg-green-400'
                    }`}
                  >
                    {isDone ? t('goals.reopen') : t('goals.markDone')}
                  </button>
                  <button
                    onClick={() => openEdit(goal)}
                    className="rounded-lg border border-[#e8b9f7] px-2.5 py-1 text-[10px] font-semibold text-[#8065a8] transition hover:bg-[#faf4fd] dark:border-[#3d2f66] dark:text-[#a795cd] dark:hover:bg-[#2a2048]"
                  >
                    {t('common.edit')}
                  </button>
                  <button
                    onClick={() => void handleDelete(goal.id)}
                    className="rounded-lg border border-red-200 px-2.5 py-1 text-[10px] font-semibold text-red-600 transition hover:bg-red-50 dark:border-red-200/40 dark:text-red-300 dark:hover:bg-red-500/10"
                  >
                    {t('common.delete')}
                  </button>
                </div>
              </div>

              {/* Progress bar — real dərs qeydlərindən */}
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-[#f0dcfa] dark:bg-[#2a2048]">
                <div
                  className={`h-full rounded-full transition-all ${
                    isDone
                      ? 'bg-green-500'
                      : isOverdue
                      ? 'bg-red-400'
                      : 'bg-[#861bd2] dark:bg-[#d3aefc]'
                  }`}
                  style={{ width: `${pct}%` }}
                />
              </div>
              <p className="mt-1 text-right text-[9px] font-semibold text-[#8065a8] dark:text-[#a795cd]">
                {pct}%
              </p>
            </article>
          )
        })}
      </div>

      {/* CREATE / EDIT MODAL */}
      {modal !== 'none' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl dark:bg-[#221840]">
            <h3 className="text-base font-bold text-[#281078] dark:text-[#ece5fb]">
              {modal === 'create' ? t('goals.add') : t('goals.edit')}
            </h3>

            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#281078] dark:text-[#ece5fb]">
                  {t('goals.fieldTitle')}
                </label>
                <input
                  value={draft.title}
                  onChange={e => setDraft(d => ({ ...d, title: e.target.value }))}
                  maxLength={120}
                  required
                  placeholder={t('goals.titlePlaceholder')}
                  className="w-full rounded-xl border border-[#edc4fa] bg-white px-3 py-2.5 text-sm text-[#291078] outline-none focus:border-[#9225d8] dark:border-[#3d2f66] dark:bg-[#2a2048] dark:text-[#ece5fb]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#281078] dark:text-[#ece5fb]">
                  {t('goals.fieldDescription')}
                </label>
                <textarea
                  value={draft.description}
                  onChange={e =>
                    setDraft(d => ({ ...d, description: e.target.value }))
                  }
                  rows={2}
                  maxLength={500}
                  className="w-full rounded-xl border border-[#edc4fa] bg-white px-3 py-2.5 text-sm text-[#291078] outline-none focus:border-[#9225d8] dark:border-[#3d2f66] dark:bg-[#2a2048] dark:text-[#ece5fb]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#281078] dark:text-[#ece5fb]">
                    {t('goals.fieldTargetDate')}
                  </label>
                  <input
                    type="date"
                    value={draft.target_date}
                    min="2020-01-01"
                    onChange={e =>
                      setDraft(d => ({ ...d, target_date: e.target.value }))
                    }
                    className="w-full rounded-xl border border-[#edc4fa] bg-white px-3 py-2.5 text-sm text-[#291078] outline-none focus:border-[#9225d8] dark:border-[#3d2f66] dark:bg-[#2a2048] dark:text-[#ece5fb]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#281078] dark:text-[#ece5fb]">
                    {t('goals.fieldTargetLessons')}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={draft.target_lessons}
                    onChange={e =>
                      setDraft(d => ({
                        ...d,
                        target_lessons: Math.max(
                          1,
                          Math.min(100, Number(e.target.value) || 1)
                        ),
                      }))
                    }
                    className="w-full rounded-xl border border-[#edc4fa] bg-white px-3 py-2.5 text-sm text-[#291078] outline-none focus:border-[#9225d8] dark:border-[#3d2f66] dark:bg-[#2a2048] dark:text-[#ece5fb]"
                  />
                </div>
              </div>

              {formError && (
                <p className="text-xs text-red-600 dark:text-red-300">{formError}</p>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModal('none')}
                  className="rounded-xl border border-[#e8b9f7] px-4 py-2 text-xs font-semibold text-[#8065a8] transition hover:bg-[#faf4fd] dark:border-[#3d2f66] dark:text-[#a795cd] dark:hover:bg-[#2a2048]"
                >
                  {t('common.cancel')}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-[#9225d8] px-5 py-2 text-xs font-semibold text-white transition hover:bg-[#781bc0] disabled:opacity-60 dark:bg-[#8b5cf6] dark:hover:bg-[#7c4aec]"
                >
                  {saving ? t('common.saving') : t('common.save')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  )
}
