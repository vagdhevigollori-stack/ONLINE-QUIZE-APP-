const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 5000;
const JWT_SECRET = process.env.JWT_SECRET || 'local-dev-secret';

const users = [
  {
    id: 'admin-1',
    name: 'Admin User',
    email: 'admin@quizmaster.com',
    password: bcrypt.hashSync('admin123', 10),
    role: 'admin',
  },
];

const quizzes = [
  {
    id: 'quiz-general-knowledge',
    title: 'General Knowledge Challenge',
    description: 'A quick test covering popular knowledge questions.',
    category: 'General',
    timeLimitMinutes: 5,
    isPublished: true,
    createdBy: 'system',
    questions: [
      {
        id: 'q1',
        questionText: 'What is the capital city of France?',
        options: ['Berlin', 'Rome', 'Paris', 'Madrid'],
        correctOptionIndex: 2,
        marks: 1,
      },
      {
        id: 'q2',
        questionText: 'Which planet is known as the Red Planet?',
        options: ['Mars', 'Venus', 'Jupiter', 'Mercury'],
        correctOptionIndex: 0,
        marks: 1,
      },
      {
        id: 'q3',
        questionText: 'Which language is primarily used to style web pages?',
        options: ['HTML', 'CSS', 'JavaScript', 'Python'],
        correctOptionIndex: 1,
        marks: 1,
      },
      {
        id: 'q4',
        questionText: 'Which ocean is the largest on Earth?',
        options: ['Atlantic Ocean', 'Indian Ocean', 'Pacific Ocean', 'Arctic Ocean'],
        correctOptionIndex: 2,
        marks: 1,
      },
      {
        id: 'q5',
        questionText: 'Which year did the first moon landing happen?',
        options: ['1965', '1969', '1972', '1959'],
        correctOptionIndex: 1,
        marks: 1,
      },
    ],
  },
  {
    id: 'quiz-tech-quiz',
    title: 'Tech Fundamentals',
    description: 'Test your understanding of core tech concepts.',
    category: 'Technology',
    timeLimitMinutes: 7,
    isPublished: true,
    createdBy: 'system',
    questions: [
      {
        id: 't1',
        questionText: 'Which company created React?',
        options: ['Google', 'Microsoft', 'Meta', 'Amazon'],
        correctOptionIndex: 2,
        marks: 1,
      },
      {
        id: 't2',
        questionText: 'Which protocol is used to secure web traffic?',
        options: ['HTTP', 'FTP', 'HTTPS', 'SMTP'],
        correctOptionIndex: 2,
        marks: 1,
      },
      {
        id: 't3',
        questionText: 'What does HTML stand for?',
        options: ['HyperText Markup Language', 'HighText Machine Language', 'HyperTransfer Markup Logic', 'Home Tool Markup Language'],
        correctOptionIndex: 0,
        marks: 1,
      },
    ],
  },
];

const attempts = [];

app.use(cors());
app.use(express.json());

const sanitizeUser = (user) => ({
  id: user.id,
  name: user.name,
  email: user.email,
  role: user.role,
});

const createToken = (user) =>
  jwt.sign(
    {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
    },
    JWT_SECRET,
    { expiresIn: '7d' }
  );

const authMiddleware = (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ message: 'Token missing or invalid' });
  }

  const token = authHeader.split(' ')[1];

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    next();
  } catch (error) {
    return res.status(401).json({ message: 'Token expired or invalid' });
  }
};

const requireRole = (role) => (req, res, next) => {
  if (!req.user || req.user.role !== role) {
    return res.status(403).json({ message: `Access denied. ${role} role required.` });
  }
  next();
};

app.get('/api/health', (req, res) => {
  res.status(200).json({ status: 'ok', message: 'Online Quiz App API is running' });
});

app.post('/api/auth/register', async (req, res) => {
  const { name, email, password } = req.body;

  if (!name || !email || !password) {
    return res.status(400).json({ message: 'Name, email and password are required' });
  }

  if (password.length < 6) {
    return res.status(400).json({ message: 'Password must be at least 6 characters long' });
  }

  const existingUser = users.find((user) => user.email.toLowerCase() === email.toLowerCase());
  if (existingUser) {
    return res.status(409).json({ message: 'User with this email already exists' });
  }

  const hashedPassword = await bcrypt.hash(password, 10);
  const newUser = {
    id: Date.now().toString(),
    name,
    email: email.toLowerCase(),
    password: hashedPassword,
    role: 'student',
  };

  users.push(newUser);

  const token = createToken(newUser);

  res.status(201).json({
    message: 'Registration successful',
    token,
    user: sanitizeUser(newUser),
  });
});

app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ message: 'Email and password are required' });
  }

  const user = users.find((item) => item.email.toLowerCase() === email.toLowerCase());

  if (!user) {
    return res.status(401).json({ message: 'Invalid email or password' });
  }

  const isValidPassword = await bcrypt.compare(password, user.password);
  if (!isValidPassword) {
    return res.status(401).json({ message: 'Invalid email or password' });
  }

  const token = createToken(user);

  res.status(200).json({
    message: 'Login successful',
    token,
    user: sanitizeUser(user),
  });
});

