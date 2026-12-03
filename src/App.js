import React, { useEffect } from 'react';
import {
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from 'react-router-dom';
import axios from 'axios';
import { useJwt } from 'react-jwt';
import './App.css';
// import IconButton from '@mui/material/IconButton';
import Box from '@mui/material/Box';
import { ThemeProvider, createTheme } from '@mui/material/styles';

// import Home from './pages/HomePage';
import Register from './components/RegisterForm';
import Login from './components/Login';
import ProfilePage from './components/Profile';
import AlertCancelRegistration from './components/AlertCancelRegistration';
import AppBarMenu from './components/navbar/AppBarMenu';

import AllUsers from './components/AllUsers';
import ChangeUserStatus from './components/ChangeUserStatus';
import Stepper from './components/Stepper';
import Uploads from './components/FileUploader';
import DaySlotSkill from './components/DaySlotSkills';
import TopicSkills from './components/TopicSkills';

// import { UserProvider } from './UserContext';
// import MissionList from './components/missions/MissionList';
// import AdminPanel from './components/AdminPanel';
import DocumentCheckbox from './components/files/filesSaved';
import SelectFormActivity from './components/SelectActivity';
import FormInterviewComponent from './components/interviews/Interview';
import FormPreInterviewComponent from './components/interviews/PreInterview';
import ForgotPassword from './components/ForgotPassword';
import ResetPassword from './components/ResetPassword';
// import ResetPasswordForm from './components/ResetPasswordForm';
import MissionsPage from './components/missions/MissionsPage';
import MissionCard from './components/missions/MissionCard';
import AdminFiles from './components/admin/AdminFiles';
import Team from './components/admin/Team';
import Analysis from './components/admin/Analysis';
import Connections from './components/admin/Connections';
import StudentsPage from './components/students/StudentsPage';
import StudentPage from './components/students/StudentPage';
import PairsPage from './components/students/PairsPage';
import TodoPage from './components/admin/TodoPage';
import AnnualReport from './components/admin/AnnualReport';
import TutorialPage from './pages/TutorialPage';
import AccountingPage from './components/admin/AccountingPage';
import ActivitiesPage from './components/activities/ActivitiesPage';
import ActivityPage from './components/activities/ActivityPage';
import AttendancePage from './components/activities/AttendancePage';
import OutingConsentPage from './components/activities/OutingConsentPage';
import KioskPage from './components/kiosk/KioskPage';
import ConsentPage from './pages/ConsentPage';
import FamilyConventionPage from './pages/FamilyConventionPage';
import { EmailPauseBanner } from './components/admin/EmailPause';

import { AuthProvider } from './AuthContext.js';
import { CourseProvider } from './components/courses/CourseContext';
import CardList from './components/cards/Cards';
// import Lassociation from './pages/lassociation';
import Tutorat from './pages/focusTutorat';
import HomePage from './pages/HomePage';
import Faq from './pages/faq';
import MentionsLegales from './pages/mentionsLegales.js';
import BottomNavigation from './components/navbar/BottomNavigation.js';
// import CoursePage from './components/courses/CoursePage';
import VirtualizedTable from './components/courses/CoursePage2';
import Error404 from './pages/404';
import { Toaster } from 'react-hot-toast';

import AppLayout from './components/navbar/AppBarLayout.js';

import CoursesModule from './modules/Courses/CoursesModule';

import {
  cyan,
  purple,
  green,
  grey,
  // orange,
  // red,
  // blue,
  blueGrey,
} from '@mui/material/colors';
import RecruitmentModule from './Recruitment.js';

const theme = createTheme({
  // Phone: small fields a little taller, easier to touch
  components: {
    MuiInputBase: {
      styleOverrides: {
        inputSizeSmall: {
          '@media (max-width: 424px)': { paddingTop: 11.5, paddingBottom: 11.5 },
        },
      },
    },
  },
  palette: {
    primary: { main: cyan[900] },
    light: { main: cyan[500] },
    secondary: { main: purple[400], dark: purple[700] },
    trash: { main: blueGrey[200] },
    success: { main: green[500], tooltip: green[100] },
    menu: { main: blueGrey[400] },

    text: {
      disabled: grey[500],
      label: grey[600],
    },

    background: {
      disabled: 'transparent',
    },
  },
  select: {
    p: { fontSize: '1rem' },
  },
  breakpoints: {
    values: {
      xs: 0,
      sm: 425,
      md: 768,
      lg: 1024,
      xl: 1280,
      '2xl': 1536,
      '3xl': 1920,
      '4xl': 2560,
      '5xl': 3200,
    },
  },
});

function App() {
  const { pathname } = useLocation();
  // The attendance tablet: full screen, no menu
  if (pathname.startsWith('/borne')) {
    return (
      <ThemeProvider theme={theme}>
        <Toaster />
        <KioskPage />
      </ThemeProvider>
    );
  }
  return (
    <ThemeProvider theme={theme}>
      <AppBarMenu />
      {/* <AppLayout> */}
      <Toaster />
      <Box
        sx={{
          display: 'flex',
          flexDirection: 'column',
          minHeight: '100vh',
        }}>
        <Box sx={{ flexGrow: 1, paddingTop: '80px' }}>
          <EmailPauseBanner />
          <Routes>
            <Route path="/courses" element={<CoursesModule />} />
            <Route path="/register" element={<Register />} />

            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route
              path="/reset-password/:id/:token"
              element={<ResetPassword />}
            />
            <Route path="/cgu" element={<MentionsLegales />} />
            <Route path="/faq" element={<Faq />} />
            <Route path="/login" element={<Login />} />
            <Route path="/logout" />
            <Route path="/stepper" element={<Stepper />} />
            <Route path="/profile" element={<ProfilePage />} />
            <Route path="/create-skill" element={<DaySlotSkill />} />
            <Route path="/create-skill" element={<TopicSkills />} />
            <Route path="/upload" element={<Uploads />} />

            <Route
              path="/cancel-registration"
              element={<AlertCancelRegistration />}
            />
            <Route path="/view-users" element={<AllUsers />} />
            <Route path="/change-status" element={<ChangeUserStatus />} />
            <Route
              path="/update-files-received"
              element={<DocumentCheckbox />}
            />
            <Route path="/add-activity" element={<SelectFormActivity />} />
            <Route path="add-interviews" element={<FormInterviewComponent />} />

            <Route path="/all-missions" element={<MissionsPage />} />
            <Route path="/documents" element={<AdminFiles />} />
            <Route path="/equipe" element={<Team />} />
            <Route path="/analyse" element={<Analysis />} />
            <Route path="/rapport-annuel" element={<AnnualReport />} />
            <Route path="/encaissements" element={<AccountingPage />} />
            <Route path="/connexions" element={<Connections />} />
            <Route path="/eleves" element={<StudentsPage />} />
            <Route path="/eleves/:id" element={<StudentPage />} />
            <Route path="/a-traiter" element={<TodoPage page="a-traiter" />} />
            <Route
              path="/administratif"
              element={
                <TodoPage
                  key="administratif"
                  page="administratif"
                  title="Administratif"
                  subtitle="Papiers, paiements et suivi : moins urgent que « À traiter ». Appuyez sur une ligne pour y aller."
                  emptyText="Rien d’administratif en attente."
                />
              }
            />
            <Route
              path="/controles"
              element={
                <TodoPage
                  endpoint="/admin/controls"
                  title="Contrôles"
                  subtitle="Incohérences repérées automatiquement dans les données. Appuyez sur une ligne pour corriger."
                  emptyText="Aucune incohérence repérée."
                  doneLabel="Rien à signaler :"
                />
              }
            />
            <Route path="/tutoriel" element={<TutorialPage />} />
            <Route path="/tutoriel/:slug" element={<TutorialPage />} />
            <Route path="/binomes" element={<PairsPage />} />
            <Route path="/binomes/seances" element={<PairsPage />} />
            <Route path="/binomes/planning" element={<PairsPage />} />
            <Route path="/consentement/:token" element={<ConsentPage />} />
            {/* Parent: family convention signed online (no account) */}
            <Route
              path="/convention-famille/:token"
              element={<FamilyConventionPage />}
            />
            <Route path="/activites" element={<ActivitiesPage />} />
            <Route path="/activites/:id" element={<ActivityPage />} />
            {/* Adult going with the students: ticks the presences (no account) */}
            <Route path="/sortie/:token" element={<AttendancePage />} />
            {/* Parent: outing authorisation signed online (no account) */}
            <Route
              path="/autorisation-sortie/:token"
              element={<OutingConsentPage />}
            />
            {/* Short link (QR code in the rooms): the "Mes élèves" tab */}
            <Route path="/emarger" element={<Navigate to="/login?onglet=eleves" replace />} />

            <Route path="/missions/update/:id" element={<MissionCard />} />
            <Route path="/tutorat" element={<Tutorat />} />
            <Route path="/missions" element={<CardList />} />

            <Route path="/courses2" element={<VirtualizedTable />} />

            <Route exact path="/" element={<HomePage />} />

            <Route path="*" element={<Error404 />} />
          </Routes>
        </Box>
        {/* </AppLayout> */}
        <BottomNavigation />
      </Box>
    </ThemeProvider>
  );
}

export default App;
