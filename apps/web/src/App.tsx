import { Route, Routes } from 'react-router';
import { AppShell } from './components/AppShell';
import IconSprite from './components/IconSprite';
import TopBar from './components/TopBar';
import CreateDefectPage from './defects/CreateDefectPage';
import DefectPage from './defects/DefectPage';
import HomePage from './home/HomePage';
import { useMe } from './home/useMe';
import MyWorkPage from './my-work/MyWorkPage';
import { useMyWork } from './my-work/useMyWork';
import MenuPage from './pages/MenuPage';
import RestaurantListPage from './pages/RestaurantListPage';
import { useRoute } from './routes';

function CreateDefectRoute() {
  const { state } = useMyWork();
  return <CreateDefectPage projects={state.status === 'ready' ? state.data.projects : []} />;
}

function HomeRoute() {
  const me = useMe();
  const name = me.status === 'ready' ? me.displayName : null;
  return (
    <AppShell profile={name ? { name } : undefined}>
      <HomePage me={me} />
    </AppShell>
  );
}

// Home, My work and the defect pages are addressed by URL hash (see routes.ts).
function DefectsApp() {
  const route = useRoute();
  if (route.name === 'home') return <HomeRoute />;
  return (
    <>
      <IconSprite />
      <TopBar />
      {route.name === 'my-work' && <MyWorkPage />}
      {route.name === 'create-defect' && <CreateDefectRoute />}
      {route.name === 'defect' && <DefectPage id={route.id} />}
    </>
  );
}

export default function App() {
  return (
    <Routes>
      <Route
        path="/restaurants/*"
        element={
          <AppShell>
            <Routes>
              <Route index element={<RestaurantListPage />} />
              <Route path=":id" element={<MenuPage />} />
            </Routes>
          </AppShell>
        }
      />
      <Route path="*" element={<DefectsApp />} />
    </Routes>
  );
}