app.get('/api/auth/me', authMiddleware, (req, res) => {
  const user = users.find((item) => item.id === req.user.id);

  if (!user) {
    return res.status(404).json({ message: 'User not found' });
  }

  res.status(200).json({ user: sanitizeUser(user) });
});

app.get('/api/quizzes', (req, res) => {
  const publicQuizzes = quizzes.filter((quiz) => quiz.isPublished).map((quiz) => ({
    id: quiz.id,
    title: quiz.title,
    description: quiz.description,
    category: quiz.category,
    timeLimitMinutes: quiz.timeLimitMinutes,
    questionCount: quiz.questions.length,
  }));

  res.status(200).json({ quizzes: publicQuizzes });
});

app.get('/api/quizzes/search', (req, res) => {
  const searchTerm = (req.query.q || '').trim().toLowerCase();
  const category = (req.query.category || '').trim().toLowerCase();

  const filtered = quizzes.filter((quiz) => {
    const matchesSearch =
      !searchTerm ||
      quiz.title.toLowerCase().includes(searchTerm) ||
      quiz.description.toLowerCase().includes(searchTerm) ||
      quiz.category.toLowerCase().includes(searchTerm);

    const matchesCategory = !category || quiz.category.toLowerCase() === category;

    return quiz.isPublished && matchesSearch && matchesCategory;
  });

  res.status(200).json({
    quizzes: filtered.map((quiz) => ({
      id: quiz.id,
      title: quiz.title,
      description: quiz.description,
      category: quiz.category,
      timeLimitMinutes: quiz.timeLimitMinutes,
      questionCount: quiz.questions.length,
    })),
  });
});

app.post('/api/quizzes', authMiddleware, requireRole('admin'), (req, res) => {
  const { title, description, category, timeLimitMinutes, questions } = req.body;
  const duration = Number(timeLimitMinutes);

  if (
    typeof title !== 'string' || !title.trim() ||
    typeof description !== 'string' || !description.trim() ||
    typeof category !== 'string' || !category.trim() ||
    !Number.isInteger(duration) || duration < 1 || duration > 180 ||
    !Array.isArray(questions) || questions.length === 0
  ) {
    return res.status(400).json({ message: 'Provide a title, description, category, valid time limit, and at least one question.' });
  }

  const validQuestions = questions.every((question) =>
    question &&
    typeof question.questionText === 'string' && question.questionText.trim() &&
    Array.isArray(question.options) &&
    question.options.length === 4 &&
    question.options.every((option) => typeof option === 'string' && option.trim()) &&
    Number.isInteger(question.correctOptionIndex) &&
    question.correctOptionIndex >= 0 &&
    question.correctOptionIndex < question.options.length
  );

  if (!validQuestions) {
    return res.status(400).json({ message: 'Each question needs text, four options, and a valid correct answer.' });
  }

  const quiz = {
    id: `quiz-${Date.now()}`,
    title: title.trim(),
    description: description.trim(),
    category: category.trim(),
    timeLimitMinutes: duration,
    isPublished: true,
    createdBy: req.user.id,
    questions: questions.map((question, index) => ({
      id: `question-${Date.now()}-${index}`,
      questionText: question.questionText.trim(),
      options: question.options.map((option) => option.trim()),
      correctOptionIndex: question.correctOptionIndex,
      marks: 1,
    })),
  };

  quizzes.push(quiz);
  res.status(201).json({
    message: 'Quiz created successfully',
    quiz: {
      id: quiz.id,
      title: quiz.title,
      description: quiz.description,
      category: quiz.category,
      timeLimitMinutes: quiz.timeLimitMinutes,
      questionCount: quiz.questions.length,
    },
  });
});

app.post('/api/attempts/start', authMiddleware, (req, res) => {
  const { quizId } = req.body;

  if (!quizId) {
    return res.status(400).json({ message: 'quizId is required' });
  }

  const quiz = quizzes.find((item) => item.id === quizId);
  if (!quiz) {
    return res.status(404).json({ message: 'Quiz not found' });
  }

  const attempt = {
    id: `attempt-${Date.now()}`,
    userId: req.user.id,
    userName: req.user.name,
    quizId: quiz.id,
    title: quiz.title,
    timeLimitMinutes: quiz.timeLimitMinutes,
    startedAt: new Date().toISOString(),
    status: 'in-progress',
    questions: quiz.questions.map((question) => ({
      id: question.id,
      questionText: question.questionText,
      options: question.options,
      marks: question.marks,
    })),
  };

  attempts.push(attempt);

  res.status(201).json({
    message: 'Attempt started successfully',
    attempt,
  });
});

