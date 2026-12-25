import Navbar from '../components/Navbar.jsx';
import FeatureCard from '../components/FeatureCard.jsx';
import ChatWidget from '../components/ChatWidget.jsx';

const FEATURES = [
  {
    title: 'PDF Upload',
    description:
      'Support for typed textbooks, lecture notes, and handwritten PDFs with fast or visual processing modes.',
    icon: (
      <svg
        className="h-5 w-5"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
        <polyline points="14 2 14 8 20 8" />
        <line x1="12" y1="18" x2="12" y2="12" />
        <polyline points="9 15 12 12 15 15" />
      </svg>
    ),
  },
  {
    title: 'Context-Aware Q&A',
    description:
      'Ask focused questions across your uploaded study documents in a clean, distraction-free chat interface.',
    icon: (
      <svg
        className="h-5 w-5"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
      </svg>
    ),
  },
  {
    title: 'Source Citations',
    description:
      'Keep answers grounded with clear filename and page references pointing back to your PDFs.',
    icon: (
      <svg
        className="h-5 w-5"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M9 11l3 3L22 4" />
        <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
      </svg>
    ),
  },
];

function HomePage() {
  return (
    <div id="top" className="flex min-h-screen flex-col bg-slate-50">
      <Navbar />

      <main className="flex-1">
        {/* Hero section */}
        <section className="px-4 pt-16 pb-14 sm:px-6 sm:pt-24 sm:pb-20 lg:px-8">
          <div className="mx-auto max-w-4xl text-center">
            <p className="inline-flex items-center rounded-full border border-indigo-200 bg-white px-3.5 py-1 text-xs font-semibold tracking-wide text-indigo-700 uppercase shadow-xs">
              Frontend Foundation Ready
            </p>

            <h1 className="mt-6 text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl lg:text-6xl">
              StudyMate - AI PDF Assistant
            </h1>

            <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-slate-600 sm:text-lg">
              A modern web interface for your StudyMate RAG workspace. This
              initial page confirms your React, Vite, and Tailwind CSS setup is
              ready before connecting authentication and backend APIs.
            </p>

            <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row sm:gap-4">
              <a
                href="#features"
                className="inline-flex w-full items-center justify-center rounded-xl bg-indigo-600 px-6 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 sm:w-auto"
              >
                Explore Planned Features
              </a>
              <span className="inline-flex w-full items-center justify-center rounded-xl border border-slate-200 bg-white px-6 py-3 text-sm font-medium text-slate-600 sm:w-auto">
                APIs not connected yet
              </span>
            </div>
          </div>
        </section>

        {/* Features overview */}
        <section
          id="features"
          className="border-t border-slate-200/80 bg-white/60 px-4 py-14 sm:px-6 sm:py-20 lg:px-8"
        >
          <div className="mx-auto max-w-6xl">
            <div className="mx-auto max-w-2xl text-center">
              <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                Built for your existing StudyMate backend
              </h2>
              <p className="mt-3 text-sm text-slate-600 sm:text-base">
                The frontend layout is structured to integrate smoothly with
                your FastAPI endpoints in the next phase.
              </p>
            </div>

            <div className="mt-10 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map((feature) => (
                <FeatureCard
                  key={feature.title}
                  icon={feature.icon}
                  title={feature.title}
                  description={feature.description}
                />
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white px-4 py-6 sm:px-6 lg:px-8">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 text-center text-xs text-slate-500 sm:flex-row sm:text-left">
          <p>StudyMate - AI PDF Assistant</p>
          <p>React &bull; Vite &bull; JavaScript &bull; Tailwind CSS</p>
        </div>
      </footer>

      <ChatWidget />
    </div>
  );
}

export default HomePage;
