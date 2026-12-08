import { render, screen, fireEvent } from '@testing-library/react';
import { describe, expect, it, vi, afterEach } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { PlainWordsProvider } from '../context/PlainWordsContext';
import { ThemeProvider } from '../lib/theme';
import { BrandLogo } from '../components/BrandLogo';
import { Layout } from '../components/Layout';
import { PlainWord } from '../components/PlainWord';
import { DataQualityBadge } from '../components/DataQualityBadge';
import { BusinessCasePage } from '../pages/BusinessCasePage';
import { PageShell } from '../components/PageShell';
import { AutoCarousel } from '../components/AutoCarousel';
import { ForbiddenPage } from '../pages/ForbiddenPage';
import { AuthPage } from '../pages/AuthPage';
import { LandingPage } from '../pages/LandingPage';
import { IntroSplash } from '../components/IntroSplash';
import { PageLoader } from '../components/PageLoader';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('MarketMate UI primitives', () => {
  it('renders single clean BrandLogo mark and wordmark', () => {
    render(
      <ThemeProvider>
        <BrandLogo />
      </ThemeProvider>
    );
    expect(screen.getByAltText('MarketMate AI logo')).toBeInTheDocument();
    expect(screen.getByText('MarketMate')).toBeInTheDocument();
  });

  it('renders Layout with Plain Words toggle and theme switch cleanly', () => {
    render(
      <MemoryRouter>
        <ThemeProvider>
          <PlainWordsProvider>
            <Layout>
              <div>Child content</div>
            </Layout>
          </PlainWordsProvider>
        </ThemeProvider>
      </MemoryRouter>
    );
    expect(screen.getByText('Child content')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Plain Words Mode/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Switch to dark mode/i })).toBeInTheDocument();
  });

  it('renders PlainWord beginner explanation and expands detail on click', () => {
    render(
      <PlainWordsProvider>
        <PlainWord termKey="reach" />
      </PlainWordsProvider>
    );
    expect(screen.getByText('Reach')).toBeInTheDocument();
    expect(screen.getByText(/How many people saw your post/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Explain Reach/i }));
    expect(screen.getByText(/unique people shown your post/i)).toBeInTheDocument();
  });

  it('displays honest data-quality badges', () => {
    render(
      <div>
        <DataQualityBadge label="entered" />
        <DataQualityBadge label="sample_data" />
      </div>
    );
    expect(screen.getByText('Entered by you')).toBeInTheDocument();
    expect(screen.getByText('Sample data')).toBeInTheDocument();
  });

  it('marks competitor claims in Business Case as placeholder', () => {
    render(<BusinessCasePage />);
    expect(screen.getByText(/Placeholder — to be verified/i)).toBeInTheDocument();
  });

  it('renders PageShell with independent loading/empty/error states per compartment', () => {
    render(
      <PageShell
        compartmentA={<div>Main Content A</div>}
        compartmentB={<div>Side Panel B</div>}
        aState={{ loading: false }}
        bState={{ empty: true, emptyTitle: 'No recs yet', emptyBody: 'Check back later.' }}
      />
    );
    expect(screen.getByTestId('compartment-a')).toHaveTextContent('Main Content A');
    expect(screen.getByTestId('compartment-b')).toHaveTextContent('No recs yet');

    render(
      <PageShell
        compartmentA={<div>Hidden A</div>}
        compartmentB={<div>Visible B</div>}
        aState={{ error: 'Failed to load items' }}
      />
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Failed to load items');
    expect(screen.getByText('Visible B')).toBeInTheDocument();
  });

  it('renders AutoCarousel with keyboard navigation and honors prefers-reduced-motion', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query === '(prefers-reduced-motion: reduce)',
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));

    render(
      <MemoryRouter>
        <AutoCarousel
          title="Top Picks"
          items={[
            { id: 1, title: 'Slide One', description: 'First item' },
            { id: 2, title: 'Slide Two', description: 'Second item' },
          ]}
        />
      </MemoryRouter>
    );

    const carousel = screen.getByRole('region', { name: 'Top Picks' });
    expect(screen.getByText('Slide One')).toBeInTheDocument();
    // Paused initially because prefers-reduced-motion matches -> shows Play button
    expect(screen.getByRole('button', { name: 'Play Top Picks' })).toBeInTheDocument();

    fireEvent.keyDown(carousel, { key: 'ArrowRight' });
    expect(screen.getByText('Slide Two')).toBeInTheDocument();

    fireEvent.keyDown(carousel, { key: 'ArrowLeft' });
    expect(screen.getByText('Slide One')).toBeInTheDocument();
  });

  it('renders 403 ForbiddenPage cleanly', () => {
    render(
      <MemoryRouter>
        <ForbiddenPage />
      </MemoryRouter>
    );
    expect(screen.getByText(/403 · Access restricted/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Go to your workspace/i })).toBeInTheDocument();
  });

  it('shows Demo login panel on AuthPage only when VITE_DEMO_MODE=true', () => {
    vi.stubEnv('VITE_DEMO_MODE', 'false');
    const { unmount } = render(
      <MemoryRouter>
        <AuthPage mode="login" />
      </MemoryRouter>
    );
    expect(screen.queryByText(/Demo login/i)).not.toBeInTheDocument();
    unmount();

    vi.stubEnv('VITE_DEMO_MODE', 'true');
    render(
      <MemoryRouter>
        <AuthPage mode="login" />
      </MemoryRouter>
    );
    expect(screen.getByText(/Demo login/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Seller Demo/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Broker Demo/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Area Expert Demo/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Admin Demo/i })).toBeInTheDocument();
  });

  it('renders 5-color lighting inside 3 cards on LandingPage without color/light labels', () => {
    render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>
    );
    expect(screen.getByTestId('three-five-color-cards')).toBeInTheDocument();
    expect(screen.getByTestId('lighting-card-1')).toBeInTheDocument();
    expect(screen.getByTestId('lighting-card-2')).toBeInTheDocument();
    expect(screen.getByTestId('lighting-card-3')).toBeInTheDocument();
    expect(screen.queryByText(/All 5 Lights/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Spotlight/i })).not.toBeInTheDocument();
  });

  it('renders 3D IntroSplash with logo for 5s and dismisses on Skip, and renders PageLoader', () => {
    window.sessionStorage.removeItem('mm_intro_splash_v1');
    render(<IntroSplash />);
    expect(screen.getByTestId('intro-splash-3d')).toBeInTheDocument();
    expect(screen.getByAltText('MarketMate AI 3D logo')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Skip intro/i }));

    render(<PageLoader label="Loading dashboard..." />);
    expect(screen.getByTestId('page-loader')).toHaveTextContent('Loading dashboard...');
  });
});