app.post('/api/attempts/:id/submit', authMiddleware, (req, res) => {
  const attempt = attempts.find(
    (item) => item.id === req.params.id && item.userId === req.user.id
  );

  if (!attempt) {
    return res.status(404).json({ message: 'Attempt not found' });
  }

  const quiz = quizzes.find((item) => item.id === attempt.quizId);
  if (!quiz) {
    return res.status(404).json({ message: 'Quiz not found' });
  }

  const rawAnswers = Array.isArray(req.body.answers) ? req.body.answers : [];
  const selectedAnswers = new Map();

  rawAnswers.forEach((answer) => {
    if (answer && typeof answer.questionId === 'string') {
      selectedAnswers.set(answer.questionId, Number(answer.selectedIndex));
    }
  });

  let score = 0;
  let correctCount = 0;

  const review = quiz.questions.map((question) => {
    const selectedIndex = selectedAnswers.get(question.id);
    const isCorrect = selectedIndex === question.correctOptionIndex;

    if (isCorrect) {
      score += question.marks;
      correctCount += 1;
    }

    return {
      id: question.id,
      questionText: question.questionText,
      selectedIndex,
      correctOptionIndex: question.correctOptionIndex,
      isCorrect,
      marks: question.marks,
    };
  });

  const totalMarks = quiz.questions.reduce((sum, question) => sum + question.marks, 0);

  attempt.status = 'completed';
  attempt.answers = rawAnswers;
  attempt.score = score;
  attempt.submittedAt = new Date().toISOString();
  attempt.review = review;
  attempt.correctCount = correctCount;

  res.status(200).json({
    message: 'Quiz submitted successfully',
    attempt: {
      id: attempt.id,
      quizId: attempt.quizId,
      title: attempt.title,
      status: attempt.status,
      score,
      submittedAt: attempt.submittedAt,
    },
    result: {
      score,
      totalMarks,
      correctCount,
      totalQuestions: quiz.questions.length,
      review,
    },
  });
});

app.get('/api/quizzes/:id/leaderboard', authMiddleware, (req, res) => {
  const quiz = quizzes.find((item) => item.id === req.params.id);
  if (!quiz) {
    return res.status(404).json({ message: 'Quiz not found' });
  }

  const completedAttempts = attempts
    .filter((attempt) => attempt.quizId === quiz.id && attempt.status === 'completed')
    .map((attempt) => ({
      userName: attempt.userName,
      score: attempt.score,
      timeTakenSeconds: Math.max(
        1,
        Math.round((new Date(attempt.submittedAt) - new Date(attempt.startedAt)) / 1000)
      ),
    }))
    .sort((a, b) => b.score - a.score || a.timeTakenSeconds - b.timeTakenSeconds);

  res.status(200).json({ quizId: quiz.id, leaderboard: completedAttempts });
});

app.get('/api/users/me/history', authMiddleware, (req, res) => {
  const userAttempts = attempts
    .filter((attempt) => attempt.userId === req.user.id && attempt.status === 'completed')
    .map((attempt) => ({
      id: attempt.id,
      quizId: attempt.quizId,
      title: attempt.title,
      score: attempt.score,
      submittedAt: attempt.submittedAt,
      correctCount: attempt.correctCount,
    }))
    .sort((a, b) => new Date(b.submittedAt) - new Date(a.submittedAt));

  res.status(200).json({ history: userAttempts });
});

app.get('/api/admin/analytics/:quizId', authMiddleware, requireRole('admin'), (req, res) => {
  const quiz = quizzes.find((item) => item.id === req.params.quizId);
  if (!quiz) {
    return res.status(404).json({ message: 'Quiz not found' });
  }

  const completedAttempts = attempts.filter(
    (attempt) => attempt.quizId === quiz.id && attempt.status === 'completed'
  );

  if (!completedAttempts.length) {
    return res.status(200).json({
      quizId: quiz.id,
      attemptCount: 0,
      averageScore: 0,
      hardestQuestion: null,
      scoreDistribution: {},
    });
  }

  const totalScore = completedAttempts.reduce((sum, attempt) => sum + attempt.score, 0);
  const averageScore = totalScore / completedAttempts.length;

  const questionStats = {};
  quiz.questions.forEach((question) => {
    questionStats[question.id] = {
      id: question.id,
      questionText: question.questionText,
      missed: 0,
      total: 0,
    };
  });

  completedAttempts.forEach((attempt) => {
    attempt.review.forEach((entry) => {
      const stat = questionStats[entry.id];
      if (stat) {
        stat.total += 1;
        if (!entry.isCorrect) {
          stat.missed += 1;
        }
      }
    });
  });

  const hardestQuestion = Object.values(questionStats)
    .sort((a, b) => b.missed - a.missed || b.total - a.total)[0];

  const scoreDistribution = {};
  completedAttempts.forEach((attempt) => {
    scoreDistribution[attempt.score] = (scoreDistribution[attempt.score] || 0) + 1;
  });

  res.status(200).json({
    quizId: quiz.id,
    attemptCount: completedAttempts.length,
    averageScore,
    hardestQuestion,
    scoreDistribution,
  });
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
