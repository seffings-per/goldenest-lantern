import { Routes, Route, Navigate, useParams } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import { useWorkspace } from './context/WorkspaceContext';
import Login from './pages/Login';
import WorkspaceSetup from './pages/WorkspaceSetup';
import WorkspacePicker from './pages/WorkspacePicker';
import AppShell from './components/AppShell';
import LanternIcon from './components/LanternIcon';
import OracleBoard from './pages/OracleBoard';
import Places from './pages/Places';
import Trips from './pages/Trips';
import TripSummary from './pages/TripSummary';

export default function App() {
  const { user } = useAuth();
  const { workspaceId, workspaces } = useWorkspace();

  // Auth still loading, or workspace still resolving
  if (user === undefined || (user && workspaceId === undefined)) {
    return <AppLoading />;
  }

  // Not signed in
  if (!user) return <Login />;

  // Signed in but no workspace yet → setup screen
  if (workspaceId === null && workspaces.length === 0) return <WorkspaceSetup />;

  // Has workspaces but none selected → picker
  if (workspaceId === null && workspaces.length > 0) return <WorkspacePicker />;

  // Fully ready
  return (
    <AppShell>
      <Routes>
        <Route path="/"        element={<OracleBoard />} />
        <Route path="/places"           element={<Places />} />
        <Route path="/places/:placeId"  element={<Places />} />
        <Route path="/trips"         element={<Trips />} />
        <Route path="/trips/:tripId" element={<TripRedirect />} />
        <Route path="/trips/:tripId/summary" element={<TripSummary />} />
        <Route path="*"        element={<Navigate to="/" replace />} />
      </Routes>
    </AppShell>
  );
}

function AppLoading() {
  return (
    <div style={{
      minHeight: '100vh', display: 'flex', flexDirection: 'column',
      alignItems: 'center', justifyContent: 'center', gap: '1rem'
    }}>
      <LanternIcon style={{ width: '5rem', height: '6.25rem', filter: 'drop-shadow(0 0 18px rgba(255,214,110,0.65))', animation: 'float 2s ease-in-out infinite' }} />
      <p style={{
        fontFamily: 'var(--font-heading)', color: 'var(--gold)',
        letterSpacing: '0.15em', fontSize: '0.8rem'
      }}>
        CONSULTING THE LANTERN…
      </p>
      <style>{`
        @keyframes float {
          0%, 100% { transform: translateY(0); }
          50%       { transform: translateY(-8px); }
        }
      `}</style>
    </div>
  );
}

// Old trip links (/trips/:id) now open the trip page
function TripRedirect() {
  const { tripId } = useParams();
  return <Navigate to={`/trips/${tripId}/summary`} replace />;
}
