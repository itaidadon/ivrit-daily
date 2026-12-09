import { Navigate, Route, Routes } from 'react-router-dom'
import { useApp } from './state'
import Welcome from './pages/Welcome'
import Language from './pages/Language'
import SignIn from './pages/SignIn'
import Onboarding from './pages/Onboarding'
import Today from './pages/Today'
import Profile from './pages/Profile'
import TabBar from './components/TabBar'

export default function App() {
  const { ready, session, profile } = useApp()
  if (!ready) return <div className="grid h-full place-items-center bg-joy text-4xl text-white">א</div>

  if (!session) {
    return (
      <Routes>
        <Route path="/" element={<Welcome />} />
        <Route path="/language" element={<Language />} />
        <Route path="/signin" element={<SignIn />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    )
  }
  if (!profile?.onboarded) {
    return (
      <Routes>
        <Route path="/onboarding" element={<Onboarding />} />
        <Route path="*" element={<Navigate to="/onboarding" replace />} />
      </Routes>
    )
  }
  return (
    <div className="mx-auto flex min-h-full max-w-xl flex-col pb-24">
      <Routes>
        <Route path="/today" element={<Today />} />
        <Route path="/profile" element={<Profile />} />
        <Route path="*" element={<Navigate to="/today" replace />} />
      </Routes>
      <TabBar />
    </div>
  )
}
