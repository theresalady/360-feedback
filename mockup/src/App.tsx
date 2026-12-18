import { useEffect } from 'react'
import { HashRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom'
import { Toaster } from 'sonner'
import { ErrorState, PageSkeleton } from '@/components/shared/States'
import { TooltipProvider } from '@/components/ui/tooltip'
import { AdminLayout } from '@/components/layout/AdminLayout'
import { EmployeeLayout } from '@/components/layout/EmployeeLayout'
import { appStore, useAppState } from '@/store/appStore'
import { LandingPage } from '@/pages/LandingPage'
import { NotFoundPage } from '@/pages/NotFoundPage'
import { LoginPage } from '@/pages/LoginPage'
import { PublicFeedbackPage } from '@/pages/PublicFeedbackPage'
import { MyAssessmentsPage } from '@/pages/employee/MyAssessmentsPage'
import { AssessmentFormPage } from '@/pages/employee/AssessmentFormPage'
import { SubmissionConfirmationPage } from '@/pages/employee/SubmissionConfirmationPage'
import { DashboardPage } from '@/pages/admin/DashboardPage'
import { QuestionnairePage } from '@/pages/admin/QuestionnairePage'
import { AssignmentsPage } from '@/pages/admin/AssignmentsPage'
import { MonitoringPage } from '@/pages/admin/MonitoringPage'
import { ResultsPage } from '@/pages/admin/ResultsPage'
import { defaultDataSource } from '@/services'

const isDemo = defaultDataSource === 'mock'

function SupabaseHome() {
  const { adminSignedIn, sessionEmployeeId } = useAppState()
  if (adminSignedIn) return <Navigate to="/admin" replace />
  return <Navigate to={sessionEmployeeId ? '/employee/assessments' : '/login'} replace />
}

/** Loads the dataset once and shows loading / error states until it is ready. */
function DataGate() {
  const { status, error } = useAppState()
  useEffect(() => {
    if (appStore.getState().status === 'idle') void appStore.load()
  }, [])
  if (status === 'error')
    return (
      <div className="mx-auto max-w-lg p-8">
        <ErrorState title="We couldn’t load 360 Feedback" description={error ?? undefined} onRetry={() => void appStore.load()} />
      </div>
    )
  if (status !== 'ready')
    return (
      <div className="mx-auto max-w-6xl p-6 sm:p-10">
        <PageSkeleton />
      </div>
    )
  return <Outlet />
}

export default function App() {
  return (
    <TooltipProvider delayDuration={150}>
      <HashRouter>
        <Routes>
          <Route path="/feedback" element={<PublicFeedbackPage />} />
          <Route element={<DataGate />}>
            <Route path="/" element={isDemo ? <LandingPage /> : <SupabaseHome />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/employee" element={<EmployeeLayout />}>
              <Route index element={<Navigate to="assessments" replace />} />
              <Route path="assessments" element={<MyAssessmentsPage />} />
              <Route path="assessments/:assignmentId" element={<AssessmentFormPage />} />
              <Route path="assessments/:assignmentId/submitted" element={<SubmissionConfirmationPage />} />
            </Route>
            <Route path="/admin" element={<AdminLayout />}>
              <Route index element={<DashboardPage />} />
              <Route path="assignments" element={<AssignmentsPage />} />
              <Route path="questionnaire" element={<QuestionnairePage />} />
              <Route path="monitoring" element={<MonitoringPage />} />
              <Route path="results" element={<ResultsPage />} />
              <Route path="results/:leaderId" element={<ResultsPage />} />
            </Route>
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Routes>
      </HashRouter>
      <Toaster position="top-right" richColors closeButton toastOptions={{ style: { fontFamily: 'inherit' } }} />
    </TooltipProvider>
  )
}
