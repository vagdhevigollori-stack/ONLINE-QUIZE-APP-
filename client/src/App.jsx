import { useEffect, useMemo, useState } from 'react';
import './App.css';

const API_BASE_URL = 'http://localhost:5000/api';

const initialForm = {
  name: '',
  email: '',
  password: '',
};

const createEmptyQuestion = () => ({
  questionText: '',
  options: ['', '', '', ''],
  correctOptionIndex: 0,
});

function App() {
  const [route, setRoute] = useState(() => window.location.pathname);
  const [mode, setMode] = useState(() => window.location.pathname === '/register' ? 'register' : 'login');
  const [form, setForm] = useState(initialForm);
  const [user, setUser] = useState(null);
  const [quizzes, setQuizzes] = useState([]);
  const [attempt, setAttempt] = useState(null);
  const [selectedAnswers, setSelectedAnswers] = useState({});
  const [result, setResult] = useState(null);
  const [timeLeft, setTimeLeft] = useState(0);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedQuizId, setSelectedQuizId] = useState('quiz-general-knowledge');
  const [leaderboard, setLeaderboard] = useState([]);
  const [history, setHistory] = useState([]);
  const [historyFilter, setHistoryFilter] = useState('all');
  const [analytics, setAnalytics] = useState(null);
  const [quizForm, setQuizForm] = useState({
    title: '',
    description: '',
    category: '',
    timeLimitMinutes: 5,
    questions: [createEmptyQuestion()],
  });
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const isLoggedIn = useMemo(() => Boolean(user), [user]);
  const historyStats = useMemo(() => {
    const scores = history.map((entry) => entry.score);
    return {
      attempts: history.length,
      average: scores.length ? (scores.reduce((sum, score) => sum + score, 0) / scores.length).toFixed(1) : '0.0',
      best: scores.length ? Math.max(...scores) : 0,
    };
  }, [history]);
  const visibleHistory = useMemo(() => historyFilter === 'recent' ? history.slice(0, 5) : history, [history, historyFilter]);

  useEffect(() => {
    const syncRoute = () => {
      const nextRoute = window.location.pathname;
      setRoute(nextRoute);
      setMode(nextRoute === '/register' ? 'register' : 'login');
    };

    window.addEventListener('popstate', syncRoute);
    return () => window.removeEventListener('popstate', syncRoute);
  }, []);

  const navigate = (path) => {
    window.history.pushState({}, '', path);
    setRoute(path);
    setMode(path === '/register' ? 'register' : 'login');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  useEffect(() => {
    const token = localStorage.getItem('quiz-token');
    if (!token) {
      return;
    }

    const fetchCurrentUser = async () => {
      try {
        const response = await fetch(`${API_BASE_URL}/auth/me`, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });

        if (!response.ok) {
          throw new Error('Session expired');
        }

        const data = await response.json();
        setUser(data.user);
      } catch {
        localStorage.removeItem('quiz-token');
        setUser(null);
      }
    };

    fetchCurrentUser();
  }, []);

  useEffect(() => {
    if (!isLoggedIn) {
      return;
    }

    const fetchQuizzes = async () => {
      const token = localStorage.getItem('quiz-token');
      const query = new URLSearchParams();
      if (searchTerm) query.set('q', searchTerm);

      const response = await fetch(`${API_BASE_URL}/quizzes/search?${query.toString()}`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (response.ok) {
        const data = await response.json();
        setQuizzes(data.quizzes || []);
        if (data.quizzes?.length) {
          setSelectedQuizId(data.quizzes[0].id);
        }
      }
    };

    fetchQuizzes();
  }, [isLoggedIn, searchTerm]);

  useEffect(() => {
    if (!isLoggedIn || !selectedQuizId) {
      return;
    }

    const fetchLeaderboard = async () => {
      const token = localStorage.getItem('quiz-token');
      const response = await fetch(`${API_BASE_URL}/quizzes/${selectedQuizId}/leaderboard`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (response.ok) {
        const data = await response.json();
        setLeaderboard(data.leaderboard || []);
      }
    };

    fetchLeaderboard();
  }, [isLoggedIn, selectedQuizId]);

  useEffect(() => {
    if (!isLoggedIn || !user) {
      return;
    }

    const fetchHistory = async () => {
      const token = localStorage.getItem('quiz-token');
      if (user.role === 'admin') {
        return;
      }

      const response = await fetch(`${API_BASE_URL}/users/me/history`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (response.ok) {
        const data = await response.json();
        setHistory(data.history || []);
      }
    };

    fetchHistory();
  }, [isLoggedIn, user]);

  useEffect(() => {
    if (!isLoggedIn || !user || user.role !== 'admin') {
      return;
    }

    const fetchAnalytics = async () => {
      const token = localStorage.getItem('quiz-token');
      const response = await fetch(`${API_BASE_URL}/admin/analytics/${selectedQuizId}`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (response.ok) {
        const data = await response.json();
        setAnalytics(data);
      }
    };

    fetchAnalytics();
  }, [isLoggedIn, user, selectedQuizId]);

  useEffect(() => {
    if (!attempt || attempt.status === 'completed') {
      return undefined;
    }

    const timer = window.setInterval(() => {
      setTimeLeft((current) => {
        if (current <= 1) {
          window.clearInterval(timer);
          handleSubmitAttempt(true);
          return 0;
        }
        return current - 1;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [attempt]);

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setLoading(true);
    setError('');
    setMessage('');

    try {
      const endpoint = mode === 'register' ? '/auth/register' : '/auth/login';
      const payload = mode === 'register' ? form : { email: form.email, password: form.password };

      const response = await fetch(`${API_BASE_URL}${endpoint}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Something went wrong');
      }

      localStorage.setItem('quiz-token', data.token);
      setUser(data.user);
      setForm(initialForm);
      setMessage(mode === 'register' ? 'Registration successful!' : 'Login successful!');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('quiz-token');
    setUser(null);
    setAttempt(null);
    setResult(null);
    setHistory([]);
    setLeaderboard([]);
    setAnalytics(null);
    setSelectedAnswers({});
    setTimeLeft(0);
    setMessage('You have been logged out.');
  };

  const handleStartQuiz = async (quizId) => {
    const token = localStorage.getItem('quiz-token');
    setLoading(true);
    setError('');

    try {
      const response = await fetch(`${API_BASE_URL}/attempts/start`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ quizId }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || 'Unable to start the quiz');
      }

      setAttempt(data.attempt);
      setResult(null);
      setSelectedAnswers({});
      setTimeLeft(data.attempt.timeLimitMinutes * 60);
      setMessage('Quiz started. Good luck!');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateQuiz = async (event) => {
    event.preventDefault();
    setLoading(true);
    setError('');
    setMessage('');

    try {
      const response = await fetch(`${API_BASE_URL}/quizzes`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${localStorage.getItem('quiz-token')}`,
        },
        body: JSON.stringify(quizForm),
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Unable to create quiz');
      }

      setQuizzes((current) => [data.quiz, ...current]);
      setSelectedQuizId(data.quiz.id);
      setQuizForm({
        title: '',
        description: '',
        category: '',
        timeLimitMinutes: 5,
        questions: [createEmptyQuestion()],
      });
      setMessage('Quiz created and published. You can create another quiz when ready.');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const updateQuizQuestion = (questionIndex, field, value) => {
    setQuizForm((current) => ({
      ...current,
      questions: current.questions.map((question, index) =>
        index === questionIndex ? { ...question, [field]: value } : question
      ),
    }));
  };

  const updateQuizOption = (questionIndex, optionIndex, value) => {
    setQuizForm((current) => ({
      ...current,
      questions: current.questions.map((question, index) =>
        index === questionIndex
          ? { ...question, options: question.options.map((option, currentOptionIndex) => currentOptionIndex === optionIndex ? value : option) }
          : question
      ),
    }));
  };

  const handleAnswerChange = (questionId, selectedIndex) => {
    setSelectedAnswers((current) => ({
      ...current,
      [questionId]: selectedIndex,
    }));
  };

  const handleSubmitAttempt = async (isAutoSubmit = false) => {
    if (!attempt) {
      return;
    }

    const token = localStorage.getItem('quiz-token');
    setLoading(true);
    setError('');

    try {
      const answers = attempt.questions.map((question) => ({
        questionId: question.id,
        selectedIndex: selectedAnswers[question.id] ?? null,
      }));

      const response = await fetch(`${API_BASE_URL}/attempts/${attempt.id}/submit`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ answers }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || 'Unable to submit the quiz');
      }

      setAttempt((current) => ({ ...current, status: 'completed' }));
      setResult(data.result);
      setMessage(isAutoSubmit ? 'Time is up! Your quiz has been submitted.' : 'Quiz submitted successfully!');
      setSelectedQuizId(attempt.quizId);
      if (user?.role === 'student') {
        const historyResponse = await fetch(`${API_BASE_URL}/users/me/history`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (historyResponse.ok) {
          const historyData = await historyResponse.json();
          setHistory(historyData.history || []);
        }
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const formatTime = (seconds) => {
    const minutes = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${minutes}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <div className={`app-shell ${!isLoggedIn && route === '/' ? 'landing-shell' : ''}`}>
      {isLoggedIn ? (
        <header className="topbar">
          <div className="brand"><span className="brand-mark">Q</span>QuizMaster</div>
          <button type="button" className="logout-btn" onClick={handleLogout}>
            Logout
          </button>
        </header>
      ) : route === '/' ? (
        <header className="topbar public-topbar" id="top">
          <a className="brand" href="/" onClick={(event) => { event.preventDefault(); navigate('/'); }}>
            <span className="brand-mark">Q</span>QuizMaster
          </a>
          <nav className="main-nav" aria-label="Main navigation">
            <a className="current" href="#top">Home</a>
            <a href="#about">About</a>
            <a href="#quiz">Quiz</a>
            <a href="#contact">Contact</a>
          </nav>
          <button type="button" className="nav-login" onClick={() => navigate('/login')}>Log in</button>
        </header>
      ) : (
        <header className="topbar auth-topbar">
          <a className="brand" href="/" onClick={(event) => { event.preventDefault(); navigate('/'); }}>
            <span className="brand-mark">Q</span>QuizMaster
          </a>
          <a className="back-home" href="/" onClick={(event) => { event.preventDefault(); navigate('/'); }}>Back to home</a>
        </header>
      )}

      {!isLoggedIn && route === '/' ? (
        <main>
          <section className="landing-hero">
            <div className="hero-copy">
              <p className="hero-eyebrow"><span /> A smarter way to learn</p>
              <h1>Learn more.<br /><span>Score higher.</span></h1>
              <p className="hero-description">Turn what you know into what you can achieve. Take engaging quizzes, build lasting knowledge, and see your progress grow with every answer.</p>
              <div className="hero-actions">
                <button type="button" className="hero-primary" onClick={() => navigate('/login')}>Login <span aria-hidden="true">→</span></button>
                <button type="button" className="hero-secondary" onClick={() => navigate('/register')}>Register</button>
              </div>
              <div className="hero-proof"><span className="proof-dot" /> Learn at your pace. Improve every day.</div>
            </div>
            <div className="hero-art" aria-label="Quiz dashboard preview">
              <div className="art-orbit orbit-one" />
              <div className="art-orbit orbit-two" />
              <div className="quiz-preview">
                <div className="preview-topline"><span className="preview-icon">Q</span><span>QUICK CHALLENGE</span><span className="preview-dots">•••</span></div>
                <div className="preview-progress"><span /></div>
                <p className="preview-count">QUESTION 03 <span>OF 10</span></p>
                <h2>Which planet is known as the Red Planet?</h2>
                <div className="preview-option"><span>A</span> Venus</div>
                <div className="preview-option selected"><span>B</span> Mars <b>✓</b></div>
                <div className="preview-option"><span>C</span> Jupiter</div>
                <div className="preview-option"><span>D</span> Mercury</div>
                <div className="preview-bottom"><span>Keep it up!</span><strong>+20 pts</strong></div>
              </div>
              <div className="floating-score"><span className="score-spark">✦</span><div><small>YOUR SCORE</small><strong>92<span>/100</span></strong></div><span className="score-change">+12%</span></div>
              <div className="floating-streak"><span>✦</span><div><strong>7 day streak</strong><small>You're on a roll!</small></div></div>
            </div>
          </section>
          <section className="landing-benefits" id="about">
            <div className="section-heading"><p className="hero-eyebrow">Why QuizMaster</p><h2>Make every moment<br />a chance to grow.</h2></div>
            <div className="benefit-grid" id="quiz">
              <article className="benefit-item"><span className="benefit-number">01</span><h3>Learn by doing</h3><p>Short, focused quizzes turn practice into a habit that sticks.</p></article>
              <article className="benefit-item"><span className="benefit-number">02</span><h3>Know your progress</h3><p>Get instant results and see how far your learning has taken you.</p></article>
              <article className="benefit-item"><span className="benefit-number">03</span><h3>Find your next challenge</h3><p>Explore fresh topics and keep your curiosity moving forward.</p></article>
            </div>
          </section>
          <footer className="landing-footer" id="contact"><a className="brand" href="#top"><span className="brand-mark">Q</span>QuizMaster</a><p>Curiosity looks good on you.</p><a href="mailto:hello@quizmaster.example">Get in touch</a></footer>
        </main>
      ) : !isLoggedIn ? (
        <main className="auth-card auth-page-card">
          <div className="auth-panel">
            <div className="auth-header">
              <p className="auth-kicker">{mode === 'register' ? 'Start learning today' : 'Welcome back'}</p>
              <h1>{mode === 'register' ? 'Create your account' : 'Log in to QuizMaster'}</h1>
              <p>{mode === 'register' ? 'Join QuizMaster and make your next learning goal a reality.' : 'Pick up where you left off and keep your progress moving.'}</p>
            </div>
            <form onSubmit={handleSubmit} className="auth-form">
              {mode === 'register' ? (
                <label>
                  <span>Name</span>
                  <input type="text" name="name" value={form.name} onChange={handleChange} placeholder="Enter your full name" required />
                </label>
              ) : null}
              <label>
                <span>Email</span>
                <input type="email" name="email" value={form.email} onChange={handleChange} placeholder="Enter your email" required />
              </label>
              <label>
                <span>Password</span>
                <input type="password" name="password" value={form.password} onChange={handleChange} placeholder="Enter your password" required />
              </label>
              {error ? <div className="alert error">{error}</div> : null}
              {message ? <div className="alert success">{message}</div> : null}
              <button type="submit" className="submit-btn" disabled={loading}>{loading ? 'Please wait...' : mode === 'register' ? 'Create account' : 'Log in'}</button>
            </form>
            <p className="auth-switch">{mode === 'register' ? 'Already have an account?' : 'New to QuizMaster?'} <button type="button" onClick={() => navigate(mode === 'register' ? '/login' : '/register')}>{mode === 'register' ? 'Log in' : 'Create an account'}</button></p>
          </div>
        </main>
      ) : (
        <main className="dashboard">
          <div className="welcome-card">
            <p className="eyebrow">Dashboard</p>
            <h1>Welcome, {user.name}</h1>
            <p>You are logged in successfully as a {user.role}.</p>
            <div className="user-meta">
              <span>{user.email}</span>
            </div>
          </div>

          <div className="toolbar">
            <input
              type="text"
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              placeholder="Search quizzes..."
              className="search-box"
            />
            {quizzes.length ? (
              <select
                className="quiz-select"
                value={selectedQuizId}
                onChange={(event) => setSelectedQuizId(event.target.value)}
              >
                {quizzes.map((quiz) => (
                  <option key={quiz.id} value={quiz.id}>{quiz.title}</option>
                ))}
              </select>
            ) : null}
          </div>

          {user?.role === 'admin' && !attempt && !result ? (
            <section className="panel-card quiz-create-panel">
              <div className="panel-heading-row">
                <div>
                  <p className="mini-label">Admin tools</p>
                  <h3>Create a quiz</h3>
                </div>
                <span className="create-note">Create one quiz per submission</span>
              </div>
              <form className="quiz-create-form" onSubmit={handleCreateQuiz}>
                <div className="quiz-details-grid">
                  <label>
                    <span>Quiz title</span>
                    <input value={quizForm.title} onChange={(event) => setQuizForm((current) => ({ ...current, title: event.target.value }))} required maxLength={100} />
                  </label>
                  <label>
                    <span>Category</span>
                    <input value={quizForm.category} onChange={(event) => setQuizForm((current) => ({ ...current, category: event.target.value }))} required maxLength={50} />
                  </label>
                  <label>
                    <span>Time limit (minutes)</span>
                    <input type="number" min="1" max="180" value={quizForm.timeLimitMinutes} onChange={(event) => setQuizForm((current) => ({ ...current, timeLimitMinutes: Number(event.target.value) }))} required />
                  </label>
                  <label className="quiz-description-field">
                    <span>Description</span>
                    <input value={quizForm.description} onChange={(event) => setQuizForm((current) => ({ ...current, description: event.target.value }))} required maxLength={240} />
                  </label>
                </div>

                {quizForm.questions.map((question, questionIndex) => (
                  <fieldset className="create-question" key={questionIndex}>
                    <legend>Question {questionIndex + 1}</legend>
                    <label className="question-text-field">
                      <span>Question</span>
                      <input value={question.questionText} onChange={(event) => updateQuizQuestion(questionIndex, 'questionText', event.target.value)} required />
                    </label>
                    <div className="create-options-grid">
                      {question.options.map((option, optionIndex) => (
                        <label key={optionIndex}>
                          <span>Option {optionIndex + 1}</span>
                          <input value={option} onChange={(event) => updateQuizOption(questionIndex, optionIndex, event.target.value)} required />
                        </label>
                      ))}
                    </div>
                    <label className="correct-answer-field">
                      <span>Correct answer</span>
                      <select value={question.correctOptionIndex} onChange={(event) => updateQuizQuestion(questionIndex, 'correctOptionIndex', Number(event.target.value))}>
                        {question.options.map((option, optionIndex) => (
                          <option key={optionIndex} value={optionIndex}>Option {optionIndex + 1}{option.trim() ? `: ${option}` : ''}</option>
                        ))}
                      </select>
                    </label>
                    {quizForm.questions.length > 1 ? (
                      <button type="button" className="remove-question-btn" onClick={() => setQuizForm((current) => ({ ...current, questions: current.questions.filter((_, index) => index !== questionIndex) }))}>
                        Remove question
                      </button>
                    ) : null}
                  </fieldset>
                ))}

                <div className="create-actions">
                  <button type="button" className="secondary-btn" onClick={() => setQuizForm((current) => ({ ...current, questions: [...current.questions, createEmptyQuestion()] }))}>
                    Add question
                  </button>
                  <button type="submit" className="submit-btn" disabled={loading}>
                    {loading ? 'Creating...' : 'Create quiz'}
                  </button>
                </div>
              </form>
            </section>
          ) : null}

          {!attempt && !result ? (
            <section className="quiz-list">
              {quizzes.map((quiz) => (
                <article className="quiz-card" key={quiz.id}>
                  <div>
                    <p className="mini-label">{quiz.category}</p>
                    <h2>{quiz.title}</h2>
                    <p>{quiz.description}</p>
                  </div>
                  <div className="quiz-meta-row">
                    <span>{quiz.questionCount} questions</span>
                    <span>{quiz.timeLimitMinutes} min</span>
                  </div>
                  <div className="action-row">
                    <button type="button" className="submit-btn" onClick={() => handleStartQuiz(quiz.id)} disabled={loading}>
                      Start Quiz
                    </button>
                    <button type="button" className="secondary-btn" onClick={() => setSelectedQuizId(quiz.id)}>
                      View Leaderboard
                    </button>
                  </div>
                </article>
              ))}
            </section>
          ) : null}

          {attempt && !result ? (
            <section className="quiz-panel">
              <div className="quiz-header">
                <div>
                  <p className="mini-label">In progress</p>
                  <h2>{attempt.title}</h2>
                </div>
                <div className="timer">Time left: {formatTime(timeLeft)}</div>
              </div>

              {attempt.questions.map((question, index) => (
                <div className="question-card" key={question.id}>
                  <p className="question-index">Question {index + 1}</p>
                  <h3>{question.questionText}</h3>
                  <div className="options-list">
                    {question.options.map((option, optionIndex) => (
                      <label key={`${question.id}-${optionIndex}`} className="option-item">
                        <input
                          type="radio"
                          name={question.id}
                          checked={selectedAnswers[question.id] === optionIndex}
                          onChange={() => handleAnswerChange(question.id, optionIndex)}
                        />
                        <span>{option}</span>
                      </label>
                    ))}
                  </div>
                </div>
              ))}

              <button type="button" className="submit-btn wide" onClick={() => handleSubmitAttempt(false)} disabled={loading}>
                {loading ? 'Submitting...' : 'Submit Quiz'}
              </button>
            </section>
          ) : null}

          {result ? (
            <section className="result-panel">
              <h2>Quiz Result</h2>
              <div className="score-box">
                <strong>{result.score}</strong>
                <span>out of {result.totalMarks}</span>
              </div>
              <p>
                You answered {result.correctCount} out of {result.totalQuestions} questions correctly.
              </p>

              <div className="review-list">
                {result.review.map((item, index) => (
                  <div key={item.id} className={`review-item ${item.isCorrect ? 'correct' : 'wrong'}`}>
                    <h4>
                      {index + 1}. {item.questionText}
                    </h4>
                    <p>
                      Your answer: {item.selectedIndex === null ? 'No answer' : item.selectedIndex + 1}
                    </p>
                    <p>
                      Correct answer: {item.correctOptionIndex + 1}
                    </p>
                  </div>
                ))}
              </div>

              <button type="button" className="submit-btn" onClick={() => { setAttempt(null); setResult(null); setSelectedAnswers({}); setTimeLeft(0); }}>
                Try Another Quiz
              </button>
            </section>
          ) : null}

          {leaderboard.length ? (
            <section className="panel-card">
              <h3>Leaderboard</h3>
              <ol className="leaderboard-list">
                {leaderboard.map((entry, index) => (
                  <li key={`${entry.userName}-${index}`}>
                    <span>#{index + 1} {entry.userName}</span>
                    <strong>{entry.score} pts</strong>
                    <small>{entry.timeTakenSeconds}s</small>
                  </li>
                ))}
              </ol>
            </section>
          ) : null}

          {user?.role !== 'admin' ? (
            <section className="panel-card history-card">
              <div className="panel-heading-row">
                <div>
                  <p className="mini-label">Progress</p>
                  <h3>My History</h3>
                </div>
                <select className="history-filter" value={historyFilter} onChange={(event) => setHistoryFilter(event.target.value)} aria-label="Filter quiz history">
                  <option value="all">All attempts</option>
                  <option value="recent">Recent 5</option>
                </select>
              </div>
              <div className="history-stats">
                <div><strong>{historyStats.attempts}</strong><span>Attempts</span></div>
                <div><strong>{historyStats.average}</strong><span>Average score</span></div>
                <div><strong>{historyStats.best}</strong><span>Best score</span></div>
              </div>
              {visibleHistory.length ? (
                <ul className="history-list">
                  {visibleHistory.map((entry) => (
                    <li key={entry.id}>
                      <div><strong>{entry.title}</strong><small>{new Date(entry.submittedAt).toLocaleDateString()}</small></div>
                      <span>{entry.correctCount} correct</span>
                      <b>{entry.score} pts</b>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="history-empty">
                  <strong>No quiz attempts yet</strong>
                  <span>Complete your first quiz to start tracking your progress.</span>
                </div>
              )}
            </section>
          ) : null}

          {user?.role === 'admin' && analytics ? (
            <section className="panel-card analytics-card">
              <h3>Admin Analytics</h3>
              <div className="analytics-grid">
                <div>
                  <span>Attempt count</span>
                  <strong>{analytics.attemptCount}</strong>
                </div>
                <div>
                  <span>Average score</span>
                  <strong>{analytics.averageScore.toFixed(1)}</strong>
                </div>
              </div>
              <div className="distribution-box">
                {Object.entries(analytics.scoreDistribution).map(([key, value]) => (
                  <div key={key} className="distribution-bar">
                    <label>{key} pts</label>
                    <div className="bar-track">
                      <span style={{ width: `${(value / Math.max(...Object.values(analytics.scoreDistribution), 1)) * 100}%` }} />
                    </div>
                    <strong>{value}</strong>
                  </div>
                ))}
              </div>
              {analytics.hardestQuestion ? (
                <p className="hardest-question">
                  Hardest question: {analytics.hardestQuestion.questionText} ({analytics.hardestQuestion.missed} misses)
                </p>
              ) : (
                <p className="hardest-question">No completed attempts yet.</p>
              )}
            </section>
          ) : null}

          {error ? <div className="alert error">{error}</div> : null}
          {message ? <div className="alert success">{message}</div> : null}
        </main>
      )}
    </div>
  );
}

export default App;
