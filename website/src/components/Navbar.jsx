function Navbar() {
  return (
    <header className="sticky top-0 z-10 border-b border-slate-200/80 bg-white/85 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6 lg:px-8">
        <a
          href="#top"
          className="flex items-center gap-2.5 text-slate-900 transition-opacity hover:opacity-80"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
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
              <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20" />
            </svg>
          </span>
          <span className="text-lg font-semibold tracking-tight">
            StudyMate
          </span>
        </a>

        <nav className="flex items-center gap-4 text-sm font-medium text-slate-600 sm:gap-6">
          <a
            href="#features"
            className="transition-colors hover:text-indigo-600"
          >
            Features
          </a>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-100 bg-indigo-50 px-3 py-1 text-xs font-medium text-indigo-700">
            <span
              className="h-1.5 w-1.5 rounded-full bg-indigo-500"
              aria-hidden="true"
            />
            Local Setup
          </span>
        </nav>
      </div>
    </header>
  );
}

export default Navbar;
