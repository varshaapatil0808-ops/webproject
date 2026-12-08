import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { PlainWordsProvider } from './context/PlainWordsContext';
import { ThemeProvider } from './lib/theme';
import { Layout } from './components/Layout';
import { RequireAuth } from './components/RequireAuth';
import { IntroSplash } from './components/IntroSplash';
import { LandingPage } from './pages/LandingPage';
import { AuthPage } from './pages/AuthPage';
import { SetupWizardPage } from './pages/SetupWizardPage';
import { ProfilePage } from './pages/ProfilePage';
import { ProductsPage } from './pages/ProductsPage';
import { ContentStudioPage } from './pages/ContentStudioPage';
import { CampaignPlannerPage } from './pages/CampaignPlannerPage';
import { CustomersPage } from './pages/CustomersPage';
import { OffersPage } from './pages/OffersPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { ImprovementsPage } from './pages/ImprovementsPage';
import { BusinessCasePage } from './pages/BusinessCasePage';
import { AccountPage } from './pages/AccountPage';
import { AdminPage } from './pages/AdminPage';
import { ForbiddenPage } from './pages/ForbiddenPage';
import { BrokerLeadsPage } from './pages/BrokerLeadsPage';
import { InsightsPage } from './pages/InsightsPage';

export function App() {
  return (
    <ThemeProvider>
      <PlainWordsProvider>
        <AuthProvider>
          <BrowserRouter>
            <IntroSplash />
            <Layout>
              <Routes>
                <Route path="/" element={<LandingPage />} />
                <Route path="/login" element={<AuthPage mode="login" />} />
                <Route path="/register" element={<AuthPage mode="register" />} />
                <Route path="/verify-email" element={<AuthPage mode="verify" />} />
                <Route path="/reset-password" element={<AuthPage mode="reset" />} />
                <Route path="/business-case" element={<BusinessCasePage />} />
                <Route path="/403" element={<ForbiddenPage />} />

                <Route
                  path="/setup"
                  element={
                    <RequireAuth requireBusiness={false} allowedRoles={['SELLER', 'ADMIN']}>
                      <SetupWizardPage />
                    </RequireAuth>
                  }
                />
                <Route
                  path="/profile"
                  element={
                    <RequireAuth>
                      <ProfilePage />
                    </RequireAuth>
                  }
                />
                <Route
                  path="/products"
                  element={
                    <RequireAuth>
                      <ProductsPage />
                    </RequireAuth>
                  }
                />
                <Route
                  path="/content"
                  element={
                    <RequireAuth allowedRoles={['SELLER', 'BROKER', 'ADMIN']}>
                      <ContentStudioPage />
                    </RequireAuth>
                  }
                />
                <Route
                  path="/campaigns"
                  element={
                    <RequireAuth>
                      <CampaignPlannerPage />
                    </RequireAuth>
                  }
                />
                <Route
                  path="/customers"
                  element={
                    <RequireAuth allowedRoles={['SELLER', 'BROKER', 'ADMIN']}>
                      <CustomersPage />
                    </RequireAuth>
                  }
                />
                <Route
                  path="/offers"
                  element={
                    <RequireAuth allowedRoles={['SELLER', 'BROKER', 'ADMIN']}>
                      <OffersPage />
                    </RequireAuth>
                  }
                />
                <Route
                  path="/analytics"
                  element={
                    <RequireAuth>
                      <AnalyticsPage />
                    </RequireAuth>
                  }
                />
                <Route
                  path="/improvements"
                  element={
                    <RequireAuth allowedRoles={['SELLER', 'ADMIN']}>
                      <ImprovementsPage />
                    </RequireAuth>
                  }
                />
                <Route
                  path="/leads"
                  element={
                    <RequireAuth requireBusiness={false} allowedRoles={['BROKER', 'ADMIN']}>
                      <BrokerLeadsPage />
                    </RequireAuth>
                  }
                />
                <Route
                  path="/insights"
                  element={
                    <RequireAuth requireBusiness={false}>
                      <InsightsPage />
                    </RequireAuth>
                  }
                />
                <Route
                  path="/account"
                  element={
                    <RequireAuth requireBusiness={false}>
                      <AccountPage />
                    </RequireAuth>
                  }
                />
                <Route
                  path="/admin"
                  element={
                    <RequireAuth requireBusiness={false} allowedRoles={['ADMIN']}>
                      <AdminPage />
                    </RequireAuth>
                  }
                />
              </Routes>
            </Layout>
          </BrowserRouter>
        </AuthProvider>
      </PlainWordsProvider>
    </ThemeProvider>
  );
}

export default App;
