import { lazy, Suspense } from 'react'
import { BrowserRouter, Routes, Route } from 'react-router'
import Layout from './components/Layout'
import AppShell from './components/AppShell'
import ErrorBoundary from './components/ErrorBoundary'
import Home from './pages/Home'
import NotFound from './pages/NotFound'

const Dashboard = lazy(() => import('./pages/Dashboard'))
const Library = lazy(() => import('./pages/Library'))
const Studio = lazy(() => import('./pages/Studio'))
const Explorer = lazy(() => import('./pages/Explorer'))
const Insights = lazy(() => import('./pages/Insights'))
const Twins = lazy(() => import('./pages/Twins'))
const Audit = lazy(() => import('./pages/Audit'))
const Guide = lazy(() => import('./pages/Guide'))
const Landscape = lazy(() => import('./pages/Landscape'))
const Sandbox = lazy(() => import('./pages/Sandbox'))

function RouteFallback() {
  return (
    <div className="flex min-h-[50vh] w-full items-center justify-center">
      <div className="size-8 animate-spin rounded-full border-2 border-iris/20 border-t-iris" />
    </div>
  )
}

export default function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <Routes>
          <Route
            path="/"
            element={
              <Layout>
                <Home />
              </Layout>
            }
          />

          <Route path="/app" element={<AppShell />}>
            <Route
              index
              element={
                <Suspense fallback={<RouteFallback />}>
                  <Dashboard />
                </Suspense>
              }
            />
            <Route
              path="library"
              element={
                <Suspense fallback={<RouteFallback />}>
                  <Library />
                </Suspense>
              }
            />
            <Route
              path="studio"
              element={
                <Suspense fallback={<RouteFallback />}>
                  <Studio />
                </Suspense>
              }
            />
            <Route
              path="sandbox"
              element={
                <Suspense fallback={<RouteFallback />}>
                  <Sandbox />
                </Suspense>
              }
            />
            <Route
              path="explorer"
              element={
                <Suspense fallback={<RouteFallback />}>
                  <Explorer />
                </Suspense>
              }
            />
            <Route
              path="insights"
              element={
                <Suspense fallback={<RouteFallback />}>
                  <Insights />
                </Suspense>
              }
            />
            <Route
              path="twins"
              element={
                <Suspense fallback={<RouteFallback />}>
                  <Twins />
                </Suspense>
              }
            />
            <Route
              path="audit"
              element={
                <Suspense fallback={<RouteFallback />}>
                  <Audit />
                </Suspense>
              }
            />
            <Route
              path="guide"
              element={
                <Suspense fallback={<RouteFallback />}>
                  <Guide />
                </Suspense>
              }
            />
            <Route
              path="landscape"
              element={
                <Suspense fallback={<RouteFallback />}>
                  <Landscape />
                </Suspense>
              }
            />
          </Route>

          <Route path="*" element={<NotFound />} />
        </Routes>
      </BrowserRouter>
    </ErrorBoundary>
  )
}
