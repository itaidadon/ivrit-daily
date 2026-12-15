import { Navigate, Route, Routes } from 'react-router-dom'
import { useApp } from './state'
import Welcome from './pages/Welcome'
import Language from './pages/Language'
import SignIn from './pages/SignIn'
import Onboarding from './pages/Onboarding'
import Today from './pages/Today'
import Profile from './pages/Profile'
import Reader from './pages/Reader'
import Vault from './pages/Vault'
import Crossword from './pages/Crossword'
import Review from './pages/Review'
import Talk from './pages/Talk'
import Lesson from './pages/Lesson'
import LetterCheck from './pages/LetterCheck'
import TabBar from './components/TabBar'
import Splash from './components/Splash'

export default function App() {
  const { ready, session, profile } = useApp()
  // Same as the static splash in index.html, so opening the app goes splash -> the right screen.
  if (!ready) return <Splash />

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
        <Route path="/read/:id" element={<Reader />} />
        <Route path="/vault" element={<Vault />} />
        <Route path="/crossword" element={<Crossword />} />
        <Route path="/review" element={<Review />} />
        <Route path="/talk/:id" element={<Talk />} />
        <Route path="/roleplay/:unit" element={<Talk />} />
        <Route path="/lesson/:id" element={<Lesson />} />
        <Route path="/letter-check" element={<LetterCheck />} />
        <Route path="/today" element={<Today />} />
        <Route path="/profile" element={<Profile />} />
        <Route path="*" element={<Navigate to="/today" replace />} />
      </Routes>
      <Routes>
        <Route path="/read/*" element={null} />
        <Route path="/talk/*" element={null} />
        <Route path="/roleplay/*" element={null} />
        <Route path="/lesson/*" element={null} />
        <Route path="/letter-check" element={null} />
        <Route path="*" element={<TabBar />} />
      </Routes>
    </div>
  )
}
