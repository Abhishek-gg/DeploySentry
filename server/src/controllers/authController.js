import bcrypt from 'bcryptjs';
import User from '../models/User.js';
import { createAuthToken } from '../utils/authToken.js';
import { loginSchema, registerSchema } from '../validation/authSchemas.js';

function sendValidationError(res, error) {
  return res.status(400).json({
    error: 'Invalid request',
    details: error.issues.map(({ path, message }) => ({ path: path.join('.'), message }))
  });
}

function safeUser(user) {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt
  };
}

export async function register(req, res, next) {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) return sendValidationError(res, parsed.error);

  try {
    const { name, email, password } = parsed.data;
    if (await User.exists({ email })) {
      return res.status(409).json({ error: 'An account with this email already exists' });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const user = await User.create({ name, email, passwordHash });
    const token = createAuthToken(user._id);
    return res.status(201).json({ token, user: safeUser(user) });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({ error: 'An account with this email already exists' });
    }
    return next(error);
  }
}

export async function login(req, res, next) {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) return sendValidationError(res, parsed.error);

  try {
    const user = await User.findOne({ email: parsed.data.email }).select('+passwordHash');
    if (!user || !(await bcrypt.compare(parsed.data.password, user.passwordHash))) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const token = createAuthToken(user._id);
    return res.status(200).json({ token, user: safeUser(user) });
  } catch (error) {
    return next(error);
  }
}

export async function me(req, res, next) {
  try {
    const user = await User.findById(req.auth.userId);
    if (!user) return res.status(401).json({ error: 'Invalid or expired token' });
    return res.status(200).json({ user: safeUser(user) });
  } catch (error) {
    return next(error);
  }
}
